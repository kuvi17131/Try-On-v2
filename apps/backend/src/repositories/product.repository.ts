import type { Prisma, Product } from '@prisma/client';
import { getPrisma } from '../config/prisma.js';

export class ProductRepository {
  async findActiveByStore(storeId: string, category?: string): Promise<Product[]> {
    return getPrisma().product.findMany({
      where: {
        store_id: storeId,
        is_active: true,
        ...(category ? { category } : {}),
      },
      orderBy: { created_at: 'asc' },
    });
  }

  async findActiveByIdAndStore(productId: string, storeId: string): Promise<Product | null> {
    return getPrisma().product.findFirst({
      where: {
        id: productId,
        store_id: storeId,
        is_active: true,
      },
    });
  }

  async findByIdAndStore(productId: string, storeId: string): Promise<Product | null> {
    return getPrisma().product.findFirst({
      where: {
        id: productId,
        store_id: storeId,
      },
    });
  }

  async findBySkuAndStore(storeId: string, sku: string): Promise<Product | null> {
    return getPrisma().product.findUnique({
      where: {
        store_id_sku: {
          store_id: storeId,
          sku,
        },
      },
    });
  }

  async listCategoriesByStore(storeId: string): Promise<string[]> {
    const rows = await getPrisma().product.findMany({
      where: {
        store_id: storeId,
        is_active: true,
      },
      select: { category: true },
      distinct: ['category'],
      orderBy: { category: 'asc' },
    });
    return rows.map((r) => r.category);
  }

  async listAllForAdmin(storeId?: string): Promise<Product[]> {
    return getPrisma().product.findMany({
      where: storeId ? { store_id: storeId } : undefined,
      orderBy: { created_at: 'desc' },
    });
  }

  async findById(productId: string): Promise<Product | null> {
    return getPrisma().product.findUnique({
      where: { id: productId },
    });
  }

  async create(data: Prisma.ProductUncheckedCreateInput): Promise<Product> {
    return getPrisma().product.create({ data });
  }

  async update(productId: string, data: Prisma.ProductUpdateInput): Promise<Product> {
    return getPrisma().product.update({
      where: { id: productId },
      data,
    });
  }
}
