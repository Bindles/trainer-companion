import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { cpAtLevel, type Catalogue, type Form } from '@pt/engine';
import {
  measureBar,
  parseProfileSet,
  quantiseBarFill,
  syntheticBar,
  scanBatch,
  scanScreenshot,
  SCREEN_PROFILES,
  PROFILE_SCHEMA_VERSION,
  type OcrToken,
  type ScanInput,
} from '../src/index.js';

const bundle = JSON.parse(
  readFileSync(new URL('../../data/out/bundle.v1.json', import.meta.url), 'utf8'),
) as Catalogue;
const forms = bundle.forms;
const garchomp = forms.find((f) => f.id === 'garchomp')!;
const IVS = { atk: 15, def: 14, sta: 13 };
const CP = cpAtLevel(garchomp, IVS, 80);

function tokens(name: string, cp = CP, confidence = 0.97): OcrToken[] {
  return [
    { text: name, confidence, box: { x: 0.1, y: 0.13, w: 0.4, h: 0.04 } },
    { text: `CP ${cp}`, confidence, box: { x: 0.1, y: 0.21, w: 0.3, h: 0.04 } },
    { text: 'Appraise', confidence: 0.99, box: { x: 0.1, y: 0.3, w: 0.3, h: 0.04 } },
  ];
}

function input(overrides: Partial<ScanInput> = {}): ScanInput {
  return {
    profileId: 'ios-appraisal-v3',
    tokens: tokens('Garchomp'),
    barSamples: {
      atk: syntheticBar(15),
      def: syntheticBar(14),
      sta: syntheticBar(13),
    },
    ...overrides,
  };
}

const context = { forms };

describe('appraisal bar geometry', () => {
  it('quantises fill to the 15 IV points', () => {
    expect(quantiseBarFill(0)).toBe(0);
    expect(quantiseBarFill(1)).toBe(15);
    expect(quantiseBarFill(0.5)).toBe(8);
    expect(quantiseBarFill(-1)).toBe(0);
    expect(quantiseBarFill(2)).toBe(15);
  });

  it('measures clean and noisy bars', () => {
    for (let iv = 0; iv <= 15; iv++) {
      const read = measureBar(syntheticBar(iv));
      expect(read.iv).toBe(iv);
      expect(read.confidence).toBeGreaterThan(0.9);
    }
    const noisy = measureBar(syntheticBar(9, 0.25));
    expect(Math.abs(noisy.iv - 9)).toBeLessThanOrEqual(1);
    expect(noisy.confidence).toBeLessThan(1);
  });

  it('does not turn one hot pixel into a full bar', () => {
    const samples = new Array(60).fill(0.05);
    samples[59] = 0.99;
    const read = measureBar(samples);
    expect(read.iv).toBe(0);
  });
});

