import { isHundo, ivPercent } from './iv.js';
import type { PvpRank } from './pvp.js';
import type { Form, LeagueId, OwnedPokemon } from './types.js';

/** Pokémon GO truncates nicknames at 12 characters. */
export const GAME_NICKNAME_MAX = 12;
export const NAMING_FORMAT_MAX = 48;
export const DEFAULT_NAMING_FORMAT = '{pvp}{iv}';

export type NamingPresetId = 'smart' | 'iv' | 'pvp' | 'species' | 'custom';

export interface NamingPreset {
  id: NamingPresetId;
  labelEn: string;
  labelJa: string;
  descriptionEn: string;
  descriptionJa: string;
  format: string;
}

/**
 * The smart format deliberately expands to IV-only when no spread is top-100.
 * It keeps a useful PvP marker for the Pokémon that deserve one without
 * forcing every row in the box to carry a noisy rank number.
 */
export const NAMING_PRESETS: NamingPreset[] = [
  {
    id: 'smart',
    labelEn: 'Smart IV / PvP',
    labelJa: 'スマートIV / PvP',
    descriptionEn: 'PvP rank when it is top-100, otherwise clean IVs.',
    descriptionJa: 'PvP上位100位なら順位、それ以外は個体値。',
    format: DEFAULT_NAMING_FORMAT,
  },
  {
    id: 'iv',
    labelEn: 'IV only',
    labelJa: '個体値のみ',
    descriptionEn: 'The classic 15/14/13 name, under the game limit.',
    descriptionJa: '定番の15/14/13。ゲームの文字数制限内。',
    format: '{iv}',
  },
  {
    id: 'pvp',
    labelEn: 'PvP rank + IV',
    labelJa: 'PvP順位 + 個体値',
    descriptionEn: 'League and rank for every Pokémon, plus its IVs.',
    descriptionJa: '全員にリーグ順位と個体値を付けます。',
    format: '{league}{rank} {iv}',
  },
  {
    id: 'species',
    labelEn: 'Species + IV',
    labelJa: '種族名 + 個体値',
    descriptionEn: 'Readable at a glance; may exceed the in-game limit.',
    descriptionJa: 'ひと目で分かる名前。ゲームの文字数制限を超える場合があります。',
    format: '{name} {iv}',
  },
  {
    id: 'custom',
    labelEn: 'Custom',
    labelJa: 'カスタム',
    descriptionEn: 'Build a format with the tokens below.',
    descriptionJa: '下のトークンで自由に作成。',
    format: '',
  },
];

export interface NamingToken {
  token: string;
  labelEn: string;
  labelJa: string;
}

export const NAMING_TOKENS: NamingToken[] = [
  { token: '{iv}', labelEn: 'IV spread', labelJa: '個体値' },
  { token: '{ivpct}', labelEn: 'IV %', labelJa: '個体値%' },
  { token: '{pvp}', labelEn: 'Smart PvP', labelJa: 'スマートPvP' },
  { token: '{league}', labelEn: 'League', labelJa: 'リーグ' },
  { token: '{rank}', labelEn: 'Rank', labelJa: '順位' },
  { token: '{name}', labelEn: 'Species', labelJa: '種族名' },
  { token: '{cp}', labelEn: 'CP', labelJa: 'CP' },
  { token: '{level}', labelEn: 'Level', labelJa: 'レベル' },
  { token: '{atk}', labelEn: 'ATK', labelJa: '攻撃' },
  { token: '{def}', labelEn: 'DEF', labelJa: '防御' },
  { token: '{sta}', labelEn: 'STA', labelJa: 'HP' },
  { token: '{hundo}', labelEn: 'Hundo', labelJa: '100%' },
  { token: '{shiny}', labelEn: 'Shiny', labelJa: '色違い' },
  { token: '{shadow}', labelEn: 'Shadow', labelJa: 'シャドウ' },
];

export interface NamingPvpRank {
  league: LeagueId;
  rank: PvpRank;
}

/** The best league is selected automatically; ties keep Great before Ultra. */
export function bestNamingRank(
  ranks: Partial<Record<LeagueId, PvpRank | null>> | null | undefined,
): NamingPvpRank | null {
  if (!ranks) return null;
  let best: NamingPvpRank | null = null;
  for (const league of ['great', 'ultra', 'master'] as const) {
    const rank = ranks[league];
    if (!rank) continue;
    if (
      !best ||
      rank.rank < best.rank.rank ||
      (rank.rank === best.rank.rank && rank.percentile > best.rank.percentile)
    ) {
      best = { league, rank };
    }
  }
  return best;
}

/** Whether a format needs the expensive PvP ranking pass. */
export function formatUsesPvp(format: string): boolean {
  return /\{(?:pvp|league|rank)\}/i.test(format);
}

export function normalizeNamingFormat(format: string | null | undefined): string {
  const cleaned = String(format ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, NAMING_FORMAT_MAX);
  return cleaned || DEFAULT_NAMING_FORMAT;
}

export function namingPresetFor(format: string): NamingPresetId {
  const normalized = normalizeNamingFormat(format);
  return NAMING_PRESETS.find((preset) => preset.format === normalized)?.id ?? 'custom';
}

function levelLabel(levelX2: number): string {
  return levelX2 % 2 === 0 ? String(levelX2 / 2) : (levelX2 / 2).toFixed(1);
}

const LEAGUE_CODE: Record<LeagueId, string> = { great: 'G', ultra: 'U', master: 'M' };

export interface NamingInput {
  mon: Pick<OwnedPokemon, 'ivAtk' | 'ivDef' | 'ivSta' | 'cp' | 'levelX2' | 'flags'>;
  form: Pick<Form, 'nameEn' | 'nameJa'>;
  ranks?: Partial<Record<LeagueId, PvpRank | null>> | null;
  language?: 'en' | 'ja';
  format?: string;
}

/**
 * Render one of the user's chosen formats. Unknown tokens are removed rather
 * than left as literal braces in a Pokémon nickname.
 */
export function renderPokemonName(input: NamingInput): string {
  const { mon, form, ranks, language = 'en' } = input;
  const format = normalizeNamingFormat(input.format);
  const best = bestNamingRank(ranks);
  const league = best ? LEAGUE_CODE[best.league] : '';
  const rank = best ? String(best.rank.rank) : '';
  const pvp = best && best.rank.rank <= 100 ? `${league}${rank} ` : '';
  const ivs = {
    atk: mon.ivAtk,
    def: mon.ivDef,
    sta: mon.ivSta,
  };

  const values: Record<string, string> = {
    name: language === 'ja' ? form.nameJa : form.nameEn,
    iv: `${ivs.atk}/${ivs.def}/${ivs.sta}`,
    ivpct: `${Math.round(ivPercent(ivs))}%`,
    pvp,
    league,
    rank,
    cp: String(mon.cp),
    level: levelLabel(mon.levelX2),
    atk: String(ivs.atk),
    def: String(ivs.def),
    sta: String(ivs.sta),
    hundo: isHundo(ivs) ? 'Hundo' : '',
    shiny: mon.flags.shiny ? '✨' : '',
    shadow: mon.flags.shadow ? 'S' : '',
  };

  const rendered = format.replace(/\{([a-z]+)\}/gi, (_match, token: string) => values[token.toLowerCase()] ?? '');
  return rendered.replace(/\s+/g, ' ').trim();
}
