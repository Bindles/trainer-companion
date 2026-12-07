import type { FriendshipLevel, TypeName, Weather } from './types.js';

/**
 * Attacking-type effectiveness, as multipliers rather than steps, because the
 * game's "immunity" is not zero: a single immunity is 0.390625 (two resist
 * steps) and a stacked one is 0.244140625.
 */
export const TYPE_CHART: Readonly<Record<TypeName, Readonly<Partial<Record<TypeName, number>>>>> = {
  normal: { rock: 0.625, ghost: 0.390625, steel: 0.625 },
  fire: { fire: 0.625, water: 0.625, grass: 1.6, ice: 1.6, bug: 1.6, rock: 0.625, dragon: 0.625, steel: 1.6 },
  water: { fire: 1.6, water: 0.625, grass: 0.625, ground: 1.6, rock: 1.6, dragon: 0.625 },
  electric: { water: 1.6, electric: 0.625, grass: 0.625, ground: 0.390625, flying: 1.6, dragon: 0.625 },
  grass: {
    fire: 0.625, water: 1.6, grass: 0.625, poison: 0.625, ground: 1.6, flying: 0.625,
    bug: 0.625, rock: 1.6, dragon: 0.625, steel: 0.625,
  },
  ice: { fire: 0.625, water: 0.625, grass: 1.6, ice: 0.625, ground: 1.6, flying: 1.6, dragon: 1.6, steel: 0.625 },
  fighting: {
    normal: 1.6, ice: 1.6, poison: 0.625, flying: 0.625, psychic: 0.625, bug: 0.625,
    rock: 1.6, ghost: 0.390625, dark: 1.6, steel: 1.6, fairy: 0.625,
  },
  poison: { grass: 1.6, poison: 0.625, ground: 0.625, rock: 0.625, ghost: 0.625, steel: 0.390625, fairy: 1.6 },
  ground: { fire: 1.6, electric: 1.6, grass: 0.625, poison: 1.6, flying: 0.390625, bug: 0.625, rock: 1.6, steel: 1.6 },
  flying: { electric: 0.625, grass: 1.6, fighting: 1.6, bug: 1.6, rock: 0.625, steel: 0.625 },
  psychic: { fighting: 1.6, poison: 1.6, psychic: 0.625, dark: 0.390625, steel: 0.625 },
  bug: {
    fire: 0.625, grass: 1.6, fighting: 0.625, poison: 0.625, flying: 0.625,
    psychic: 1.6, ghost: 0.625, dark: 1.6, steel: 0.625, fairy: 0.625,
  },
  rock: { fire: 1.6, ice: 1.6, fighting: 0.625, ground: 0.625, flying: 1.6, bug: 1.6, steel: 0.625 },
  ghost: { normal: 0.390625, psychic: 1.6, ghost: 1.6, dark: 0.625 },
  dragon: { dragon: 1.6, steel: 0.625, fairy: 0.390625 },
  dark: { fighting: 0.625, psychic: 1.6, ghost: 1.6, dark: 0.625, fairy: 0.625 },
  steel: { fire: 0.625, water: 0.625, electric: 0.625, ice: 1.6, rock: 1.6, steel: 0.625, fairy: 1.6 },
  fairy: { fire: 0.625, fighting: 1.6, poison: 0.625, dragon: 1.6, dark: 1.6, steel: 0.625 },
};

export const WEATHER_BOOSTED_TYPES: Readonly<Record<Weather, readonly TypeName[]>> = {
  sunny: ['grass', 'ground', 'fire'],
  clear: ['grass', 'ground', 'fire'],
  rainy: ['water', 'electric', 'bug'],
  partly_cloudy: ['normal', 'rock'],
  cloudy: ['fairy', 'poison', 'fighting'],
  windy: ['dragon', 'flying', 'psychic'],
  snow: ['ice', 'steel'],
  fog: ['dark', 'ghost'],
  none: [],
};

export const WEATHER_LABEL: Readonly<Record<Weather, { en: string; ja: string }>> = {
  sunny: { en: 'Sunny', ja: '晴れ' },
  clear: { en: 'Clear', ja: '快晴' },
  rainy: { en: 'Rainy', ja: '雨' },
  partly_cloudy: { en: 'Partly cloudy', ja: '曇り時々晴れ' },
  cloudy: { en: 'Cloudy', ja: '曇り' },
  windy: { en: 'Windy', ja: '強風' },
  snow: { en: 'Snow', ja: '雪' },
  fog: { en: 'Fog', ja: '霧' },
  none: { en: 'No boost', ja: 'ブーストなし' },
};

