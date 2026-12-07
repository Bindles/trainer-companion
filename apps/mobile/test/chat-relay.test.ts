import { describe, expect, it } from 'vitest';
import { createLiveRelay, type LiveEvent, type LiveRelayOptions } from '../src/chat/live';
import type { ChatIdentity, ChatMessage, ChatRelayStatus } from '../src/chat/types';

const identity = (id: string): ChatIdentity => ({
  id,
  name: `Trainer ${id}`,
  handle: id,
  team: 'Mystic',
  accent: 'moss',
});

const message: ChatMessage = {
  id: 'message-1',
  roomId: 'room-1',
  authorId: 'one',
  authorName: 'Trainer one',
  authorHandle: 'one',
  authorAccent: 'moss',
  body: 'Still here without auth',
  createdAt: Date.now(),
  editedAt: null,
  deletedAt: null,
  replyToId: null,
  reactions: [],
  card: null,
  pinned: false,
  kind: 'text',
};

function relay(id: string) {
  const events: LiveEvent[] = [];
  const statuses: ChatRelayStatus[] = [];
  const options: LiveRelayOptions = {
    identity: identity(id),
    roomId: 'room-1',
    onEvent: (event) => events.push(event),
    onPeers: () => undefined,
    onStatus: (status) => statuses.push(status),
  };
  return { relay: createLiveRelay(options), events, statuses };
}

describe('chat relay without a Supabase client', () => {
  it('uses the local BroadcastChannel and still delivers messages', async () => {
    const first = relay('one');
    const second = relay('two');
    try {
      expect(first.statuses).toEqual(['local']);
      expect(second.statuses).toEqual(['local']);
      first.relay.send({ type: 'message', message });
      await new Promise((resolve) => setTimeout(resolve, 40));
      expect(second.events).toContainEqual({ type: 'message', message });
    } finally {
      first.relay.close();
      second.relay.close();
    }
  });
});
