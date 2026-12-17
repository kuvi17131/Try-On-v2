import type { Store } from '@prisma/client';
import { getEnv } from '../config/env.js';
import { getPrisma } from '../config/prisma.js';

export function parseAllowedOrigins(store: Pick<Store, 'website_domain' | 'allowed_origins'>): string[] {
  const list: string[] = [];
  if (store.website_domain) {
    list.push(store.website_domain);
  }
  const raw = store.allowed_origins as unknown;
  if (Array.isArray(raw)) {
    for (const item of raw) {
      if (typeof item === 'string' && item.trim()) list.push(item.trim());
    }
  } else if (typeof raw === 'string' && raw.trim()) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          if (typeof item === 'string' && item.trim()) list.push(item.trim());
        }
      }
    } catch {
      for (const item of raw.split(',')) {
        if (item.trim()) list.push(item.trim());
      }
    }
  }
  return Array.from(new Set(list));
}

export class StoreRepository {
  async findByApiKeyHash(apiKeyHash: string): Promise<Store | null> {
    return getPrisma().store.findUnique({
      where: { api_key_hash: apiKeyHash },
    });
  }

  async findByIntegrationSecretHash(secretHash: string): Promise<Store | null> {
    return getPrisma().store.findUnique({
      where: { integration_secret_hash: secretHash },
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
      select: { website_domain: true, allowed_origins: true },
    });
    const all = new Set<string>();
    for (const s of stores) {
      for (const origin of parseAllowedOrigins(s)) {
        all.add(origin);
      }
    }
    return Array.from(all);
  }

  async rotateApiKeyHash(storeId: string, newApiKeyHash: string): Promise<Store> {
    return getPrisma().store.update({
      where: { id: storeId },
      data: { api_key_hash: newApiKeyHash },
    });
  }

  async rotateIntegrationSecretHash(storeId: string, newSecretHash: string): Promise<Store> {
    return getPrisma().store.update({
      where: { id: storeId },
      data: { integration_secret_hash: newSecretHash },
    });
  }

  async updateAllowedOrigins(storeId: string, origins: string[]): Promise<Store> {
    const isSqlite = getEnv().DATABASE_URL.startsWith('file:');
    return getPrisma().store.update({
      where: { id: storeId },
      data: {
        allowed_origins: (isSqlite ? JSON.stringify(origins) : origins) as never,
      },
    });
  }
}
