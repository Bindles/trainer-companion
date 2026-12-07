import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateBundle } from '../packages/data/src/bundle';
import type { Catalogue } from '../packages/engine/src/types';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const bundle = JSON.parse(
  readFileSync(join(root, 'apps', 'admin', 'public', 'bundle.v1.json'), 'utf8'),
) as Catalogue;
const errors = validateBundle(bundle);
const out = join(root, 'apps', 'admin', 'validation.json');
writeFileSync(
  out,
  `${JSON.stringify({ bundleVersion: bundle.meta.version, generatedAt: new Date().toISOString(), errors }, null, 2)}\n`,
);
console.log(`Admin bundle validation: ${errors.length === 0 ? 'valid' : `${errors.length} error(s)`} → ${out}`);
