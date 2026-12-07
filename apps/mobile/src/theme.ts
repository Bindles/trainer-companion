import type { TypeName } from '@pt/engine';

export const colors = {
  bg: '#F6F3EA',
  surface: '#FFFDF8',
  surfaceAlt: '#F0ECDF',
  ink: '#17231C',
  muted: '#526057',
  faint: '#606D66',
  accent: '#1E6B4B',
  accentInk: '#F7FFF9',
  accentSoft: '#E2F0E7',
  border: '#E1DAC9',
  danger: '#B23A2E',
  dangerSoft: '#FBE9E6',
  warn: '#9A5B00',
  warnSoft: '#FDF1DC',
  info: '#2C5C8A',
  infoSoft: '#E7F0F8',
  gold: '#B8860B',
  shadow: 'rgba(23, 35, 28, 0.10)',
  // Account surfaces: a deep aurora panel that keeps the same green family as
  // the rest of the app instead of introducing a separate dark theme.
  night: '#0A1F19',
  nightAlt: '#102B23',
  nightText: '#F3FFF9',
  nightMuted: '#9BBAB0',
  nightBorder: 'rgba(150, 241, 207, 0.18)',
  neon: '#78F0C2',
  neonSoft: '#4B8F78',
  neonInk: '#0A1F19',
  violet: '#6F59B0',
  glass: 'rgba(255, 255, 255, 0.06)',
  glassStrong: 'rgba(255, 255, 255, 0.12)',
};

export const typeColors: Record<TypeName, string> = {
  normal: '#929DA3',
  fire: '#E86A33',
  water: '#4E86C6',
  electric: '#D5AE18',
  grass: '#4E9E52',
  ice: '#54B7B0',
  fighting: '#B93B5B',
  poison: '#9060B0',
  ground: '#B86A3C',
  flying: '#6E92C9',
  psychic: '#D95B70',
  bug: '#7FA326',
  rock: '#A69260',
  ghost: '#54639B',
  dragon: '#2B6FB5',
  dark: '#575160',
  steel: '#547D8C',
  fairy: '#C76BB3',
};

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
};

export const radius = {
  sm: 8,
  md: 12,
  lg: 18,
  xl: 24,
  pill: 999,
};

export const typeName = (lang: 'en' | 'ja', type: TypeName): string => {
  if (lang === 'en') return type;
  const ja: Record<TypeName, string> = {
    normal: 'ノーマル', fire: 'ほのお', water: 'みず', electric: 'でんき', grass: 'くさ', ice: 'こおり',
    fighting: 'かくとう', poison: 'どく', ground: 'じめん', flying: 'ひこう', psychic: 'エスパー',
    bug: 'むし', rock: 'いわ', ghost: 'ゴースト', dragon: 'ドラゴン', dark: 'あく', steel: 'はがね', fairy: 'フェアリー',
  };
  return ja[type];
};
