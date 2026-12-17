import { PRODUCT_AUDIENCES, type ProductAudience, type ProductType } from '@tryon/shared-types';
import { getEnv } from '../config/env.js';
import type { CatalogueSource, CatalogueSyncItem } from './catalogueSource.interface.js';

export interface MagentoProductRecord {
  id?: number;
  sku: string;
  name: string;
  price: number;
  status?: number; // 1 = enabled, 2 = disabled
  type_id?: string;
  updated_at?: string;
  media_gallery_entries?: Array<{
    file?: string;
    disabled?: boolean;
    types?: string[];
  }>;
  custom_attributes?: Array<{
    attribute_code: string;
    value: unknown;
  }>;
}

export interface MagentoSearchResponse {
  items: MagentoProductRecord[];
  total_count?: number;
}

function getCustomAttr(
  record: MagentoProductRecord,
  code: string,
): unknown {
  return record.custom_attributes?.find((a) => a.attribute_code === code)?.value;
}

function parseBoolAttr(val: unknown, fallback: boolean): boolean {
  if (val === undefined || val === null || val === '') return fallback;
  if (typeof val === 'boolean') return val;
  if (typeof val === 'number') return val === 1;
  const s = String(val).trim().toLowerCase();
  return s === '1' || s === 'true' || s === 'yes';
}

function parseAudienceAttr(val: unknown): ProductAudience | null {
  if (!val) return null;
  const upper = String(val).trim().toUpperCase();
  if (PRODUCT_AUDIENCES.includes(upper as ProductAudience)) {
    return upper as ProductAudience;
  }
  return null;
}

export function mapMagentoProduct(
  record: MagentoProductRecord,
  opts: {
    mediaBaseUrl: string;
    baseUrl: string;
    attrTryOnEnabled: string;
    attrTryOnAudience: string;
    attrTryOnImage: string;
  },
): CatalogueSyncItem {
  const tryOnEnabled = parseBoolAttr(getCustomAttr(record, opts.attrTryOnEnabled), true);
  const audience = parseAudienceAttr(getCustomAttr(record, opts.attrTryOnAudience));
  const customImage = getCustomAttr(record, opts.attrTryOnImage);
  const descriptionRaw = getCustomAttr(record, 'description') ?? getCustomAttr(record, 'short_description');
  const urlKey = getCustomAttr(record, 'url_key');
  const productTypeRaw = String(getCustomAttr(record, 'tryon_product_type') ?? '').toUpperCase();
  const productType: ProductType = productTypeRaw === 'ACCESSORY' ? 'ACCESSORY' : 'GARMENT';

  const mediaBase = opts.mediaBaseUrl.replace(/\/+$/, '');
  const toMediaUrl = (filePath: string): string => {
    if (filePath.startsWith('https://') || filePath.startsWith('http://')) return filePath;
    const clean = filePath.startsWith('/') ? filePath : `/${filePath}`;
    return `${mediaBase}${clean}`;
  };

  const activeEntries = (record.media_gallery_entries ?? []).filter((e) => !e.disabled && e.file);
  const primaryEntry =
    activeEntries.find((e) => e.types?.includes('image')) ?? activeEntries[0];

  let tryOnImageUrl: string | undefined;
  if (typeof customImage === 'string' && customImage.trim() && customImage !== 'no_selection') {
    tryOnImageUrl = toMediaUrl(customImage.trim());
  } else if (primaryEntry?.file) {
    tryOnImageUrl = toMediaUrl(primaryEntry.file);
  }

  const gallery = activeEntries
    .map((e) => ({ url: toMediaUrl(e.file!) }))
    .filter((g) => g.url.startsWith('https://') || g.url.startsWith('http://'));

  const base = opts.baseUrl.replace(/\/+$/, '');
  const productPageUrl =
    typeof urlKey === 'string' && urlKey.trim() ? `${base}/${urlKey.trim()}.html` : null;

  return {
    sku: record.sku,
    name: record.name,
    price: Number(record.price) > 0 ? Number(record.price) : 1,
    currency: 'USD',
    category: String(getCustomAttr(record, 'category_name') ?? 'Apparel'),
    description: typeof descriptionRaw === 'string' ? descriptionRaw.slice(0, 2000) : null,
    audience,
    productType,
    sizes: ['S', 'M', 'L', 'XL'],
    active: record.status !== 2,
    tryOnEnabled,
    productPageUrl,
    ...(tryOnImageUrl ? { tryOnImage: { url: tryOnImageUrl } } : {}),
    gallery,
  };
}

