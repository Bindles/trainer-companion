import { describe, expect, it } from 'vitest';
import {
  isRelayedMessage,
  isRelayedRoom,
  mergeLivePollVote,
  mergeRelayedRoom,
  mergeSyncedMessage,
  messagesForSync,
  relayRoom,
  roomIdForCode,
} from '../src/chat/flows';
import { TEAM_UP_CODE, openTeamUpLobbies, teamUpCard } from '../src/teamUp';
import { togglePollVote } from '../src/chat/types';
import { connectRelay, FakeBroker, relayMessage, relayTick } from './relay-fixture';

/**
 * Two clients over one broadcast bus. This is the same event contract the
 * Supabase channel uses: only subscribers of the same topic receive a frame,
 * and `broadcast.self` decides whether the sender hears its own frame.
 */

const NOW = Date.UTC(2026, 11, 8, 12);


describe('two clients through the relay', () => {
  it('joins the same room by code and receives its thread', async () => {
    const broker = new FakeBroker();
    const host = connectRelay(broker, 'trainer-a');
    const guest = connectRelay(broker, 'trainer-b');
    try {
      const room = {
        id: roomIdForCode('ABC123'),
        name: 'Tuesday raid bus',
        topic: 'Two flexible spots',
        kind: 'raid' as const,
        icon: '◈',
        accent: 'moss' as const,
        createdAt: NOW,
        updatedAt: NOW,
        lastReadAt: NOW,
        pinned: false,
        muted: false,
        archived: false,
        inviteCode: 'ABC123',
      };
      const welcome = relayMessage({
        roomId: room.id,
        body: 'Lobby code 8842 1190',
        kind: 'system',
      });

      // The guest asks the host for the thread; the host answers with exactly
      // the payload ChatProvider sends in its code-hello/code-sync handlers.
      guest.relay.send({ type: 'code-hello', code: 'ABC123', requesterId: 'trainer-b' });
      await relayTick();
      expect(host.events).toContainEqual({
        type: 'code-hello',
        code: 'ABC123',
        requesterId: 'trainer-b',
      });
      host.relay.send({
        type: 'code-sync',
        to: 'trainer-b',
        room: relayRoom(room),
        messages: messagesForSync([welcome], room.id),
      });

      await relayTick();
      const sync = guest.events.find((event) => event.type === 'code-sync');
      expect(sync).toBeTruthy();
      if (sync?.type !== 'code-sync') return;
      expect(isRelayedRoom(sync.room)).toBe(true);
      expect(isRelayedMessage(sync.messages[0])).toBe(true);

      const localPlaceholder = { ...room, name: 'Room ABC123', topic: '' };
      const merged = mergeRelayedRoom(localPlaceholder, sync.room);
      expect(merged.name).toBe('Tuesday raid bus');
      expect(merged.id).toBe(room.id);
      const synced = mergeSyncedMessage(null, sync.messages[0]!);
      expect(synced?.body).toBe('Lobby code 8842 1190');
    } finally {
      host.relay.close();
      guest.relay.close();
    }
  });

  it('publishes a Team Up listing that the second device can discover', async () => {
    const broker = new FakeBroker();
    const host = connectRelay(broker, 'trainer-a');
    const guest = connectRelay(broker, 'trainer-b');
    try {
      const boardRoomId = roomIdForCode(TEAM_UP_CODE);
      const card = teamUpCard(
        {
          kind: 'raid',
          bossName: 'Mega Rayquaza',
          bossFormId: 'rayquaza_mega',
          startsAt: NOW + 10 * 60_000,
          slots: 6,
          joined: ['trainer-a'],
          note: 'Room 8842 1190',
          partyId: null,
          hostName: 'Trainer A',
          trainerCode: '123456789012',
          remote: true,
          status: 'open',
          members: [{ id: 'trainer-a', name: 'Trainer A', ready: true }],
        },
        'ABC123',
      );
      const listing = relayMessage({ roomId: boardRoomId, card, createdAt: NOW });
      host.relay.send({
        type: 'message',
        message: listing,
        room: relayRoom({
          id: boardRoomId,
          name: 'Team Up',
          topic: 'Public raid board',
          kind: 'raid',
          icon: '◈',
          accent: 'gold',
          createdAt: NOW,
          updatedAt: NOW,
          lastReadAt: NOW,
          pinned: true,
          muted: false,
          archived: false,
          inviteCode: TEAM_UP_CODE,
        }),
      });
      await relayTick();

      const received = guest.events.find((event) => event.type === 'message');
      expect(received).toBeTruthy();
      if (received?.type !== 'message') return;
      const guestMessages = [received.message];
      const lobbies = openTeamUpLobbies(guestMessages, boardRoomId, NOW + 60_000);
      expect(lobbies).toHaveLength(1);
      expect(lobbies[0]?.roomCode).toBe('ABC123');
      expect(lobbies[0]?.card.bossName).toBe('Mega Rayquaza');

      // A newer host snapshot (the room filled) must replace the open copy.
      const fullCard = {
        ...card,
        slots: 2,
        joined: ['trainer-a', 'trainer-b'],
        members: [
          { id: 'trainer-a', name: 'Trainer A', ready: true },
          { id: 'trainer-b', name: 'Trainer B', ready: true },
        ],
      };
      const fullListing = relayMessage({
        roomId: boardRoomId,
        card: fullCard,
        createdAt: NOW + 30_000,
      });
      guest.events.length = 0;
      host.relay.send({ type: 'message', message: fullListing });
      await relayTick();
      const update = guest.events.find((event) => event.type === 'message');
      if (update?.type !== 'message') throw new Error('missing full-board update');
      expect(openTeamUpLobbies([listing, update.message], boardRoomId, NOW + 60_000)).toHaveLength(0);
    } finally {
      host.relay.close();
      guest.relay.close();
    }
  });

  it('carries a meetup poll vote back to the host', async () => {
    const broker = new FakeBroker();
    const host = connectRelay(broker, 'trainer-a');
    const guest = connectRelay(broker, 'trainer-b');
    try {
      const roomId = roomIdForCode('MTPOLL');
      const poll = relayMessage({
        roomId,
        authorId: 'trainer-a',
        card: {
          kind: 'poll',
          question: 'Which slot works?',
          options: [
            { id: 'sat', label: 'Saturday 10:00', votes: ['trainer-a'] },
            { id: 'sun', label: 'Sunday 10:00', votes: ['trainer-a'] },
          ],
        },
      });
      host.relay.send({ type: 'message', message: poll });
      await relayTick();
      const received = guest.events.find((event) => event.type === 'message');
      expect(received).toBeTruthy();
      if (received?.type !== 'message' || received.message.card?.kind !== 'poll') return;

      const voted = togglePollVote(received.message.card, 'sun', 'trainer-b');
      expect(voted.options.find((option) => option.id === 'sun')?.votes).toEqual([
        'trainer-a',
        'trainer-b',
      ]);
      guest.relay.send({
        type: 'poll-vote',
        roomId,
        messageId: received.message.id,
        optionId: 'sun',
        userId: 'trainer-b',
      });
      await relayTick();
      const vote = host.events.find((event) => event.type === 'poll-vote');
      if (vote?.type !== 'poll-vote') throw new Error('missing poll vote');
      const merged = mergeLivePollVote(poll, vote.optionId, vote.userId);
      expect(merged?.card?.kind).toBe('poll');
      if (merged?.card?.kind !== 'poll') return;
      expect(merged.card.options.find((option) => option.id === 'sun')?.votes).toEqual([
        'trainer-a',
        'trainer-b',
      ]);
    } finally {
      host.relay.close();
      guest.relay.close();
    }
  });

  it('does not echo a frame back to its sender', async () => {
    const broker = new FakeBroker();
    const host = connectRelay(broker, 'trainer-a');
    try {
      host.relay.send({ type: 'message', message: relayMessage({ body: 'echo?' }) });
      await relayTick();
      expect(host.events).toEqual([]);
    } finally {
      host.relay.close();
    }
  });

  it('reports the relay offline when its channel closes unexpectedly', async () => {
    const broker = new FakeBroker();
    const host = connectRelay(broker, 'trainer-a');
    try {
      await relayTick();
      expect(host.statuses).toContain('cloud');
      broker.latestChannel()?.emitStatus('CLOSED');
      await relayTick();
      expect(host.statuses.at(-1)).toBe('off');
    } finally {
      host.relay.close();
    }
  });
});
