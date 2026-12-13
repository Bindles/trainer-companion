// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { ChatProvider, useChat } from '../src/chat/ChatProvider';
import { roomIdForCode } from '../src/chat/flows';
import { createLiveRelay, type LiveEvent, type LiveRelay } from '../src/chat/live';
import type { ChatIdentity, ChatMessage, ChatRoom, RaidCard, RaidStatus } from '../src/chat/types';
import { defaultSettings } from '../src/settings';
import { TEAM_UP_CODE, openTeamUpLobbies, teamUpCard } from '../src/teamUp';
import { FakeBroker, relayMessage, relayTick } from './relay-fixture';

type ChatApi = ReturnType<typeof useChat>;
type Settings = ReturnType<typeof defaultSettings>;

interface AppStub {
  chat: { rooms: ChatRoom[]; messages: ChatMessage[] };
  settings: Settings;
  setSetting: (...args: unknown[]) => void;
  saveChatRoom: (room: ChatRoom) => Promise<void>;
  saveChatMessage: (message: ChatMessage) => Promise<void>;
}

const appState = vi.hoisted(() => ({ current: null as AppStub | null }));
const relayState = vi.hoisted(() => ({
  current: null as { configured: boolean; client: SupabaseClient | null } | null,
}));

vi.mock('../src/store', () => ({ useApp: () => appState.current }));
vi.mock('../src/auth/AuthProvider', () => ({ useAuth: () => ({ profile: null }) }));
vi.mock('../src/chat/RelayProvider', () => ({ useRelay: () => relayState.current }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const host: ChatIdentity = {
  id: 'trainer-a',
  name: 'Trainer A',
  handle: 'trainer-a',
  team: 'Mystic',
  accent: 'moss',
};

const guest: ChatIdentity = {
  id: 'trainer-b',
  name: 'Trainer B',
  handle: 'trainer-b',
  team: 'Valor',
  accent: 'gold',
};

function room(name: string, inviteCode: string): ChatRoom {
  const now = Date.now();
  return {
    id: roomIdForCode(inviteCode),
    name,
    topic: 'Two-client test',
    kind: 'raid',
    icon: '◈',
    accent: 'moss',
    createdAt: now,
    updatedAt: now,
    lastReadAt: now,
    pinned: false,
    muted: false,
    archived: false,
    inviteCode,
  };
}

const boardRoom = room('Team Up', TEAM_UP_CODE);
const hostRoom = room('Tuesday raid bus', 'ABC123');

function raidCard(overrides: Partial<RaidCard> = {}): RaidCard {
  return {
    kind: 'raid',
    bossName: 'Mega Rayquaza',
    bossFormId: 'rayquaza_mega',
    startsAt: Date.now() + 10 * 60_000,
    slots: 2,
    joined: [host.id],
    note: 'Weather trio',
    partyId: null,
    hostName: host.name,
    trainerCode: '123456789012',
    remote: true,
    status: 'open',
    members: [{ id: host.id, name: host.name, ready: true }],
    ...overrides,
  };
}

interface Harness {
  guestEvents: LiveEvent[];
  chat: ChatApi;
  listing: ChatMessage;
  hostCard: ChatMessage;
}

let root: Root | null = null;
let container: HTMLElement | null = null;
let guestRelay: LiveRelay | null = null;

async function mountHost(): Promise<Harness> {
  const settings = defaultSettings();
  settings.profile.localId = host.id;
  settings.profile.displayName = host.name;
  settings.profile.handle = host.handle;

  const listing = relayMessage({
    id: 'msg:listing',
    roomId: boardRoom.id,
    card: teamUpCard(raidCard(), 'ABC123'),
    createdAt: Date.now() - 1_000,
  });
  const hostCard = relayMessage({
    id: 'msg:host-card',
    roomId: hostRoom.id,
    card: teamUpCard(raidCard(), 'ABC123'),
  });
  const chat = { rooms: [boardRoom, hostRoom], messages: [listing, hostCard] };

  appState.current = {
    chat,
    settings,
    setSetting: vi.fn(),
    saveChatRoom: async (next) => {
      const index = chat.rooms.findIndex((entry) => entry.id === next.id);
      if (index === -1) chat.rooms.push(next);
      else chat.rooms[index] = next;
    },
    saveChatMessage: async (next) => {
      const index = chat.messages.findIndex((entry) => entry.id === next.id);
      if (index === -1) chat.messages.push(next);
      else chat.messages[index] = next;
    },
  };

  const broker = new FakeBroker();
  relayState.current = { configured: true, client: broker as unknown as SupabaseClient };

  let captured: ChatApi | null = null;
  function Capture() {
    captured = useChat();
    return null;
  }

  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  await act(async () => {
    root?.render(
      <ChatProvider>
        <Capture />
      </ChatProvider>,
    );
  });
  if (!captured) throw new Error('ChatProvider did not expose chat');

  const guestEvents: LiveEvent[] = [];
  guestRelay = createLiveRelay(
    {
      identity: guest,
      roomId: boardRoom.id,
      onEvent: (event) => guestEvents.push(event),
      onPeers: () => undefined,
      onStatus: () => undefined,
    },
    broker as unknown as SupabaseClient,
  );
  await act(async () => {
    await relayTick(20);
  });

  return { guestEvents, chat: captured, listing, hostCard };
}

function boardUpdates(events: LiveEvent[]): ChatMessage[] {
  return events
    .filter(
      (event): event is Extract<LiveEvent, { type: 'message' }> =>
        event.type === 'message' && event.message.roomId === boardRoom.id,
    )
    .map((event) => event.message);
}

async function waitForBoardUpdate(
  events: LiveEvent[],
  matches: (card: RaidCard) => boolean,
): Promise<ChatMessage[]> {
  const deadline = Date.now() + 2_000;
  while (Date.now() < deadline) {
    const updates = boardUpdates(events);
    const latest = updates.at(-1)?.card;
    if (latest?.kind === 'raid' && matches(latest)) return updates;
    await act(async () => {
      await relayTick(10);
    });
  }
  throw new Error('host did not republish its board listing');
}

afterEach(() => {
  if (root) act(() => root?.unmount());
  guestRelay?.close();
  container?.remove();
  root = null;
  container = null;
  guestRelay = null;
  appState.current = null;
  relayState.current = null;
});

describe('Team Up board republish', () => {
  it('drops a host listing for a remote joiner when the last slot fills', async () => {
    const harness = await mountHost();
    expect(openTeamUpLobbies([harness.listing], boardRoom.id, Date.now())).toHaveLength(1);

    await act(async () => {
      guestRelay?.send({
        type: 'raid-join',
        roomId: hostRoom.id,
        messageId: harness.hostCard.id,
        userId: guest.id,
        name: guest.name,
        joined: true,
      });
      await relayTick(20);
    });

    const updates = await waitForBoardUpdate(
      harness.guestEvents,
      (candidate) => candidate.joined.includes(guest.id) && candidate.joined.length >= candidate.slots,
    );
    const update = updates.at(-1);
    const card = update?.card;
    expect(update?.id).not.toBe(harness.listing.id);
    expect(update?.createdAt).toBeGreaterThan(harness.listing.createdAt);
    expect(card?.kind).toBe('raid');
    if (card?.kind !== 'raid') return;
    expect(card.status).toBe('open');
    expect(card.joined).toEqual([host.id, guest.id]);
    expect(openTeamUpLobbies([harness.listing, ...updates], boardRoom.id, Date.now())).toEqual([]);
  });

  it.each<RaidStatus>(['started', 'done'])(
    'drops a host listing for a remote joiner when the raid becomes %s',
    async (status) => {
      const harness = await mountHost();
      expect(openTeamUpLobbies([harness.listing], boardRoom.id, Date.now())).toHaveLength(1);

      await act(async () => {
        await harness.chat.setRaidStatus(harness.hostCard, status);
        await relayTick(20);
      });

      const updates = await waitForBoardUpdate(harness.guestEvents, (candidate) => candidate.status === status);
      const update = updates.at(-1);
      const card = update?.card;
      expect(update?.id).not.toBe(harness.listing.id);
      expect(update?.createdAt).toBeGreaterThan(harness.listing.createdAt);
      expect(card?.kind).toBe('raid');
      if (card?.kind !== 'raid') return;
      expect(card.status).toBe(status);
      expect(openTeamUpLobbies([harness.listing, ...updates], boardRoom.id, Date.now())).toEqual([]);
    },
  );
});
