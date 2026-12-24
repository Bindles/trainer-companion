import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { APP_VERSION } from '../src/version';

const ROOT = resolve(__dirname, '..', '..', '..');
const SRC = resolve(__dirname, '..', 'src');

const readSource = (path: string) => readFileSync(resolve(SRC, path), 'utf8');
const readJson = (path: string) => JSON.parse(readFileSync(resolve(ROOT, path), 'utf8'));

const SYNC_SURFACES = [
  'screens/account/cloud.tsx',
  'screens/move.tsx',
  'screens/more.tsx',
];

describe('release copy guard', () => {
  it('uses the same not-built, not-sold sync claim on every sync surface', () => {
    for (const file of SYNC_SURFACES) {
      const text = readSource(file);
      expect(text, file).toContain('not built and not sold');
      expect(text, file).toContain('未実装で、販売もしていません');
      expect(text, file).not.toMatch(/sync[^.\n]*not enabled/i);
      expect(text, file).not.toMatch(/同期[^。\n]*有効では(?:ありません|なく)/);
    }
  });

  it('builds the About release heading from APP_VERSION', () => {
    const more = readSource('screens/more.tsx');
    expect(more).toContain('WHAT’S NEW IN ${APP_VERSION}');
    expect(more).toContain('${APP_VERSION}の新機能');
    expect(more).not.toMatch(/WHAT[’']S NEW IN \d+\.\d+\.\d+/i);
    expect(more).not.toMatch(/\d+\.\d+\.\d+の新機能/);
  });

  it('keeps release metadata aligned with APP_VERSION', () => {
    expect(readJson('package.json').version).toBe(APP_VERSION);
    expect(readJson('apps/mobile/package.json').version).toBe(APP_VERSION);
    expect(readJson('apps/mobile/app.json').expo.version).toBe(APP_VERSION);
  });
});
