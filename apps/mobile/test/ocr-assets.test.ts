import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const mobileRoot = fileURLToPath(new URL('..', import.meta.url));
const workspaceRoot = fileURLToPath(new URL('../../..', import.meta.url));
const ocrRoot = join(mobileRoot, 'web', 'ocr');

function filesIn(folder: string): string[] {
  return readdirSync(join(ocrRoot, folder)).sort();
}

describe('web OCR assets', () => {
  it('ships only the two LSTM cores the worker can load', () => {
    expect(filesIn('core')).toEqual([
      'tesseract-core-lstm.wasm.js',
      'tesseract-core-simd-lstm.wasm.js',
    ]);
  });

  it('keeps both language packs and the worker', () => {
    expect(filesIn('lang')).toEqual(['eng.traineddata.gz', 'jpn.traineddata.gz']);
    expect(existsSync(join(ocrRoot, 'worker.min.js'))).toBe(true);
  });

  it('does not leave web OCR assets in Expo public/', () => {
    expect(existsSync(join(mobileRoot, 'public', 'ocr'))).toBe(false);
  });

  it('excludes the web OCR folder from EAS native/OTA uploads', () => {
    // EAS reads .easignore from the Git repository root, even in a monorepo.
    const ignore = readFileSync(join(workspaceRoot, '.easignore'), 'utf8');
    expect(ignore).toMatch(/^apps\/mobile\/web\/$/m);
  });

  it('stays under 13 MiB instead of the old 29 MiB payload', () => {
    const size = ['worker.min.js', ...filesIn('core').map((name) => `core/${name}`), ...filesIn('lang').map((name) => `lang/${name}`)]
      .reduce((sum, relative) => sum + statSync(join(ocrRoot, relative)).size, 0);
    expect(size).toBeLessThan(13 * 1024 * 1024);
  });
});
