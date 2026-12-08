import type { Form, GameEvent, OwnedPokemon, RaidBoss, TodayModel } from '@pt/engine';
import { HUNT_VARIANTS, type HuntTarget, type HuntVariant } from './hunts';
import { eventPhase, type EventPhase } from './event-phase';

/**
 * Event checklists are a local query over the same Today events, local box and
 * Hunt Board the rest of the app already uses. Nothing here reads a feed or
 * talks to the game. Only manual checks are persisted; catches and hunts are
 * derived from the collection and Hunt Board so they cannot silently drift.
 */
export type EventChecklistKind = 'catch' | 'hunt' | 'raid' | 'bonus';

export interface EventChecklistItem {
  id: string;
  kind: EventChecklistKind;
  labelEn: string;
  labelJa: string;
  /** The box or Hunt Board already proves this task is done. */
  autoDone: boolean;
  /** A manual checkbox is offered when data cannot prove completion. */
  manual: boolean;
}

export interface EventChecklist {
  event: GameEvent;
  status: EventPhase;
  items: EventChecklistItem[];
  done: number;
  total: number;
}

export interface EventChecklistInput {
  events: readonly GameEvent[];
  forms: ReadonlyMap<string, Form>;
  bosses: readonly RaidBoss[];
  box: readonly OwnedPokemon[];
  hunts: readonly HuntTarget[];
  done: readonly string[];
  now: number;
  /** Today pauses live claims when the catalogue is stale. */
  stale?: boolean;
}

export interface EventChecklistSummary {
  events: number;
  items: number;
  done: number;
  complete: number;
}

export const CHECKLIST_DONE_LIMIT = 400;
const MAX_ITEMS = 12;
const MAX_CATCH = 4;
const MAX_HUNT = 3;
const MAX_RAID = 2;
const MAX_BONUS = 3;

export function checklistKey(eventId: string, itemId: string): string {
  return `${eventId}/${itemId}`;
}

/** Bounded, duplicate-free persisted keys. Unknown or malformed rows are dropped. */
export function sanitizeChecklistDone(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const entry of value) {
    if (typeof entry !== 'string') continue;
    const key = entry.trim();
    if (!key || key.length > 180 || /[\u0000-\u001f\u007f]/.test(key) || seen.has(key)) continue;
    seen.add(key);
    out.push(key);
    if (out.length >= CHECKLIST_DONE_LIMIT) break;
  }
  return out;
}

export function toggleChecklistDone(
  done: readonly string[],
  eventId: string,
  itemId: string,
): string[] {
  const key = checklistKey(eventId, itemId);
  return sanitizeChecklistDone(
    done.includes(key) ? done.filter((entry) => entry !== key) : [...done, key],
  );
}

function variantLabel(variant: HuntVariant, language: 'en' | 'ja'): string {
  const row = HUNT_VARIANTS.find((entry) => entry.id === variant);
  return row ? (language === 'ja' ? row.ja : row.en) : variant;
}

export function buildEventChecklists(input: EventChecklistInput): EventChecklist[] {
  const { events, forms, bosses, box, hunts, done, now } = input;
  const stale = input.stale === true;
  const doneSet = new Set(sanitizeChecklistDone(done));
  const bossById = new Map(bosses.map((boss) => [boss.id, boss]));
  const ownedForms = new Set<string>();
  const ownedDex = new Set<number>();
  for (const mon of box) {
    if (mon.deletedAt !== null) continue;
    ownedForms.add(mon.formId);
    const form = forms.get(mon.formId);
    if (form) ownedDex.add(form.dex);
  }

  return [...events]
    .sort((a, b) => a.startsAt - b.startsAt)
    .map((event) => {
      const items: EventChecklistItem[] = [];
      const seen = new Set<string>();
      const add = (item: EventChecklistItem) => {
        if (items.length >= MAX_ITEMS || seen.has(item.id)) return;
        seen.add(item.id);
        items.push(item);
      };

      let catchCount = 0;
      let huntCount = 0;
      for (const formId of event.featuredFormIds) {
        const form = forms.get(formId);
        if (!form || !form.released) continue;
        if (catchCount < MAX_CATCH) {
          const autoDone = ownedForms.has(form.id) || ownedDex.has(form.dex);
          add({
            id: `catch:${form.dex}`,
            kind: 'catch',
            labelEn: `Catch ${form.nameEn}`,
            labelJa: `${form.nameJa}を捕まえる`,
            autoDone,
            manual: !autoDone,
          });
          catchCount += 1;
        }
        if (huntCount >= MAX_HUNT) continue;
        for (const variant of HUNT_VARIANTS) {
          const target = hunts.find((row) => row.dex === form.dex && row.variant === variant.id);
          if (!target) continue;
          add({
            id: `hunt:${form.dex}:${variant.id}`,
            kind: 'hunt',
            labelEn: `Find ${variantLabel(variant.id, 'en')} ${form.nameEn}`,
            labelJa: `${variantLabel(variant.id, 'ja')}${form.nameJa}を探す`,
            autoDone: target.found,
            manual: false,
          });
          huntCount += 1;
          if (huntCount >= MAX_HUNT) break;
        }
      }

      let raidCount = 0;
      for (const bossId of event.featuredBossIds) {
        if (raidCount >= MAX_RAID) break;
        const boss = bossById.get(bossId);
        if (!boss) continue;
        const bossForm = forms.get(boss.formId);
        const name = bossForm?.nameEn ?? bossId;
        const nameJa = bossForm?.nameJa ?? bossId;
        add({
          id: `raid:${bossId}`,
          kind: 'raid',
          labelEn: `Raid ${name}`,
          labelJa: `${nameJa}にレイド`,
          autoDone: false,
          manual: true,
        });
        raidCount += 1;
      }

      event.bonuses.slice(0, MAX_BONUS).forEach((bonus, index) => {
        add({
          id: `bonus:${index}`,
          kind: 'bonus',
          labelEn: bonus,
          labelJa: bonus,
          autoDone: false,
          manual: true,
        });
      });

      const doneCount = items.filter(
        (item) => item.autoDone || doneSet.has(checklistKey(event.id, item.id)),
      ).length;
      return {
        event,
        status: eventPhase(event, now, stale),
        items,
        done: doneCount,
        total: items.length,
      };
    });
}

/** Keeps the hub count and the checklist screen on the same Today query. */
export function buildTodayEventChecklists(
  today: Pick<TodayModel, 'events' | 'stale'>,
  input: Omit<EventChecklistInput, 'events' | 'stale'>,
  stale = today.stale,
): EventChecklist[] {
  return buildEventChecklists({
    ...input,
    events: today.events.map((row) => row.event),
    stale,
  });
}

export function eventChecklistSummary(checklists: readonly EventChecklist[]): EventChecklistSummary {
  let items = 0;
  let done = 0;
  let complete = 0;
  for (const checklist of checklists) {
    items += checklist.total;
    done += checklist.done;
    if (checklist.total > 0 && checklist.done === checklist.total) complete += 1;
  }
  return { events: checklists.length, items, done, complete };
}