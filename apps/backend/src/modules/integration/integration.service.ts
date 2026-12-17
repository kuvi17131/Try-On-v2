import type { GarmentQualityCheckItem } from '@tryon/shared-types';
import { getEnv } from '../../config/env.js';
import { getPrisma } from '../../config/prisma.js';
import { ProductRepository } from '../../repositories/product.repository.js';
import { getStorageService, type StorageProvider } from '../../services/storage.service.js';
import { notFound } from '../../utils/errors.js';
import { importIntegrationGarmentImage } from '../../utils/remoteImageImport.js';
import type { IntegrationProductInput } from './integration.validator.js';

export interface SyncUpsertResult {
  sku: string;
  productId: string;
  action: 'created' | 'updated';
  eligible: boolean;
  ineligibleReason?: string;
  imageSkipped: boolean;
  qualityWarnings: GarmentQualityCheckItem[];
}

export class IntegrationSyncService {
  constructor(
    private readonly productRepo: ProductRepository = new ProductRepository(),
    private readonly storageProvider: StorageProvider = getStorageService(),
  ) {}

  /**
   * Upserts a single product from an external platform (Magento or push sync API) by SKU.
   * Respects local admin try-on override and imports garment images server-side with SSRF checks.
   */
  async upsertProduct(
    storeId: string,
    sku: string,
    input: IntegrationProductInput,
    source: 'integration' | 'magento' = 'integration',
  ): Promise<SyncUpsertResult> {
    const existing = await this.productRepo.findBySkuAndStore(storeId, sku);

    let storageKey = existing?.official_image_key ?? null;
    let imageSourceUrl = existing?.image_source_url ?? null;
    let imageEtag = existing?.image_etag ?? null;
    let imageSha256 = existing?.image_sha256 ?? null;
    let imageSkipped = false;
    let qualityWarnings: GarmentQualityCheckItem[] = [];

    if (input.tryOnImage?.url) {
      const imported = await importIntegrationGarmentImage({
        url: input.tryOnImage.url,
        existingUrl: existing?.image_source_url,
        existingEtag: existing?.image_etag,
        existingSha256: existing?.image_sha256,
      });

      imageSourceUrl = input.tryOnImage.url;
      imageEtag = imported.etag;
      imageSha256 = imported.sha256;
      imageSkipped = imported.skipped;
      qualityWarnings = imported.warnings;

      if (!imported.skipped && imported.buffer) {
        const safeSku = sku.replace(/[^a-zA-Z0-9_-]/g, '_');
        storageKey = `garments/${storeId}/${safeSku}-${Date.now()}.jpg`;
        await this.storageProvider.uploadPrivateObject(storageKey, imported.buffer, 'image/jpeg');
      }
    }

    const isSqlite = getEnv().DATABASE_URL.startsWith('file:');
    const galleryUrls = input.gallery.map((g) => g.url);
    const effectiveTryOnEnabled = existing?.try_on_local_override
      ? false
      : input.tryOnEnabled;

    const now = new Date();

    if (existing) {
      const updated = await this.productRepo.update(existing.id, {
        product_name: input.name,
        description: input.description ?? null,
        price: input.price,
        currency: input.currency,
        category: input.category,
        sizes: (isSqlite ? input.sizes.join(',') : input.sizes) as never,
        is_active: input.active,
        try_on_enabled: effectiveTryOnEnabled,
        audience: input.audience ?? null,
        product_type: input.productType,
        product_page_url: input.productPageUrl ?? null,
        gallery_urls: (isSqlite ? JSON.stringify(galleryUrls) : galleryUrls) as never,
        official_image_key: storageKey,
        image_source_url: imageSourceUrl,
        image_etag: imageEtag,
        image_sha256: imageSha256,
        source,
        synced_at: now,
      });

      const eligibility = this.computeEligibility(updated);
      return {
        sku: updated.sku,
        productId: updated.id,
        action: 'updated',
        ...eligibility,
        imageSkipped,
        qualityWarnings,
      };
    }

    const created = await this.productRepo.create({
      store_id: storeId,
      sku,
      product_name: input.name,
      description: input.description ?? null,
      price: input.price,
      currency: input.currency,
      category: input.category,
      sizes: (isSqlite ? input.sizes.join(',') : input.sizes) as never,
      is_active: input.active,
      try_on_enabled: effectiveTryOnEnabled,
      try_on_local_override: false,
      audience: input.audience ?? null,
      product_type: input.productType,
      product_page_url: input.productPageUrl ?? null,
      gallery_urls: (isSqlite ? JSON.stringify(galleryUrls) : galleryUrls) as never,
      official_image_key: storageKey,
      image_source_url: imageSourceUrl,
      image_etag: imageEtag,
      image_sha256: imageSha256,
      source,
      synced_at: now,
    });

    const eligibility = this.computeEligibility(created);
    return {
      sku: created.sku,
      productId: created.id,
      action: 'created',
      ...eligibility,
      imageSkipped,
      qualityWarnings,
    };
  }

  async batchUpsertProducts(
    storeId: string,
    items: Array<IntegrationProductInput & { sku: string }>,
    source: 'integration' | 'magento' = 'integration',
  ): Promise<{
    total: number;
    succeeded: number;
    failed: number;
    results: Array<
      | ({ ok: true } & SyncUpsertResult)
      | { ok: false; sku: string; errorCode: string; message: string }
    >;
  }> {
    const results: Array<
      | ({ ok: true } & SyncUpsertResult)
      | { ok: false; sku: string; errorCode: string; message: string }
    > = [];
    let succeeded = 0;
    let failed = 0;

    for (const item of items) {
      try {
        const res = await this.upsertProduct(storeId, item.sku, item, source);
        results.push({ ok: true, ...res });
        succeeded += 1;
      } catch (err) {
        const errorCode =
          err && typeof err === 'object' && 'code' in err ? String(err.code) : 'SYNC_ITEM_FAILED';
        const message = err instanceof Error ? err.message : 'Failed to sync product.';
        results.push({ ok: false, sku: item.sku, errorCode, message });
        failed += 1;
      }
    }

    return { total: items.length, succeeded, failed, results };
  }

  async setProductActive(
    storeId: string,
    sku: string,
    active: boolean,
  ): Promise<{ sku: string; productId: string; active: boolean }> {
    const existing = await this.productRepo.findBySkuAndStore(storeId, sku);
    if (!existing) {
      throw notFound('PRODUCT_NOT_FOUND', `Product with SKU "${sku}" not found.`);
    }
    const updated = await getPrisma().product.update({
      where: { id: existing.id },
      data: { is_active: active, synced_at: new Date() },
    });
    return { sku: updated.sku, productId: updated.id, active: updated.is_active };
  }

  private computeEligibility(product: {
    is_active: boolean;
    try_on_enabled: boolean;
    audience: string | null;
    official_image_key: string | null;
    official_image_url: string | null;
  }): { eligible: boolean; ineligibleReason?: string } {
    if (!product.is_active) return { eligible: false, ineligibleReason: 'PRODUCT_INACTIVE' };
    if (!product.try_on_enabled) return { eligible: false, ineligibleReason: 'TRYON_DISABLED' };
    if (!product.audience) return { eligible: false, ineligibleReason: 'PRODUCT_AUDIENCE_NOT_SET' };
    if (!product.official_image_key && !product.official_image_url) {
      return { eligible: false, ineligibleReason: 'GARMENT_MISSING' };
    }
    return { eligible: true };
  }
}
