import type { OwnedPokemon } from '@pt/engine';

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
