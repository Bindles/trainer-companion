import { describe, expect, it } from 'vitest';
import { EMPTY_FLAGS, type OwnedPokemon } from '@pt/engine';
import { triageCacheKey } from '../src/triage-cache.js';

const mon: OwnedPokemon = {
  id: 'ordinary',
  formId: 'azumarill',
  nickname: null,
  cp: 1490,
  levelX2: 80,
  ivAtk: 0,
  ivDef: 15,
  ivSta: 15,
  fastMove: null,
  chargedMove: null,
  caughtAt: null,
  flags: { ...EMPTY_FLAGS },
  tags: [],
  notes: null,
  scanId: null,
  createdAt: 1,
  updatedAt: 1,
  deletedAt: null,
};

describe('triage cache key', () => {
  it('separates two otherwise identical Pokémon by identity and flags', () => {
    const lucky: OwnedPokemon = {
      ...mon,
      id: 'lucky',
      flags: { ...mon.flags, lucky: true },
    };
    expect(triageCacheKey(mon, 2)).not.toBe(triageCacheKey(lucky, 2));
    expect(triageCacheKey(mon, 2)).not.toBe(triageCacheKey({ ...mon, id: 'other' }, 2));
    expect(triageCacheKey(mon, 2)).not.toBe(triageCacheKey({ ...mon, updatedAt: 2 }, 2));
  });

  it('separates species-count changes that affect the only-copy guardrail', () => {
    expect(triageCacheKey(mon, 1)).not.toBe(triageCacheKey(mon, 2));
  });
});
