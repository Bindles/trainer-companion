// @vitest-environment happy-dom
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Form, RaidBoss } from '@pt/engine';
import { createBossAlert, createWeatherAlert } from '../src/alerts';
import { AlertRulesCard } from '../src/components/alert-rules';

const appState = vi.hoisted(() => ({ current: null as Record<string, unknown> | null }));
const navState = vi.hoisted(() => ({ current: null as Record<string, unknown> | null }));

vi.mock('react-native', async () => await import('react-native-web'));
vi.mock('../src/store', () => ({ useApp: () => appState.current }));
vi.mock('../src/navigation', () => ({ useNav: () => navState.current }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const NOW = Date.UTC(2026, 11, 15, 12, 0);

const forms = new Map<string, Form>([
  [
    'garchomp',
    {
      id: 'garchomp',
      speciesId: 'garchomp',
      dex: 445,
      nameEn: 'Garchomp',
      nameJa: 'ガブリアス',
    } as unknown as Form,
  ],
]);

function boss(overrides: Partial<RaidBoss> = {}): RaidBoss {
  return {
    id: 'boss:garchomp',
    formId: 'garchomp',
    tier: 5,
    kind: 'normal',
    bossCp: 50000,
    bossHp: 15000,
    bossAtk: 230,
    bossDef: 189,
    movesets: [{ fast: 'DRAGON_TAIL', charged: 'OUTRAGE' }],
    startsAt: NOW - 60_000,
    endsAt: NOW + 600_000,
    ...overrides,
  };
}

function context(language: 'en' | 'ja' = 'en', overrides: Record<string, unknown> = {}) {
  return {
    bundle: {
      meta: { sampleRotation: false },
      bosses: [boss()],
    },
    forms,
    settings: { alertRules: [], weather: 'none' },
    setSetting: vi.fn(),
    pro: true,
    language,
    tr: (en: string, ja: string) => (language === 'ja' ? ja : en),
    now: NOW,
    stale: false,
    ...overrides,
  };
}

let root: Root | null = null;
let container: HTMLElement | null = null;

async function render(element: React.ReactElement) {
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  await act(async () => {
    root?.render(element);
  });
}

async function clickButton(label: string) {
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
  navState.current = { push: vi.fn(), back: vi.fn(), selectTab: vi.fn() };
});

afterEach(() => {
  act(() => root?.unmount());
  container?.remove();
  root = null;
  container = null;
});

describe('AlertRulesCard', () => {
  it('shows a compact Pro offer to free trainers and links to the Pro screen', async () => {
    appState.current = context('en', { pro: false });
    await render(<AlertRulesCard />);

    expect(container?.textContent).toContain('Custom alert rules');
    expect(container?.textContent).toContain('PRO');
    expect(container?.textContent).toContain('Watch any boss or weather-boosted type.');
    expect(container?.textContent).not.toContain('Add rule');
    await clickButton('See Pro');
    expect(navState.current?.push).toHaveBeenCalledWith(expect.objectContaining({ name: 'pro' }));
  });

  it('lets a Pro trainer add boss and weather rules from the picker', async () => {
    const setSetting = vi.fn();
    appState.current = context('en', { setSetting });
    await render(<AlertRulesCard />);

    expect(container?.textContent).toContain('No rules yet.');
    expect(container?.textContent).toContain('0 matching · 0 rules');
    await clickButton('Add rule');
    expect(container?.textContent).toContain('WATCH A BOSS');
    expect(container?.textContent).toContain('WATCH A WEATHER BOOST');

    await clickButton('Garchomp');
    expect(setSetting).toHaveBeenNthCalledWith(
      1,
      'alertRules',
      [expect.objectContaining({ kind: 'boss', formId: 'garchomp', createdAt: NOW })],
    );
    await clickButton('water');
    expect(setSetting).toHaveBeenNthCalledWith(
      2,
      'alertRules',
      [expect.objectContaining({ kind: 'weather', type: 'water', createdAt: NOW })],
    );
  });

  it('shows a live boss match, a manual weather match and a waiting weather rule', async () => {
    appState.current = context('en', {
      settings: {
        alertRules: [
          createBossAlert('garchomp', NOW),
          createWeatherAlert('water', NOW),
          createWeatherAlert('fire', NOW),
        ],
        weather: 'rainy',
      },
    });
    await render(<AlertRulesCard />);

    expect(container?.textContent).toContain('2 matching · 3 rules');
    expect(container?.textContent).toContain('Boss: Garchomp');
    expect(container?.textContent).toContain('Live in rotation · ends in');
    expect(container?.textContent).toContain('Weather boost: Water');
    expect(container?.textContent).toContain('Manual weather: Rainy boosts Water');
    expect(container?.textContent).toContain('Waiting: manual weather does not boost Fire');
    expect(container?.textContent).toContain('No server and no background notifications.');
  });

  it('labels stale and sample boss matches as paused or sample, never live', async () => {
    appState.current = context('en', {
      settings: { alertRules: [createBossAlert('garchomp', NOW)], weather: 'none' },
      stale: true,
    });
    await render(<AlertRulesCard />);
    expect(container?.textContent).toContain('Live paused · cached rotation');
    expect(container?.textContent).not.toContain('Live in rotation');

    act(() => root?.unmount());
    container?.remove();
    appState.current = context('en', {
      bundle: { meta: { sampleRotation: true }, bosses: [boss()] },
      settings: { alertRules: [createBossAlert('garchomp', NOW)], weather: 'none' },
      stale: false,
    });
    await render(<AlertRulesCard />);
    expect(container?.textContent).toContain('Sample rotation · not a live feed');
    expect(container?.textContent).not.toContain('Live in rotation');

    act(() => root?.unmount());
    container?.remove();
    appState.current = context('en', {
      bundle: { meta: { sampleRotation: true }, bosses: [boss()] },
      settings: { alertRules: [createBossAlert('garchomp', NOW)], weather: 'none' },
      stale: true,
    });
    await render(<AlertRulesCard />);
    expect(container?.textContent).toContain('Sample rotation · live paused');
    expect(container?.textContent).not.toContain('Live in rotation');
  });

  it('removes a rule and disables a duplicate target in the picker', async () => {
    const setSetting = vi.fn();
    appState.current = context('en', {
      setSetting,
      settings: { alertRules: [createWeatherAlert('water', NOW)], weather: 'rainy' },
    });
    await render(<AlertRulesCard />);

    await clickButton('Remove Weather boost: Water');
    expect(setSetting).toHaveBeenCalledWith('alertRules', []);

    await clickButton('Add rule');
    await clickButton('water');
    expect(setSetting).toHaveBeenCalledTimes(1);
  });

  it('uses Japanese copy and matching labels', async () => {
    appState.current = context('ja', {
      settings: {
        alertRules: [createBossAlert('garchomp', NOW), createWeatherAlert('water', NOW)],
        weather: 'rainy',
      },
    });
    await render(<AlertRulesCard />);

    expect(container?.textContent).toContain('カスタム監視ルール');
    expect(container?.textContent).toContain('該当2件 · 全2件');
    expect(container?.textContent).toContain('ボス: ガブリアス');
    expect(container?.textContent).toContain('開催中');
    expect(container?.textContent).toContain('手動の天候「雨」はみずをブーストします');
    expect(container?.querySelector('[aria-label="ボス: ガブリアスを削除"]')).toBeTruthy();
  });
});
