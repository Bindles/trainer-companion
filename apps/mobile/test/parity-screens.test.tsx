// @vitest-environment happy-dom
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  EMPTY_FLAGS,
  cpAtLevel,
  type Catalogue,
  type Form,
  type Move,
  type OwnedPokemon,
  type PvpRank,
} from '@pt/engine';
import bundleJson from '../assets/bundle.v1.json';
import { defaultSettings } from '../src/settings';
import type { RaidGroup } from '../src/groups';
import type { CatchPost } from '../src/catch-posts';
import { FriendsScreen } from '../src/screens/friends';
import { MeetupsScreen } from '../src/screens/meetups';
import { BoxScreen, PokemonScreen } from '../src/screens/box';
import { CompareCard } from '../src/components/compare-card';
import { exportCatchCard } from '../src/catch-card-share';
import { copyText } from '../src/platform/clipboard';
import { downloadText } from '../src/platform/download';
import { shareFile } from '../src/platform/share-file';

const appState = vi.hoisted(() => ({ current: null as Record<string, unknown> | null }));
const navState = vi.hoisted(() => ({ current: null as Record<string, unknown> | null }));
const chatState = vi.hoisted(() => ({ current: null as Record<string, unknown> | null }));

vi.mock('react-native', async () => await import('react-native-web'));
vi.mock('../src/store', () => ({ useApp: () => appState.current }));
vi.mock('../src/navigation', () => ({ useNav: () => navState.current }));
vi.mock('../src/chat/ChatProvider', () => ({ useChat: () => chatState.current }));
vi.mock('../src/platform/confirm', () => ({ confirmAction: vi.fn(async () => true) }));
vi.mock('../src/platform/clipboard', () => ({ copyText: vi.fn(async () => true) }));
vi.mock('../src/platform/download', () => ({ downloadText: vi.fn(() => true) }));
vi.mock('../src/platform/share-file', () => ({ shareFile: vi.fn(async () => false) }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const bundle = bundleJson as unknown as Catalogue;
const forms = new Map<string, Form>(bundle.forms.map((form) => [form.id, form]));
const moves = new Map<string, Move>(bundle.moves.map((move) => [move.id, move]));
const venusaur = forms.get('venusaur')!;
const garchomp = forms.get('garchomp')!;
const NOW = Date.UTC(2026, 11, 17, 12);

function owned(id: string, formId: string, overrides: Partial<OwnedPokemon> = {}): OwnedPokemon {
  const form = forms.get(formId)!;
  const ivs = { atk: 15, def: 14, sta: 13 };
  return {
    id,
    formId,
    nickname: null,
    cp: cpAtLevel(form, ivs, 40),
    levelX2: 40,
    ivAtk: ivs.atk,
    ivDef: ivs.def,
    ivSta: ivs.sta,
    fastMove: null,
    chargedMove: null,
    caughtAt: 1,
    flags: { ...EMPTY_FLAGS },
    tags: [],
    notes: null,
    scanId: null,
    thumbnailUri: null,
    createdAt: 100,
    updatedAt: 100,
    deletedAt: null,
    ...overrides,
  };
}

function group(overrides: Partial<RaidGroup> = {}): RaidGroup {
  return {
    id: 'group:one',
    name: 'Northside Raiders',
    homeBase: 'City Park, north gate',
    note: 'Wednesdays',
    memberCodes: ['111122223333'],
    roomId: null,
    roomCode: null,
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  };
}

function post(overrides: Partial<CatchPost> = {}): CatchPost {
  return {
    id: 'catchpost:mon-1',
    pokemonId: 'mon-1',
    formId: 'venusaur',
    nickname: null,
    cp: 2500,
    levelX2: 51,
    ivAtk: 15,
    ivDef: 14,
    ivSta: 13,
    shiny: true,
    shadow: false,
    purified: false,
    lucky: false,
    fastMove: null,
    chargedMove: null,
    trainerName: 'Rosa',
    createdAt: NOW,
    ...overrides,
  };
}

function context(overrides: Record<string, unknown> = {}) {
  return {
    box: [] as OwnedPokemon[],
    boxHistory: [],
    forms,
    moves,
    settings: defaultSettings(),
    language: 'en' as const,
    pro: true,
    tr: (en: string) => en,
    showNotice: vi.fn(),
    setSetting: vi.fn(),
    savePokemon: vi.fn(async () => {}),
    savePokemons: vi.fn(async () => {}),
    renamePokemonMany: vi.fn(async () => 0),
    renamePokemon: vi.fn(async () => {}),
    transferPokemon: vi.fn(async () => {}),
    transferPokemons: vi.fn(async () => {}),
    undoBoxHistory: vi.fn(async () => null),
    bestRankFor: vi.fn(() => null),
    ranksFor: vi.fn(() => ({ great: null, ultra: null, master: null })),
    triageFor: vi.fn(() => null),
    speciesCountFor: vi.fn(() => 1),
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

async function clickLabel(label: string) {
  const button = [...(container?.querySelectorAll('button, [role="button"]') ?? [])].find(
    (entry) => entry.textContent?.trim() === label || entry.getAttribute('aria-label') === label,
  ) as HTMLElement | undefined;
  expect(button, `button ${label}`).toBeTruthy();
  await act(async () => {
    button?.click();
  });
}

async function typePlaceholder(placeholder: string, value: string) {
  const input = container?.querySelector(`input[placeholder="${placeholder}"]`) as HTMLInputElement | undefined;
  expect(input, `input ${placeholder}`).toBeTruthy();
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(input, value);
    input?.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

async function clickRowPrefix(prefix: string, index = 0) {
  const rows = [...(container?.querySelectorAll(`[aria-label^="${prefix}"]`) ?? [])] as HTMLElement[];
  expect(rows[index], `row ${prefix} ${index}`).toBeTruthy();
  await act(async () => {
    rows[index]?.click();
  });
}

beforeEach(() => {
  appState.current = context();
  navState.current = { back: vi.fn(), selectTab: vi.fn(), openTab: vi.fn() };
  chatState.current = {
    identity: { id: 'local', name: 'Rosa', handle: 'rosa' },
    messages: [],
    rooms: [],
    selectRoom: vi.fn(),
    createRoom: vi.fn(async () => null),
  };
  vi.mocked(copyText).mockClear();
  vi.mocked(downloadText).mockClear();
  vi.mocked(shareFile).mockClear();
});

afterEach(() => {
  act(() => root?.unmount());
  container?.remove();
  root = null;
  container = null;
});

describe('catch card export adapter', () => {
  it('downloads on web, shares on native and reports unavailable', async () => {
    expect(await exportCatchCard('<svg/>', 'catch.svg', 'web')).toBe('downloaded');
    expect(downloadText).toHaveBeenCalledWith('catch.svg', '<svg/>', 'image/svg+xml');
    vi.mocked(shareFile).mockResolvedValueOnce(true);
    expect(await exportCatchCard('<svg/>', 'catch.svg', 'ios')).toBe('shared');
    expect(await exportCatchCard('<svg/>', 'catch.svg', 'ios')).toBe('unavailable');
    vi.mocked(downloadText).mockReturnValueOnce(false);
    expect(await exportCatchCard('<svg/>', 'catch.svg', 'web')).toBe('unavailable');
  });
});

describe('direct message rooms', () => {
  it('creates a DM room from a circle trainer and saves it', async () => {
    const settings = defaultSettings();
    settings.profile.displayName = 'Rosa';
    settings.social.friends = [
      {
        id: 'friend:111122223333',
        name: 'Misty',
        trainerCode: '111122223333',
        team: 'mystic',
        note: '',
        addedAt: 1,
        lastRoomId: null,
        favorite: false,
      },
    ];
    appState.current = context({ settings });
    const room = { id: 'room:dm-1', inviteCode: 'DM1234', kind: 'dm', name: 'DM · Misty' };
    const createRoom = vi.fn(async () => room);
    chatState.current = {
      messages: [],
      rooms: [],
      selectRoom: vi.fn(),
      createRoom,
    };
    const openTab = vi.fn();
    navState.current = { back: vi.fn(), selectTab: vi.fn(), openTab };

    await render(<FriendsScreen />);
    await clickLabel('Message');

    expect(createRoom).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: 'dm',
        name: 'DM · Misty',
        topic: expect.stringContaining('1111 2222 3333'),
      }),
    );
    expect(appState.current?.setSetting).toHaveBeenCalledWith(
      'social',
      expect.objectContaining({
        friends: [expect.objectContaining({ id: 'friend:111122223333', lastRoomId: 'room:dm-1' })],
      }),
    );
    expect(chatState.current?.selectRoom).toHaveBeenCalledWith('room:dm-1');
    expect(openTab).toHaveBeenCalledWith('chat', expect.objectContaining({ roomCode: 'DM1234' }));
  });

  it('reuses an existing DM room and reports a failed room creation', async () => {
    const settings = defaultSettings();
    settings.social.friends = [
      {
        id: 'friend:111122223333',
        name: 'Misty',
        trainerCode: '111122223333',
        team: 'mystic',
        note: '',
        addedAt: 1,
        lastRoomId: 'room:dm-old',
        favorite: false,
      },
    ];
    appState.current = context({ settings });
    const createRoom = vi.fn(async () => null);
    chatState.current = {
      messages: [],
      rooms: [{ id: 'room:dm-old', inviteCode: 'OLD123', kind: 'dm', name: 'DM · Misty' }],
      selectRoom: vi.fn(),
      createRoom,
    };
    navState.current = { back: vi.fn(), selectTab: vi.fn(), openTab: vi.fn() };
    await render(<FriendsScreen />);
    await clickLabel('Message');
    expect(createRoom).not.toHaveBeenCalled();
    expect(chatState.current?.selectRoom).toHaveBeenCalledWith('room:dm-old');
    expect(navState.current?.openTab).toHaveBeenCalledWith('chat', expect.objectContaining({ roomCode: 'OLD123' }));

    act(() => root?.unmount());
    container?.remove();
    const topicSettings = defaultSettings();
    topicSettings.social.friends = [
      { ...settings.social.friends[0]!, lastRoomId: null },
    ];
    appState.current = context({ settings: topicSettings });
    chatState.current = {
      messages: [],
      rooms: [
        {
          id: 'room:dm-topic',
          inviteCode: 'TOP123',
          kind: 'dm',
          name: 'DM · Misty',
          topic: 'Direct room with Misty (1111 2222 3333).',
        },
      ],
      selectRoom: vi.fn(),
      createRoom,
    };
    await render(<FriendsScreen />);
    await clickLabel('Message');
    expect(chatState.current?.selectRoom).toHaveBeenCalledWith('room:dm-topic');

    act(() => root?.unmount());
    container?.remove();
    chatState.current = { messages: [], rooms: [], selectRoom: vi.fn(), createRoom };
    await render(<FriendsScreen />);
    await clickLabel('Message');
    expect(createRoom).toHaveBeenCalledWith(expect.objectContaining({ kind: 'dm' }));
    expect(appState.current?.showNotice).toHaveBeenCalledWith(
      'Could not open a direct room.',
      'danger',
    );
  });
});

describe('catch feed on Trainer Network', () => {
  it('shares a local post as an SVG and removes it', async () => {
    const settings = defaultSettings();
    settings.catchPosts = [post()];
    appState.current = context({ settings });
    await render(<FriendsScreen />);
    expect(container?.textContent).toContain('Catch feed');
    expect(container?.textContent).toContain('Venusaur');
    expect(container?.textContent).toContain('Trainer: Rosa');

    await clickLabel('Share card');
    expect(downloadText).toHaveBeenCalledWith(
      expect.stringMatching(/^catch-venusaur-\d+\.svg$/),
      expect.stringContaining('<svg'),
      'image/svg+xml',
    );
    expect(appState.current?.showNotice).toHaveBeenCalledWith(
      expect.stringContaining('downloaded'),
      'success',
    );

    await clickLabel('Remove');
    expect(appState.current?.setSetting).toHaveBeenCalledWith('catchPosts', []);
  });

  it('warns when a post points at a missing form', async () => {
    const settings = defaultSettings();
    settings.catchPosts = [post({ formId: 'missing-form' })];
    appState.current = context({ settings });
    await render(<FriendsScreen />);
    await clickLabel('Share card');
    expect(appState.current?.showNotice).toHaveBeenCalledWith(
      'This catch card is missing its Pokémon data.',
      'warning',
    );
  });
});

describe('raid groups on Meetups', () => {
  it('creates a group with a home base and circle members', async () => {
    const settings = defaultSettings();
    settings.social.friends = [
      {
        id: 'friend:111122223333',
        name: 'Misty',
        trainerCode: '111122223333',
        team: 'mystic',
        note: '',
        addedAt: 1,
        lastRoomId: null,
        favorite: false,
      },
    ];
    appState.current = context({ settings });
    await render(<MeetupsScreen />);

    expect(container?.textContent).toContain('Raid groups');
    expect(container?.textContent).toContain('No raid groups yet');
    await clickLabel('New group');
    await typePlaceholder('Northside Raiders', 'Northside Raiders');
    await typePlaceholder('Riverside Gym, west entrance', 'City Park');
    await clickLabel('Misty');
    await clickLabel('Create group');

    expect(appState.current?.setSetting).toHaveBeenCalledWith(
      'groups',
      [expect.objectContaining({ name: 'Northside Raiders', homeBase: 'City Park', memberCodes: ['111122223333'] })],
    );
  });

  it('opens a group room, copies an invite and edits or deletes a group', async () => {
    const settings = defaultSettings();
    settings.groups = [group()];
    settings.social.friends = [
      {
        id: 'friend:111122223333',
        name: 'Misty',
        trainerCode: '111122223333',
        team: 'mystic',
        note: '',
        addedAt: 1,
        lastRoomId: null,
        favorite: false,
      },
    ];
    appState.current = context({ settings });
    const createRoom = vi.fn(async () => ({ id: 'room:group', inviteCode: 'GRP123' }));
    chatState.current = {
      messages: [],
      rooms: [],
      selectRoom: vi.fn(),
      createRoom,
    };
    await render(<MeetupsScreen />);
    expect(container?.textContent).toContain('Northside Raiders');

    await clickLabel('Open room');
    expect(createRoom).toHaveBeenCalledWith(expect.objectContaining({ name: 'Group · Northside Raiders' }));
    expect(appState.current?.setSetting).toHaveBeenCalledWith(
      'groups',
      [expect.objectContaining({ id: 'group:one', roomId: 'room:group', roomCode: 'GRP123' })],
    );
    expect(chatState.current?.selectRoom).toHaveBeenCalledWith('room:group');
    expect(navState.current?.selectTab).toHaveBeenCalledWith('chat');

    await clickLabel('Copy invite');
    expect(copyText).toHaveBeenCalledWith(expect.stringContaining('Room code: GRP123'));
    expect(copyText).toHaveBeenCalledWith(expect.stringContaining('Members: Misty'));

    await clickLabel('Edit');
    await typePlaceholder('Riverside Gym, west entrance', 'Harbor');
    await clickLabel('Save group');
    expect(appState.current?.setSetting).toHaveBeenCalledWith(
      'groups',
      [expect.objectContaining({ id: 'group:one', homeBase: 'Harbor' })],
    );

    await clickLabel('Delete');
    expect(appState.current?.setSetting).toHaveBeenCalledWith('groups', []);
  });
});

describe('Box marks and compare', () => {
  it('shows a mark dot, filters marked rows and compares two selected Pokémon', async () => {
    const settings = defaultSettings();
    settings.favouriteMarks = { 'mon-a': 'red' };
    const monA = owned('mon-a', 'venusaur');
    const monB = owned('mon-b', 'garchomp');
    appState.current = context({ settings, box: [monA, monB] });
    await render(<BoxScreen />);
    expect(container?.textContent).toContain('2 shown');

    await clickLabel('Marked');
    expect(container?.textContent).toContain('1 shown');
    expect(container?.querySelector(`[aria-label="Venusaur CP ${monA.cp} · Red"]`)).toBeTruthy();
    await clickLabel('All');

    await clickLabel('Select');
    await clickRowPrefix(`Venusaur CP ${monA.cp}`);
    await clickRowPrefix(`Garchomp CP ${monB.cp}`);
    await clickLabel('Compare 2');
    expect(container?.textContent).toContain('COMPARE');
    expect(container?.textContent).toContain('Close compare');
    expect(container?.textContent).toContain('Venusaur');
    expect(container?.textContent).toContain('Garchomp');
    await clickLabel('Close compare');
    expect(container?.textContent).not.toContain('Close compare');
  });

  it('renders ranks and missing ranks in a standalone compare card', async () => {
    const left = owned('mon-a', 'venusaur');
    const right = owned('mon-b', 'garchomp');
    const rank = {
      rank: 5,
      total: 4096,
      percentile: 99,
      levelX2: 40,
      cp: 2400,
      statProduct: 1,
      spread: '0/15/15',
    } as PvpRank;
    await render(
      <CompareCard
        left={left}
        right={right}
        forms={forms}
        moves={moves}
        ranksFor={(mon) => ({ great: mon.id === 'mon-a' ? rank : null, ultra: null, master: null })}
        marks={{ 'mon-a': 'green' }}
        language="en"
        tr={(en) => en}
      />,
    );
    expect(container?.textContent).toContain('#5 · 99%');
    expect(container?.textContent).toContain('—');
    expect(container?.textContent).toContain('Green');
  });
});

describe('Pokémon catch panel and marks', () => {
  it('sets a favourite mark, adds a catch card to the feed and shares it', async () => {
    const mon = owned('mon-1', 'venusaur');
    appState.current = context({ box: [mon] });
    navState.current = {
      back: vi.fn(),
      push: vi.fn(),
      openIvLab: vi.fn(),
      route: { name: 'pokemon', key: 'pokemon:mon-1', pokemonId: 'mon-1' },
    };
    await render(<PokemonScreen />);

    await clickLabel('Blue');
    expect(appState.current?.setSetting).toHaveBeenCalledWith('favouriteMarks', { 'mon-1': 'blue' });

    await clickLabel('Add to feed');
    expect(appState.current?.setSetting).toHaveBeenCalledWith(
      'catchPosts',
      [expect.objectContaining({ pokemonId: 'mon-1', formId: 'venusaur' })],
    );

    await clickLabel('Share catch card');
    expect(downloadText).toHaveBeenCalledWith(
      expect.stringMatching(/^catch-venusaur-\d+\.svg$/),
      expect.stringContaining('<svg'),
      'image/svg+xml',
    );
    expect(appState.current?.showNotice).toHaveBeenLastCalledWith(
      'Catch card downloaded as an SVG.',
      'success',
    );

    vi.mocked(downloadText).mockReturnValueOnce(false);
    vi.mocked(shareFile).mockResolvedValueOnce(true);
    await clickLabel('Share catch card');
    expect(appState.current?.showNotice).toHaveBeenLastCalledWith(
      'Catch card file opened in the share sheet.',
      'success',
    );

    vi.mocked(downloadText).mockReturnValueOnce(false);
    await clickLabel('Share catch card');
    expect(appState.current?.showNotice).toHaveBeenLastCalledWith(
      'Sharing is unavailable on this device.',
      'warning',
    );
  });
});
