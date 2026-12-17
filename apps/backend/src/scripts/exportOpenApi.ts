import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { buildOpenApiSpec } from '../docs/openapi.js';

const outDir = resolve(process.cwd(), 'docs');
mkdirSync(outDir, { recursive: true });
const spec = buildOpenApiSpec('http://localhost:5000');
writeFileSync(resolve(outDir, 'openapi.json'), JSON.stringify(spec, null, 2) + '\n', 'utf8');
console.log('Exported docs/openapi.json');
