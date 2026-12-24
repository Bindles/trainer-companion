import { buildParty, presetConfig, type Catalogue, type OwnedPokemon, type PartyConfig } from '@pt/engine';
import type { SavedParty, ScanRecord } from './db/types';

/**
 * The preview box. Not a starter gift and not bundled into a fresh native
 * install: the web harness seeds it so every screen has something to show, and
 * the native app starts empty and asks for a first scan.
 */
export function demoBox(now: number): OwnedPokemon[] {
  const rows: Array<[string, number, number, number, number, number, string, string, string[]]> = [
    ['garchomp', 3700, 80, 15, 14, 13, 'DRAGON_TAIL', 'OUTRAGE', ['raid']],
    ['mewtwo', 4100, 80, 15, 15, 15, 'PSYCHO_CUT', 'PSYSTRIKE', ['raid', 'hundo']],
    ['rayquaza', 3900, 80, 14, 15, 15, 'DRAGON_TAIL', 'OUTRAGE', ['raid']],
    ['kyogre', 3600, 80, 15, 15, 14, 'WATERFALL', 'ORIGIN_PULSE', ['raid']],
    ['groudon', 3550, 80, 15, 14, 15, 'MUD_SHOT', 'PRECIPICE_BLADES', ['raid']],
    ['machamp', 2900, 80, 15, 15, 14, 'COUNTER', 'DYNAMIC_PUNCH', ['raid']],
    ['rhyperior', 3200, 78, 14, 15, 15, 'MUD_SLAP', 'ROCK_WRECKER', ['raid']],
    ['togekiss', 3000, 76, 15, 15, 15, 'CHARM', 'DAZZLING_GLEAM', ['pvp']],
    ['azumarill', 1490, 76, 0, 15, 15, 'BUBBLE', 'PLAY_ROUGH', ['pvp']],
    ['medicham', 1450, 80, 5, 15, 15, 'COUNTER', 'DYNAMIC_PUNCH', ['pvp']],
    ['bastiodon', 1480, 76, 0, 15, 15, 'SMACK_DOWN', 'STONE_EDGE', ['pvp']],
    ['registeel', 1490, 80, 2, 15, 15, 'LOCK_ON', 'FOCUS_BLAST', ['pvp']],
    ['gengar', 2500, 72, 15, 15, 15, 'SHADOW_CLAW', 'SHADOW_BALL', ['raid']],
    ['pikachu', 900, 60, 15, 15, 15, 'THUNDER_SHOCK', 'THUNDERBOLT', ['shiny']],
    ['snorlax', 2800, 78, 14, 15, 15, 'LICK', 'BODY_SLAM', ['defender']],
    ['gyarados', 3300, 80, 15, 15, 15, 'WATERFALL', 'HYDRO_PUMP', ['raid']],
    ['dragonite', 3400, 80, 15, 15, 14, 'DRAGON_BREATH', 'DRAGON_CLAW', ['raid']],
    ['swampert', 2600, 74, 10, 15, 15, 'MUD_SHOT', 'HYDRO_CANNON', ['pvp']],
    ['charizard', 2700, 76, 14, 15, 15, 'FIRE_SPIN', 'BLAST_BURN', ['mega']],
    ['venusaur', 2500, 74, 15, 14, 15, 'VINE_WHIP', 'FRENZY_PLANT', ['raid']],
    ['blissey', 2400, 70, 15, 15, 15, 'POUND', 'DAZZLING_GLEAM', ['gym']],
    ['tyranitar', 3500, 80, 15, 15, 14, 'BITE', 'STONE_EDGE', ['raid']],
    ['metagross', 3600, 80, 15, 15, 15, 'BULLET_PUNCH', 'METEOR_MASH', ['raid']],
    ['lucario', 2600, 74, 15, 15, 15, 'COUNTER', 'AURA_SPHERE', ['raid']],
  ];
  return rows.map(([formId, cp, levelX2, ivAtk, ivDef, ivSta, fastMove, chargedMove, tags], index) => ({
    id: `demo-${String(index + 1).padStart(3, '0')}`,
    formId,
    nickname: null,
    cp,
    levelX2,
    ivAtk,
    ivDef,
    ivSta,
    fastMove,
    chargedMove,
    caughtAt: now - index * 86_400_000,
    flags: {
      lucky: index === 5,
      shadow: false,
      purified: false,
      bestBuddy: index === 0,
      favourite: index === 1,
      shiny: index === 13,
      legendary: index < 5,
      mythical: false,
    },
    tags,
    notes: null,
    scanId: null,
    createdAt: now - index * 86_400_000,
    updatedAt: now,
    deletedAt: null,
  }));
}

