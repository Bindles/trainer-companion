import type { KeepVerdict, LeagueId, TriageResult } from '@pt/engine';
import { colors } from './theme';

export function levelLabel(levelX2: number): string {
  return levelX2 % 2 === 0 ? String(levelX2 / 2) : (levelX2 / 2).toFixed(1);
}

export function formatNumber(value: number): string {
  return Math.round(value).toLocaleString('en-US');
}

export function formatCompact(value: number): string {
  if (Math.abs(value) >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}m`;
  if (Math.abs(value) >= 1_000) return `${Math.round(value / 100) / 10}k`;
  return String(Math.round(value));
}

export function countdown(seconds: number, lang: 'en' | 'ja'): string {
  if (seconds <= 0) return lang === 'ja' ? '終了' : 'ended';
  const days = Math.floor(seconds / 86_400);
  const hours = Math.floor((seconds % 86_400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  if (lang === 'ja') {
    if (days > 0) return `あと${days}日${hours}時間`;
    if (hours > 0) return `あと${hours}時間${minutes}分`;
    return `あと${minutes}分`;
  }
  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${minutes}m`;
  return `${minutes}m`;
}

export function freshness(seconds: number, lang: 'en' | 'ja'): string {
  if (seconds < 60) return lang === 'ja' ? 'たった今更新' : 'just now';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return lang === 'ja' ? `${minutes}分前` : `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  return lang === 'ja' ? `${hours}時間前` : `${hours}h ago`;
}

export function formatDate(ts: number, lang: 'en' | 'ja'): string {
  try {
    return new Intl.DateTimeFormat(lang === 'ja' ? 'ja-JP' : 'en-GB', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(ts));
  } catch {
    return new Date(ts).toLocaleString();
  }
}

export function formatDay(ts: number, lang: 'en' | 'ja'): string {
  try {
    return new Intl.DateTimeFormat(lang === 'ja' ? 'ja-JP' : 'en-GB', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
    }).format(new Date(ts));
  } catch {
    return new Date(ts).toDateString();
  }
}

export function isoDate(ts: number): string {
  const d = new Date(ts);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function verdictLabel(verdict: KeepVerdict, lang: 'en' | 'ja'): string {
  const labels: Record<KeepVerdict, { en: string; ja: string }> = {
    keep: { en: 'Keep', ja: 'キープ' },
    pvp: { en: 'PvP', ja: 'PvP' },
    raid: { en: 'Raid', ja: 'レイド' },
    trade: { en: 'Trade', ja: '交換' },
    trash: { en: 'Trash', ja: '整理' },
  };
  return lang === 'ja' ? labels[verdict].ja : labels[verdict].en;
}

export function verdictColor(verdict: KeepVerdict): string {
  switch (verdict) {
    case 'keep':
      return colors.accent;
    case 'pvp':
      return colors.info;
    case 'raid':
      return colors.warn;
    case 'trade':
      return '#7A5AA6';
    case 'trash':
      return colors.danger;
  }
}

export function triageSummary(result: TriageResult, lang: 'en' | 'ja'): string {
  const first = result.reasons[0];
  if (!first) return '';
  return lang === 'ja' ? first.textJa : first.textEn;
}

export function leagueLabel(league: LeagueId, lang: 'en' | 'ja'): string {
  const labels: Record<LeagueId, { en: string; ja: string }> = {
    great: { en: 'Great', ja: 'スーパー' },
    ultra: { en: 'Ultra', ja: 'ハイパー' },
    master: { en: 'Master', ja: 'マスター' },
  };
  return lang === 'ja' ? labels[league].ja : labels[league].en;
}

export function percent(value: number): string {
  return `${Math.round(value * 10) / 10}%`;
}

export function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}
