import { describe, expect, it } from 'vitest';
import {
  formatOcrBench,
  percentile,
  recommendThresholds,
  reliability,
  summariseOcrBench,
  type OcrCase,
} from '../src/ocr/bench';

const exact = { atk: 1, def: 2, sta: 3 };

describe('OCR benchmark scoring', () => {
  const cases: OcrCase[] = [
    {
      name: 'exact',
      truth: { cp: 100, formId: 'a', ivs: exact },
      prediction: { status: 'ok', cp: 100, formId: 'a', ivs: exact, savable: true, ms: 100 },
    },
    {
      name: 'confident-wrong',
      truth: { cp: 200, formId: 'b', ivs: { atk: 4, def: 5, sta: 6 } },
      prediction: {
        status: 'ok',
        cp: 201,
        formId: 'c',
        ivs: { atk: 4, def: 5, sta: 7 },
        savable: true,
        ms: 300,
      },
    },
    {
      name: 'species-only',
      truth: { formId: 'd' },
      prediction: { status: 'repair', cp: null, formId: 'd', ivs: null, savable: false, ms: 200 },
    },
  ];

  it('counts every field without letting a missing truth inflate the score', () => {
    const summary = summariseOcrBench(cases);
    expect(summary.count).toBe(3);
    expect(summary.labelled).toBe(3);
    expect(summary.cp.total).toBe(2);
    expect(summary.cp.correct).toBe(1);
    expect(summary.cp.offByOne).toBe(1);
    expect(summary.species.total).toBe(3);
    expect(summary.species.correct).toBe(2);
    expect(summary.species.confusedWith.b).toEqual({ c: 1 });
    expect(summary.ivs.total).toBe(2);
    expect(summary.ivs.correct).toBe(1);
    expect(summary.ivs.atk[1]![1]).toBe(1);
    expect(summary.ivs.atk[4]![4]).toBe(1);
    expect(summary.ivs.sta[6]![7]).toBe(1);
    expect(summary.full.total).toBe(2);
    expect(summary.full.correct).toBe(1);
    expect(summary.full.accuracy).toBe(0.5);
  });

  it('reports the expensive failure as auto-save precision, not raw accuracy', () => {
    const summary = summariseOcrBench(cases);
    expect(summary.savable.saved).toBe(2);
    expect(summary.savable.correct).toBe(1);
    expect(summary.savable.wrong).toBe(1);
    expect(summary.savable.precision).toBe(0.5);
    expect(summary.savable.recall).toBe(1);
    expect(formatOcrBench(summary)).toContain('wrong');
  });

  it('recommends an abstention threshold from labelled confidence', () => {
    const cases: OcrCase[] = Array.from({ length: 10 }, (_, index) => {
      const ivs = { atk: 10, def: 10, sta: 10 };
      const correct = index > 0;
      return {
        name: `case-${index}`,
        truth: { cp: 1000, formId: 'a', ivs },
        prediction: {
          status: correct ? 'ok' : 'repair',
          cp: correct ? 1000 : 1001,
          formId: 'a',
          ivs,
          savable: correct,
          ms: 100,
          confidence: { cp: index === 0 ? 0.6 : 0.96, species: 0.99, iv: 0.99, overall: 0.9 },
        },
      };
    });
    const [cp, species, iv] = recommendThresholds(cases);
    expect(cp!.threshold).toBe(0.61);
    expect(cp!.precision).toBe(1);
    expect(cp!.support).toBe(9);
    expect(species!.threshold).toBe(0.5);
    expect(iv!.threshold).toBe(0.5);
    expect(reliability(cases, 'cp').find((bucket) => bucket.lower === 0.9)).toMatchObject({
      count: 9,
      observed: 1,
    });
  });

  it('returns no recommendation when the corpus is too small or all wrong', () => {
    const cases: OcrCase[] = [
      {
        name: 'one',
        truth: { cp: 1000, formId: 'a', ivs: exact },
        prediction: {
          status: 'repair',
          cp: 999,
          formId: 'b',
          ivs: null,
          savable: false,
          ms: 100,
          confidence: { cp: 0.99, species: 0.99, iv: 0.99, overall: 0.99 },
        },
      },
    ];
    const [cp] = recommendThresholds(cases);
    expect(cp!.threshold).toBeNull();
    expect(cp!.note).toContain('No threshold');
  });

  it('uses nearest-rank percentiles and handles an empty run', () => {
    expect(percentile([], 0.5)).toBe(0);
    expect(percentile([100], 0.95)).toBe(100);
    expect(percentile([100, 200, 300, 400], 0.5)).toBe(200);
    expect(percentile([100, 200, 300, 400], 0.95)).toBe(400);
  });
});
