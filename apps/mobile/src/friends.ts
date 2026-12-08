import type { TrainerIdentitySettings, TeamId } from './settings';
import { typeName } from './theme';

export const TEAM_INFO: Array<{ id: TeamId; en: string; ja: string; color: string }> = [
  { id: 'mystic', en: 'Mystic', ja: 'ミスティック', color: '#2C5C8A' },
  { id: 'valor', en: 'Valor', ja: 'ヴァーラー', color: '#B23A2E' },
  { id: 'instinct', en: 'Instinct', ja: 'インスティンクト', color: '#9A6B00' },
  { id: 'none', en: 'No team', ja: 'チームなし', color: '#526057' },
];

export function teamInfo(team: TeamId) {
  return TEAM_INFO.find((entry) => entry.id === team) ?? TEAM_INFO[3]!;
}

export function formatTrainerCode(code: string): string {
  return code.replace(/(\d{4})(?=\d)/g, '$1 ');
}

export function trainerCardText(
  profile: TrainerIdentitySettings,
  language: 'en' | 'ja',
): string {
  const team = teamInfo(profile.team);
  const name = profile.displayName.trim() || (language === 'ja' ? 'ローカルトレーナー' : 'Local Trainer');
  return [
    `${name} · Pokémon GO`,
    `L${profile.level} · ${language === 'ja' ? team.ja : team.en} · ${typeName(language, profile.favouriteType)}`,
    profile.trainerCode.length === 12
      ? `${language === 'ja' ? 'トレーナーコード' : 'Trainer code'}: ${formatTrainerCode(profile.trainerCode)}`
      : '',
    profile.bio.trim(),
    language === 'ja'
      ? 'Trainer Companionのレイド仲間に入れてください。'
      : 'Add me to your raid circle in Trainer Companion.',
  ]
    .filter(Boolean)
    .join('\n');
}
