import { describe, expect, it } from 'vitest';
import {
  chatWhen,
  latestMessage,
  latestRoomTimestamp,
  togglePollVote,
  setRaidJoin,
  setRaidReady,
  toggleRaidJoin,
  toggleRaidReady,
  raidMembers,
  raidReadyCount,
  raidStatusOf,
  messagePreview,
  roomMatches,
  toggleReaction,
  unreadForRoom,
} from '../src/chat/types';
import { seedChat } from '../src/chat/seed';
import {
  createCodeRoom,
  createPollCard,
  createRaidCard,
  createTradeCard,
  codeShareMode,
  isRelayedMessage,
  isRelayedRoom,
  isRoomCode,
  mergeLiveMessage,
  mergeLivePollVote,
  mergeLiveRaidJoin,
  mergeLiveRaidReady,
  mergeLiveRaidStatus,
  mergeLiveReaction,
  mergeRelayedRoom,
  mergeSyncedMessage,
  messagesForSync,
  normalizeRoomCode,
  parseInvite,
  roomIdForCode,
  roomPreview,
  splitRooms,
  unreadCounts,
  unreadTotal,
} from '../src/chat/flows';
import type { ChatMessage } from '../src/chat/types';
import { defaultSettings, mergeSettings } from '../src/settings';

const NOW = 1_800_000_000_000;

