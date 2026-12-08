import { describe, expect, it } from 'vitest';
import type { Catalogue, Form, GameEvent, OwnedPokemon } from '@pt/engine';
import bundleJson from '../assets/bundle.v1.json';
import {
  CHECKLIST_DONE_LIMIT,
  buildEventChecklists,
  checklistKey,
  eventChecklistSummary,
  sanitizeChecklistDone,
  toggleChecklistDone,
} from '../src/event-checklist';

const bundle = bundleJson as unknown as Catalogue;
const forms = new Map<string, Form>(bundle.forms.map((form) => [form.id, form]));
function owned(formId: string): OwnedPokemon {
  return {
    id: `mon-${formId}`,
    formId,
    nickname: null,
    cp: 500,
    levelX2: 40,
    ivAtk: 10,
    ivDef: 10,
    ivSta: 10,
    fastMove: null,
    chargedMove: null,
    caughtAt: null,
    flags: {
      lucky: false,
      shadow: false,
      purified: false,
      bestBuddy: false,
      favourite: false,
      shiny: false,
      legendary: false,
      mythical: false,
    },
    tags: [],
    notes: null,
    scanId: null,
    createdAt: 1,
    updatedAt: 1,
    deletedAt: null,
  };
}

function eventWithFeature(): { event: GameEvent; form: Form } {
  for (const event of bundle.events) {
    for (const formId of event.featuredFormIds) {
      const form = forms.get(formId);
      if (form?.released) return { event, form };
    }
  }
  throw new Error('The bundle has no released event feature');
}

describe('event checklist model', () => {
  it('builds catch and bonus items from an event, with live status', () => {
    const { event, form } = eventWithFeature();
    const [checklist] = buildEventChecklists({
      events: [event],
      forms,
      bosses: bundle.bosses,
      box: [],
      hunts: [],
      done: [],
      now: event.startsAt + 60_000,
    });

    expect(checklist?.status).toBe('live');
    expect(checklist?.total).toBeGreaterThan(0);
    expect(checklist?.items.some((item) => item.kind === 'catch' && item.id === `catch:${form.dex}`)).toBe(true);
    expect(checklist?.items.some((item) => item.kind === 'bonus')).toBe(true);
  });

  it('marks a featured catch automatically when the box owns that dex', () => {
    const { event, form } = eventWithFeature();
    const [checklist] = buildEventChecklists({
      events: [event],
      forms,
      bosses: bundle.bosses,
      box: [owned(form.id)],
      hunts: [],
      done: [],
      now: event.startsAt,
    });
    const catchItem = checklist?.items.find((item) => item.id === `catch:${form.dex}`);

    expect(catchItem?.autoDone).toBe(true);
    expect(catchItem?.manual).toBe(false);
  });

  it('derives hunt items from Hunt Board targets and their found state', () => {
    const { event, form } = eventWithFeature();
    const input = {
      events: [event],
      forms,
      bosses: bundle.bosses,
      box: [],
      done: [],
      now: event.startsAt,
    };
    const [wanted] = buildEventChecklists({
      ...input,
      hunts: [{ dex: form.dex, variant: 'shiny', found: false, addedAt: 1 }],
    });
    const [found] = buildEventChecklists({
      ...input,
      hunts: [{ dex: form.dex, variant: 'shiny', found: true, addedAt: 1 }],
    });

    const wantedItem = wanted?.items.find((item) => item.id === `hunt:${form.dex}:shiny`);
    const foundItem = found?.items.find((item) => item.id === `hunt:${form.dex}:shiny`);
    expect(wantedItem?.autoDone).toBe(false);
    expect(foundItem?.autoDone).toBe(true);
    expect(foundItem?.labelEn).toContain(form.nameEn);
  });

  it('builds featured raid tasks from boss ids, not form ids', () => {
    const { event } = eventWithFeature();
    const boss = bundle.bosses[0]!;
    const custom: GameEvent = {
      ...event,
      featuredFormIds: [],
      featuredBossIds: [boss.id],
      bonuses: [],
    };
    const [checklist] = buildEventChecklists({
      events: [custom],
      forms,
      bosses: bundle.bosses,
      box: [],
      hunts: [],
      done: [],
      now: custom.startsAt,
    });

    expect(checklist?.items).toHaveLength(1);
    expect(checklist?.items[0]).toMatchObject({ id: `raid:${boss.id}`, kind: 'raid', manual: true });
  });

  it('persists a manual bonus check and counts it per event', () => {
    const { event } = eventWithFeature();
    const bonus = event.bonuses[0];
    expect(bonus).toBeTruthy();
    const itemId = 'bonus:0';
    const key = checklistKey(event.id, itemId);
    const done = toggleChecklistDone([], event.id, itemId);
    const [checklist] = buildEventChecklists({
      events: [event],
      forms,
      bosses: bundle.bosses,
      box: [],
      hunts: [],
      done,
      now: event.startsAt,
    });

    expect(done).toEqual([key]);
    expect(checklist?.items.find((item) => item.id === itemId)?.manual).toBe(true);
    expect(checklist?.done).toBe(1);
    expect(toggleChecklistDone(done, event.id, itemId)).toEqual([]);
    expect(eventChecklistSummary([checklist!])).toMatchObject({
      events: 1,
      done: 1,
      items: checklist?.total,
    });
  });

  it('drops malformed keys and enforces the persisted limit', () => {
    expect(
      sanitizeChecklistDone([
        checklistKey('event', 'bonus:0'),
        checklistKey('event', 'bonus:0'),
        '',
        '   ',
        7,
        null,
        'x'.repeat(181),
        'has\u0000control',
      ]),
    ).toEqual([checklistKey('event', 'bonus:0')]);

    const many = Array.from({ length: CHECKLIST_DONE_LIMIT + 20 }, (_, index) => `event/${index}`);
    expect(sanitizeChecklistDone(many)).toHaveLength(CHECKLIST_DONE_LIMIT);
  });

  it('marks future and finished events without calling them live', () => {
    const { event } = eventWithFeature();
    const build = (now: number) =>
      buildEventChecklists({
        events: [{ ...event, startsAt: 1000, endsAt: 2000 }],
        forms,
        bosses: bundle.bosses,
        box: [],
        hunts: [],
        done: [],
        now,
      })[0]?.status;

    expect(build(500)).toBe('upcoming');
    expect(build(1500)).toBe('live');
    expect(build(2500)).toBe('ended');
  });

  it('pauses an active event instead of calling it live when Today is stale', () => {
    const { event } = eventWithFeature();
    const build = (now: number) =>
      buildEventChecklists({
        events: [{ ...event, startsAt: 1000, endsAt: 2000 }],
        forms,
        bosses: bundle.bosses,
        box: [],
        hunts: [],
        done: [],
        now,
        stale: true,
      })[0]?.status;

    expect(build(500)).toBe('upcoming');
    expect(build(1500)).toBe('paused');
    expect(build(2500)).toBe('ended');
  });
});