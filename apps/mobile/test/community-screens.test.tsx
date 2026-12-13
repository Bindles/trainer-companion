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

  it('adds a trainer with a 12-digit code', async () => {
    await render(<FriendsScreen />);
    const inputs = [...(container?.querySelectorAll('input') ?? [])] as HTMLInputElement[];
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(inputs[0], 'Rosa');
      inputs[0]?.dispatchEvent(new Event('input', { bubbles: true }));
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(inputs[1], '123456789012');
      inputs[1]?.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await clickLabel('Add to circle');
    expect(appState.current?.setSetting).toHaveBeenCalledWith(
      'social',
      expect.objectContaining({
        friends: [expect.objectContaining({ name: 'Rosa', trainerCode: '123456789012' })],
      }),
    );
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

  it('seeds a new meetup poll with the host’s RSVP', async () => {
    const settings = defaultSettings();
    settings.meetups = [
      {
        id: 'meetup:one',
        title: 'Saturday Safari',
        place: 'City Park',
        startsAt: NOW + 2 * 60 * 60_000,
        durationMinutes: 60,
        capacity: 20,
        note: '',
        hostName: 'Rosa',
        rsvp: 'maybe',
        roomId: null,
        roomCode: null,
        createdAt: NOW,
        reminderAt: null,
      },
    ];
    const createRoom = vi.fn(async () => ({ id: 'room:new', inviteCode: 'NEW123' }));
    appState.current = context({ settings });
    chatState.current = {
      messages: [],
      rooms: [],
      identity: { id: 'local' },
      selectRoom: vi.fn(),
      createRoom,
      updateRoom: vi.fn(),
      updateCard: vi.fn(),
      postToRoom: vi.fn(async () => null),
    };
    await render(<MeetupsScreen />);

    await clickLabel('Open room & poll');

    expect(createRoom).toHaveBeenCalledWith(
      expect.objectContaining({
        initialCard: expect.objectContaining({
          kind: 'poll',
          options: expect.arrayContaining([
            expect.objectContaining({ votes: [] }),
            expect.objectContaining({ votes: ['local'] }),
          ]),
        }),
      }),
    );
  });

  it('rejects a rolled date instead of writing a plan', async () => {
    await render(<MeetupsScreen />);
    const inputs = [...(container?.querySelectorAll('input') ?? [])] as HTMLInputElement[];
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
    await act(async () => {
      set?.call(inputs[0], 'Saturday Safari');
      inputs[0]?.dispatchEvent(new Event('input', { bubbles: true }));
      set?.call(inputs[1], 'City Park');
      inputs[1]?.dispatchEvent(new Event('input', { bubbles: true }));
      set?.call(inputs[2], '2026-02-31');
      inputs[2]?.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await clickLabel('Add to the board');
    expect(container?.textContent).toContain('Use a real date');
    expect(appState.current?.setSetting).not.toHaveBeenCalled();
  });

  it('edits a plan in place without losing its room', async () => {
    const settings = defaultSettings();
    settings.meetups = [
      {
        id: 'meetup:one',
        title: 'Saturday Safari',
        place: 'City Park',
        startsAt: NOW + 2 * 60 * 60_000,
        durationMinutes: 60,
        capacity: 20,
        note: '',
        hostName: 'Rosa',
        rsvp: 'yes',
        roomId: 'room:one',
        roomCode: 'ABC123',
        createdAt: NOW,
        reminderAt: null,
      },
    ];
    const updateRoom = vi.fn(async () => undefined);
    const updateCard = vi.fn(async () => undefined);
    const poll = {
      id: 'poll:one',
      roomId: 'room:one',
      createdAt: NOW,
      deletedAt: null,
      authorId: 'local',
      card: { kind: 'poll', question: 'Coming to Saturday Safari?', options: [] },
    };
    appState.current = context({ settings });
    chatState.current = {
      messages: [poll],
      rooms: [{ id: 'room:one', inviteCode: 'ABC123' }],
      selectRoom: vi.fn(),
      createRoom: vi.fn(async () => null),
      updateRoom,
      updateCard,
      postToRoom: vi.fn(async () => null),
    };
    await render(<MeetupsScreen />);

    await clickLabel('Edit');
    expect(container?.textContent).toContain('EDIT MEETUP');
    expect(container?.textContent).toContain('Save changes');

    const input = container?.querySelector('input') as HTMLInputElement;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(input, 'Sunday Safari');
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await clickLabel('Save changes');

    expect(appState.current?.setSetting).toHaveBeenCalledWith(
      'meetups',
      [
        expect.objectContaining({
          id: 'meetup:one',
          title: 'Sunday Safari',
          roomId: 'room:one',
          roomCode: 'ABC123',
        }),
      ],
    );
    expect(updateRoom).toHaveBeenCalled();
    expect(updateCard).toHaveBeenCalledWith(
      poll,
      expect.objectContaining({ question: 'Coming to Sunday Safari?' }),
    );
  });

  it('shows the shared public-relay warning when the relay is configured', async () => {
    chatState.current = {
      messages: [],
      rooms: [],
      selectRoom: vi.fn(),
      createRoom: vi.fn(async () => null),
      postToRoom: vi.fn(async () => null),
      relayConfigured: true,
    };
    await render(<MeetupsScreen />);

    expect(container?.textContent).toContain('Public relay');
    expect(container?.textContent).toContain(
      'Anyone with the relay URL and key can read chat rooms, Team Up listings and meetup polls.',
    );
    expect(container?.textContent).toContain('not end-to-end encrypted');
  });
});
