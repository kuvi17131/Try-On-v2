import type { IntegrationProductInput } from '../modules/integration/integration.validator.js';

export type CatalogueSyncItem = IntegrationProductInput & { sku: string };

export interface CatalogueSource {
  readonly name: string;
  listProducts(since?: string): Promise<CatalogueSyncItem[]>;
  getProduct(sku: string): Promise<CatalogueSyncItem | null>;
}
