import { describe, expect, it } from 'vitest';
import type { ScanResult } from '@pt/scanner';
import {
  canSaveReview,
  resolveLayoutAmbiguity,
  scanReviewDefaults,
} from '../src/auto/scanReview';

function scan(overrides: Partial<ScanResult> = {}): ScanResult {
  return {
    status: 'repair',
    error: 'layout_ambiguous',
    message: 'layouts disagree',
    profileId: 'ios-appraisal-v3',
    profileVersion: 3,
    formId: 'garchomp',
    nameEn: 'Garchomp',
    nameJa: 'ガブリアス',
    cp: 3937,
    levelX2: null,
    level: null,
    ivs: null,
    bestBuddy: false,
    bars: { atk: null, def: null, sta: null },
    confidence: { cp: 0.97, species: 1, iv: 0, overall: 0 },
    candidates: [],
    savable: false,
    ...overrides,
  };
}

describe('scan review defaults', () => {
  it('does not prefill either layout when the layouts disagree', () => {
    const ambiguous = scan({
      bars: {
        atk: { iv: 15, fill: 1, confidence: 0.97, sampledPixels: 60 },
        def: { iv: 14, fill: 0.93, confidence: 0.97, sampledPixels: 60 },
        sta: { iv: 13, fill: 0.87, confidence: 0.97, sampledPixels: 60 },
      },
    });
    const defaults = scanReviewDefaults(ambiguous);
    expect(defaults).toMatchObject({
      formId: 'garchomp',
      cp: '3937',
      ivAtk: 0,
      ivDef: 0,
      ivSta: 0,
      layoutAmbiguous: true,
    });
    expect(canSaveReview(true, defaults)).toBe(false);
    expect(canSaveReview(true, { ...defaults, layoutAmbiguous: false })).toBe(true);
    // Field edits do not resolve a layout disagreement; only an explicit
    // confirmation does, so changing CP to a legal 0/0/0 value cannot enable
    // Save behind the trainer's back.
    expect(resolveLayoutAmbiguity(true, 'cp')).toBe(true);
    expect(resolveLayoutAmbiguity(true, 'iv')).toBe(true);
    expect(resolveLayoutAmbiguity(true, 'confirm')).toBe(false);
    expect(resolveLayoutAmbiguity(false, 'cp')).toBe(false);
  });

  it('seeds normal repairs from their bars and prefers decoded IVs', () => {
    const bars = {
      atk: { iv: 15, fill: 1, confidence: 0.9, sampledPixels: 60 },
      def: { iv: 14, fill: 0.93, confidence: 0.9, sampledPixels: 60 },
      sta: { iv: 13, fill: 0.87, confidence: 0.9, sampledPixels: 60 },
    };
    const defaults = scanReviewDefaults(scan({ error: 'ambiguous', bars }));
    expect(defaults.layoutAmbiguous).toBe(false);
    expect([defaults.ivAtk, defaults.ivDef, defaults.ivSta]).toEqual([15, 14, 13]);

    const decoded = scanReviewDefaults(
      scan({ status: 'ok', error: undefined, ivs: { atk: 1, def: 2, sta: 3 }, bars }),
    );
    expect([decoded.ivAtk, decoded.ivDef, decoded.ivSta]).toEqual([1, 2, 3]);
  });
});
