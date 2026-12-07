// @vitest-environment happy-dom
/**
 * Boss pages, rendered without a browser.
 *
 * A Max Battle page shows the Max intel card and nothing party-shaped, and it
 * must never pay for `buildParty` or its `teamCoverage`: neither could be
 * shown. The engine calls are spies, so deleting the skip fails here even
 * though the Max page's JSX would still hide the result. A normal boss proves
 * the spy is not trivially silent and that every party section still appears.
 */
import React from 'react';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Catalogue, Form, Move, RaidBoss } from '@pt/engine';
import bundleJson from '../assets/bundle.v1.json';
import { demoBox } from '../src/demo';
import { defaultSettings } from '../src/settings';
import { BossScreen } from '../src/screens/raids';

const engineCalls = vi.hoisted(() => ({ buildParty: vi.fn(), teamCoverage: vi.fn() }));
const appState = vi.hoisted(() => ({ current: null as Record<string, unknown> | null }));
const navState = vi.hoisted(() => ({ current: null as Record<string, unknown> | null }));

// The production web build renders these same primitives through react-native-web.
vi.mock('react-native', async () => await import('react-native-web'));
vi.mock('@pt/engine', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@pt/engine')>();
  engineCalls.buildParty.mockImplementation(actual.buildParty as unknown as (...args: unknown[]) => unknown);
  engineCalls.teamCoverage.mockImplementation(actual.teamCoverage as unknown as (...args: unknown[]) => unknown);
  return { ...actual, buildParty: engineCalls.buildParty, teamCoverage: engineCalls.teamCoverage };
});
// The real provider opens SQLite; these screens only read its values.
vi.mock('../src/store', () => ({ useApp: () => appState.current }));
vi.mock('../src/navigation', () => ({ useNav: () => navState.current }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const bundle = bundleJson as unknown as Catalogue;
const forms = new Map<string, Form>(bundle.forms.map((form) => [form.id, form]));
const moves = new Map<string, Move>(bundle.moves.map((move) => [move.id, move]));
const NOW = Date.UTC(2026, 11, 1, 12);

function requireBoss(predicate: (boss: RaidBoss) => boolean): RaidBoss {
  const boss = bundle.bosses.find(predicate);
  if (!boss) throw new Error('the bundled catalogue is missing a boss this test needs');
  return boss;
}

const normalBoss = requireBoss((boss) => boss.formId === 'mewtwo' && boss.kind === 'normal');
const maxBoss = requireBoss((boss) => boss.kind === 'max');

/** Every section only the live-box party result can produce. */
const PARTY_SECTIONS = [
  'Lobby',
  'Top counters in the game',
  'Raid catch CP',
  'Team type coverage',
  'Your six',
] as const;

/** Controls that live inside the result branch, not just its section titles. */
const RESULT_ONLY_CONTROLS = ['ADVANCED', 'Swap out', 'Copy in-game list', 'SAVE AS PRESET'] as const;

let root: Root | null = null;
let container: HTMLElement | null = null;

function appContext() {
  return {
    bundle,
    forms,
    moves,
    box: demoBox(NOW),
    parties: [],
    settings: defaultSettings(),
    tr: (en: string) => en,
    language: 'en',
    now: NOW,
    saveParty: vi.fn(async () => ({ id: 'saved' })),
    showNotice: vi.fn(),
    pro: false,
    staleReason: null,
  };
}

async function renderBossPage(boss: RaidBoss): Promise<string> {
  appState.current = appContext();
  navState.current = {
    route: { name: 'boss', key: 'boss:test', bossIdOrFormId: boss.id },
    back: vi.fn(),
    openBoss: vi.fn(),
    push: vi.fn(),
  };
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  await act(async () => {
    root?.render(<BossScreen />);
  });
  return container.textContent ?? '';
}

beforeEach(() => {
  engineCalls.buildParty.mockClear();
  engineCalls.teamCoverage.mockClear();
});

afterEach(async () => {
  if (root) await act(async () => root?.unmount());
  root = null;
  container?.remove();
  container = null;
});

describe('boss pages', () => {
  it('shows only the intel card for a Max Battle and skips the party build', async () => {
    const text = await renderBossPage(maxBoss);

    expect(text).toContain('Max Battle intel');
    for (const section of PARTY_SECTIONS) expect(text).not.toContain(section);
    for (const control of RESULT_ONLY_CONTROLS) expect(text).not.toContain(control);
    // The demo box contains a Snorlax, so this boss would otherwise produce a
    // ranked party: the skip has to be the reason nothing is built.
    expect(engineCalls.buildParty).not.toHaveBeenCalled();
    expect(engineCalls.teamCoverage).not.toHaveBeenCalled();
  });

  it('still shows counters, catch CP, coverage and the party for a normal boss', async () => {
    const text = await renderBossPage(normalBoss);

    for (const section of PARTY_SECTIONS) expect(text).toContain(section);
    for (const control of RESULT_ONLY_CONTROLS) expect(text).toContain(control);
    expect(text).not.toContain('Max Battle intel');
    // A card renders its heading even with no rows: prove the sections have
    // their contents, not just their titles.
    expect(text).not.toContain('No ranked counters');
    expect(text).not.toContain('No usable counters');
    expect(text).toContain('L25 weather');
    // A catch range with the normal raid IV floor, not just the metric label.
    expect(text).toContain('IV 10–15');
    // At least one covered type, rather than the 0 / 18 of an empty party.
    expect(text).toMatch(/[1-9]\d* \/ 18/);
    expect(text).toContain('Dimmed types are not hit');
    // A real party slot: level, CP and IVs are all populated.
    expect(text).toMatch(/L\d+ · CP \d+ · \d+\/\d+\/\d+/);
    expect(engineCalls.buildParty).toHaveBeenCalledTimes(1);
    expect(engineCalls.teamCoverage).toHaveBeenCalledTimes(1);
  });
});