/** Good, Great, Ultra, Best, and the 2026 "Forever" tier. */
export const FRIENDSHIP_MULTIPLIER: Readonly<Record<FriendshipLevel, number>> = {
  none: 1,
  good: 1.03,
  great: 1.05,
  ultra: 1.07,
  best: 1.1,
  forever: 1.12,
};

export const FRIENDSHIP_LABEL: Readonly<Record<FriendshipLevel, { en: string; ja: string }>> = {
  none: { en: 'not friends', ja: 'フレンドなし' },
  good: { en: 'Good Friends', ja: 'グッドフレンド' },
  great: { en: 'Great Friends', ja: 'グレートフレンド' },
  ultra: { en: 'Ultra Friends', ja: 'ウルトラフレンド' },
  best: { en: 'Best Friends', ja: 'ベストフレンド' },
  forever: { en: 'Forever Friends', ja: 'フォーエバーフレンド' },
};

export const STAB = 1.2;
export const SUPER_EFFECTIVE = 1.6;
export const NOT_VERY_EFFECTIVE = 0.625;
export const WEATHER_BOOST = 1.2;
export const SHADOW_ATTACK = 1.2;
export const SHADOW_DEFENCE = 0.833;
export const MEGA_SAME_TYPE = 1.3;
export const MEGA_ALL_TYPES = 1.1;

/** Fast attacks needed to fill the Party Power meter, by party size. */
export const PARTY_POWER_FAST_ATTACKS: Readonly<Record<number, number>> = { 2: 18, 3: 9, 4: 6 };

/**
 * Remote damage is reduced, and the exact factor changes with events. The
 * engine uses a labelled estimate and never pretends it is exact; the UI
 * surfaces the number in Settings.
 */
export const REMOTE_ATTACK_PENALTY = 0.9;

/** A raid is lost when the 300-second timer expires. */
export const RAID_TIMER_SECONDS = 300;
/** Seconds lost to a full-party relobby. */
export const RELOBBY_SECONDS = 12;
/** Seconds lost to a single faint, before the next attacker enters. */
export const SWAP_SECONDS = 1;

export const MAX_LEVEL_X2 = 100;
export const MAX_BATTLE_LEVEL_X2 = 102;
export const MIN_LEVEL_X2 = 2;

/** PokeMiners `POKEMON_UPGRADE_SETTINGS`, per level (both half-steps). */
export const STARDUST_COST: readonly number[] = [
  200, 200, 400, 400, 600, 600, 800, 800, 1000, 1000,
  1300, 1300, 1600, 1600, 1900, 1900, 2200, 2200, 2500, 2500,
  3000, 3000, 3500, 3500, 4000, 4000, 4500, 4500, 5000, 5000,
  6000, 6000, 7000, 7000, 8000, 8000, 9000, 9000, 10000, 10000,
  11000, 11000, 12000, 12000, 13000, 13000, 14000, 14000, 15000,
];

export const CANDY_COST: readonly number[] = [
  1, 1, 1, 1, 1, 1, 1, 1, 1, 1,
  2, 2, 2, 2, 2, 2, 2, 2, 2, 2,
  3, 3, 3, 3, 3,
  4, 4, 4, 4, 4,
  6, 6,
  8, 8,
  10, 10,
  12, 12,
  15,
  0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
];

export const XL_CANDY_COST: readonly number[] = [10, 10, 12, 12, 15, 15, 17, 17, 20, 20];

export const SHADOW_POWERUP_MULTIPLIER = 1.2;
export const PURIFIED_POWERUP_MULTIPLIER = 0.9;

/** Every league's CP cap; Master has none. */
export const LEAGUE_CAP: Readonly<Record<'great' | 'ultra' | 'master', number>> = {
  great: 1500,
  ultra: 2500,
  master: Infinity,
};

export const LEAGUE_LABEL: Readonly<Record<'great' | 'ultra' | 'master', { en: string; ja: string }>> = {
  great: { en: 'Great League', ja: 'スーパーリーグ' },
  ultra: { en: 'Ultra League', ja: 'ハイパーリーグ' },
  master: { en: 'Master League', ja: 'マスターリーグ' },
};

export const BEST_BUDDY_LEVEL_BONUS_X2 = 2;

/** Accuracy of the appraisal bar is quantised to this many IV points. */
export const IV_MAX = 15;
export const IV_STEPS = 16;
