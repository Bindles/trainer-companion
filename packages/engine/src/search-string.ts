/**
 * Build strings for Pokémon GO's own inventory search box. This is not the
 * app's box query language: the game understands `&`, `!`, CP ranges, age and
 * appraisal stars, and those are the terms a trainer can paste straight into
 * the game. Keeping the builder pure makes the strings testable and means the
 * UI never hand-assembles a malformed query.
 */

export const GAME_SEARCH_FLAGS = [
  'shiny',
  'lucky',
  'shadow',
  'purified',
  'hundo',
  'threeStar',
  'zeroStar',
  'legendary',
  'mythical',
] as const;

export type GameSearchFlag = (typeof GAME_SEARCH_FLAGS)[number];

export interface GameSearchInput {
  include?: GameSearchFlag[];
  exclude?: GameSearchFlag[];
  cpMin?: number | null;
  cpMax?: number | null;
  /** `age0-7`, or `age0` for catches from the last day. */
  ageDays?: number | null;
}

export interface GameSearchPreset {
  id: string;
  labelEn: string;
  labelJa: string;
  descriptionEn: string;
  descriptionJa: string;
  input: GameSearchInput;
}

export const GAME_SEARCH_PRESETS: GameSearchPreset[] = [
  {
    id: 'shiny',
    labelEn: 'Shiny check',
    labelJa: '色違い確認',
    descriptionEn: 'Every shiny in storage.',
    descriptionJa: 'ボックス内の色違い。',
    input: { include: ['shiny'] },
  },
  {
    id: 'hundo',
    labelEn: 'Hundo check',
    labelJa: '100%確認',
    descriptionEn: 'Perfect 15/15/15 catches.',
    descriptionJa: '個体値15/15/15。',
    input: { include: ['hundo'] },
  },
  {
    id: 'pvpGreat',
    labelEn: 'Great League candidates',
    labelJa: 'グレート候補',
    descriptionEn: 'CP at or below 1500 with a 3★ appraisal.',
    descriptionJa: 'CP1500以下で3★の個体。',
    input: { cpMax: 1500, include: ['threeStar'] },
  },
  {
    id: 'recent',
    labelEn: 'Last 7 days',
    labelJa: '直近7日',
    descriptionEn: 'Review recent catches before cleanup.',
    descriptionJa: '整理前に最近の捕獲を確認。',
    input: { ageDays: 7 },
  },
  {
    id: 'shadow',
    labelEn: 'Shadow roster',
    labelJa: 'シャドウ一覧',
    descriptionEn: 'Shadow Pokémon, including ones to purify.',
    descriptionJa: 'リトレーン候補を含むシャドウ。',
    input: { include: ['shadow'] },
  },
  {
    id: 'transferReview',
    labelEn: 'Safe transfer review',
    labelJa: '送信前レビュー',
    descriptionEn: 'Low-value candidates while excluding protected variants.',
    descriptionJa: '保護対象を除外した整理候補。',
    input: {
      include: ['zeroStar'],
      exclude: ['lucky', 'shiny', 'hundo', 'legendary', 'mythical', 'shadow', 'purified'],
    },
  },
];

const FLAG_TERM: Record<GameSearchFlag, string> = {
  shiny: 'shiny',
  lucky: 'lucky',
  shadow: 'shadow',
  purified: 'purified',
  hundo: '4*',
  threeStar: '3*',
  zeroStar: '0*',
  legendary: 'legendary',
  mythical: 'mythical',
};

function termsForFlags(flags: GameSearchFlag[] | undefined, negate: boolean): string[] {
  if (!flags) return [];
  return [...new Set(flags)].map((flag) => `${negate ? '!' : ''}${FLAG_TERM[flag]}`);
}

function integer(value: number | null | undefined): number | null {
  if (value === null || value === undefined || !Number.isFinite(value)) return null;
  return Math.max(0, Math.floor(value));
}

function cpTerm(cpMin: number | null, cpMax: number | null): string | null {
  if (cpMin !== null && cpMax !== null) {
    if (cpMin === cpMax) return `cp${cpMin}`;
    return cpMin < cpMax ? `cp${cpMin}-${cpMax}` : `cp${cpMax}-${cpMin}`;
  }
  if (cpMin !== null) return `cp${cpMin}-`;
  if (cpMax !== null) return `cp-${cpMax}`;
  return null;
}

/**
 * Compose the game query. Empty input returns an empty string rather than the
 * meaningless `!` or `&` that hand-built strings often leave behind.
 */
export function buildGameSearch(input: GameSearchInput): string {
  const terms = [
    ...termsForFlags(input.include, false),
    ...termsForFlags(input.exclude, true),
  ];
  const cp = cpTerm(integer(input.cpMin), integer(input.cpMax));
  if (cp) terms.push(cp);
  const age = integer(input.ageDays);
  if (age !== null) terms.push(age === 0 ? 'age0' : `age0-${age}`);
  return [...new Set(terms)].join('&');
}

export function gameSearchPreset(id: string): GameSearchPreset | undefined {
  return GAME_SEARCH_PRESETS.find((preset) => preset.id === id);
}