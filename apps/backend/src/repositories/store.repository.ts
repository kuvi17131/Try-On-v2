import type { Store } from '@prisma/client';
import { getPrisma } from '../config/prisma.js';

export class StoreRepository {
  async findByApiKeyHash(apiKeyHash: string): Promise<Store | null> {
    return getPrisma().store.findUnique({
      where: { api_key_hash: apiKeyHash },
    });
  }

  async findById(id: string): Promise<Store | null> {
    return getPrisma().store.findUnique({
      where: { id },
    });
  }

  async listAll(): Promise<Store[]> {
    return getPrisma().store.findMany({
      orderBy: { created_at: 'asc' },
    });
  }

  async listAllowedDomains(): Promise<string[]> {
    const stores = await getPrisma().store.findMany({
      select: { website_domain: true },
    });
    return stores.map((s) => s.website_domain);
  }

  async rotateApiKeyHash(storeId: string, newApiKeyHash: string): Promise<Store> {
    return getPrisma().store.update({
      where: { id: storeId },
      data: { api_key_hash: newApiKeyHash },
    });
  }
}
