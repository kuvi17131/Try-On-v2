import { PrismaClient } from '@prisma/client';
import { createClient } from '@supabase/supabase-js';
import { config as loadDotenv } from 'dotenv';
import { createHash, randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import sharp from 'sharp';

loadDotenv({ path: resolve(process.cwd(), '.env') });

const prisma = new PrismaClient();

interface SeedProductDef {
  externalId: string;
  name: string;
  description: string;
  price: string;
  category: string;
  sizes: string[];
  audience: 'MEN' | 'WOMEN' | 'UNISEX_ADULT' | 'BOYS' | 'GIRLS' | 'UNISEX_KIDS';
  productType: 'GARMENT' | 'ACCESSORY';
  isActive: boolean;
  tryOnEnabled: boolean;
  filename: string;
  accentHex: string;
}

const SEED_PRODUCTS: SeedProductDef[] = [
  {
    externalId: 'SKU-OXFORD-001',
    name: 'Classic Cotton Oxford Shirt',
    description: 'Crisp tailored long-sleeve Oxford shirt in breathable 100% organic cotton.',
    price: '78.00',
    category: 'Tops',
    sizes: ['S', 'M', 'L', 'XL'],
    audience: 'MEN',
    productType: 'GARMENT',
    isActive: true,
    tryOnEnabled: true,
    filename: 'oxford-shirt.jpg',
    accentHex: '#3B6E8C',
  },
  {
    externalId: 'SKU-LINEN-002',
    name: 'Relaxed Linen Resort Tee',
    description: 'Lightweight slub-linen crewneck tee with a clean drape for warm weather.',
    price: '48.00',
    category: 'Tops',
    sizes: ['XS', 'S', 'M', 'L'],
    audience: 'UNISEX_ADULT',
    productType: 'GARMENT',
    isActive: true,
    tryOnEnabled: true,
    filename: 'linen-tee.jpg',
    accentHex: '#8C6D46',
  },
  {
    externalId: 'SKU-TRENCH-003',
    name: 'Structured Wool Trench Coat',
    description: 'Double-breasted mid-length trench coat with storm welt pockets and horn buttons.',
    price: '245.00',
    category: 'Outerwear',
    sizes: ['S', 'M', 'L'],
    audience: 'UNISEX_ADULT',
    productType: 'GARMENT',
    isActive: true,
    tryOnEnabled: true,
    filename: 'wool-trench.jpg',
    accentHex: '#5B4E42',
  },
  {
    externalId: 'SKU-DENIM-004',
    name: 'Selvedge Chore Jacket',
    description: 'Unlined 12oz Japanese selvedge denim chore jacket with utility patch pockets.',
    price: '165.00',
    category: 'Outerwear',
    sizes: ['S', 'M', 'L', 'XL'],
    audience: 'MEN',
    productType: 'GARMENT',
    isActive: true,
    tryOnEnabled: true,
    filename: 'chore-jacket.jpg',
    accentHex: '#2C4259',
  },
  {
    externalId: 'SKU-MIDI-005',
    name: 'Pleated Poplin Midi Dress',
    description: 'A-line cotton poplin midi dress with subtle waist pleats and side seam pockets.',
    price: '135.00',
    category: 'Dresses',
    sizes: ['XS', 'S', 'M', 'L'],
    audience: 'WOMEN',
    productType: 'GARMENT',
    isActive: true,
    tryOnEnabled: true,
    filename: 'poplin-dress.jpg',
    accentHex: '#7A3E48',
  },
  {
    externalId: 'SKU-SCARF-006',
    name: 'Cashmere Ribbed Scarf (Try-On Disabled)',
    description: 'Soft ribbed cashmere accessory. Virtual try-on is disabled for accessories.',
    price: '95.00',
    category: 'Outerwear',
    sizes: ['ONE SIZE'],
    audience: 'UNISEX_ADULT',
    productType: 'ACCESSORY',
    isActive: true,
    tryOnEnabled: false,
    filename: 'cashmere-scarf.jpg',
    accentHex: '#6E6A64',
  },
  {
    externalId: 'SKU-ARCHIVED-007',
    name: 'Archived Velvet Blazer (Inactive)',
    description: 'Discontinued seasonal item kept inactive in the catalogue.',
    price: '210.00',
    category: 'Outerwear',
    sizes: ['M', 'L'],
    audience: 'MEN',
    productType: 'GARMENT',
    isActive: false,
    tryOnEnabled: false,
    filename: 'archived-blazer.jpg',
    accentHex: '#333333',
  },
];

async function generatePlaceholderGarment(
  outputPath: string,
  title: string,
  category: string,
  accentHex: string,
): Promise<Buffer> {
  const safeTitle = title.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const svg = `
  <svg width="800" height="1000" xmlns="http://www.w3.org/2000/svg">
    <rect width="800" height="1000" fill="#F5F4F0" />
    <rect x="40" y="40" width="720" height="920" rx="24" fill="#FFFFFF" stroke="#E5E3DC" stroke-width="3" />
    <path d="M270 220 L340 190 Q400 220 460 190 L530 220 L610 320 L550 380 L510 330 L510 710 L290 710 L290 330 L250 380 L190 320 Z" fill="${accentHex}" opacity="0.88" />
    <rect x="120" y="760" width="560" height="110" rx="12" fill="#F5F4F0" />
    <text x="400" y="802" font-family="Arial, sans-serif" font-size="22" font-weight="bold" fill="#1C1917" text-anchor="middle">${safeTitle}</text>
    <text x="400" y="836" font-family="Arial, sans-serif" font-size="16" fill="#57534E" text-anchor="middle">DEV PLACEHOLDER GARMENT (${category})</text>
    <text x="400" y="860" font-family="Arial, sans-serif" font-size="14" fill="#A8A29E" text-anchor="middle">Replace in apps/backend/seed-assets/ before real try-on</text>
  </svg>`;

  const buffer = await sharp(Buffer.from(svg)).jpeg({ quality: 90 }).toBuffer();
  writeFileSync(outputPath, buffer);
  return buffer;
}

async function main(): Promise<void> {
  const assetsDir = resolve(process.cwd(), 'apps/backend/seed-assets');
  mkdirSync(assetsDir, { recursive: true });

  const storeDomain = process.env.FRONTEND_URL || 'http://localhost:5173';
  const plaintextKey = process.env.DEMO_STORE_KEY || `store_demo_${randomBytes(16).toString('hex')}`;
  const apiKeyHash = createHash('sha256').update(plaintextKey, 'utf8').digest('hex');

  let store = await prisma.store.findFirst({
    where: { store_name: 'Atelier Demo Store' },
  });

  if (!store) {
    store = await prisma.store.create({
      data: {
        store_name: 'Atelier Demo Store',
        website_domain: storeDomain,
        api_key_hash: apiKeyHash,
      },
    });
    console.log('====================================================');
    console.log('Created demo store: Atelier Demo Store');
    console.log(`Store ID:  ${store.id}`);
    console.log(`Store Key: ${plaintextKey}`);
    console.log('Save this plaintext x-store-key now; only its SHA-256 hash is stored.');
    console.log('====================================================');
  } else {
    console.log(`Demo store already exists (ID: ${store.id}).`);
  }

  const supabaseUrl = process.env.SUPABASE_URL;
  const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const bucket = process.env.SUPABASE_STORAGE_BUCKET || 'tryon-images';
  const canUploadToSupabase =
    Boolean(supabaseUrl) &&
    Boolean(supabaseServiceKey) &&
    !supabaseUrl!.includes('[PROJECT-REF]') &&
    !supabaseServiceKey!.includes('your_supabase');

  const supabase = canUploadToSupabase
    ? createClient(supabaseUrl!, supabaseServiceKey!, {
        auth: { autoRefreshToken: false, persistSession: false },
      })
    : null;

  if (!supabase) {
    console.warn(
      'Supabase credentials not configured in .env; seed-assets will be generated locally, and storage upload is skipped.',
    );
  }

  let demoChart = await prisma.sizeChart.findFirst({
    where: {
      store_id: store.id,
      name: 'Example Standard Tops Chart (CM)',
    },
  });

  if (!demoChart) {
    demoChart = await prisma.sizeChart.create({
      data: {
        store_id: store.id,
        name: 'Example Standard Tops Chart (CM)',
        unit: 'CM',
        rows: {
          create: [
            { size_label: 'XS', height_min: 155, height_max: 165, chest_min: 80, chest_max: 86, waist_min: 64, waist_max: 70, hip_min: 84, hip_max: 90, sort_order: 1 },
            { size_label: 'S', height_min: 162, height_max: 172, chest_min: 87, chest_max: 93, waist_min: 71, waist_max: 77, hip_min: 91, hip_max: 97, sort_order: 2 },
            { size_label: 'M', height_min: 170, height_max: 180, chest_min: 94, chest_max: 100, waist_min: 78, waist_max: 84, hip_min: 98, hip_max: 104, sort_order: 3 },
            { size_label: 'L', height_min: 176, height_max: 186, chest_min: 101, chest_max: 107, waist_min: 85, waist_max: 91, hip_min: 105, hip_max: 111, sort_order: 4 },
            { size_label: 'XL', height_min: 182, height_max: 194, chest_min: 108, chest_max: 116, waist_min: 92, waist_max: 100, hip_min: 112, hip_max: 120, sort_order: 5 },
          ],
        },
      },
    });
  }

  for (const item of SEED_PRODUCTS) {
    const filePath = resolve(assetsDir, item.filename);
    const buffer = existsSync(filePath)
      ? readFileSync(filePath)
      : await generatePlaceholderGarment(filePath, item.name, item.category, item.accentHex);

    const storageKey = `garments/${store.id}/${item.filename}`;
    if (supabase) {
      const { error } = await supabase.storage.from(bucket).upload(storageKey, buffer, {
        contentType: 'image/jpeg',
        upsert: true,
      });
      if (error) {
        console.error(`Failed to upload ${storageKey}: ${error.message}`);
      }
    }

    const attachDemoChart = item.category === 'Tops' ? demoChart.id : null;
    await prisma.product.upsert({
      where: {
        store_id_external_product_id: {
          store_id: store.id,
          external_product_id: item.externalId,
        },
      },
      update: {
        product_name: item.name,
        description: item.description,
        price: item.price,
        category: item.category,
        sizes: item.sizes,
        is_active: item.isActive,
        try_on_enabled: item.tryOnEnabled,
        audience: item.audience,
        product_type: item.productType,
        official_image_key: storageKey,
        ...(attachDemoChart ? { size_chart_id: attachDemoChart } : {}),
      },
      create: {
        store_id: store.id,
        external_product_id: item.externalId,
        product_name: item.name,
        description: item.description,
        price: item.price,
        category: item.category,
        sizes: item.sizes,
        is_active: item.isActive,
        try_on_enabled: item.tryOnEnabled,
        audience: item.audience,
        product_type: item.productType,
        official_image_key: storageKey,
        size_chart_id: attachDemoChart,
      },
    });
  }

  console.log(`Seeded ${SEED_PRODUCTS.length} products into Atelier Demo Store.`);
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
