import type { GameEvent } from '@pt/engine';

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