describe('chat model', () => {
  it('seeds rooms with cards and a clear starter conversation', () => {
    const chat = seedChat(NOW);
    expect(chat.rooms).toHaveLength(4);
    expect(chat.messages.some((message) => message.card?.kind === 'raid')).toBe(true);
    expect(chat.messages.some((message) => message.card?.kind === 'trade')).toBe(true);
    expect(chat.rooms.some((room) => room.pinned)).toBe(true);
  });

  it('counts unread messages by room and viewer', () => {
    const chat = seedChat(NOW);
    const room = chat.rooms.find((entry) => entry.id === 'room:shiny-corner')!;
    const count = unreadForRoom(chat.messages, room.id, NOW - 16 * 60_000, 'local-viewer');
    expect(count).toBeGreaterThanOrEqual(2);
    expect(unreadForRoom(chat.messages, room.id, NOW, 'local-viewer')).toBe(0);
  });

  it('marks a room read using only that room’s latest message', () => {
    const chat = seedChat(NOW);
    const battle = chat.rooms.find((room) => room.id === 'room:battle-lab')!;
    const latest = latestRoomTimestamp(chat.messages, battle.id, battle.lastReadAt);
    const newestOverall = Math.max(...chat.messages.map((message) => message.createdAt));
    expect(latest).toBeLessThan(newestOverall);
    expect(unreadForRoom(chat.messages, battle.id, latest, 'viewer')).toBe(0);
  });

  it('merges raid joins and poll votes without wiping other people', () => {
    const chat = seedChat(NOW);
    const raid = chat.messages.find((message) => message.card?.kind === 'raid')!;
    if (raid.card?.kind !== 'raid') throw new Error('raid card missing');
    const first = toggleRaidJoin(raid.card, 'a');
    const second = toggleRaidJoin(first, 'b');
    expect(second.joined).toContain('a');
    expect(second.joined).toContain('b');
    expect(toggleRaidJoin(second, 'a').joined).not.toContain('a');

    const poll = {
      kind: 'poll' as const,
      question: 'Which cup?',
      options: [
        { id: 'great', label: 'Great', votes: ['a'] },
        { id: 'ultra', label: 'Ultra', votes: [] },
      ],
    };
    const voted = togglePollVote(poll, 'ultra', 'b');
    expect(voted.options[1]?.votes).toEqual(['b']);
    expect(voted.options[0]?.votes).toEqual(['a']);
    const switched = togglePollVote(voted, 'ultra', 'a');
    expect(switched.options[0]?.votes).toEqual([]);
    expect(switched.options[1]?.votes).toEqual(['b', 'a']);
  });

  it('toggles reactions without losing other people', () => {
    const first = toggleReaction([], '🔥', 'a');
    expect(first).toEqual([{ emoji: '🔥', userIds: ['a'] }]);
    const second = toggleReaction(first, '🔥', 'b');
    expect(second[0]?.userIds).toEqual(['a', 'b']);
    expect(toggleReaction(second, '🔥', 'a')[0]?.userIds).toEqual(['b']);
    expect(toggleReaction(toggleReaction(second, '🔥', 'a'), '🔥', 'b')).toEqual([]);
  });

  it('filters rooms by kind and search text', () => {
    const chat = seedChat(NOW);
    const trade = chat.rooms.find((room) => room.kind === 'trade')!;
    expect(roomMatches(trade, 'trade', '')).toBe(true);
    expect(roomMatches(trade, 'raid', '')).toBe(false);
    expect(roomMatches(trade, 'all', 'stardust')).toBe(true);
    expect(roomMatches(trade, 'all', 'not-a-room')).toBe(false);
  });

  it('summaries cards and times without leaking the body', () => {
    const chat = seedChat(NOW);
    const raid = chat.messages.find((message) => message.card?.kind === 'raid')!;
    expect(messagePreview(raid)).toContain('Mewtwo');
    const trade = chat.messages.find((message) => message.card?.kind === 'trade')!;
    expect(messagePreview(trade)).toContain('Shiny');
    const pollMessage = {
      ...raid,
      body: '',
      card: { kind: 'poll' as const, question: 'Which cup?', options: [] },
    };
    expect(messagePreview(pollMessage)).toContain('Poll');
    expect(latestMessage(chat.messages, 'room:shiny-corner')?.roomId).toBe('room:shiny-corner');
    expect(chatWhen(NOW - 120_000, NOW)).toBe('2m');
    expect(chatWhen(NOW, NOW)).toBe('now');
  });

  it('merges profile and chat customization with safe defaults', () => {
    const settings = defaultSettings();
    const merged = mergeSettings({
      ...settings,
      profile: { ...settings.profile, displayName: '  Ash  ', level: 999, team: 'valor', avatarAccent: 'violet' },
      chat: { ...settings.chat, defaultRoomKind: 'trade', defaultRaidSlots: 5, defaultStartMinutes: 15 },
    });
    expect(merged.profile.displayName).toBe('  Ash  ');
    expect(merged.profile.level).toBe(80);
    expect(merged.profile.team).toBe('valor');
    expect(merged.profile.avatarAccent).toBe('violet');
    expect(merged.chat.defaultRoomKind).toBe('trade');
    expect(merged.chat.defaultRaidSlots).toBe(5);
    expect(merged.chat.defaultStartMinutes).toBe(15);
    const fallback = mergeSettings({ profile: { level: 0, team: 'bad' as never } });
    expect(fallback.profile.level).toBeGreaterThanOrEqual(1);
    expect(fallback.profile.team).toBe('none');
  });
});

describe('chat card creation', () => {
  it('builds raid cards with trimmed copy, a real start time and an optional party', () => {
    const card = createRaidCard({
      bossName: '  Mewtwo  ',
      slots: 9,
      startInMinutes: 30,
      note: '  Psychic counters  ',
      party: { id: 'party:psychic', name: 'Psychic core' },
      now: NOW,
    });
    expect(card.bossName).toBe('Mewtwo');
    expect(card.slots).toBe(9);
    expect(card.startsAt).toBe(NOW + 30 * 60_000);
    expect(card.note).toBe('Psychic counters');
    expect(card.partyId).toBe('party:psychic');
    expect(card.partyName).toBe('Psychic core');
    expect(card.joined).toEqual([]);
    const fallback = createRaidCard({ bossName: ' ', slots: 0, startInMinutes: -5, now: NOW });
    expect(fallback.bossName).toBe('Raid boss');
    expect(fallback.slots).toBe(1);
    expect(fallback.startsAt).toBe(NOW);
  });

  it('builds trade cards from comma-separated items', () => {
    const card = createTradeCard({
      offering: ' Shiny Gyarados, Lucky Machop, ',
      seeking: ' Shiny Dratini ',
      note: '  Registered  ',
    });
    expect(card.offering).toEqual(['Shiny Gyarados', 'Lucky Machop']);
    expect(card.seeking).toEqual(['Shiny Dratini']);
    expect(card.note).toBe('Registered');
    expect(card.status).toBe('open');
  });

  it('builds polls with unique option ids and drops blank choices', () => {
    const card = createPollCard(' Which cup? ', ['Great League', ' ', 'Ultra League']);
    expect(card.question).toBe('Which cup?');
    expect(card.options.map((option) => option.label)).toEqual(['Great League', 'Ultra League']);
    expect(new Set(card.options.map((option) => option.id)).size).toBe(2);
    expect(card.options.every((option) => option.votes.length === 0)).toBe(true);
  });
});

