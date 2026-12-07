import type { CupRules, GameEvent, OwnedPokemon, RaidBoss, TypeName } from '@pt/engine';

/** Fixed windows keep the fixture bundle deterministic for tests and screenshots. */
export const ROTATION_START = Date.UTC(2026, 10, 27, 0, 0, 0);
export const ROTATION_END = Date.UTC(2026, 11, 4, 23, 59, 0);
export const RAID_HOUR_START = Date.UTC(2026, 11, 2, 18, 0, 0);
export const RAID_HOUR_END = Date.UTC(2026, 11, 2, 19, 0, 0);
export const WEEKEND_START = Date.UTC(2026, 11, 12, 0, 0, 0);
export const WEEKEND_END = Date.UTC(2026, 11, 14, 23, 59, 0);
export const MAX_WINDOW_START = Date.UTC(2026, 11, 1, 0, 0, 0);
export const MAX_WINDOW_END = Date.UTC(2026, 11, 3, 23, 59, 0);

export interface BossSeed {
  formId: string;
  tier: number;
  kind: RaidBoss['kind'];
  window: 'rotation' | 'raid_hour' | 'weekend' | 'max';
}

/**
 * A sample rotation, not a claim about the live game. The shape is the point:
 * normal, mega, primal, elite, shadow and max all flow through one boss table.
 */
export const BOSS_SEEDS: readonly BossSeed[] = [
  { formId: 'mewtwo', tier: 5, kind: 'normal', window: 'rotation' },
  { formId: 'rayquaza', tier: 5, kind: 'normal', window: 'rotation' },
  { formId: 'groudon', tier: 5, kind: 'normal', window: 'rotation' },
  { formId: 'kyogre', tier: 5, kind: 'normal', window: 'rotation' },
  { formId: 'dialga', tier: 5, kind: 'normal', window: 'rotation' },
  { formId: 'palkia', tier: 5, kind: 'normal', window: 'rotation' },
  { formId: 'giratina_altered', tier: 5, kind: 'normal', window: 'rotation' },
  { formId: 'reshiram', tier: 5, kind: 'normal', window: 'rotation' },
  { formId: 'zekrom', tier: 5, kind: 'normal', window: 'rotation' },
  { formId: 'kyurem', tier: 5, kind: 'normal', window: 'rotation' },
  { formId: 'landorus_therian', tier: 5, kind: 'normal', window: 'rotation' },
  { formId: 'genesect', tier: 5, kind: 'normal', window: 'rotation' },
  { formId: 'mewtwo', tier: 5, kind: 'elite', window: 'raid_hour' },
  { formId: 'charizard_mega_y', tier: 6, kind: 'mega', window: 'rotation' },
  { formId: 'venusaur_mega', tier: 6, kind: 'mega', window: 'rotation' },
  { formId: 'gengar_mega', tier: 6, kind: 'mega', window: 'rotation' },
  { formId: 'salamence_mega', tier: 6, kind: 'mega', window: 'rotation' },
  { formId: 'garchomp_mega', tier: 6, kind: 'mega', window: 'weekend' },
  { formId: 'kyogre_primal', tier: 6, kind: 'primal', window: 'weekend' },
  { formId: 'groudon_primal', tier: 6, kind: 'primal', window: 'weekend' },
  { formId: 'machamp', tier: 3, kind: 'normal', window: 'rotation' },
  { formId: 'gengar', tier: 3, kind: 'normal', window: 'rotation' },
  { formId: 'alakazam', tier: 3, kind: 'normal', window: 'rotation' },
  { formId: 'rhyperior', tier: 3, kind: 'normal', window: 'rotation' },
  { formId: 'togekiss', tier: 3, kind: 'normal', window: 'rotation' },
  { formId: 'gardevoir', tier: 3, kind: 'normal', window: 'rotation' },
  { formId: 'bulbasaur', tier: 1, kind: 'normal', window: 'rotation' },
  { formId: 'charmander', tier: 1, kind: 'normal', window: 'rotation' },
  { formId: 'squirtle', tier: 1, kind: 'normal', window: 'rotation' },
  { formId: 'pikachu', tier: 1, kind: 'normal', window: 'rotation' },
  { formId: 'mewtwo_shadow', tier: 5, kind: 'shadow', window: 'weekend' },
  { formId: 'snorlax', tier: 6, kind: 'max', window: 'max' },
  { formId: 'charizard', tier: 6, kind: 'max', window: 'max' },
];

