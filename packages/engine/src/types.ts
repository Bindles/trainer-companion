/**
 * Domain types. Everything the engine touches is plain data: no React, no
 * platform calls, no network, no clock reads. The caller supplies the clock.
 */

export const TYPES = [
  'normal',
  'fire',
  'water',
  'electric',
  'grass',
  'ice',
  'fighting',
  'poison',
  'ground',
  'flying',
  'psychic',
  'bug',
  'rock',
  'ghost',
  'dragon',
  'dark',
  'steel',
  'fairy',
] as const;

export type TypeName = (typeof TYPES)[number];

export type Weather =
  | 'clear'
  | 'sunny'
  | 'rainy'
  | 'partly_cloudy'
  | 'cloudy'
  | 'windy'
  | 'snow'
  | 'fog'
  | 'none';

export type LeagueId = 'great' | 'ultra' | 'master';

export interface Stats {
  atk: number;
  def: number;
  sta: number;
}

export interface Ivs {
  atk: number;
  def: number;
  sta: number;
}

export type PokemonFlags = {
  lucky: boolean;
  shadow: boolean;
  purified: boolean;
  bestBuddy: boolean;
  favourite: boolean;
  shiny: boolean;
  legendary: boolean;
  mythical: boolean;
};

export const EMPTY_FLAGS: PokemonFlags = {
  lucky: false,
  shadow: false,
  purified: false,
  bestBuddy: false,
  favourite: false,
  shiny: false,
  legendary: false,
  mythical: false,
};

/** A species/form as published in the catalogue bundle. */
export interface Form {
  id: string;
  speciesId: string;
  dex: number;
  nameEn: string;
  nameJa: string;
  type1: TypeName;
  type2: TypeName | null;
  base: Stats;
  isShadow: boolean;
  isMega: boolean;
  isPrimal: boolean;
  released: boolean;
  /** Legal fast moves, as move ids from the catalogue. */
  fastMoves: string[];
  /** Legal charged moves, as move ids from the catalogue. */
  chargedMoves: string[];
  /** PvPoke's default best spread per cap, useful for sanity checks. */
  defaultIvs?: Partial<Record<LeagueId, { level: number; atk: number; def: number; sta: number }>>;
}

export interface Move {
  id: string;
  name: string;
  type: TypeName;
  /** PvE power from the game master. */
  power: number;
  /** Milliseconds. */
  durationMs: number;
  /** Positive for fast moves, negative for charged moves. */
  energyDelta: number;
  isFast: boolean;
}

/** A raid boss as published in the bundle. */
export interface RaidBoss {
  id: string;
  formId: string;
  tier: number;
  kind: 'normal' | 'mega' | 'primal' | 'elite' | 'shadow' | 'max';
  bossCp: number;
  bossHp: number;
  bossAtk: number;
  bossDef: number;
  /** Every moveset the boss can roll. The party is ranked against the worst. */
  movesets: Array<{ fast: string; charged: string }>;
  startsAt: number;
  endsAt: number;
  weather?: Weather | null;
}

export interface GameEvent {
  id: string;
  nameEn: string;
  nameJa: string;
  startsAt: number;
  endsAt: number;
  bonuses: string[];
  /** Species that spawn or hatch during the event. */
  featuredFormIds: string[];
  /** Raid bosses live only for this event. */
  featuredBossIds: string[];
  kind: 'event' | 'season' | 'community_day' | 'raid_hour' | 'spotlight_hour';
  notesEn?: string;
  notesJa?: string;
}

export interface CupRules {
  id: string;
  nameEn: string;
  nameJa: string;
  league: LeagueId;
  cpCap: number;
  allowedTypes: TypeName[] | null;
  bannedFormIds: string[];
  bannedSpeciesIds: string[];
  /** PvPoke's meta top 20, used by the Pro cup team builder. */
  metaFormIds: string[];
  startsAt: number;
  endsAt: number;
}

export interface SourceStatus {
  id: string;
  label: string;
  fetchedAt: number | null;
  recordCount: number;
  status: 'ok' | 'stale' | 'failed';
  error?: string;
}

export interface BundleMeta {
  schemaVersion: 1;
  version: string;
  builtAt: number;
  /** Oldest successful source fetch. Drives the stale banner. */
  oldestSourceAt: number;
  /** Bosses, events and cups are curated sample content, not a live feed. */
  sampleRotation?: boolean;
  sources: SourceStatus[];
  counts: { forms: number; moves: number; bosses: number; events: number; cups: number };
  changelog?: string[];
}