describe('room-list presentation', () => {
  it('shows card summaries, removed messages and the empty state', () => {
    const chat = seedChat(NOW);
    const labels = { removed: 'removed', empty: 'empty' };
    const raid = chat.messages.find((message) => message.card?.kind === 'raid')!;
    const trade = chat.messages.find((message) => message.card?.kind === 'trade')!;
    expect(roomPreview(raid, labels)).toBe('Raid team · Mewtwo');
    expect(roomPreview(trade, labels)).toBe('Trade · Shiny Gyarados, Lucky Machop');
    const poll = { ...raid, body: '', card: createPollCard('Which cup?', ['Great', 'Ultra']) };
    expect(roomPreview(poll, labels)).toBe('Poll · Which cup?');
    expect(roomPreview({ ...raid, deletedAt: NOW }, labels)).toBe('removed');
    expect(roomPreview(null, labels)).toBe('empty');
  });

  it('separates archived rooms and keeps only active rooms in the normal sections', () => {
    const chat = seedChat(NOW);
    const shiny = chat.rooms.find((room) => room.id === 'room:shiny-corner')!;
    const archived = { ...shiny, archived: true, updatedAt: NOW - 1 };
    const rooms = [...chat.rooms.filter((room) => room.id !== shiny.id), archived];
    const sections = splitRooms(rooms, 'all', '');
    expect(sections.archived).toHaveLength(1);
    expect(sections.archived[0]?.id).toBe(shiny.id);
    expect(sections.active.some((room) => room.id === shiny.id)).toBe(false);
    expect(sections.pinned.map((room) => room.id)).toContain('room:raid-lounge');
    expect(splitRooms(rooms, 'shiny', '').archived).toHaveLength(1);
    expect(splitRooms(rooms, 'trade', '').archived).toHaveLength(0);
  });

  it('keeps muted and archived rooms out of unread totals', () => {
    const chat = seedChat(NOW);
    const shiny = chat.rooms.find((room) => room.id === 'room:shiny-corner')!;
    const archived = { ...shiny, id: 'room:archived', archived: true, lastReadAt: NOW - 60 * 60_000 };
    const muted = { ...shiny, id: 'room:muted', muted: true, lastReadAt: NOW - 60 * 60_000 };
    const shinyMessages = chat.messages.filter((message) => message.roomId === shiny.id);
    const archivedMessages = shinyMessages.map((message) => ({
      ...message,
      id: `archived:${message.id}`,
      roomId: archived.id,
      authorId: 'peer',
    }));
    const mutedMessages = shinyMessages.map((message) => ({
      ...message,
      id: `muted:${message.id}`,
      roomId: muted.id,
      authorId: 'peer',
    }));
    const counts = unreadCounts(
      [shiny, archived, muted],
      [...chat.messages, ...archivedMessages, ...mutedMessages],
      'viewer',
    );
    expect(counts[shiny.id]).toBeGreaterThan(0);
    expect(counts[archived.id]).toBe(0);
    expect(counts[muted.id]).toBe(0);
    expect(unreadTotal(counts)).toBe(counts[shiny.id]);
  });
});

