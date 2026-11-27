import path from 'node:path';
import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();
dotenv.config({ path: path.resolve(process.cwd(), '../.env') });

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().default(4000),
  APP_BASE_URL: z.string().default('http://localhost:5173'),
  CORS_ORIGINS: z.string().default('http://localhost:5173'),

  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  DIRECT_URL: z.string().optional(),
  TEST_DATABASE_URL: z.string().optional(),

  JWT_ACCESS_SECRET: z.string().min(16, 'JWT_ACCESS_SECRET must be at least 16 chars').default('dev-jwt-access-secret-minimum-16-chars!'),
  COOKIE_DOMAIN: z.string().default('localhost'),

  SUPABASE_URL: z.string().optional(),
  SUPABASE_SERVICE_ROLE_KEY: z.string().optional(),
  SUPABASE_PUBLIC_BUCKET: z.string().default('public-media'),
  SUPABASE_PRIVATE_BUCKET: z.string().default('private-media'),

  EMAIL_FROM: z.string().default('Treehouse <noreply@treehouse.local>'),
  EMAIL_TRANSPORT_URL: z.string().optional(),

  SEED_ADMIN_EMAIL: z.string().optional(),
  SEED_ADMIN_PASSWORD: z.string().optional(),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  const missing = parsed.error.issues.map((i) => i.path.join('.')).join(', ');
  console.error(`[config/env] Environment validation failed: missing or invalid [${missing}]`);
  if (process.env.NODE_ENV === 'production') {
    process.exit(1);
  }
}

export const env = parsed.success
  ? parsed.data
  : {
      NODE_ENV: (process.env.NODE_ENV as any) || 'development',
      PORT: Number(process.env.PORT) || 4000,
      APP_BASE_URL: process.env.APP_BASE_URL || 'http://localhost:5173',
      CORS_ORIGINS: process.env.CORS_ORIGINS || 'http://localhost:5173',
      DATABASE_URL: process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/treehouse?schema=public',
      DIRECT_URL: process.env.DIRECT_URL,
      TEST_DATABASE_URL: process.env.TEST_DATABASE_URL,
      JWT_ACCESS_SECRET: process.env.JWT_ACCESS_SECRET || 'dev-jwt-access-secret-minimum-16-chars!',
      COOKIE_DOMAIN: process.env.COOKIE_DOMAIN || 'localhost',
      SUPABASE_URL: process.env.SUPABASE_URL,
      SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
      SUPABASE_PUBLIC_BUCKET: process.env.SUPABASE_PUBLIC_BUCKET || 'public-media',
      SUPABASE_PRIVATE_BUCKET: process.env.SUPABASE_PRIVATE_BUCKET || 'private-media',
      EMAIL_FROM: process.env.EMAIL_FROM || 'Treehouse <noreply@treehouse.local>',
      EMAIL_TRANSPORT_URL: process.env.EMAIL_TRANSPORT_URL,
      SEED_ADMIN_EMAIL: process.env.SEED_ADMIN_EMAIL,
      SEED_ADMIN_PASSWORD: process.env.SEED_ADMIN_PASSWORD,
    };
