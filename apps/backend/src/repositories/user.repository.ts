import type { User } from '@prisma/client';
import { getPrisma } from '../config/prisma.js';

export class UserRepository {
  async findBySessionRef(sessionRef: string): Promise<User | null> {
    return getPrisma().user.findUnique({
      where: { session_ref: sessionRef },
    });
  }

  async findOrCreateBySessionRef(storeId: string, sessionRef: string): Promise<User> {
    const existing = await this.findBySessionRef(sessionRef);
    if (existing && existing.store_id === storeId) {
      return existing;
    }
    return getPrisma().user.create({
      data: {
        store_id: storeId,
        session_ref: sessionRef,
      },
    });
  }
}
