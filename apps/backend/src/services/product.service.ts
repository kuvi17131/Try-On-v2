import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import type { Product } from '@prisma/client';
import {
  PRODUCT_AUDIENCE_LABELS,
  getCompatibleSections,
  type ProductAudience,
  type ProductDTO,
  type ProductListResponse,
  type ProductType,
  type SizeRecommendationRequest,
  type SizeRecommendationResponse,
  type WidgetConfigResponse,
} from '@tryon/shared-types';
import { ProductRepository } from '../repositories/product.repository.js';
import { SizeChartRepository, toSizeChartDTO } from '../repositories/sizeChart.repository.js';
import { AppError, badRequest, forbidden, notFound } from '../utils/errors.js';
import { validateGarmentBuffer } from '../utils/imageValidation.js';
import { calculateSizeRecommendation } from './sizeRecommendation.service.js';
import { getStorageService, type StorageProvider } from './storage.service.js';

const MAX_REMOTE_GARMENT_BYTES = 10 * 1024 * 1024;
const REMOTE_FETCH_TIMEOUT_MS = 15_000;

function isPrivateIp(ip: string): boolean {
  if (ip === '::1' || ip === '0:0:0:0:0:0:0:1') return true;
  const lower = ip.toLowerCase();
  if (lower.startsWith('fe80:') || lower.startsWith('fc') || lower.startsWith('fd')) {
    return true;
  }
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n))) return false;
  const [a, b] = parts as [number, number, number, number];
  if (a === 10 || a === 127 || a === 0) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  return false;
}

async function assertSafeRemoteUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw badRequest('INVALID_GARMENT_URL', 'Garment image URL is invalid.');
  }

  if (parsed.protocol !== 'https:') {
    throw badRequest('UNSAFE_GARMENT_URL', 'Garment image URL must use HTTPS.');
  }

  if (isIP(parsed.hostname)) {
    if (isPrivateIp(parsed.hostname)) {
      throw forbidden('UNSAFE_GARMENT_URL', 'Private IP addresses are not permitted.');
    }
    return parsed;
  }

  const resolved = await lookup(parsed.hostname, { all: true });
  if (resolved.length === 0 || resolved.some((entry) => isPrivateIp(entry.address))) {
    throw forbidden('UNSAFE_GARMENT_URL', 'Garment host resolved to a restricted address.');
  }

  return parsed;
}

export class ProductService {
  constructor(
    private readonly productRepo: ProductRepository = new ProductRepository(),
    private readonly storageProvider: StorageProvider = getStorageService(),
    private readonly sizeChartRepo: SizeChartRepository = new SizeChartRepository(),
  ) {}

  private async toProductDTO(product: Product): Promise<ProductDTO> {
    let imageUrl = '';
    if (product.official_image_key) {
      imageUrl = await this.storageProvider.createSignedUrl(product.official_image_key, 900);
    } else if (product.official_image_url) {
      imageUrl = product.official_image_url;
    }

    const audience = (product.audience as ProductAudience | null) ?? null;
    const productType = (product.product_type as ProductType | null) ?? 'GARMENT';

    return {
      id: product.id,
      storeId: product.store_id,
      sku: product.sku,
      productName: product.product_name,
      description: product.description,
      price: Number(product.price),
      currency: product.currency ?? 'USD',
      category: product.category,
      imageUrl,
      isActive: product.is_active,
      tryOnEnabled: product.try_on_enabled,
      tryOnLocalOverride: product.try_on_local_override ?? false,
      source: product.source ?? 'manual',
      productPageUrl: product.product_page_url ?? null,
      sizes: Array.isArray(product.sizes)
        ? product.sizes
        : String(product.sizes)
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
      sizeChartId: product.size_chart_id ?? null,
      hasSizeChart: Boolean(product.size_chart_id),
      audience,
      productType,
      tryOnAvailableFor: getCompatibleSections(audience),
      syncedAt: product.synced_at ? product.synced_at.toISOString() : null,
      createdAt: product.created_at.toISOString(),
      updatedAt: product.updated_at.toISOString(),
    };
  }

  async listActiveProducts(storeId: string, category?: string): Promise<ProductListResponse> {
    const [products, categories] = await Promise.all([
      this.productRepo.findActiveByStore(storeId, category),
      this.productRepo.listCategoriesByStore(storeId),
    ]);

    const dtos = await Promise.all(products.map((p) => this.toProductDTO(p)));
    return { products: dtos, categories };
  }

  async getActiveProduct(storeId: string, productId: string): Promise<ProductDTO> {
    const product = await this.productRepo.findActiveByIdAndStore(productId, storeId);
    if (!product) {
      throw notFound('PRODUCT_NOT_FOUND', 'Product not found.');
    }
    return this.toProductDTO(product);
  }

