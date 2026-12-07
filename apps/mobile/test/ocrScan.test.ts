import { describe, expect, it } from 'vitest';
import { cpAtLevel, type Catalogue } from '@pt/engine';
import { measureBar, syntheticBar, type OcrToken } from '@pt/scanner';
import rawBundle from '../assets/bundle.v1.json';
import { scanOcrResult } from '../src/auto/ocrScan';
import { canSaveReview, scanReviewDefaults } from '../src/auto/scanReview';
import type { NativeOcrResult, NativeOcrVariant } from '../src/native/ocr';

const bundle = rawBundle as unknown as Catalogue;
const forms = bundle.forms;
const garchomp = forms.find((form) => form.id === 'garchomp')!;
const ivs = { atk: 15, def: 14, sta: 13 };
const cp = cpAtLevel(garchomp, ivs, 80);
const image = { width: 1170, height: 2532 };

function tokens(name = 'Garchomp', cpValue = cp): OcrToken[] {
  return [
    { text: name, confidence: 0.97, box: { x: 0.1, y: 0.13, w: 0.4, h: 0.04 } },
    { text: `CP ${cpValue}`, confidence: 0.97, box: { x: 0.1, y: 0.21, w: 0.3, h: 0.04 } },
    { text: 'Appraise', confidence: 0.99, box: { x: 0.1, y: 0.3, w: 0.3, h: 0.04 } },
  ];
}

function variant(overrides: Partial<NativeOcrVariant> = {}): NativeOcrVariant {
  return {
    profileId: 'ios-appraisal-v3',
    tokens: tokens(),
    barSamples: {
      atk: syntheticBar(15),
      def: syntheticBar(14),
      sta: syntheticBar(13),
    },
    image,
    ...overrides,
  };
}

describe('OCR variant selection', () => {
  it('keeps trying layouts and returns the first savable read', () => {
    const rejected: NativeOcrVariant = {
      profileId: 'ios-appraisal-v3',
      tokens: [{ text: 'not an appraisal', confidence: 0.9, box: { x: 0.1, y: 0.1, w: 0.4, h: 0.04 } }],
      image,
    };
    const ocr: NativeOcrResult = {
      tokens: rejected.tokens,
      image,
      variants: [rejected, variant()],
    };
    const result = scanOcrResult(ocr, forms);
    expect(result.status).toBe('ok');
    expect(result.formId).toBe('garchomp');
    expect(result.ivs).toEqual(ivs);
  });

  it('accepts the same read from both layout variants', () => {
    const android = variant({ profileId: 'android-appraisal-v3' });
    const result = scanOcrResult(
      { tokens: tokens(), image, variants: [variant(), android] },
      forms,
    );
    expect(result.status).toBe('ok');
    expect(result.ivs).toEqual(ivs);
  });

  it('refuses to auto-save when two savable layouts disagree', () => {
    const android = variant({
      profileId: 'android-appraisal-v3',
      barSamples: {
        atk: syntheticBar(0),
        def: syntheticBar(1),
        sta: syntheticBar(2),
      },
    });
    const result = scanOcrResult(
      { tokens: tokens(), image, variants: [variant(), android] },
      forms,
    );
    expect(result.status).toBe('repair');
    expect(result.error).toBe('layout_ambiguous');
    expect(result.savable).toBe(false);
    expect(result.ivs).toBeNull();
    expect(result.levelX2).toBeNull();
    expect(result.bars).toEqual({ atk: null, def: null, sta: null });
    const defaults = scanReviewDefaults(result);
    expect(defaults.layoutAmbiguous).toBe(true);
    expect([defaults.ivAtk, defaults.ivDef, defaults.ivSta]).toEqual([0, 0, 0]);
    expect(canSaveReview(true, defaults)).toBe(false);
  });

  it('treats a parsed species/CP repair with no unique IVs as a disagreement', () => {
    const android = variant({
      profileId: 'android-appraisal-v3',
      tokens: tokens('Caterpie', 10),
      bars: { atk: measureBar(syntheticBar(10)), def: null, sta: null },
    });
    const result = scanOcrResult(
      { tokens: tokens(), image, variants: [variant(), android] },
      forms,
    );
    expect(result.status).toBe('repair');
    expect(result.error).toBe('layout_ambiguous');
    expect(result.savable).toBe(false);
  });

  it('treats a low-confidence readable layout as a disagreement', () => {
    const lowConfidence = variant({
      profileId: 'android-appraisal-v3',
      bars: {
        atk: { ...measureBar(syntheticBar(0)), confidence: 0.5 },
        def: { ...measureBar(syntheticBar(1)), confidence: 0.5 },
        sta: { ...measureBar(syntheticBar(2)), confidence: 0.5 },
      },
    });
    const result = scanOcrResult(
      { tokens: tokens(), image, variants: [variant(), lowConfidence] },
      forms,
    );
    expect(result.status).toBe('repair');
    expect(result.error).toBe('layout_ambiguous');
    expect(result.savable).toBe(false);
    expect(result.ivs).toBeNull();
  });

  it('marks two disagreeing repair reads ambiguous even without an ok variant', () => {
    const low = (atk: number, def: number, sta: number) => ({
      atk: { ...measureBar(syntheticBar(atk)), confidence: 0.5 },
      def: { ...measureBar(syntheticBar(def)), confidence: 0.5 },
      sta: { ...measureBar(syntheticBar(sta)), confidence: 0.5 },
    });
    const left = variant({ bars: low(15, 14, 13) });
    const right = variant({ profileId: 'android-appraisal-v3', bars: low(0, 1, 2) });
    const result = scanOcrResult(
      { tokens: tokens(), image, variants: [left, right] },
      forms,
    );
    expect(result.status).toBe('repair');
    expect(result.error).toBe('layout_ambiguous');
    expect(result.savable).toBe(false);
  });

  it('prefers a readable repair over a rejection when no variant is savable', () => {
    const repair = variant({ barSamples: { atk: null, def: null, sta: null } });
    const rejected: NativeOcrVariant = {
      profileId: 'ios-appraisal-v3',
      tokens: [{ text: 'no header here', confidence: 0.9, box: { x: 0.1, y: 0.1, w: 0.4, h: 0.04 } }],
      image,
    };
    const ocr: NativeOcrResult = { tokens: repair.tokens, image, variants: [rejected, repair] };
    const result = scanOcrResult(ocr, forms);
    expect(result.status).toBe('repair');
    expect(result.formId).toBe('garchomp');
    expect(result.cp).toBe(cp);
    expect(result.savable).toBe(false);
  });

  it('returns a rejected result for an empty OCR payload instead of throwing', () => {
    const result = scanOcrResult({ tokens: [], image }, forms);
    expect(result.status).toBe('rejected');
    expect(result.savable).toBe(false);
    expect(result.formId).toBeNull();
  });
});
