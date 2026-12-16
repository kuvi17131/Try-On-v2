import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { createHmac } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, normalize, resolve } from 'node:path';
import { getEnv } from '../config/env.js';
import { constantTimeEqual } from '../utils/crypto.js';
import { AppError } from '../utils/errors.js';
import { logger } from '../utils/logger.js';

export interface StorageProvider {
  uploadPrivateObject(path: string, data: Buffer, contentType: string): Promise<void>;
  downloadPrivateObject(path: string): Promise<Buffer>;
  deletePrivateObject(path: string): Promise<void>;
  createSignedUrl(path: string, expiresInSeconds?: number): Promise<string>;
}

export class SupabaseStorageService implements StorageProvider {
  private client: SupabaseClient | null = null;

  private getClient(): SupabaseClient {
    if (!this.client) {
      const env = getEnv();
      this.client = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
        auth: {
          autoRefreshToken: false,
          persistSession: false,
        },
      });
    }
    return this.client;
  }

  private getBucket(): string {
    return getEnv().SUPABASE_STORAGE_BUCKET;
  }

  async uploadPrivateObject(path: string, data: Buffer, contentType: string): Promise<void> {
    const { error } = await this.getClient()
      .storage.from(this.getBucket())
      .upload(path, data, {
        contentType,
        upsert: true,
      });

    if (error) {
      logger.error('Storage upload failed', { path, errorMessage: error.message });
      throw new AppError(502, 'STORAGE_ERROR', 'Failed to store image securely.');
    }
  }

  async downloadPrivateObject(path: string): Promise<Buffer> {
    const { data, error } = await this.getClient()
      .storage.from(this.getBucket())
      .download(path);

    if (error || !data) {
      logger.error('Storage download failed', {
        path,
        errorMessage: error?.message ?? 'Empty data',
      });
      throw new AppError(502, 'STORAGE_ERROR', 'Failed to retrieve image from storage.');
    }

    const arrayBuffer = await data.arrayBuffer();
    return Buffer.from(arrayBuffer);
  }

  async deletePrivateObject(path: string): Promise<void> {
    const { error } = await this.getClient()
      .storage.from(this.getBucket())
      .remove([path]);

    if (error) {
      logger.error('Storage delete failed', { path, errorMessage: error.message });
      throw new AppError(502, 'STORAGE_ERROR', 'Failed to delete stored image.');
    }
  }

  async createSignedUrl(path: string, expiresInSeconds = 300): Promise<string> {
    const { data, error } = await this.getClient()
      .storage.from(this.getBucket())
      .createSignedUrl(path, expiresInSeconds);

    if (error || !data?.signedUrl) {
      logger.error('Storage signed URL creation failed', {
        path,
        errorMessage: error?.message ?? 'Missing signedUrl',
      });
      throw new AppError(502, 'STORAGE_ERROR', 'Failed to generate temporary image URL.');
    }

    return data.signedUrl;
  }
}

export class LocalStorageService implements StorageProvider {
  private readonly rootDir: string;

  constructor(rootDir?: string) {
    this.rootDir =
      rootDir ?? resolve(process.cwd(), 'local-storage');
    mkdirSync(this.rootDir, { recursive: true });
  }

  private resolveSafePath(objectPath: string): string {
    const cleaned = normalize(objectPath).replace(/^(\.\.(\/|\\|$))+/, '');
    const fullPath = resolve(this.rootDir, cleaned);
    if (!fullPath.startsWith(this.rootDir)) {
      throw new AppError(400, 'INVALID_STORAGE_PATH', 'Invalid storage path.');
    }
    return fullPath;
  }

  async uploadPrivateObject(path: string, data: Buffer, _contentType: string): Promise<void> {
    const target = this.resolveSafePath(path);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, data);
  }

  async downloadPrivateObject(path: string): Promise<Buffer> {
    const target = this.resolveSafePath(path);
    if (!existsSync(target)) {
      throw new AppError(404, 'STORAGE_OBJECT_NOT_FOUND', 'Stored image not found.');
    }
    return readFileSync(target);
  }

  async deletePrivateObject(path: string): Promise<void> {
    const target = this.resolveSafePath(path);
    if (existsSync(target)) {
      unlinkSync(target);
    }
  }

  async createSignedUrl(path: string, expiresInSeconds = 300): Promise<string> {
    const env = getEnv();
    const exp = Math.floor(Date.now() / 1000) + expiresInSeconds;
    const sig = LocalStorageService.sign(path, exp, env.SESSION_SECRET);
    const base = env.API_BASE_URL.replace(/\/+$/, '');
    return `${base}/api/v1/storage/signed?path=${encodeURIComponent(path)}&exp=${exp}&sig=${sig}`;
  }

  static sign(path: string, exp: number, secret: string): string {
    return createHmac('sha256', secret).update(`${path}:${exp}`).digest('hex');
  }

  static verifySignature(path: string, exp: number, sig: string, secret: string): boolean {
    if (!Number.isFinite(exp) || exp < Math.floor(Date.now() / 1000)) {
      return false;
    }
    const expected = LocalStorageService.sign(path, exp, secret);
    return constantTimeEqual(sig, expected);
  }
}

let customStorageOverride: StorageProvider | null = null;
let supabaseStorage: SupabaseStorageService | null = null;
let localStorageSvc: LocalStorageService | null = null;

export function getStorageService(): StorageProvider {
  if (customStorageOverride) {
    return customStorageOverride;
  }
  const env = getEnv();
  if (env.STORAGE_DRIVER === 'local') {
    if (!localStorageSvc) {
      localStorageSvc = new LocalStorageService();
    }
    return localStorageSvc;
  }
  if (!supabaseStorage) {
    supabaseStorage = new SupabaseStorageService();
  }
  return supabaseStorage;
}

export function setStorageServiceForTesting(mock: StorageProvider): void {
  customStorageOverride = mock;
}
