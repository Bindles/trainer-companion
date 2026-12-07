import { readFileSync } from 'node:fs';
import type { Catalogue, OwnedPokemon, PartyResult, PartySlot } from '../src/index.js';
import { presetConfig } from '../src/index.js';

export const bundle = JSON.parse(
  readFileSync(new URL('../../data/out/bundle.v1.json', import.meta.url), 'utf8'),
) as Catalogue;

export const forms = new Map(bundle.forms.map((f) => [f.id, f]));
export const moves = new Map(bundle.moves.map((m) => [m.id, m]));

export function owned(overrides: Partial<OwnedPokemon> & { formId: string }): OwnedPokemon {
  return {
    id: `mon-${Math.random().toString(36).slice(2, 10)}`,
    nickname: null,
    cp: 1500,
    levelX2: 80,
    ivAtk: 15,
    ivDef: 15,
    ivSta: 15,
    fastMove: null,
    chargedMove: null,
    caughtAt: null,
    flags: {
      lucky: false,
      shadow: false,
      purified: false,
      bestBuddy: false,
      favourite: false,
      shiny: false,
      legendary: false,
      mythical: false,
    },
    tags: [],
    notes: null,
    scanId: null,
    createdAt: 1,
    updatedAt: 1,
    deletedAt: null,
    ...overrides,
  };
}

export function syntheticParty(seed: number): PartyResult {
  const slots: PartySlot[] = Array.from({ length: 6 }, (_, index) => ({
    pokemonId: `p-${seed}-${index}`,
    formId: ['garchomp', 'mewtwo', 'rayquaza', 'kyogre', 'groudon', 'machamp'][index]!,
    levelX2: 60 + ((seed + index) % 40),
    fastMove: 'DRAGON_TAIL',
    chargedMove: 'OUTRAGE',
    dps: 20 + seed / 100 + index,
    tdo: 500 + seed + index * 10,
    damageShare: 16.6,
    ivs: { atk: 15, def: 14, sta: 13 },
    cp: 3000 + seed,
    powerUpDust: 0,
    powerUpCandy: 0,
    powerUpXl: 0,
    reasons: ['test'],
  }));
  return {
    bossId: `boss-${seed}`,
    bossFormId: 'mewtwo',
    config: presetConfig(seed % 2 === 0 ? 'party_of_3' : 'remote_lobby_of_6'),
    slots,
    partyDps: 150,
    partyTdo: 3500,
    partyHp: 900,
    verdict: {
      ttwSeconds: 180,
      firstPartyCoverage: 100,
      playersNeeded: 3,
      faintsExpected: 2,
      relobbies: 0,
      label: 'comfortable',
      headline: 'Comfortable',
      advice: 'No changes needed.',
    },
    bestCaseTtwSeconds: 160,
    worstBossMoveset: { fast: 'PSYCHO_CUT', charged: 'PSYSTRIKE' },
    warnings: [],
    configSentence: '3 players, in person',
    generatedAt: 1_800_000_000_000,
  };
}
