import { describe, expect, it } from 'vitest';
import type { ScanResult, ScanStatus } from '@pt/scanner';
import {
  importScreenshots,
  MAX_IMPORT_IMAGES,
  profileIdFor,
  type ScreenshotImportDeps,
} from '../src/auto/importScreenshots';
import type { NativeOcrResult } from '../src/native/ocr';
import type { PickedImage } from '../src/platform/image';

const image = (kind: string): PickedImage => ({ uri: kind, width: 1170, height: 2532 });

function result(status: ScanStatus, overrides: Partial<ScanResult> = {}): ScanResult {
  return {
    status,
    message: '',
    profileId: 'ios-appraisal-v3',
    profileVersion: 3,
    formId: 'garchomp',
    nameEn: 'Garchomp',
    nameJa: 'ガブリアス',
    cp: 3937,
    levelX2: 80,
    level: 40,
    ivs: { atk: 15, def: 14, sta: 13 },
    bestBuddy: false,
    bars: { atk: null, def: null, sta: null },
    confidence: { cp: 0.97, species: 1, iv: 0.97, overall: 0.97 },
    candidates: [],
    savable: status === 'ok',
    ...overrides,
  };
}

function ocr(kind: string): NativeOcrResult {
  return {
    tokens: [{ text: kind, confidence: 1, box: { x: 0, y: 0, w: 1, h: 1 } }],
    image: { width: 1170, height: 2532 },
  };
}

function scanFor(scan: NativeOcrResult): ScanResult {
  const kind = scan.tokens[0]!.text;
  if (kind === 'repair') return result('repair', { error: 'ambiguous' });
  if (kind === 'rejected') {
    return result('rejected', {
      error: 'impossible',
      formId: null,
      cp: null,
      ivs: null,
      levelX2: null,
      level: null,
      savable: false,
    });
  }
  return result('ok', { formId: kind });
}

describe('screenshot import orchestration', () => {
  it('saves savable reads, queues repairs and counts every per-image failure', async () => {
    const kinds = ['ok', 'repair', 'rejected', 'save-fail', 'bad-load', 'bad-ocr', 'throw'];
    const progress: Array<[number, number]> = [];
    const failures: string[] = [];
    const saved: string[] = [];
    const deps: ScreenshotImportDeps = {
      loadSource: async (item) => (item.uri === 'bad-load' ? null : `source:${item.uri}`),
      recognize: async (_source, item) => {
        if (item.uri === 'bad-ocr') return null;
        if (item.uri === 'throw') throw new Error('OCR failed');
        return ocr(item.uri);
      },
      scan: scanFor,
      save: async (scan) => {
        saved.push(scan.formId ?? 'unknown');
        return scan.formId !== 'save-fail';
      },
      captureFailure: async (scan) => {
        failures.push(scan.status);
      },
      onProgress: (completed, total) => progress.push([completed, total]),
    };

    const imported = await importScreenshots(
      kinds.map(image),
      { platform: 'ios', autoLanguage: true, saveFailures: true, autoSave: true },
      deps,
    );

    expect(imported.summary).toEqual({ total: 7, saved: 1, review: 1, failed: 5 });
    expect(imported.reviewable).toHaveLength(1);
    expect(imported.reviewable[0]!.status).toBe('repair');
    expect(saved).toEqual(['ok', 'save-fail']);
    expect(failures).toEqual(['repair', 'rejected']);
    expect(progress).toHaveLength(7);
    expect(progress.at(-1)).toEqual([7, 7]);
  });

  it('keeps savable reads for review when auto-save is off', async () => {
    const deps: ScreenshotImportDeps = {
      loadSource: async () => 'source',
      recognize: async () => ocr('ok'),
      scan: scanFor,
      save: async () => {
        throw new Error('save should not run');
      },
    };
    const imported = await importScreenshots(
      [image('ok')],
      { platform: 'web', autoLanguage: false, saveFailures: false, autoSave: false },
      deps,
    );
    expect(imported.summary).toEqual({ total: 1, saved: 0, review: 1, failed: 0 });
    expect(imported.reviewable[0]!.formId).toBe('ok');
  });

  it('caps a batch at 30 images and resolves the platform profile', async () => {
    let recognized = 0;
    const deps: ScreenshotImportDeps = {
      loadSource: async () => 'source',
      recognize: async () => {
        recognized += 1;
        return ocr('ok');
      },
      scan: scanFor,
      save: async () => true,
    };
    const imported = await importScreenshots(
      Array.from({ length: 31 }, (_, index) => image(`ok-${index}`)),
      { platform: 'android', autoLanguage: true, saveFailures: false, autoSave: true },
      deps,
    );
    expect(recognized).toBe(MAX_IMPORT_IMAGES);
    expect(imported.summary).toEqual({ total: 30, saved: 30, review: 0, failed: 0 });
    expect(profileIdFor('ios')).toBe('ios-appraisal-v3');
    expect(profileIdFor('android')).toBe('android-appraisal-v3');
    expect(profileIdFor('web')).toBeUndefined();
  });
});
