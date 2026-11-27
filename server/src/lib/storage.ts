import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { env } from '../config/env.js';
import { logger } from './logger.js';
import fs from 'node:fs/promises';
import path from 'node:path';

export interface StorageDriver {
  upload(bucket: string, objectPath: string, buffer: Buffer, contentType: string): Promise<string>;
  getPublicUrl(bucket: string, objectPath: string): string;
  createSignedUrl(bucket: string, objectPath: string, expiresInSeconds: number): Promise<string>;
  copy(fromBucket: string, fromPath: string, toBucket: string, toPath: string): Promise<void>;
  move(fromBucket: string, fromPath: string, toBucket: string, toPath: string): Promise<void>;
  remove(bucket: string, objectPath: string): Promise<void>;
  delete(bucket: string, objectPath: string): Promise<void>;
}

class SupabaseStorageDriver implements StorageDriver {
  private client: SupabaseClient;

  constructor(url: string, key: string) {
    this.client = createClient(url, key);
  }

  async upload(bucket: string, objectPath: string, buffer: Buffer, contentType: string): Promise<string> {
    const { error } = await this.client.storage.from(bucket).upload(objectPath, buffer, {
      contentType,
      upsert: true,
    });
    if (error) {
      throw error;
    }
    return objectPath;
  }

  getPublicUrl(bucket: string, objectPath: string): string {
    const { data } = this.client.storage.from(bucket).getPublicUrl(objectPath);
    return data.publicUrl;
  }

  async createSignedUrl(bucket: string, objectPath: string, expiresInSeconds: number): Promise<string> {
    const { data, error } = await this.client.storage.from(bucket).createSignedUrl(objectPath, expiresInSeconds);
    if (error || !data) {
      throw error || new Error('Failed to create signed URL');
    }
    return data.signedUrl;
  }

  async copy(fromBucket: string, fromPath: string, toBucket: string, toPath: string): Promise<void> {
    const { data: fileData, error } = await this.client.storage.from(fromBucket).download(fromPath);
    if (error || !fileData) {
      throw error || new Error(`Could not find ${fromPath} in ${fromBucket}`);
    }

    await this.upload(
      toBucket,
      toPath,
      Buffer.from(await fileData.arrayBuffer()),
      fileData.type || 'image/webp'
    );
  }

  async move(fromBucket: string, fromPath: string, toBucket: string, toPath: string): Promise<void> {
    await this.copy(fromBucket, fromPath, toBucket, toPath);
    await this.delete(fromBucket, fromPath);
  }

  async remove(bucket: string, objectPath: string): Promise<void> {
    const { error } = await this.client.storage.from(bucket).remove([objectPath]);
    if (error) {
      logger.error({ error, bucket, objectPath }, '[storage] Failed to remove file');
      throw error;
    }
  }

  async delete(bucket: string, objectPath: string): Promise<void> {
    const { error } = await this.client.storage.from(bucket).remove([objectPath]);
    if (error) {
      logger.warn({ error, bucket, objectPath }, '[storage] Failed to delete file');
    }
  }
}

class LocalStorageDriver implements StorageDriver {
  private baseDir: string;

  constructor() {
    this.baseDir = path.resolve(process.cwd(), 'uploads');
  }

  private async ensureDir(targetPath: string) {
    await fs.mkdir(path.dirname(targetPath), { recursive: true });
  }

  async upload(bucket: string, objectPath: string, buffer: Buffer, _contentType: string): Promise<string> {
    const fullPath = path.join(this.baseDir, bucket, objectPath);
    await this.ensureDir(fullPath);
    await fs.writeFile(fullPath, buffer);
    return objectPath;
  }

  getPublicUrl(bucket: string, objectPath: string): string {
    // In local dev, served via express static or fallback route
    return `/uploads/${bucket}/${objectPath}`;
  }

  async createSignedUrl(bucket: string, objectPath: string, _expiresInSeconds: number): Promise<string> {
    // Return tokenized local URL for dev
    return `/uploads/${bucket}/${objectPath}?token=dev-signature`;
  }

  async copy(fromBucket: string, fromPath: string, toBucket: string, toPath: string): Promise<void> {
    const source = path.join(this.baseDir, fromBucket, fromPath);
    const dest = path.join(this.baseDir, toBucket, toPath);
    await this.ensureDir(dest);
    await fs.copyFile(source, dest);
  }

  async move(fromBucket: string, fromPath: string, toBucket: string, toPath: string): Promise<void> {
    const source = path.join(this.baseDir, fromBucket, fromPath);
    const dest = path.join(this.baseDir, toBucket, toPath);
    await this.ensureDir(dest);
    try {
      await fs.rename(source, dest);
    } catch {
      const data = await fs.readFile(source);
      await fs.writeFile(dest, data);
      await fs.unlink(source);
    }
  }

  async remove(bucket: string, objectPath: string): Promise<void> {
    const fullPath = path.join(this.baseDir, bucket, objectPath);
    try {
      await fs.unlink(fullPath);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
        logger.error({ err: error, fullPath }, '[storage:local] Could not remove file');
        throw error;
      }
    }
  }

  async delete(bucket: string, objectPath: string): Promise<void> {
    const fullPath = path.join(this.baseDir, bucket, objectPath);
    try {
      await fs.unlink(fullPath);
    } catch (e: any) {
      if (e.code !== 'ENOENT') {
        logger.warn({ err: e, fullPath }, '[storage:local] Could not delete file');
      }
    }
  }
}

export const storage: StorageDriver =
  env.SUPABASE_URL && env.SUPABASE_SERVICE_ROLE_KEY && !env.SUPABASE_URL.includes('placeholder')
    ? new SupabaseStorageDriver(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY)
    : new LocalStorageDriver();