/**
 * Two saved raid parties built by the real engine from the demo box. One is a
 * live query over the box; the other is a shared snapshot, so the Saved
 * parties screen shows both states without a fake screen.
 */
export function demoParties(bundle: Catalogue, now: number): SavedParty[] {
  const catalogue = {
    forms: new Map(bundle.forms.map((form) => [form.id, form])),
    moves: new Map(bundle.moves.map((move) => [move.id, move])),
  };
  const box = demoBox(now);
  const parties: SavedParty[] = [];
  const add = (
    bossId: string,
    name: string,
    preset: PartyConfig['preset'],
    frozen: boolean,
    createdAt: number,
  ) => {
    const boss = bundle.bosses.find((entry) => entry.id === bossId);
    if (!boss) return;
    const result = buildParty({ box, boss, config: presetConfig(preset), catalogue, now });
    if (result.slots.length === 0) return;
    parties.push({
      id: `demo-party-${parties.length + 1}`,
      name,
      bossFormId: result.bossFormId,
      config: result.config,
      pokemonIds: result.slots.map((slot) => slot.pokemonId),
      slots: frozen ? result.slots : [],
      frozenAt: frozen ? createdAt : null,
      createdAt,
      updatedAt: createdAt,
      deletedAt: null,
    });
  };
  add('mewtwo__normal__t5', 'Mewtwo raid hour', 'remote_lobby_of_6', false, now - 2 * 3_600_000);
  add('garchomp_mega__mega__t6', 'Garchomp Mega duo', 'duo', true, now - 26 * 3_600_000);
  return parties;
}

function demoScan(
  id: string,
  createdAt: number,
  platform: ScanRecord['platform'],
  values: {
    status: ScanRecord['status'];
    formId: string | null;
    nameEn: string | null;
    nameJa: string | null;
    cp: number | null;
    ivs: ScanRecord['result']['ivs'];
    level: number | null;
    message: string;
    savable: boolean;
  },
): ScanRecord {
  const result: ScanRecord['result'] = {
    status: values.status,
    error: values.savable ? undefined : 'ambiguous',
    message: values.message,
    profileId: 'demo-web',
    profileVersion: 1,
    formId: values.formId,
    nameEn: values.nameEn,
    nameJa: values.nameJa,
    cp: values.cp,
    levelX2: values.level === null ? null : Math.round(values.level * 2),
    level: values.level,
    ivs: values.ivs,
    bestBuddy: false,
    bars: { atk: null, def: null, sta: null },
    confidence: {
      cp: values.cp === null ? 0.4 : 0.98,
      species: values.formId === null ? 0.52 : 0.97,
      iv: values.ivs === null ? 0.4 : 0.96,
      overall: values.savable ? 0.97 : 0.55,
    },
    candidates: [],
    savable: values.savable,
  };
  return {
    id,
    createdAt,
    platform,
    profileId: 'demo-web',
    status: values.status,
    raw: values.cp === null ? 'Appraisal header crop' : `CP ${values.cp}`,
    result,
  };
}

/**
 * A short, realistic scan history: two clean reads and one rejected crop that
 * shows the review path. Everything is local sample data.
 */
export function demoScans(now: number): ScanRecord[] {
  return [
    demoScan('demo-scan-3', now - 3 * 3_600_000, 'web', {
      status: 'rejected',
      formId: null,
      nameEn: null,
      nameJa: null,
      cp: null,
      ivs: null,
      level: null,
      message: 'Two species matched this appraisal. Crop closer to the name and try again.',
      savable: false,
    }),
    demoScan('demo-scan-2', now - 3_600_000, 'android', {
      status: 'ok',
      formId: 'mewtwo',
      nameEn: 'Mewtwo',
      nameJa: 'ミュウツー',
      cp: 4100,
      ivs: { atk: 15, def: 15, sta: 15 },
      level: 40,
      message: 'Clean appraisal read.',
      savable: true,
    }),
    demoScan('demo-scan-1', now - 18 * 60_000, 'ios', {
      status: 'ok',
      formId: 'garchomp',
      nameEn: 'Garchomp',
      nameJa: 'ガブリアス',
      cp: 3700,
      ivs: { atk: 15, def: 14, sta: 13 },
      level: 40,
      message: 'Clean appraisal read.',
      savable: true,
    }),
  ];
}