export interface Catalogue {
  meta: BundleMeta;
  forms: Form[];
  moves: Move[];
  bosses: RaidBoss[];
  events: GameEvent[];
  cups: CupRules[];
}

/** One row of the user's box. Never duplicated by a feature. */
export interface OwnedPokemon {
  id: string;
  formId: string;
  nickname: string | null;
  cp: number;
  /** Half-level integer: 40 = level 20.0, 101 = level 50.5. */
  levelX2: number;
  ivAtk: number;
  ivDef: number;
  ivSta: number;
  fastMove: string | null;
  chargedMove: string | null;
  caughtAt: number | null;
  flags: PokemonFlags;
  tags: string[];
  notes: string | null;
  scanId: string | null;
  /** A local crop of the screenshot this Pokémon was scanned from, if any. */
  thumbnailUri?: string | null;
  createdAt: number;
  updatedAt: number;
  deletedAt: number | null;
}

export type PartyPresetId =
  | 'solo'
  | 'duo'
  | 'party_of_3'
  | 'remote_lobby_of_6'
  | 'raid_hour_crowd'
  | 'custom';

export type PartyMode = 'max_dps' | 'max_tdo' | 'survive_clock' | 'cheapest' | 'keep_one_each';

export type FriendshipLevel = 'none' | 'good' | 'great' | 'ultra' | 'best' | 'forever';

export type DodgeStrategy = 'none' | 'realistic' | 'perfect';

export interface LobbyConfig {
  players: number;
  remote: boolean;
  friendship: FriendshipLevel;
  /** Number of trainers in the in-game party (Party Play), 1–4. */
  partySize: number;
  partyPower: boolean;
  megaFormId: string | null;
  megaLevel: 0 | 1 | 2 | 3;
  weather: Weather;
  dodge: DodgeStrategy;
  /** Remote raider attack penalty, labelled as an estimate. */
  remotePenalty: number;
  /** A mega has already been used in this lobby, so its boost is gone. */
  megaAlreadyUsed?: boolean;
}

export interface PartyConfig {
  preset: PartyPresetId;
  lobby: LobbyConfig;
  mode: PartyMode;
  filters: {
    allowShadow: boolean;
    requireOwnedMoves: boolean;
    keepOneEach: boolean;
  };
}

export interface PartySlot {
  pokemonId: string;
  formId: string;
  levelX2: number;
  fastMove: string;
  chargedMove: string;
  dps: number;
  tdo: number;
  damageShare: number;
  ivs: Ivs;
  cp: number;
  /** Power-up cost from the current level to the level used, in dust. */
  powerUpDust: number;
  powerUpCandy: number;
  powerUpXl: number;
  reasons: string[];
}

export interface PartyVerdict {
  /** Estimated seconds to win with the configured lobby. */
  ttwSeconds: number;
  /** Fraction of the boss's HP covered before the first party wipe. */
  firstPartyCoverage: number;
  playersNeeded: number;
  faintsExpected: number;
  relobbies: number;
  label: 'comfortable' | 'tight' | 'short' | 'will_faint';
  headline: string;
  advice: string;
}

export interface PartyResult {
  bossId: string;
  bossFormId: string;
  config: PartyConfig;
  slots: PartySlot[];
  partyDps: number;
  partyTdo: number;
  partyHp: number;
  verdict: PartyVerdict;
  bestCaseTtwSeconds: number;
  worstBossMoveset: { fast: string; charged: string } | null;
  warnings: string[];
  configSentence: string;
  generatedAt: number;
}

export interface Breakpoint {
  levelX2: number;
  level: number;
  damage: number;
  dust: number;
  candy: number;
  xl: number;
}

export type KeepVerdict = 'keep' | 'pvp' | 'raid' | 'trade' | 'trash';

export interface VerdictReason {
  ruleId: string;
  weight: number;
  textEn: string;
  textJa: string;
}

export interface TriageResult {
  verdict: KeepVerdict;
  reasons: VerdictReason[];
  guardrails: string[];
  bestPvpRank: { league: LeagueId; rank: number; spread: string } | null;
  pvpRankPercent: number | null;
}

export interface SearchQuery {
  text: string;
  terms: SearchTerm[];
}

export interface SearchTerm {
  field:
    | 'iv'
    | 'level'
    | 'cp'
    | 'dex'
    | 'tag'
    | 'species'
    | 'rank'
    | 'flag'
    | 'name';
  op: '>' | '>=' | '<' | '<=' | '=' | '!';
  value: string | number | boolean;
}