describe('live merges', () => {
  it('merges a relayed message and room metadata without losing local state', () => {
    const source = seedChat(NOW);
    const local = {
      ...source.rooms.find((room) => room.id === 'room:shiny-corner')!,
      muted: true,
      pinned: true,
      lastReadAt: NOW - 5_000,
    };
    const remote = {
      ...local,
      id: 'room:another-device',
      name: 'Shiny HQ',
      topic: 'Relay rename',
      lastReadAt: 0,
      muted: false,
      pinned: false,
      archived: false,
      updatedAt: NOW + 1_000,
    };
    const incoming: ChatMessage = {
      ...source.messages.find((message) => message.roomId === local.id)!,
      id: 'live:message:1',
      roomId: local.id,
      authorId: 'live:peer',
      authorName: 'Peer',
      createdAt: NOW + 500,
    };
    const merged = mergeLiveMessage({ rooms: [local], messages: [] }, incoming, remote)!;
    expect(merged.room.name).toBe('Shiny HQ');
    expect(merged.room.id).toBe(local.id);
    expect(merged.room.lastReadAt).toBe(local.lastReadAt);
    expect(merged.room.muted).toBe(true);
    expect(merged.room.pinned).toBe(true);
    expect(merged.message.id).toBe('live:message:1');

    const edited = mergeLiveMessage(
      { rooms: [merged.room], messages: [merged.message] },
      { ...incoming, body: 'Edited remotely', editedAt: NOW + 2_000 },
      null,
    );
    expect(edited.room.updatedAt).toBe(merged.room.updatedAt);
  });

  it('merges code-sync room metadata without re-keying the local thread', () => {
    const local = createCodeRoom('ABC123', 'general', 'gold', NOW);
    const remote = {
      ...createCodeRoom('abc-123', 'raid', 'moss', NOW),
      id: 'room:legacy-code-room',
      name: 'Tuesday raid bus',
      lastReadAt: 0,
      updatedAt: NOW - 1,
    };
    // A placeholder created by entering the code has no metadata yet, so it
    // accepts the host even when the host's message timestamps are older.
    const room = mergeRelayedRoom(local, remote);
    expect(room.id).toBe(local.id);
    expect(room.name).toBe('Tuesday raid bus');
    expect(room.kind).toBe('raid');
    expect(room.lastReadAt).toBe(local.lastReadAt);
    const current = { ...room, updatedAt: NOW + 10 };
    const stale = mergeRelayedRoom(current, { ...remote, name: 'Stale name', updatedAt: NOW - 1 });
    expect(stale.name).toBe('Tuesday raid bus');
    const host = {
      ...createCodeRoom('ABC123', 'raid', 'moss', NOW),
      name: 'Tuesday Raid Bus',
      updatedAt: NOW + 100,
    };
    const joinerPlaceholder = {
      ...createCodeRoom('ABC123', 'general', 'gold', NOW),
      updatedAt: NOW + 200,
    };
    const protectedRoom = mergeRelayedRoom(host, joinerPlaceholder);
    expect(protectedRoom.name).toBe('Tuesday Raid Bus');
    expect(protectedRoom.kind).toBe('raid');
    const localEdit = { ...remote, id: 'sync:1', roomId: local.id, editedAt: NOW + 10 };
    expect(
      mergeSyncedMessage(localEdit, { ...localEdit, body: 'stale remote copy', editedAt: null }),
    ).toBe(localEdit);
    expect(mergeSyncedMessage(undefined, localEdit)).toBe(localEdit);
  });

  it('does not invent a room from a relay message for an unknown room', () => {
    const source = seedChat(NOW);
    const unknown: ChatMessage = {
      ...source.messages[0]!,
      id: 'unknown:1',
      roomId: 'room:code-ZZZZZZ',
    };
    expect(mergeLiveMessage(source, unknown)).toBeNull();
    expect(source.rooms.some((room) => room.id === unknown.roomId)).toBe(false);
  });

  it('rejects malformed relayed rooms and messages at the public boundary', () => {
    const source = seedChat(NOW);
    expect(isRelayedRoom(source.rooms[0])).toBe(true);
    expect(isRelayedRoom({ ...source.rooms[0], kind: 'bogus' })).toBe(false);
    expect(isRelayedMessage(source.messages[0])).toBe(true);
    expect(isRelayedMessage({ ...source.messages[0], id: 3 })).toBe(false);
    expect(
      isRelayedMessage({ ...source.messages[0], card: { kind: 'bogus' } }),
    ).toBe(false);
    expect(isRelayedMessage({ ...source.messages[0], card: { kind: 'raid' } })).toBe(false);
    expect(
      isRelayedMessage({ ...source.messages[0], reactions: [{ emoji: 1 }] }),
    ).toBe(false);
  });

  it('applies live reaction, raid and poll deltas to the stored message', () => {
    const source = seedChat(NOW);
    const raid = source.messages.find((message) => message.card?.kind === 'raid')!;
    const joined = mergeLiveRaidJoin(raid, 'live:peer');
    expect(joined?.card?.kind).toBe('raid');
    if (joined?.card?.kind !== 'raid') throw new Error('raid merge failed');
    expect(joined.card.joined).toContain('live:peer');

    const pollMessage: ChatMessage = {
      ...raid,
      id: 'live:poll',
      reactions: [],
      card: createPollCard('Which cup?', ['Great', 'Ultra']),
    };
    const voted = mergeLivePollVote(pollMessage, 'option:1:ultra', 'live:peer');
    if (voted?.card?.kind !== 'poll') throw new Error('poll merge failed');
    expect(voted.card.options[1]?.votes).toEqual(['live:peer']);
    expect(voted.card.options[0]?.votes).toEqual([]);

    const reacted = mergeLiveReaction(pollMessage, '🔥', 'live:peer');
    expect(reacted.reactions).toEqual([{ emoji: '🔥', userIds: ['live:peer'] }]);
  });
});

