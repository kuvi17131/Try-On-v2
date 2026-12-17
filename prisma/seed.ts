import { PrismaClient } from '@prisma/client';
import { config as loadDotenv } from 'dotenv';
import { createHash, randomBytes } from 'node:crypto';
import { resolve } from 'node:path';

loadDotenv({ path: resolve(process.cwd(), '.env') });

const prisma = new PrismaClient();

async function main(): Promise<void> {
  const storeDomain = process.env.FRONTEND_URL || 'http://localhost:5173';
  const existing = await prisma.store.findFirst({
    where: { store_name: 'Default Store' },
  });

  if (existing) {
    console.log(`Store already exists (ID: ${existing.id}).`);
    return;
  }

  const publicKey = process.env.DEMO_STORE_KEY || `store_pub_${randomBytes(12).toString('hex')}`;
  const apiKeyHash = createHash('sha256').update(publicKey, 'utf8').digest('hex');

  const store = await prisma.store.create({
    data: {
      store_name: 'Default Store',
      website_domain: storeDomain,
      api_key_hash: apiKeyHash,
    },
  });

  console.log(`Created store "${store.store_name}" (ID: ${store.id}).`);
  console.log(`Public Store Key (save this, shown once): ${publicKey}`);
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
