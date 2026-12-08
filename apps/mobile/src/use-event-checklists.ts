import { useMemo } from 'react';
import { useApp } from './store';
import { buildTodayEventChecklists, eventChecklistSummary } from './event-checklist';

/**
 * One local query for the Field Kit, Today and the checklist screen, so the
 * counts cannot disagree. Live claims pause when the catalogue is stale or the
 * device is offline; the checklists themselves keep working.
 */
export function useEventChecklists() {
  const { bundle, box, forms, now, online, settings, today } = useApp();
  const paused = today.stale || online === false;
  const checklists = useMemo(
    () =>
      buildTodayEventChecklists(
        today,
        {
          forms,
          bosses: bundle.bosses,
          box,
          hunts: settings.hunts,
          done: settings.eventChecklistDone,
          now,
        },
        paused,
      ),
    [bundle.bosses, box, forms, now, paused, settings.eventChecklistDone, settings.hunts, today.events],
  );
  const summary = useMemo(() => eventChecklistSummary(checklists), [checklists]);
  return { checklists, summary, paused };
}