  async getActiveProductBySku(storeId: string, sku: string): Promise<ProductDTO> {
    const product = await this.productRepo.findBySkuAndStore(storeId, sku);
    if (!product || !product.is_active) {
      throw notFound('PRODUCT_NOT_FOUND', 'Product not found.');
    }
    return this.toProductDTO(product);
  }

  /**
   * Resolves widget eligibility for a product by SKU (or UUID fallback).
   * Returns eligible: false with a clear reason if inactive, disabled, or missing audience.
   */
  async getWidgetConfig(storeId: string, skuOrId: string): Promise<WidgetConfigResponse> {
    let product = await this.productRepo.findBySkuAndStore(storeId, skuOrId);
    if (!product && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(skuOrId)) {
      product = await this.productRepo.findByIdAndStore(skuOrId, storeId);
    }

    if (!product) {
      return { eligible: false, reason: 'PRODUCT_NOT_FOUND', sku: skuOrId, allowedSections: [] };
    }
    if (!product.is_active) {
      return { eligible: false, reason: 'PRODUCT_INACTIVE', sku: product.sku, allowedSections: [] };
    }
    if (!product.try_on_enabled) {
      return { eligible: false, reason: 'TRYON_DISABLED', sku: product.sku, allowedSections: [] };
    }
    const audience = (product.audience as ProductAudience | null) ?? null;
    if (!audience) {
      return {
        eligible: false,
        reason: 'PRODUCT_AUDIENCE_NOT_SET',
        sku: product.sku,
        allowedSections: [],
      };
    }
    if (!product.official_image_key && !product.official_image_url) {
      return { eligible: false, reason: 'GARMENT_MISSING', sku: product.sku, allowedSections: [] };
    }

    return {
      eligible: true,
      productId: product.id,
      sku: product.sku,
      productName: product.product_name,
      allowedSections: getCompatibleSections(audience),
      label: PRODUCT_AUDIENCE_LABELS[audience],
    };
  }

  async recommendSize(
    storeId: string,
    productId: string,
    input: SizeRecommendationRequest,
  ): Promise<SizeRecommendationResponse> {
    const product = await this.productRepo.findActiveByIdAndStore(productId, storeId);
    if (!product) {
      throw notFound('PRODUCT_NOT_FOUND', 'Product not found.');
    }
    if (!product.size_chart_id) {
      return {
        available: false,
        reason: 'No size chart is configured for this product.',
      };
    }

    const chart = await this.sizeChartRepo.findByIdAndStore(product.size_chart_id, storeId);
    if (!chart) {
      return {
        available: false,
        reason: 'No size chart is configured for this product.',
      };
    }

    return calculateSizeRecommendation(toSizeChartDTO(chart), input);
  }

  async getVerifiedGarment(
    storeId: string,
    productId: string,
  ): Promise<{ product: Product; garmentImage: Buffer }> {
    const product = await this.productRepo.findByIdAndStore(productId, storeId);
    if (!product || !product.is_active) {
      throw notFound('PRODUCT_NOT_FOUND', 'Product not found or inactive.');
    }
    if (!product.try_on_enabled) {
      throw forbidden('TRYON_DISABLED', 'Virtual try-on is not enabled for this product.');
    }

    let rawBuffer: Buffer;
    if (product.official_image_key) {
      rawBuffer = await this.storageProvider.downloadPrivateObject(product.official_image_key);
    } else if (product.official_image_url) {
      const safeUrl = await assertSafeRemoteUrl(product.official_image_url);
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), REMOTE_FETCH_TIMEOUT_MS);
      try {
        const res = await fetch(safeUrl, { signal: controller.signal });
        if (!res.ok) {
          throw new AppError(502, 'GARMENT_FETCH_FAILED', 'Failed to fetch official garment image.');
        }
        const contentLength = Number(res.headers.get('content-length') ?? '0');
        if (contentLength > MAX_REMOTE_GARMENT_BYTES) {
          throw new AppError(502, 'GARMENT_TOO_LARGE', 'Official garment image exceeds size limit.');
        }
        const arrayBuffer = await res.arrayBuffer();
        if (arrayBuffer.byteLength > MAX_REMOTE_GARMENT_BYTES) {
          throw new AppError(502, 'GARMENT_TOO_LARGE', 'Official garment image exceeds size limit.');
        }
        rawBuffer = Buffer.from(arrayBuffer);
      } finally {
        clearTimeout(timeout);
      }
    } else {
      throw new AppError(422, 'GARMENT_MISSING', 'Product has no official garment image.');
    }

    const garmentImage = await validateGarmentBuffer(rawBuffer);
    return { product, garmentImage };
  }
}
