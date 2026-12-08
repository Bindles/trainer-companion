import type { GameEvent } from '@pt/engine';
import { colors } from './theme';

/**
 * The one event clock used by Today and its checklists. Staleness suppresses
 * live claims, but it never relabels a future or finished event as paused.
 */
export type EventPhase = 'live' | 'paused' | 'upcoming' | 'ended';

export function eventPhase(
  event: Pick<GameEvent, 'startsAt' | 'endsAt'>,
  now: number,
  stale: boolean,
): EventPhase {
  if (event.endsAt < now) return 'ended';
  if (event.startsAt > now) return 'upcoming';
  return stale ? 'paused' : 'live';
}

/** One wording and colour for Today, event details and the checklists. */
export function eventPhaseLabel(phase: EventPhase, tr: (en: string, ja: string) => string): string {
  if (phase === 'live') return tr('LIVE', '開催中');
  if (phase === 'paused') return tr('LIVE PAUSED', '開催表示を一時停止');
  if (phase === 'upcoming') return tr('UPCOMING', '予定');
  return tr('ENDED', '終了');
}

export function eventPhaseInk(phase: EventPhase): string {
  if (phase === 'live') return colors.accent;
  if (phase === 'paused') return colors.warn;
  return phase === 'upcoming' ? colors.info : colors.faint;
}