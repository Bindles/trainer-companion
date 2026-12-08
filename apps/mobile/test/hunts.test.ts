import { describe, expect, it } from 'vitest';
import type { DexEntry } from '@pt/engine';
import {
  HUNT_TARGET_LIMIT,
  HUNT_VARIANTS,
  cycleHunt,
  findHunt,
  huntBoardRank,
  huntSummary,
  huntSearchMatches,
  huntsForDex,
  huntVariantLabel,
  sanitizeHunts,
  setHuntFound,
  type HuntTarget,
} from '../src/hunts';

const pikachuEntry = {
  nameEn: 'Pikachu',
  nameJa: 'ピカチュウ',
  dex: 25,
  types: ['electric'],
} as Pick<DexEntry, 'nameEn' | 'nameJa' | 'dex' | 'types'>;

const shinyBulbasaur: HuntTarget = {
  dex: 1,
  variant: 'shiny',
  found: false,
  addedAt: 100,
};

describe('hunt target persistence', () => {
  it('drops malformed, out-of-range and duplicate rows', () => {
    const sanitized = sanitizeHunts([
      shinyBulbasaur,
      { ...shinyBulbasaur, found: true },
      { dex: 0, variant: 'shiny', found: false, addedAt: 1 },
      { dex: 25, variant: 'not-a-variant', found: false, addedAt: 1 },
      { dex: 'not-a-number', variant: 'shiny', found: false, addedAt: 1 },
      null,
      'not-a-target',
      { dex: 1_000_000, variant: 'lucky', found: false, addedAt: 1 },
    ]);

    expect(sanitized).toEqual([shinyBulbasaur]);
  });

  it('normalizes a valid target into a safe shape', () => {
    expect(
      sanitizeHunts([
        { dex: 25.9, variant: 'hundo', found: 'yes', addedAt: '12' },
      ]),
    ).toEqual([{ dex: 25, variant: 'hundo', found: false, addedAt: 12 }]);
  });

  it('keeps the stored target limit bounded', () => {
    const many = Array.from({ length: HUNT_TARGET_LIMIT + 12 }, (_, index) => ({
      dex: (index % 2_000) + 1,
      variant: HUNT_VARIANTS[Math.floor(index / 2_000) % HUNT_VARIANTS.length]!.id,
      found: false,
      addedAt: index,
    }));
    const sanitized = sanitizeHunts(many);
    expect(sanitized).toHaveLength(HUNT_TARGET_LIMIT);
    expect(sanitized.at(-1)?.dex).toBe(1_000);
  });
});

describe('hunt chip cycle', () => {
  it('cycles untracked → wanted → found → removed', () => {
    const wanted = cycleHunt([], 25, 'lucky', 500);
    expect(wanted).toEqual([{ dex: 25, variant: 'lucky', found: false, addedAt: 500 }]);

    const found = cycleHunt(wanted, 25, 'lucky', 600);
    expect(found[0]?.found).toBe(true);
    expect(found[0]?.addedAt).toBe(500);

    expect(cycleHunt(found, 25, 'lucky', 700)).toEqual([]);
  });

  it('does not disturb other species or variants', () => {
    const state = [
      shinyBulbasaur,
      { dex: 25, variant: 'hundo', found: false, addedAt: 200 },
    ];
    expect(cycleHunt(state, 25, 'lucky', 300)).toEqual([
      shinyBulbasaur,
      { dex: 25, variant: 'hundo', found: false, addedAt: 200 },
      { dex: 25, variant: 'lucky', found: false, addedAt: 300 },
    ]);
  });
});

describe('found state and queries', () => {
  it('marks a target found without changing its identity', () => {
    const next = setHuntFound([shinyBulbasaur], 1, 'shiny', true);
    expect(next).toEqual([{ ...shinyBulbasaur, found: true }]);
    expect(findHunt(next, 1, 'shiny')?.found).toBe(true);
  });

  it('returns only the targets for one dex', () => {
    const state = [
      shinyBulbasaur,
      { dex: 1, variant: 'lucky', found: true, addedAt: 101 },
      { dex: 25, variant: 'hundo', found: false, addedAt: 200 },
    ];
    expect(huntsForDex(state, 1)).toHaveLength(2);
    expect(huntsForDex(state, 25)).toEqual([
      { dex: 25, variant: 'hundo', found: false, addedAt: 200 },
    ]);
  });
});

describe('hunt summary', () => {
  it('counts targets, wanted, found and each variant', () => {
    const state: HuntTarget[] = [
      shinyBulbasaur,
      { dex: 1, variant: 'lucky', found: true, addedAt: 101 },
      { dex: 25, variant: 'hundo', found: false, addedAt: 200 },
      { dex: 25, variant: 'xxl', found: false, addedAt: 201 },
    ];
    expect(huntSummary(state)).toEqual({
      targets: 4,
      wanted: 3,
      found: 1,
      byVariant: { shiny: 1, hundo: 1, lucky: 1, xxl: 1, xxs: 0 },
    });
  });

  it('exposes every variant with a localized label', () => {
    expect(HUNT_VARIANTS.map((variant) => variant.id)).toEqual([
      'shiny',
      'hundo',
      'lucky',
      'xxl',
      'xxs',
    ]);
    expect(huntVariantLabel('shiny', 'en')).toBe('Shiny');
    expect(huntVariantLabel('shiny', 'ja')).toBe('色違い');
  });
});

describe('hunt board rules', () => {
  it('matches names, padded dex, type and the empty query', () => {
    expect(huntSearchMatches(pikachuEntry, '')).toBe(true);
    expect(huntSearchMatches(pikachuEntry, '#025')).toBe(true);
    expect(huntSearchMatches(pikachuEntry, '025')).toBe(true);
    expect(huntSearchMatches(pikachuEntry, 'ピカチュウ')).toBe(true);
    expect(huntSearchMatches(pikachuEntry, 'electric')).toBe(true);
    expect(huntSearchMatches(pikachuEntry, 'bulbasaur')).toBe(false);
  });

  it('ranks a wanted target above found-only and untracked species', () => {
    expect(huntBoardRank([])).toBe(0);
    expect(huntBoardRank([{ ...shinyBulbasaur, found: true }])).toBe(1);
    expect(huntBoardRank([shinyBulbasaur])).toBe(2);
  });
});
