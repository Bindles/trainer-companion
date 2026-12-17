// @vitest-environment happy-dom
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Form } from '@pt/engine';
import { createFlare, FLARE_DURATION_MS } from '../src/flare';
import { RaidHubScreen } from '../src/screens/raid-hub';
import { defaultSettings } from '../src/settings';

const appState = vi.hoisted(() => ({ current: null as Record<string, unknown> | null }));
const navState = vi.hoisted(() => ({ current: null as Record<string, unknown> | null }));
const chatState = vi.hoisted(() => ({ current: null as Record<string, unknown> | null }));
const clipboard = vi.hoisted(() => ({ copyText: vi.fn(async () => true) }));

vi.mock('react-native', async () => await import('react-native-web'));
vi.mock('../src/store', () => ({ useApp: () => appState.current }));
vi.mock('../src/navigation', () => ({ useNav: () => navState.current }));
vi.mock('../src/chat/ChatProvider', () => ({ useChat: () => chatState.current }));
vi.mock('../src/platform/clipboard', () => ({ copyText: clipboard.copyText }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const NOW = Date.UTC(2026, 11, 17, 12);

const mewtwo = {
  id: 'mewtwo',
  speciesId: 'mewtwo',
  dex: 150,
  nameEn: 'Mewtwo',
  nameJa: 'ミュウツー',
  type1: 'psychic',
  type2: null,
  base: { atk: 300, def: 182, sta: 214 },
  isShadow: false,
  isMega: false,
  isPrimal: false,
  released: true,
  fastMoves: [],
  chargedMoves: [],
} as Form;

const bundle = {
  meta: { schemaVersion: 1, version: 'test', builtAt: NOW, oldestSourceAt: NOW, sources: [], counts: { forms: 1, moves: 0, bosses: 1, events: 0, cups: 0 } },
  forms: [mewtwo],
  moves: [],
  bosses: [
    {
      id: 'boss-mewtwo',
      formId: 'mewtwo',
      tier: 5,
      kind: 'normal',
      bossCp: 54148,
      bossHp: 18000,
      bossAtk: 300,
      bossDef: 182,
      movesets: [],
      startsAt: NOW - 1_000,
      endsAt: NOW + 60 * 60_000,
    },
  ],
  events: [],
  cups: [],
};

let root: Root | null = null;
let container: HTMLElement | null = null;

function context(overrides: Record<string, unknown> = {}) {
  const settings = defaultSettings();
  return {
    bundle,
    forms: new Map([['mewtwo', mewtwo]]),
    settings,
    setSetting: vi.fn(),
    tr: (en: string) => en,
    language: 'en',
    now: NOW,
    showNotice: vi.fn(),
    ...overrides,
  };
}

async function render(element: React.ReactElement) {
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  await act(async () => {
    root?.render(element);
    await Promise.resolve();
  });
}

async function clickLabel(label: string) {
  const button = [...(container?.querySelectorAll('button, [role="button"]') ?? [])].find(
    (entry) => entry.textContent?.trim() === label || entry.getAttribute('aria-label') === label,
  ) as HTMLElement | undefined;
  expect(button, `button ${label}`).toBeTruthy();
  await act(async () => {
    button?.click();
    await Promise.resolve();
  });
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
  clipboard.copyText.mockClear();
  appState.current = context();
  navState.current = {
    route: { name: 'raidHub', key: 'raidHub' },
    back: vi.fn(),
    push: vi.fn(),
    openTab: vi.fn(),
    selectTab: vi.fn(),
  };
  chatState.current = {
    rooms: [],
    messages: [],
    identity: { id: 'local', name: 'Rosa', handle: 'rosa', team: 'mystic', accent: 'moss' },
    status: 'local',
    peers: [],
    relayConfigured: false,
    relayReady: false,
    createRoom: vi.fn(async () => ({ id: 'room:flare', inviteCode: 'FLR123' })),
    openRoomByCode: vi.fn(async () => null),
    postToRoom: vi.fn(async () => null),
    deleteMessage: vi.fn(async () => undefined),
    selectRoom: vi.fn(),
  };
});

afterEach(() => {
  act(() => root?.unmount());
  vi.useRealTimers();
  container?.remove();
  root = null;
  container = null;
});

describe('Raid Hub flare card', () => {
  it('lights a flare for the selected boss and opens a flare chat room', async () => {
    await render(<RaidHubScreen />);
    expect(container?.textContent).toContain('RAID FLARE · 15 MINUTES');
    expect(container?.textContent).toContain('One flare at a time.');
    await clickLabel('Light a flare · Mewtwo');

    expect(chatState.current?.createRoom).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'Flare · Mewtwo', kind: 'raid', accent: 'gold' }),
    );
    expect(appState.current?.setSetting).toHaveBeenCalledWith(
      'flare',
      expect.objectContaining({
        bossId: 'boss-mewtwo',
        bossName: 'Mewtwo',
        roomCode: 'FLR123',
        expiresAt: expect.any(Number),
      }),
    );
    const flare = (appState.current?.setSetting as ReturnType<typeof vi.fn>).mock.calls[0]?.[1] as {
      expiresAt: number;
      litAt: number;
    };
    expect(flare.expiresAt - flare.litAt).toBe(FLARE_DURATION_MS);
    expect(appState.current?.showNotice).toHaveBeenCalledWith(
      expect.stringContaining('Flare lit for 15 minutes'),
      'success',
    );
  });

  it('shows the countdown, opens the flare chat and puts the flare out', async () => {
    const settings = defaultSettings();
    settings.flare = createFlare({
      bossId: 'boss-mewtwo',
      bossName: 'Mewtwo',
      formId: 'mewtwo',
      roomCode: 'FLR123',
      now: NOW - 60_000,
    });
    appState.current = context({ settings });
    await render(<RaidHubScreen />);

    expect(container?.textContent).toContain('Lit. Room code FLR123.');
    expect(container?.textContent).toContain('14:00');
    await act(async () => {
      vi.advanceTimersByTime(1000);
    });
    expect(container?.textContent).toContain('13:59');
    await clickLabel('Open flare chat');
    expect(navState.current?.openTab).toHaveBeenCalledWith(
      'chat',
      expect.objectContaining({ roomCode: 'FLR123' }),
    );
    await clickLabel('Copy code');
    expect(clipboard.copyText).toHaveBeenCalledWith('FLR123');
    expect(appState.current?.showNotice).toHaveBeenCalledWith('Room code copied.', 'success');
    await clickLabel('Put out flare');
    expect(appState.current?.setSetting).toHaveBeenCalledWith('flare', null);
  });

  it('shows an ended flare with its room code and allows a new one', async () => {
    const settings = defaultSettings();
    settings.flare = createFlare({
      bossId: 'boss-mewtwo',
      bossName: 'Mewtwo',
      formId: 'mewtwo',
      roomCode: 'FLR123',
      now: NOW - FLARE_DURATION_MS - 1_000,
    });
    appState.current = context({ settings });
    await render(<RaidHubScreen />);

    expect(container?.textContent).toContain('This flare ended. Room code FLR123 still opens its chat.');
    expect(container?.textContent).not.toContain('Put out flare');
    await clickLabel('Open flare chat');
    expect(navState.current?.openTab).toHaveBeenCalled();
  });
});
