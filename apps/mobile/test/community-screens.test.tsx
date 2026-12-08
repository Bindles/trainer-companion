// @vitest-environment happy-dom
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { defaultSettings } from '../src/settings';
import { FriendsScreen } from '../src/screens/friends';
import { MeetupsScreen } from '../src/screens/meetups';

const appState = vi.hoisted(() => ({ current: null as Record<string, unknown> | null }));
const navState = vi.hoisted(() => ({ current: null as Record<string, unknown> | null }));
const chatState = vi.hoisted(() => ({ current: null as Record<string, unknown> | null }));

vi.mock('react-native', async () => await import('react-native-web'));
vi.mock('../src/store', () => ({ useApp: () => appState.current }));
vi.mock('../src/navigation', () => ({ useNav: () => navState.current }));
vi.mock('../src/chat/ChatProvider', () => ({ useChat: () => chatState.current }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const NOW = Date.UTC(2026, 11, 8, 12);
let root: Root | null = null;
let container: HTMLElement | null = null;

function context(overrides: Record<string, unknown> = {}) {
  return {
    settings: defaultSettings(),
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
  navState.current = { back: vi.fn(), selectTab: vi.fn() };
  chatState.current = {
    messages: [],
    rooms: [],
    selectRoom: vi.fn(),
    createRoom: vi.fn(async () => null),
    postToRoom: vi.fn(async () => null),
  };
});

afterEach(() => {
  act(() => root?.unmount());
  container?.remove();
  root = null;
  container = null;
});

describe('Trainer Network screen', () => {
  it('shows the trainer card and pins a circled trainer', async () => {
    const settings = defaultSettings();
    settings.profile.displayName = 'Rosa';
    settings.profile.trainerCode = '123456789012';
    settings.social.friends = [
      {
        id: 'friend:111122223333',
        name: 'Misty',
        trainerCode: '111122223333',
        team: 'mystic',
        note: 'Raid hour regular',
        addedAt: 1,
        lastRoomId: null,
        favorite: false,
      },
    ];
    appState.current = context({ settings });
    await render(<FriendsScreen />);

    expect(container?.textContent).toContain('Trainer Network');
    expect(container?.textContent).toContain('Rosa');
    expect(container?.textContent).toContain('Misty');
    expect(container?.textContent).toContain('1111 2222 3333');

    await clickLabel('Pin trainer');

    expect(appState.current?.setSetting).toHaveBeenCalledWith(
      'social',
      expect.objectContaining({
        friends: [expect.objectContaining({ id: 'friend:111122223333', favorite: true })],
      }),
    );
  });

  it('offers the add form when the circle is empty', async () => {
    await render(<FriendsScreen />);
    expect(container?.textContent).toContain('Build your raid circle');
    expect(container?.textContent).toContain('NEW TRAINER');
  });
});

describe('Meetups screen', () => {
  it('shows the community board and changes the local RSVP', async () => {
    const settings = defaultSettings();
    settings.meetups = [
      {
        id: 'meetup:one',
        title: 'Saturday Safari',
        place: 'City Park',
        startsAt: NOW + 2 * 60 * 60_000,
        durationMinutes: 60,
        capacity: 20,
        note: 'Bring water',
        hostName: 'Rosa',
        rsvp: 'yes',
        roomId: null,
        roomCode: null,
        createdAt: NOW,
        reminderAt: null,
      },
    ];
    appState.current = context({ settings });
    await render(<MeetupsScreen />);

    expect(container?.textContent).toContain('COMMUNITY BOARD');
    expect(container?.textContent).toContain('Saturday Safari');
    expect(container?.textContent).toContain('City Park');
    expect(container?.textContent).toContain('You are going.');

    await clickLabel('Maybe');

    expect(appState.current?.setSetting).toHaveBeenCalledWith(
      'meetups',
      [expect.objectContaining({ id: 'meetup:one', rsvp: 'maybe' })],
    );
  });

  it('opens the planner on an empty board', async () => {
    await render(<MeetupsScreen />);
    expect(container?.textContent).toContain('No meetup on the board.');
    expect(container?.textContent).toContain('NEW MEETUP');
    expect(container?.textContent).toContain('Add to the board');
  });
});