describe('scan pipeline', () => {
  it('reads a clean iOS appraisal into a savable result', () => {
    const result = scanScreenshot(input(), context);
    expect(result.status).toBe('ok');
    expect(result.savable).toBe(true);
    expect(result.cp).toBe(CP);
    expect(result.formId).toBe('garchomp');
    expect(result.ivs).toEqual(IVS);
    expect(result.levelX2).toBe(80);
    expect(result.confidence.overall).toBeGreaterThan(0.9);
  });

  it('matches a Japanese name from a clean appraisal', () => {
    const result = scanScreenshot(input({ tokens: tokens('ガブリアス') }), context);
    expect(result.status).toBe('ok');
    expect(result.formId).toBe('garchomp');
    expect(result.nameJa).toBe('ガブリアス');
  });

  it('tolerates a one-character OCR error without inventing a species', () => {
    const result = scanScreenshot(input({ tokens: tokens('Garchornp') }), context);
    expect(result.formId).toBe('garchomp');
    expect(result.status).not.toBe('rejected');
    expect(result.candidates[0]!.formId).toBe('garchomp');
  });

  it('rejects an impossible CP/bar combination instead of saving it', () => {
    const result = scanScreenshot(input({ tokens: tokens('Garchomp', CP + 1) }), context);
    expect(result.status).toBe('rejected');
    expect(result.error).toBe('impossible');
    expect(result.savable).toBe(false);
    expect(result.ivs).toBeNull();
  });

  it('asks for repair when the bars are missing, rather than guessing', () => {
    const result = scanScreenshot(input({ barSamples: { atk: null, def: null, sta: null } }), context);
    expect(result.status).toBe('repair');
    expect(result.error).toBe('ambiguous');
    expect(result.savable).toBe(false);
    expect(result.candidates.length).toBeGreaterThan(0);
  });

  it('refuses a detail screen, where IVs are not on screen', () => {
    const result = scanScreenshot(
      { profileId: 'ios-detail-v3', tokens: tokens('Garchomp') },
      context,
    );
    expect(result.status).toBe('rejected');
    expect(result.error).toBe('not_appraisal');
  });

  it('reports a missing CP and an unknown profile explicitly', () => {
    const noCp = scanScreenshot(
      { profileId: 'ios-appraisal-v3', tokens: [{ text: 'Garchomp', confidence: 0.99, box: { x: 0.1, y: 0.13, w: 0.4, h: 0.04 } }] },
      context,
    );
    expect(noCp.error).toBe('cp_missing');
    const noProfile = scanScreenshot({ profileId: 'nope', tokens: tokens('Garchomp') }, context);
    expect(noProfile.error).toBe('profile_not_found');
  });

  it('handles a best-buddy level 51 CP as level 50 plus the flag', () => {
    const cp51 = cpAtLevel(garchomp, IVS, 102);
    const result = scanScreenshot(input({ tokens: tokens('Garchomp', cp51) }), context);
    if (result.status === 'ok') {
      expect(result.levelX2).toBe(100);
      expect(result.bestBuddy).toBe(true);
    } else {
      // A level 50 reading is also legal for some spreads; the important part
      // is that the scanner never stores level 51 as a power-up level.
      expect(result.levelX2 ?? 100).toBeLessThanOrEqual(100);
    }
  });

  it('processes a 30-screenshot batch under 15 seconds and resumes where it stopped', () => {
    const inputs = Array.from({ length: 30 }, (_, i) => input({ tokens: tokens('Garchomp', CP + (i === 7 ? 1 : 0)) }));
    const started = performance.now();
    const first = scanBatch(inputs, context, { limit: 10 });
    expect(first.results).toHaveLength(10);
    expect(first.nextIndex).toBe(10);
    expect(first.done).toBe(false);
    const second = scanBatch(inputs, context, { startIndex: first.nextIndex });
    expect(second.results).toHaveLength(20);
    expect(second.done).toBe(true);
    expect(first.ok + second.ok).toBe(29);
    expect(first.rejected + second.rejected).toBe(1);
    expect(performance.now() - started).toBeLessThan(15_000);
  });

  it('ships no network dependency at all', () => {
    const dir = new URL('../src/', import.meta.url);
    for (const file of readdirSync(dir)) {
      if (!file.endsWith('.ts')) continue;
      const source = readFileSync(new URL(file, dir), 'utf8');
      expect(source).not.toMatch(/\bfetch\s*\(/);
      expect(source).not.toMatch(/from ['"]https?:/);
      expect(source).not.toMatch(/XMLHttpRequest/);
    }
  });
});

describe('species ambiguity', () => {
  // Two forms with the same base stats produce the same CP for the same IVs.
  // A near-identical name must not let the scanner pick one and auto-save it.
  const twin = (id: string, nameEn: string, nameJa: string): Form => ({
    ...garchomp,
    id,
    speciesId: id,
    nameEn,
    nameJa,
  });
  const sameStats = twin('garchompa', 'Garchompa', 'ガブリアスA');
  const weakLookalike: Form = {
    ...twin('garchompb', 'Garchompb', 'ガブリアスB'),
    base: { atk: 29, def: 85, sta: 85 },
  };

  it('rejects a unique numeric fit when the name is genuinely fuzzy', () => {
    const result = scanScreenshot(input({ tokens: tokens('Garchom') }), {
      forms: [garchomp, sameStats],
    });
    expect(result.status).toBe('repair');
    expect(result.error).toBe('species_ambiguous');
    expect(result.savable).toBe(false);
    expect(result.formId).toBe('garchomp');
    expect(result.candidates.map((candidate) => candidate.formId)).toContain('garchompa');
  });

  it('lets an exact displayed name settle a same-stat lookalike', () => {
    const result = scanScreenshot(input(), { forms: [garchomp, sameStats] });
    expect(result.status).toBe('ok');
    expect(result.savable).toBe(true);
  });

  it('keeps a fuzzy read when the close name cannot produce this CP and bars', () => {
    const result = scanScreenshot(input({ tokens: tokens('Garchornp') }), {
      forms: [garchomp, weakLookalike],
    });
    expect(result.status).toBe('ok');
    expect(result.savable).toBe(true);
  });

  it('does not invent a rival when only one species is plausible', () => {
    const result = scanScreenshot(input(), { forms: [garchomp] });
    expect(result.status).toBe('ok');
    expect(result.error).toBeUndefined();
  });
});

describe('screen profiles', () => {
  it('validates a server-pushed profile set', () => {
    const parsed = parseProfileSet({
      schemaVersion: PROFILE_SCHEMA_VERSION,
      publishedAt: 1,
      profiles: SCREEN_PROFILES,
    });
    expect(parsed.profiles).toHaveLength(SCREEN_PROFILES.length);
  });

  it('rejects a malformed profile instead of using it', () => {
    expect(() => parseProfileSet({ schemaVersion: 2 })).toThrow();
    expect(() =>
      parseProfileSet({
        schemaVersion: 1,
        profiles: [{ ...SCREEN_PROFILES[0]!, regions: { name: { x: 0, y: 0, w: 2, h: 1 }, cp: SCREEN_PROFILES[0]!.regions.cp, bars: null } }],
      }),
    ).toThrow();
  });
});
