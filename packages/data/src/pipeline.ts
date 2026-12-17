import { copyFileSync, mkdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { Catalogue } from '@pt/engine';
import { buildBundle, readBundle, writeBundle } from './bundle.js';
import type { SourceFixtures } from './schema.js';

const ROOT = resolve(import.meta.dirname, '..', '..', '..');
export const DATA_DIR = join(ROOT, 'packages', 'data');
export const OUT_DIR = join(DATA_DIR, 'out');
export const FIXTURES_DIR = join(DATA_DIR, 'fixtures');

export function loadFixtures(): SourceFixtures {
  const read = (name: string): unknown =>
    JSON.parse(readFileSync(join(FIXTURES_DIR, name), 'utf8')) as unknown;
  return {
    pvpoke: read('pvpoke.gamemaster.json') as SourceFixtures['pvpoke'],
    pve: read('pokeminers.moves.json') as SourceFixtures['pve'],
    jaNames: read('ja-names.json') as SourceFixtures['jaNames'],
    evolution: read('evolution.json') as SourceFixtures['evolution'],
    rankings: read('rankings.json') as SourceFixtures['rankings'],
    snapshot: read('snapshot.json') as SourceFixtures['snapshot'],
  };
}

export interface PipelineResult {
  bundle: Catalogue;
  warnings: string[];
  gzipBytes: number;
  rawBytes: number;
  copied: string[];
}

/**
 * Build the bundle and copy it into every consumer. The mobile app ships the
 * bundle as a baseline asset; the admin reads the same bytes, so a data
 * disagreement cannot hide in a second build.
 */
export function buildAndWrite(outDir = OUT_DIR): PipelineResult {
  const fixtures = loadFixtures();
  const previous = readBundle(join(outDir, 'bundle.v1.json'));
  const { bundle, warnings } = buildBundle(fixtures, previous);
  const written = writeBundle(bundle, outDir);

  const copies = [join(ROOT, 'apps', 'mobile', 'assets'), join(ROOT, 'apps', 'admin', 'public')];
  const copied: string[] = [];
  for (const dir of copies) {
    // A fresh checkout has no apps/admin/public folder because both files in it
    // are generated. Create the consumer folder instead of silently skipping it.
    mkdirSync(dir, { recursive: true });
    copyFileSync(written.bundlePath, join(dir, 'bundle.v1.json'));
    copyFileSync(written.metaPath, join(dir, 'meta.json'));
    copied.push(dir);
  }

  return {
    bundle,
    warnings,
    gzipBytes: written.gzipBytes,
    rawBytes: written.rawBytes,
    copied,
  };
}
