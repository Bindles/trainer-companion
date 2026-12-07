import { describe, expect, it } from 'vitest';
import type { KvStore } from '../src/platform/kv';
import {
  appendFailure,
  clearFailures,
  exportFailures,
  failureSummary,
  listFailures,
  MAX_CROP_CHARS,
  MAX_FAILURES,
  recordFailure,
  type OcrFailureRecord,
} from '../src/ocr/failures';

function memoryKv(): KvStore {
  const values = new Map<string, string>();
  return {
    async read(key) {
      return values.get(key) ?? null;
    },
    async write(key, value) {
      values.set(key, value);
    },
    async remove(key) {
      values.delete(key);
    },
  };
}

function failure(overrides: Partial<OcrFailureRecord> = {}): OcrFailureRecord {
  return {
    id: 'one',
    createdAt: 100,
    platform: 'web',
    status: 'repair',
    message: 'species ambiguous',
    profileId: 'ios-appraisal-v3',
    cp: 3199,
    formId: 'garchomp',
    confidence: { cp: 0.9, species: 0.7, iv: 0.8, overall: 0.7 },
    ...overrides,
  };
}

describe('OCR failure queue', () => {
  it('keeps newest first and caps the queue', () => {
    let list: OcrFailureRecord[] = [];
    for (let i = 0; i < MAX_FAILURES + 5; i++) {
      list = appendFailure(list, failure({ id: `item-${i}`, createdAt: i }));
    }
    expect(list).toHaveLength(MAX_FAILURES);
    expect(list[0]!.id).toBe(`item-${MAX_FAILURES + 4}`);
  });

  it('drops an oversized crop instead of growing storage without limit', () => {
    const huge = failure({ crop: 'x'.repeat(MAX_CROP_CHARS + 1) });
    const [trimmed] = appendFailure([], huge);
    expect(trimmed!.crop).toBeUndefined();
    expect(trimmed!.cropOmitted).toBe(true);
  });

  it('persists, exports and clears records', async () => {
    const store = memoryKv();
    await recordFailure(
      {
        platform: 'web',
        status: 'rejected',
        error: 'cp_missing',
        message: 'CP was not readable',
        profileId: null,
        cp: null,
        formId: null,
        confidence: { cp: 0, species: 0, iv: 0, overall: 0 },
        crop: 'data:image/jpeg;base64,abc',
      },
      store,
    );
    const list = await listFailures(store);
    expect(list).toHaveLength(1);
    expect(failureSummary(list)).toEqual({ count: 1, withCrop: 1, oldest: list[0]!.createdAt });

    const exported = JSON.parse(await exportFailures(store)) as {
      format: string;
      count: number;
      failures: OcrFailureRecord[];
    };
    expect(exported.format).toBe('trainer-companion-ocr-failures');
    expect(exported.count).toBe(1);

    await clearFailures(store);
    expect(await listFailures(store)).toEqual([]);
  });

  it('ignores a corrupt queue', async () => {
    const store = memoryKv();
    await store.write('ocr-failures.v1', 'not json');
    expect(await listFailures(store)).toEqual([]);
  });
});