describe('cross-device room codes', () => {
  it('normalizes codes and derives a deterministic room id', () => {
    expect(normalizeRoomCode(' ab-c 123 ')).toBe('ABC123');
    expect(isRoomCode('abc-123')).toBe(true);
    expect(isRoomCode('abc12')).toBe(false);
    const first = createCodeRoom('abc-123', 'raid', 'moss', NOW);
    const second = createCodeRoom('ABC123', 'raid', 'moss', NOW);
    expect(first.inviteCode).toBe('ABC123');
    expect(first.id).toBe(roomIdForCode('ABC123'));
    expect(second.id).toBe(first.id);
    expect(first.name).toBe('Room ABC123');
  });

  it('lets a joiner apply the host room and recent messages from a handshake', () => {
    const host = {
      ...createCodeRoom('ABC123', 'raid', 'moss', NOW),
      name: 'Tuesday Raid Bus',
      topic: 'Mewtwo at 8',
      updatedAt: NOW + 100,
    };
    const joiner = createCodeRoom('ABC123', 'general', 'gold', NOW + 200);
    const hostMessage = {
      ...seedChat(NOW).messages.find((message) => message.card?.kind === 'raid')!,
      id: 'host:raid:1',
      roomId: host.id,
      createdAt: NOW + 300,
    };
    const sync = { room: host, messages: messagesForSync([hostMessage], host.id) };
    const room = mergeRelayedRoom(joiner, sync.room);
    expect(room.id).toBe(joiner.id);
    expect(room.name).toBe('Tuesday Raid Bus');
    expect(room.kind).toBe('raid');
    expect(sync.messages).toHaveLength(1);
    expect(mergeSyncedMessage(undefined, sync.messages[0]!).roomId).toBe(host.id);
  });

  it('reports sharing state from the live relay, not just configured keys', () => {
    expect(codeShareMode(false, 'local')).toBe('local');
    expect(codeShareMode(true, 'connecting')).toBe('connecting');
    expect(codeShareMode(true, 'cloud')).toBe('shared');
    expect(codeShareMode(true, 'off')).toBe('offline');
  });

  it('caps and orders the recent messages shared during a code handshake', () => {
    const room = createCodeRoom('ABC123', 'raid', 'moss', NOW);
    const template = seedChat(NOW).messages[0]!;
    const records: ChatMessage[] = Array.from({ length: 35 }, (_, index) => ({
      ...template,
      id: `sync:${index}`,
      roomId: index === 0 ? 'room:other' : room.id,
      createdAt: NOW + index,
    }));
    const sync = messagesForSync(records, room.id, 30);
    expect(sync).toHaveLength(30);
    expect(sync[0]?.id).toBe('sync:5');
    expect(sync[29]?.id).toBe('sync:34');
    expect(sync.every((message) => message.roomId === room.id)).toBe(true);
  });
});