export class MagentoRestCatalogueSource implements CatalogueSource {
  public readonly name = 'magento';
  private readonly baseUrl: string;
  private readonly token: string;
  private readonly mediaBaseUrl: string;
  private readonly storeCode: string;
  private readonly attrTryOnEnabled: string;
  private readonly attrTryOnAudience: string;
  private readonly attrTryOnImage: string;

  constructor(config?: {
    baseUrl?: string;
    token?: string;
    mediaBaseUrl?: string;
    storeCode?: string;
    attrTryOnEnabled?: string;
    attrTryOnAudience?: string;
    attrTryOnImage?: string;
  }) {
    const env = getEnv();
    this.baseUrl = (config?.baseUrl ?? env.MAGENTO_BASE_URL).replace(/\/+$/, '');
    this.token = config?.token ?? env.MAGENTO_INTEGRATION_TOKEN;
    this.mediaBaseUrl = config?.mediaBaseUrl ?? env.MAGENTO_MEDIA_BASE_URL;
    this.storeCode = config?.storeCode ?? env.MAGENTO_STORE_CODE;
    this.attrTryOnEnabled = config?.attrTryOnEnabled ?? env.MAGENTO_ATTR_TRYON_ENABLED;
    this.attrTryOnAudience = config?.attrTryOnAudience ?? env.MAGENTO_ATTR_TRYON_AUDIENCE;
    this.attrTryOnImage = config?.attrTryOnImage ?? env.MAGENTO_ATTR_TRYON_IMAGE;
  }

  private assertConfigured(): void {
    if (!this.baseUrl || !this.token) {
      throw new Error('MAGENTO_BASE_URL and MAGENTO_INTEGRATION_TOKEN must be configured.');
    }
  }

  private async fetchJson<T>(path: string): Promise<T> {
    this.assertConfigured();
    const res = await fetch(`${this.baseUrl}${path}`, {
      headers: {
        Authorization: `Bearer ${this.token}`,
        Accept: 'application/json',
      },
    });
    if (!res.ok) {
      throw new Error(`Magento REST API returned HTTP ${res.status}`);
    }
    return (await res.json()) as T;
  }

  async listProducts(since?: string): Promise<CatalogueSyncItem[]> {
    const pageSize = 50;
    let currentPage = 1;
    const allItems: CatalogueSyncItem[] = [];

    while (true) {
      const params = new URLSearchParams({
        'searchCriteria[pageSize]': String(pageSize),
        'searchCriteria[currentPage]': String(currentPage),
      });
      if (since) {
        params.set('searchCriteria[filter_groups][0][filters][0][field]', 'updated_at');
        params.set('searchCriteria[filter_groups][0][filters][0][value]', since);
        params.set('searchCriteria[filter_groups][0][filters][0][condition_type]', 'gt');
      }

      const data = await this.fetchJson<MagentoSearchResponse>(
        `/rest/${encodeURIComponent(this.storeCode)}/V1/products?${params.toString()}`,
      );

      for (const rec of data.items ?? []) {
        allItems.push(
          mapMagentoProduct(rec, {
            mediaBaseUrl: this.mediaBaseUrl || `${this.baseUrl}/media/catalog/product`,
            baseUrl: this.baseUrl,
            attrTryOnEnabled: this.attrTryOnEnabled,
            attrTryOnAudience: this.attrTryOnAudience,
            attrTryOnImage: this.attrTryOnImage,
          }),
        );
      }

      if (!data.items || data.items.length < pageSize) {
        break;
      }
      currentPage += 1;
    }

    return allItems;
  }

  async getProduct(sku: string): Promise<CatalogueSyncItem | null> {
    try {
      const rec = await this.fetchJson<MagentoProductRecord>(
        `/rest/${encodeURIComponent(this.storeCode)}/V1/products/${encodeURIComponent(sku)}`,
      );
      return mapMagentoProduct(rec, {
        mediaBaseUrl: this.mediaBaseUrl || `${this.baseUrl}/media/catalog/product`,
        baseUrl: this.baseUrl,
        attrTryOnEnabled: this.attrTryOnEnabled,
        attrTryOnAudience: this.attrTryOnAudience,
        attrTryOnImage: this.attrTryOnImage,
      });
    } catch {
      return null;
    }
  }
}
