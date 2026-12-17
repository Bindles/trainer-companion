// @vitest-environment happy-dom
/**
 * The Field Kit's highest-risk screen behaviours: a padded dex search, a
 * one-tap preset, an event idea that is not suppressed by owning the normal
 * form, and the local trade offer flow. Pure helpers are tested separately;
 * these assertions keep the screens wired to those helpers.
 */
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cpAtLevel, staminaAtLevel, type Catalogue, type Form, type OwnedPokemon } from '@pt/engine';
import bundleJson from '../assets/bundle.v1.json';
import { defaultSettings } from '../src/settings';
import { CatchCheckScreen } from '../src/screens/tools/catch';
import { HuntBoardScreen } from '../src/screens/tools/hunts';
import { SearchBuilderScreen } from '../src/screens/tools/search';
import { TradeShelfScreen } from '../src/screens/tools/trade';
import { EventChecklistsScreen } from '../src/screens/tools/event-checklists';
import { useEventChecklists } from '../src/use-event-checklists';

const appState = vi.hoisted(() => ({ current: null as Record<string, unknown> | null }));
const navState = vi.hoisted(() => ({ current: null as Record<string, unknown> | null }));

vi.mock('react-native', async () => await import('react-native-web'));
vi.mock('../src/store', () => ({ useApp: () => appState.current }));
vi.mock('../src/navigation', () => ({ useNav: () => navState.current }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const bundle = bundleJson as unknown as Catalogue;
const forms = new Map<string, Form>(bundle.forms.map((form) => [form.id, form]));
const NOW = Date.UTC(2026, 11, 8, 12);
const todayEvents = bundle.events.slice(0, 2).map((event) => ({
  event,
  live: true,
  startsInSeconds: 0,
  endsInSeconds: 3600,
}));

function owned(overrides: Partial<OwnedPokemon> & { formId: string }): OwnedPokemon {
  return {
    id: `mon-${Math.random().toString(36).slice(2, 10)}`,
    nickname: null,
    cp: 1500,
    levelX2: 80,
    ivAtk: 15,
    ivDef: 15,
    ivSta: 15,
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
    ...overrides,
  };
}

let root: Root | null = null;
let container: HTMLElement | null = null;

function context(overrides: Record<string, unknown> = {}) {
  return {
    bundle,
    forms,
    box: [],
    settings: defaultSettings(),
    today: {
      events: todayEvents,
      bosses: [],
      suggestions: [],
      now: NOW,
      stale: false,
      staleReason: null,
      freshnessSeconds: 0,
    },
    tr: (en: string) => en,
    language: 'en',
    now: NOW,
    online: true,
    showNotice: vi.fn(),
    setSetting: vi.fn(),
    ...overrides,
  };
}

async function render(element: React.ReactElement) {
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  await act(async () => {
    root?.render(element);
  });
}

async function clickLabel(label: string) {
  const button = [...(container?.querySelectorAll('button, [role="button"]') ?? [])].find(
    (entry) => entry.textContent?.trim() === label || entry.getAttribute('aria-label') === label,
  ) as HTMLElement | undefined;
  expect(button, `button ${label}`).toBeTruthy();
  await act(async () => {
    button?.click();
  });
}

beforeEach(() => {
  appState.current = context();
  navState.current = { back: vi.fn(), push: vi.fn(), selectTab: vi.fn(), openScan: vi.fn() };
});

afterEach(() => {
  act(() => root?.unmount());
  container?.remove();
  root = null;
  container = null;
});

function ChecklistProbe() {
  const { summary, paused } = useEventChecklists();
  return <div>{`${summary.done}/${summary.items} ${paused ? 'paused' : 'live'}`}</div>;
}

describe('Field Kit screens', () => {
  it('finds a species by a padded #dex in the Catch Check picker', async () => {
    await render(<CatchCheckScreen />);
    await clickLabel('Change');
    const input = container?.querySelector('input[aria-label="Search species"]') as HTMLInputElement | null;
    expect(input).toBeTruthy();
    const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
    await act(async () => {
      setValue.call(input, '#025');
      input!.dispatchEvent(new Event('input', { bubbles: true }));
    });

    expect(container?.textContent).not.toContain('No matching released species.');
    expect(container?.textContent).toContain('Pikachu (Flying)');
  });

  it('applies a Search Builder preset in one tap', async () => {
    await render(<SearchBuilderScreen />);
    await clickLabel('Shiny check');

    expect(container?.textContent).toContain('APPLIED TO THE BUILDER');
    expect(container?.textContent).not.toContain('No filters selected yet.');
    expect(
      [...(container?.querySelectorAll('*') ?? [])].some(
        (element) => element.children.length === 0 && element.textContent === 'shiny',
      ),
    ).toBe(true);
  });

  it('offers the shadow-raid 6/6/6 floor as its own encounter mode', async () => {
    await render(<CatchCheckScreen />);
    await clickLabel('Shadow raid');
    expect(container?.textContent).toContain('Shadow raids have a 6/6/6 IV floor.');

    const input = container?.querySelector('input[aria-label="Encounter CP"]') as HTMLInputElement | null;
    expect(input).toBeTruthy();
    const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
    await act(async () => {
      setValue.call(input, '500');
      input!.dispatchEvent(new Event('input', { bubbles: true }));
    });
    expect(container?.textContent).toContain('PERFECT CP AT THIS LEVEL');
    expect(container?.textContent).toContain('L20');
  });

  it('narrows Catch Check with a known HP and level, and warns on bad input', async () => {
    const pikachu = bundle.forms.find((form) => form.id === 'pikachu' && form.released);
    expect(pikachu).toBeTruthy();
    const ivs = { atk: 15, def: 15, sta: 15 };
    const perfectCp = cpAtLevel(pikachu!, ivs, 40);
    const perfectHp = staminaAtLevel(pikachu!, ivs, 40);
    await render(<CatchCheckScreen />);

    const cpInput = container?.querySelector('input[aria-label="Encounter CP"]') as HTMLInputElement | null;
    expect(cpInput).toBeTruthy();
    const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
    await act(async () => {
      setValue.call(cpInput, String(perfectCp));
      cpInput!.dispatchEvent(new Event('input', { bubbles: true }));
    });
    expect(container?.textContent).toContain('What this CP can be');
    expect(container?.textContent).toContain('L20–L26');

    const levelInput = container?.querySelector('input[aria-label="Known level"]') as HTMLInputElement | null;
    const hpInput = container?.querySelector('input[aria-label="Known HP"]') as HTMLInputElement | null;
    expect(levelInput).toBeTruthy();
    expect(hpInput).toBeTruthy();
    await act(async () => {
      setValue.call(levelInput, '20');
      levelInput!.dispatchEvent(new Event('input', { bubbles: true }));
      setValue.call(hpInput, String(perfectHp));
      hpInput!.dispatchEvent(new Event('input', { bubbles: true }));
    });
    expect(container?.textContent).toContain('What this CP can be');
    expect(container?.textContent).toContain('L20');
    expect(container?.textContent).not.toContain('L20–L');

    await act(async () => {
      setValue.call(hpInput, '0');
      hpInput!.dispatchEvent(new Event('input', { bubbles: true }));
    });
    expect(container?.textContent).toContain('HP must be 1–2000. Level must be 1–50, in half steps.');
  });

  it('offers a shiny event idea even when the normal form is already owned', async () => {
    const snover = bundle.forms.find((form) => form.dex === 459 && form.released && form.id === 'snover');
    expect(snover).toBeTruthy();
    appState.current = context({ box: [owned({ formId: snover!.id, id: 'normal-snover' })] });
    await render(<HuntBoardScreen />);

    const text = container?.textContent ?? '';
    const start = text.indexOf('Hunt ideas');
    const end = text.indexOf('HUNT BOARD', start);
    const ideas = start >= 0 && end > start ? text.slice(start, end) : '';
    expect(ideas).toContain('Snover');
    expect(ideas).toContain('Add shiny');
  });

  it('builds a local offer from a wanted species with a spare', async () => {
    const pikachu = bundle.forms.find((form) => form.dex === 25 && form.released && form.id === 'pikachu');
    expect(pikachu).toBeTruthy();
    appState.current = context({
      box: [
        owned({ formId: pikachu!.id, id: 'pikachu-1' }),
        owned({ formId: pikachu!.id, id: 'pikachu-2' }),
      ],
      settings: {
        ...defaultSettings(),
        hunts: [{ dex: 25, variant: 'shiny', found: false, addedAt: 1 }],
      },
    });
    await render(<TradeShelfScreen />);

    expect(container?.textContent).toContain('Wanted species');
    await clickLabel('Add');
    expect(container?.textContent).toContain('OFFER PREVIEW');
    expect(container?.textContent).toContain('LF (looking for): Shiny Pikachu');
    expect(container?.textContent).toContain('Pikachu ×1');
  });

  it('lets a pure want into LF without needing a spare', async () => {
    const pikachu = bundle.forms.find((form) => form.dex === 25 && form.released && form.id === 'pikachu');
    expect(pikachu).toBeTruthy();
    appState.current = context({
      box: [owned({ formId: pikachu!.id, id: 'pikachu-only' })],
      settings: {
        ...defaultSettings(),
        hunts: [{ dex: 25, variant: 'shiny', found: false, addedAt: 1 }],
      },
    });
    await render(<TradeShelfScreen />);

    expect(container?.textContent).toContain('no spare — LF only');
    await clickLabel('Add');
    expect(container?.textContent).toContain('LF (looking for): Shiny Pikachu');
    expect(container?.textContent).toContain('FT (for trade): —');
  });

  it('renders local event checklists and saves a manual check', async () => {
    await render(<EventChecklistsScreen />);

    expect(container?.textContent).toContain('Event checklists');
    expect(container?.textContent).toContain(todayEvents[0]!.event.nameEn);
    const bonus = todayEvents[0]!.event.bonuses[0];
    expect(bonus).toBeTruthy();
    const checkbox = [...(container?.querySelectorAll('[role="checkbox"]') ?? [])].find(
      (entry) => entry.getAttribute('aria-label') === bonus,
    ) as HTMLElement | undefined;
    expect(checkbox, 'manual checklist checkbox').toBeTruthy();
    await act(async () => {
      checkbox!.click();
    });

    expect(appState.current?.setSetting).toHaveBeenCalledWith(
      'eventChecklistDone',
      [expect.stringMatching(/\/bonus:0$/)],
    );
  });

  it('keeps both checks when two manual items are checked back to back', async () => {
    await render(<EventChecklistsScreen />);
    const bonuses = todayEvents[0]!.event.bonuses.slice(0, 2);
    const boxes = [...(container?.querySelectorAll('[role="checkbox"]') ?? [])].filter((entry) =>
      bonuses.includes(entry.getAttribute('aria-label') ?? ''),
    ) as HTMLElement[];
    expect(boxes).toHaveLength(2);

    await act(async () => {
      boxes[0]!.click();
      boxes[1]!.click();
    });

    const calls = (appState.current?.setSetting as ReturnType<typeof vi.fn>).mock.calls;
    const last = calls.at(-1)?.[1] as string[];
    expect(last).toHaveLength(2);
    expect(last).toEqual(
      expect.arrayContaining([
        expect.stringMatching(/\/bonus:0$/),
        expect.stringMatching(/\/bonus:1$/),
      ]),
    );
  });

  it('labels active events as paused when Today is stale', async () => {
    appState.current = context({
      today: {
        ...(appState.current?.today as Record<string, unknown>),
        stale: true,
        staleReason: 'Catalogue is old',
      },
    });
    await render(<EventChecklistsScreen />);

    expect(container?.textContent).toContain('Live status is paused');
    expect(container?.textContent).toContain('LIVE PAUSED');
    expect(container?.textContent).not.toContain('\nLIVE\n');
  });

  it('keeps a future event upcoming when Today is stale', async () => {
    const upcoming = {
      ...todayEvents[0]!,
      event: { ...todayEvents[0]!.event, startsAt: NOW + 3_600_000, endsAt: NOW + 7_200_000 },
    };
    appState.current = context({
      today: {
        ...(appState.current?.today as Record<string, unknown>),
        events: [upcoming],
        stale: true,
        staleReason: 'Catalogue is old',
      },
    });
    await render(<EventChecklistsScreen />);

    expect(container?.textContent).toContain('UPCOMING');
    expect(container?.textContent).not.toContain('LIVE PAUSED');
  });

  it('pauses active events while offline even with a fresh bundle', async () => {
    appState.current = context({ online: false });
    await render(<EventChecklistsScreen />);

    expect(container?.textContent).toContain('Live status is paused');
    expect(container?.textContent).toContain('LIVE PAUSED');
  });

  it('celebrates a cleared board when every current event is complete', async () => {
    const snover = bundle.forms.find((form) => form.dex === 459 && form.released && form.id === 'snover');
    expect(snover).toBeTruthy();
    const event = {
      ...todayEvents[0]!.event,
      featuredFormIds: [snover!.id],
      featuredBossIds: [],
      bonuses: [],
    };
    appState.current = context({
      box: [owned({ formId: snover!.id })],
      today: {
        ...(appState.current?.today as Record<string, unknown>),
        events: [{ ...todayEvents[0]!, event }],
      },
    });
    await render(<EventChecklistsScreen />);

    expect(container?.textContent).toContain('Every event cleared');
    expect(container?.textContent).toContain('CLEARED');
    expect(container?.textContent).toContain('1 of 1 events cleared');
  });

  it('shares one checklist summary and pause state', async () => {
    appState.current = context({
      today: { ...(appState.current?.today as Record<string, unknown>), stale: true },
    });
    await render(<ChecklistProbe />);

    expect(container?.textContent).toMatch(/^0\/\d+ paused$/);
  });

  it('collapses a future event until its header is tapped', async () => {
    const upcoming = {
      ...todayEvents[0]!,
      event: { ...todayEvents[0]!.event, startsAt: NOW + 3_600_000, endsAt: NOW + 7_200_000 },
    };
    appState.current = context({
      today: { ...(appState.current?.today as Record<string, unknown>), events: [upcoming] },
    });
    await render(<EventChecklistsScreen />);

    const header = container?.querySelector('[aria-expanded]') as HTMLElement | null;
    expect(header?.getAttribute('aria-expanded')).toBe('false');
    expect(container?.querySelector('[role="checkbox"]')).toBeNull();
    await act(async () => header?.click());

    expect(header?.getAttribute('aria-expanded')).toBe('true');
    expect(container?.querySelector('[role="checkbox"]')).toBeTruthy();
  });

  it('filters the board between active and upcoming events', async () => {
    const upcoming = {
      ...todayEvents[1]!,
      event: { ...todayEvents[1]!.event, startsAt: NOW + 3_600_000, endsAt: NOW + 7_200_000 },
    };
    appState.current = context({
      today: { ...(appState.current?.today as Record<string, unknown>), events: [todayEvents[0]!, upcoming] },
    });
    await render(<EventChecklistsScreen />);
    expect(container?.querySelectorAll('[aria-expanded]')).toHaveLength(2);

    await clickLabel('Upcoming');
    expect(container?.querySelectorAll('[aria-expanded]')).toHaveLength(1);
    expect(container?.textContent).toContain('UPCOMING');

    await clickLabel('Active');
    expect(container?.querySelectorAll('[aria-expanded]')).toHaveLength(1);
    expect(container?.textContent).toContain('LIVE');
  });
});