export const EVENTS: readonly GameEvent[] = [
  {
    id: 'winter-season-2026',
    nameEn: 'Winter Season',
    nameJa: 'ウィンターシーズン',
    startsAt: Date.UTC(2026, 10, 25),
    endsAt: Date.UTC(2027, 1, 25),
    bonuses: ['Seasonal GO Pass', 'Increased Ice-type spawns', 'Remote raid cap lifted during event windows'],
    featuredFormIds: ['snover', 'vanillite', 'cryogonal', 'swinub'],
    featuredBossIds: [],
    kind: 'season',
    notesEn: 'The season sets the baseline spawn pool and the GO Pass track.',
    notesJa: 'シーズンごとの出現傾向とGOパスの基準になります。',
  },
  {
    id: 'holiday-horizons-2026',
    nameEn: 'Holiday Horizons',
    nameJa: 'ホリデーホライズン',
    startsAt: Date.UTC(2026, 11, 1),
    endsAt: Date.UTC(2026, 11, 8, 23, 59),
    bonuses: ['2× catch Stardust', 'Delibird and Cetoddle spawns', 'Event-themed 5 km eggs'],
    featuredFormIds: ['delibird', 'cetoddle', 'pikachu', 'snorlax'],
    featuredBossIds: ['charizard_mega_y__mega__t6'],
    kind: 'event',
    notesEn: 'Ice and festive spawns; the Mega Charizard Y rotation is live all week.',
    notesJa: '氷タイプとイベント限定ポケモンが出現。メガリザードンYが週を通してレイドに登場。',
  },
  {
    id: 'raid-hour-mewtwo',
    nameEn: 'Raid Hour: Mewtwo',
    nameJa: 'レイドアワー：ミュウツー',
    startsAt: RAID_HOUR_START,
    endsAt: RAID_HOUR_END,
    bonuses: ['Every gym hosts Mewtwo for one hour'],
    featuredFormIds: [],
    featuredBossIds: ['mewtwo__elite__t5'],
    kind: 'raid_hour',
    notesEn: 'Elite raid hour. Weather and lobby size decide whether a duo is realistic.',
    notesJa: 'エリートレイドアワー。天候と人数で2人討伐が可能か変わります。',
  },
  {
    id: 'community-day-sprigatito',
    nameEn: 'Community Day: Sprigatito',
    nameJa: 'コミュニティ・デイ：ニャオハ',
    startsAt: Date.UTC(2026, 11, 5, 14),
    endsAt: Date.UTC(2026, 11, 5, 17),
    bonuses: ['Increased Sprigatito spawns', '3× catch XP', 'Exclusive charged move on evolution'],
    featuredFormIds: ['sprigatito', 'floragato', 'meowscarada'],
    featuredBossIds: [],
    kind: 'community_day',
    notesEn: 'Three hours only. The exclusive move changes the PvP rank of the final evolution.',
    notesJa: '3時間限定。限定わざにより最終進化のPvP順位が変わります。',
  },
  {
    id: 'spotlight-pikachu',
    nameEn: 'Spotlight Hour: Pikachu',
    nameJa: 'スポットライトアワー：ピカチュウ',
    startsAt: Date.UTC(2026, 11, 8, 18),
    endsAt: Date.UTC(2026, 11, 8, 19),
    bonuses: ['Pikachu spawns everywhere', '2× transfer Candy'],
    featuredFormIds: ['pikachu', 'raichu'],
    featuredBossIds: [],
    kind: 'spotlight_hour',
    notesEn: 'A transfer-Candy hour, which pairs with the trash report.',
    notesJa: '送りCandy2倍の時間。ゴミレポートと相性が良いです。',
  },
  {
    id: 'max-battle-weekend',
    nameEn: 'Max Battle Weekend',
    nameJa: 'マックスバトルウィークエンド',
    startsAt: WEEKEND_START,
    endsAt: WEEKEND_END,
    bonuses: ['More Power Spots', 'Gigantamax-capable bosses', 'Increased Max Particles'],
    featuredFormIds: ['snorlax', 'charizard'],
    featuredBossIds: ['snorlax__max__t6', 'charizard__max__t6'],
    kind: 'event',
    notesEn: 'Max battles use a different HP pool and are excluded from normal party scoring.',
    notesJa: 'マックスバトルはHPが異なるため、通常のパーティ評価とは分けて扱います。',
  },
];

