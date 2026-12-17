import { validateEnv } from '../config/env.js';
import { getPrisma } from '../config/prisma.js';
import { runCatalogueSync } from '../catalogue/catalogueSync.runner.js';

async function main(): Promise<void> {
  validateEnv();
  const args = process.argv.slice(2);
  const getArg = (prefix: string): string | undefined => {
    const match = args.find((a) => a.startsWith(prefix));
    return match ? match.slice(prefix.length) : undefined;
  };

  const sourceArg = getArg('--source=') ?? 'magento';
  if (sourceArg !== 'magento') {
    throw new Error(`Unsupported source "${sourceArg}". Only "magento" is supported.`);
  }
  const since = getArg('--since=');
  const dryRun = args.includes('--dry-run');

  const store = await getPrisma().store.findFirst({ orderBy: { created_at: 'asc' } });
  if (!store) {
    throw new Error('No store found in database. Run prisma:seed first.');
  }

  const result = await runCatalogueSync({ storeId: store.id, since, dryRun });
  console.log(JSON.stringify(result, null, 2));
  if (result.status === 'FAILED') {
    process.exitCode = 1;
  }
}

main()
  .catch((err) => {
    console.error('Catalogue sync CLI error:', err);
    process.exit(1);
  })
  .finally(async () => {
    await getPrisma().$disconnect();
  });
