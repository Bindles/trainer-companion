import { describe, expect, it } from 'vitest';
import { normalise } from '../src/normalise.js';
import type { PvpokeGamemaster, PvpokeMove, PvpokePokemon } from '../src/schema.js';

function mon(overrides: Partial<PvpokePokemon> & Pick<PvpokePokemon, 'speciesId' | 'dex'>): PvpokePokemon {
  return {
    speciesName: overrides.speciesId,
    baseStats: { atk: 100, def: 100, hp: 100 },
    types: ['normal'],
    fastMoves: [],
    chargedMoves: [],
    released: true,
    labels: undefined,
    ...overrides,
  } as PvpokePokemon;
}

function move(overrides: Partial<PvpokeMove> & Pick<PvpokeMove, 'moveId'>): PvpokeMove {
  return {
    name: overrides.moveId,
    type: 'normal',
    power: 50,
    energy: 50,
    energyGain: 0,
    cooldown: 1000,
    turns: 2,
    ...overrides,
  };
}

describe('catalogue normalisation', () => {
  it('keeps valid forms/moves, maps names, default IVs and inherited traits', () => {
    const pvpoke: PvpokeGamemaster = {
      timestamp: '2026-12-17',
      moves: [
        move({ moveId: 'QUICK', name: 'Quick', power: 5, energy: 0, energyGain: 8 }),
        move({ moveId: 'CHARGE', name: 'Charge', type: 'fire', power: 80, energy: 50, cooldown: 2000 }),
        move({ moveId: 'NO_PVE' }),
        move({ moveId: 'BAD_TYPE', type: '???' }),
        move({ moveId: 'NAN_POWER' }),
      ],
      pokemon: [
        mon({
          dex: 1,
          speciesId: 'bulbasaur',
          speciesName: 'Bulbasaur',
          baseStats: { atk: 118, def: 111, hp: 128 },
          types: ['grass', 'poison', 'not-a-type'],
          fastMoves: ['QUICK', 'CHARGE', 'NO_PVE'],
          chargedMoves: ['CHARGE', 'QUICK', 'NO_PVE'],
          defaultIVs: {
            '1500': [20, 0, 15, 15],
            '2500': [30, 1, 2, 3],
            '10000': [40, 15, 15, 15],
          },
        }),
        mon({
          dex: 1,
          speciesId: 'bulbasaur_shadow',
          speciesName: 'Bulbasaur (Shadow)',
          types: ['grass', 'poison'],
        }),
        mon({ dex: 705, speciesId: 'sliggoo', speciesName: 'Sliggoo', types: ['dragon'] }),
        mon({
          dex: 705,
          speciesId: 'sliggoo_hisuian',
          speciesName: 'Sliggoo (Hisuian)',
          types: ['steel', 'dragon'],
        }),
        mon({
          dex: 2,
          speciesId: 'future_form',
          speciesName: 'Future (Unknown)',
          types: ['???'],
        }),
        mon({ dex: 3, speciesId: 'unreleased', released: false }),
      ],
    };
    const pve = {
      fullLevelCpms: [0.5],
      upgrade: { candyCost: [], stardustCost: [], xlCandyCost: [] },
      moves: {
        QUICK_FAST: { id: 'QUICK_FAST', type: 'normal', power: 5, durationMs: 500, energyDelta: 8 },
        CHARGE: { id: 'CHARGE', type: 'fire', power: 80, durationMs: 2000, energyDelta: -50 },
        BAD_TYPE: { id: 'BAD_TYPE', type: '???', power: 50, durationMs: 1000, energyDelta: -50 },
        NAN_POWER_FAST: { id: 'NAN_POWER_FAST', type: 'normal', power: Number.NaN, durationMs: 500, energyDelta: 5 },
      },
    };
    const evolution = {
      forms: {
        bulbasaur: {
          buddyKm: 3,
          genderRate: 1,
          evolvesTo: [{ to: 'ivysaur', candy: 25 }],
        },
        sliggoo: { buddyKm: 5, genderRate: 4 },
      },
    };
    const result = normalise(pvpoke, pve, { '1': 'フシギダネ' }, evolution);
    expect(result.moves.map((entry) => [entry.id, entry.isFast, entry.energyDelta])).toEqual([
      ['QUICK', true, 8],
      ['CHARGE', false, -50],
    ]);
    expect(result.warnings).toHaveLength(3);

    const bulbasaur = result.forms.find((form) => form.id === 'bulbasaur')!;
    expect(bulbasaur).toMatchObject({
      nameEn: 'Bulbasaur',
      nameJa: 'フシギダネ',
      type1: 'grass',
      type2: 'poison',
      buddyKm: 3,
      genderRate: 1,
      fastMoves: ['QUICK'],
      chargedMoves: ['CHARGE'],
      defaultIvs: {
        great: { level: 20, atk: 0, def: 15, sta: 15 },
        ultra: { level: 30, atk: 1, def: 2, sta: 3 },
        master: { level: 40, atk: 15, def: 15, sta: 15 },
      },
    });
    expect(bulbasaur.evolvesTo).toEqual([{ to: 'ivysaur', candy: 25 }]);

    const shadow = result.forms.find((form) => form.id === 'bulbasaur_shadow')!;
    expect(shadow).toMatchObject({ nameJa: 'フシギダネ（シャドウ）', isShadow: true });
    expect(shadow.buddyKm).toBeUndefined();
    expect(shadow.genderRate).toBeUndefined();

    const hisuian = result.forms.find((form) => form.id === 'sliggoo_hisuian')!;
    expect(hisuian).toMatchObject({ buddyKm: 5, genderRate: 4 });

    const future = result.forms.find((form) => form.id === 'future_form')!;
    expect(future).toMatchObject({ nameJa: 'Future（Unknown）', type1: 'normal', type2: null });
    expect(result.forms.some((form) => form.id === 'unreleased')).toBe(false);
  });
});