describe('invite parsing', () => {
  it('accepts a bare code, a full invite and a join link', () => {
    expect(parseInvite('abc-123')).toEqual({ code: 'ABC123', trainerCode: null });
    expect(
      parseInvite(
        'Mewtwo · remote raid lobby\nHost: Kai\nTrainer code: 1234 5678 9012\n6 slots · now\nRoom code: abd234',
      ),
    ).toEqual({ code: 'ABD234', trainerCode: '123456789012' });
    expect(parseInvite('https://example.test/join/xyz789')).toEqual({
      code: 'XYZ789',
      trainerCode: null,
    });
    expect(parseInvite('ルームコード: ABC987')).toEqual({ code: 'ABC987', trainerCode: null });
  });

  it('never reads a 12-digit trainer code as a room code', () => {
    expect(parseInvite('123456789012')).toEqual({ code: null, trainerCode: '123456789012' });
    expect(parseInvite('Trainer code: 123456789012').code).toBeNull();
    expect(parseInvite('not an invite')).toEqual({ code: null, trainerCode: null });
    expect(parseInvite('')).toEqual({ code: null, trainerCode: null });
  });
});

describe('raid lobby social state', () => {
  it('keeps names, ready flags and the id mirror in sync', () => {
    const card = createRaidCard({ bossName: 'Mewtwo', slots: 2, startInMinutes: 5, now: NOW });
    const joined = toggleRaidJoin(card, 'a', ' Rosa ');
    expect(raidMembers(joined)).toEqual([{ id: 'a', name: 'Rosa', ready: false }]);
    expect(joined.joined).toEqual(['a']);
    const ready = toggleRaidReady(joined, 'a');
    expect(raidReadyCount(ready)).toBe(1);
    expect(toggleRaidReady(ready, 'a')).toEqual(joined);
    const left = toggleRaidJoin(ready, 'a');
    expect(left.joined).toEqual([]);
    expect(raidMembers(left)).toEqual([]);
  });

  it('applies join and ready intents idempotently, including relay replays', () => {
    const card = createRaidCard({ bossName: 'Mewtwo', slots: 3, startInMinutes: 0, now: NOW });
    const once = setRaidJoin(card, 'a', 'Rosa');
    expect(raidMembers(setRaidJoin(once, 'a', 'Rosa'))).toHaveLength(1);
    const ready = setRaidReady(once, 'a');
    expect(raidReadyCount(ready)).toBe(1);
    expect(setRaidReady(ready, 'a')).toBe(ready);
    // A replayed join keeps the member and their ready flag.
    expect(setRaidJoin(ready, 'a', 'Rosa')).toBe(ready);
    expect(raidMembers(setRaidJoin(ready, 'a', 'Rosa B')).find((entry) => entry.id === 'a')).toEqual({
      id: 'a',
      name: 'Rosa B',
      ready: true,
    });
    expect(setRaidJoin(ready, 'a', 'Rosa', false).joined).toEqual([]);
    expect(setRaidReady(once, 'a', false)).toBe(once);

    const source = seedChat(NOW);
    const raid = source.messages.find((message) => message.card?.kind === 'raid')!;
    const joined = mergeLiveRaidJoin(raid, 'peer:1', 'Kai', true);
    const replayed = mergeLiveRaidJoin(joined!, 'peer:1', 'Kai', true);
    if (replayed?.card?.kind !== 'raid') throw new Error('replay failed');
    expect(replayed.card.joined.filter((id) => id === 'peer:1')).toHaveLength(1);
    const markedReady = mergeLiveRaidReady(replayed, 'peer:1', true);
    if (markedReady?.card?.kind !== 'raid') throw new Error('ready failed');
    expect(raidMembers(markedReady.card).find((entry) => entry.id === 'peer:1')?.ready).toBe(true);
    const left = mergeLiveRaidJoin(markedReady, 'peer:1', 'Kai', false);
    if (left?.card?.kind !== 'raid') throw new Error('leave failed');
    expect(left.card.joined).not.toContain('peer:1');
  });

  it('fills the lobby to its slot count and no further', () => {
    const card = createRaidCard({ bossName: 'Mewtwo', slots: 1, startInMinutes: 0, now: NOW });
    const full = toggleRaidJoin(card, 'a', 'Rosa');
    expect(toggleRaidJoin(full, 'b', 'Kai')).toBe(full);
    expect(raidMembers(full)).toHaveLength(1);
  });

  it('gives cards written before members existed placeholder participants', () => {
    const card = createRaidCard({ bossName: 'Mewtwo', slots: 6, startInMinutes: 0, now: NOW });
    const legacy = { ...card, joined: ['x'], members: undefined };
    expect(raidMembers(legacy)).toEqual([{ id: 'x', name: '', ready: false }]);
    expect(raidStatusOf(legacy)).toBe('open');
    expect(toggleRaidReady(legacy, 'stranger')).toBe(legacy);
  });

  it('merges live ready and status changes onto the stored card', () => {
    const source = seedChat(NOW);
    const raid = source.messages.find((message) => message.card?.kind === 'raid')!;
    const ready = mergeLiveRaidReady(raid, 'live:peer');
    if (ready?.card?.kind !== 'raid') throw new Error('ready merge failed');
    expect(raidReadyCount(ready.card)).toBe(1);
    const started = mergeLiveRaidStatus(raid, 'started');
    if (started?.card?.kind !== 'raid') throw new Error('status merge failed');
    expect(started.card.status).toBe('started');
    expect(mergeLiveRaidStatus({ ...raid, card: createTradeCard({ offering: 'A', seeking: 'B' }) }, 'done')).toBeNull();
  });

  it('accepts the new card fields at the relay boundary and rejects malformed ones', () => {
    const source = seedChat(NOW);
    const raid = source.messages.find((message) => message.card?.kind === 'raid')!;
    expect(isRelayedMessage(raid)).toBe(true);
    const card = raid.card!.kind === 'raid' ? raid.card : null;
    expect(card).not.toBeNull();
    expect(isRelayedMessage({ ...raid, card: { ...card, status: 'cancelled' } })).toBe(false);
    expect(
      isRelayedMessage({ ...raid, card: { ...card, members: [{ id: 'a', name: 'Rosa', ready: 'yes' }] } }),
    ).toBe(false);
    expect(
      isRelayedMessage({ ...raid, card: { ...card, members: [{ id: 'a', name: 'Rosa', ready: true }] } }),
    ).toBe(true);
  });
});

describe('raid circle storage', () => {
  it('keeps valid trainers, dedupes by code and drops malformed rows', () => {
    const merged = mergeSettings({
      social: {
        friends: [
          { id: 'f1', name: ' Rosa ', trainerCode: '1234 5678 9012', team: 'valor', note: '', addedAt: 5, lastRoomId: 'room:x' },
          { id: 'f2', name: 'Rosa again', trainerCode: '123456789012', team: 'valor', note: '', addedAt: 6, lastRoomId: null },
          { id: 'f3', name: '', trainerCode: '111122223333', team: 'none', note: '', addedAt: 7, lastRoomId: null },
          { id: 'f4', name: 'Short', trainerCode: '123', team: 'none', note: '', addedAt: 8, lastRoomId: null },
        ],
      },
    });
    expect(merged.social.friends).toHaveLength(1);
    expect(merged.social.friends[0]?.name).toBe('Rosa');
    expect(merged.social.friends[0]?.trainerCode).toBe('123456789012');
    expect(merged.social.friends[0]?.team).toBe('valor');
    expect(merged.social.friends[0]?.lastRoomId).toBe('room:x');
    expect(mergeSettings(null).social.friends).toEqual([]);
  });
});
