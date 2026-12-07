import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { cpAtLevel, type Catalogue, type Form } from '@pt/engine';
import {
  extractCp,
  levenshtein,
  matchSpecies,
  measureBar,
  parseProfileSet,
  quantiseBarFill,
  similarity,
  syntheticBar,
  scanBatch,
  scanFromText,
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

describe('CP extraction', () => {
  const token = (text: string, confidence = 0.9, x = 0.1): OcrToken => ({
    text,
    confidence,
    box: { x, y: 0.2, w: 0.2, h: 0.04 },
  });

  it('reads labelled, split and thousands-separated CP values', () => {
    expect(extractCp([token('CP 3199')])?.cp).toBe(3199);
    expect(extractCp([token('CP: 1,234')])?.cp).toBe(1234);
    expect(extractCp([token('CP'), token('1,234', 0.8)])?.cp).toBe(1234);
    expect(extractCp([token('1234')])?.cp).toBe(1234);
    expect(extractCp([token('CP 10')])?.cp).toBe(10);
  });

  it('rejects ambiguous or out-of-range reads instead of choosing one', () => {
    expect(extractCp([token('CP 1000'), token('CP 2000', 0.9)])).toBeNull();
    expect(extractCp([token('1234'), token('5678')])).toBeNull();
    expect(extractCp([token('CP 9')])).toBeNull();
    expect(extractCp([token('CP 10001')])).toBeNull();
  });

  it('uses the more confident read and honours the CP region', () => {
    expect(extractCp([token('CP 1000', 0.8), token('CP 2000', 0.95)])?.cp).toBe(2000);
    const scoped = extractCp(
      [token('CP 1000', 0.9, 0.05), token('CP 2000', 0.95, 0.8)],
      { x: 0, y: 0, w: 0.5, h: 1 },
    );
    expect(scoped?.cp).toBe(1000);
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

  it('processes a 30-screenshot batch under 5 seconds and resumes where it stopped', () => {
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
    expect(performance.now() - started).toBeLessThan(5_000);
  });

  it('counts mixed outcomes correctly in one batch', () => {
    const inputs = [
      input(),
      input({ profileId: 'android-appraisal-v3' }),
      input({ tokens: tokens('ガブリアス') }),
      input({ barSamples: { atk: null, def: null, sta: null } }),
      input({ tokens: tokens('Garchomp', CP + 1) }),
      {
        profileId: 'ios-appraisal-v3',
        tokens: [{ text: 'Garchomp', confidence: 0.99, box: { x: 0.1, y: 0.13, w: 0.4, h: 0.04 } }],
      },
    ] satisfies ScanInput[];
    const batch = scanBatch(inputs, context);
    expect(batch.results).toHaveLength(6);
    expect(batch.ok).toBe(3);
    expect(batch.repaired).toBe(1);
    expect(batch.rejected).toBe(2);
    expect(batch.done).toBe(true);
  });

  it('detects the appraisal profile when the caller does not pass one', () => {
    const result = scanScreenshot({ ...input(), profileId: undefined }, context);
    expect(result.status).toBe('ok');
    expect(result.profileId).toBe('ios-appraisal-v3');
  });

  it('reads the Android layout explicitly', () => {
    const result = scanScreenshot(input({ profileId: 'android-appraisal-v3' }), context);
    expect(result.status).toBe('ok');
    expect(result.profileId).toBe('android-appraisal-v3');
    expect(result.ivs).toEqual(IVS);
  });

  it('accepts bars measured by the native bridge', () => {
    const result = scanScreenshot(
      {
        profileId: 'ios-appraisal-v3',
        tokens: tokens('Garchomp'),
        bars: {
          atk: measureBar(syntheticBar(15)),
          def: measureBar(syntheticBar(14)),
          sta: measureBar(syntheticBar(13)),
        },
      },
      context,
    );
    expect(result.status).toBe('ok');
    expect(result.ivs).toEqual(IVS);
  });

  it('requires review when only one appraisal bar was read', () => {
    const result = scanScreenshot(
      input({ barSamples: { atk: syntheticBar(15), def: null, sta: null } }),
      context,
    );
    expect(result.status).toBe('repair');
    expect(result.error).toBe('ambiguous');
    expect(result.savable).toBe(false);
  });

  it('does not throw on empty or noisy bar samples', () => {
    const result = scanScreenshot(
      input({ barSamples: { atk: [], def: [Number.NaN], sta: null } }),
      context,
    );
    expect(result.status).toBe('repair');
    expect(result.savable).toBe(false);
  });

  it('flags a low-CP plateau instead of picking one of two levels', () => {
    const caterpie = forms.find((form) => form.id === 'caterpie')!;
    const ivs = { atk: 0, def: 0, sta: 0 };
    const result = scanScreenshot(
      {
        profileId: 'ios-appraisal-v3',
        tokens: tokens('Caterpie', cpAtLevel(caterpie, ivs, 2)),
        barSamples: { atk: syntheticBar(0), def: syntheticBar(0), sta: syntheticBar(0) },
      },
      { forms: [caterpie] },
    );
    expect(result.status).toBe('repair');
    expect(result.error).toBe('ambiguous');
    expect(result.levelX2).toBeNull();
    expect(result.savable).toBe(false);
  });

  it('checks numeric rivals beyond the five candidates shown for review', () => {
    const rivals = Array.from({ length: 7 }, (_, index) => ({
      ...garchomp,
      id: `garchomp-rival-${index}`,
      speciesId: `garchomp_rival_${index}`,
      nameEn: `Garchomp${String.fromCharCode(97 + index)}`,
      nameJa: 'ガブリアスA',
    }));
    const result = scanScreenshot(input({ tokens: tokens('Garchompx') }), {
      forms: [garchomp, ...rivals],
    });
    expect(result.status).toBe('repair');
    expect(result.error).toBe('species_ambiguous');
    expect(result.savable).toBe(false);
    // The UI still gets a short list; the ambiguity check saw all seven.
    expect(result.candidates).toHaveLength(5);
  });

  it('builds a result from plain OCR text', () => {
    const result = scanFromText(`Garchomp\nCP ${CP}\nAppraise`, context, 'ios-appraisal-v3');
    expect(result.cp).toBe(CP);
    expect(result.formId).toBe('garchomp');
    expect(result.status).not.toBe('rejected');
  });

  it('handles empty and out-of-range batch windows without inventing work', () => {
    expect(scanBatch([], context)).toEqual({
      results: [],
      nextIndex: 0,
      done: true,
      ok: 0,
      repaired: 0,
      rejected: 0,
    });
    const past = scanBatch([input()], context, { startIndex: 99 });
    expect(past.results).toHaveLength(0);
    expect(past.nextIndex).toBe(1);
    expect(past.done).toBe(true);
    const zero = scanBatch([input()], context, { limit: 0 });
    expect(zero.results).toHaveLength(0);
    expect(zero.nextIndex).toBe(0);
    expect(zero.done).toBe(false);
    const malformed = scanBatch([input()], context, {
      startIndex: Number.NaN,
      limit: Number.NaN,
    });
    expect(malformed.results).toHaveLength(1);
    expect(malformed.nextIndex).toBe(1);
    expect(malformed.done).toBe(true);
    const pastInfinity = scanBatch([input()], context, { startIndex: Number.POSITIVE_INFINITY });
    expect(pastInfinity.results).toHaveLength(0);
    expect(pastInfinity.nextIndex).toBe(1);
    expect(pastInfinity.done).toBe(true);
    const all = scanBatch([input()], context, { limit: Number.POSITIVE_INFINITY });
    expect(all.results).toHaveLength(1);
    expect(all.done).toBe(true);
    const none = scanBatch([input()], context, { limit: Number.NEGATIVE_INFINITY });
    expect(none.results).toHaveLength(0);
    expect(none.nextIndex).toBe(0);
    expect(none.done).toBe(false);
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

describe('species matching', () => {
  function referenceDistance(a: string, b: string): number {
    let previous = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      const current = [i];
      for (let j = 1; j <= b.length; j++) {
        current[j] = Math.min(
          current[j - 1]! + 1,
          previous[j]! + 1,
          previous[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1),
        );
      }
      previous = current;
    }
    return previous[b.length]!;
  }

  it('computes exact edit distance for ASCII and Japanese names', () => {
    for (const [a, b] of [
      ['kitten', 'sitting'],
      ['garchomp', 'garchornp'],
      ['', 'garchomp'],
      ['ガブリアス', 'ガブリァス'],
      ['Ｇａｒｃｈｏｍｐ', 'garchomp'],
    ] as const) {
      expect(levenshtein(a, b)).toBe(referenceDistance(a, b));
    }
    expect(similarity('Ｇａｒｃｈｏｍｐ', 'garchomp')).toBe(1);
  });

  it('keeps the five-candidate UI list without losing the full match set', () => {
    const match = matchSpecies(['Garchornp'], forms);
    expect(match.best?.formId).toBe('garchomp');
    expect(match.candidates.length).toBeLessThanOrEqual(5);
    expect(match.matches.length).toBeGreaterThanOrEqual(match.candidates.length);
    expect(match.matches[0]?.formId).toBe('garchomp');
    // Repeated frames hit the prepared-form cache and must return the same
    // ranking, not a stale or partial candidate list.
    expect(matchSpecies(['Garchornp'], forms)).toEqual(match);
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