export function buildCups(rankings: Record<string, string[]>, formIds: Set<string>): CupRules[] {
  const pick = (cap: string, count = 20): string[] =>
    (rankings[cap] ?? []).filter((id) => formIds.has(id)).slice(0, count);

  const greatMeta = pick('1500');
  const ultraMeta = pick('2500');
  const masterMeta = pick('10000');

  return [
    {
      id: 'great-league',
      nameEn: 'Great League',
      nameJa: 'スーパーリーグ',
      league: 'great',
      cpCap: 1500,
      allowedTypes: null,
      bannedFormIds: [],
      bannedSpeciesIds: [],
      metaFormIds: greatMeta,
      startsAt: Date.UTC(2026, 11, 1),
      endsAt: Date.UTC(2026, 11, 15),
    },
    {
      id: 'ultra-league',
      nameEn: 'Ultra League',
      nameJa: 'ハイパーリーグ',
      league: 'ultra',
      cpCap: 2500,
      allowedTypes: null,
      bannedFormIds: [],
      bannedSpeciesIds: [],
      metaFormIds: ultraMeta,
      startsAt: Date.UTC(2026, 11, 1),
      endsAt: Date.UTC(2026, 11, 15),
    },
    {
      id: 'master-league',
      nameEn: 'Master League',
      nameJa: 'マスターリーグ',
      league: 'master',
      cpCap: 100000,
      allowedTypes: null,
      bannedFormIds: [],
      bannedSpeciesIds: [],
      metaFormIds: masterMeta,
      startsAt: Date.UTC(2026, 11, 1),
      endsAt: Date.UTC(2026, 11, 15),
    },
    {
      id: 'holiday-cup',
      nameEn: 'Holiday Cup',
      nameJa: 'ホリデーカップ',
      league: 'great',
      cpCap: 1500,
      allowedTypes: ['ice', 'fairy', 'normal', 'grass', 'water'] as TypeName[],
      bannedFormIds: [],
      bannedSpeciesIds: [],
      metaFormIds: greatMeta.filter((id) => formIds.has(id)).slice(0, 20),
      startsAt: Date.UTC(2026, 11, 1),
      endsAt: Date.UTC(2026, 11, 8),
    },
    {
      id: 'great-league-remix',
      nameEn: 'Great League Remix',
      nameJa: 'スーパーリーグリミックス',
      league: 'great',
      cpCap: 1500,
      allowedTypes: null,
      bannedFormIds: [],
      bannedSpeciesIds: greatMeta.slice(0, 20).map((id) => id.replace(/_(shadow|mega.*|alolan|galarian|hisuian|paldean)$/, '')),
      metaFormIds: greatMeta.slice(20, 40).filter((id) => formIds.has(id)),
      startsAt: Date.UTC(2026, 11, 8),
      endsAt: Date.UTC(2026, 11, 15),
    },
  ];
}

/** A deterministic demo box for the web preview and the empty-state screenshots. */
export function demoBox(now: number): OwnedPokemon[] {
  const seeds: Array<[string, number, number, number, number, number, string, string, string[]]> = [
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
    ['gengar', 2500, 72, 15, 15, 15, 'SHADOW_CLAW', 'SHADOW_BALL', ['raid', 'mega']],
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
  return seeds.map(([formId, cp, levelX2, ivAtk, ivDef, ivSta, fastMove, chargedMove, tags], index) => ({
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
