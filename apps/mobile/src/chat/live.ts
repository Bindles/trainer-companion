import type { SupabaseClient } from '@supabase/supabase-js';
import type { ChatIdentity, ChatMessage, ChatRelayStatus, ChatRoom, RaidStatus } from './types';
import { authConfigured } from '../auth/config';

export type LiveEvent =
  | { type: 'message'; message: ChatMessage; room?: ChatRoom | null }
  | { type: 'room'; room: ChatRoom }
  | { type: 'reaction'; roomId: string; messageId: string; emoji: string; userId: string }
  | {
      type: 'raid-join';
      roomId: string;
      messageId: string;
      userId: string;
      name?: string;
      /** Explicit intent, so a replayed event cannot toggle a member out. */
      joined?: boolean;
    }
  | {
      type: 'raid-ready';
      roomId: string;
      messageId: string;
      userId: string;
      ready?: boolean;
    }
  | { type: 'raid-status'; roomId: string; messageId: string; status: RaidStatus }
  | { type: 'poll-vote'; roomId: string; messageId: string; optionId: string; userId: string }
  | { type: 'typing'; roomId: string; identity: ChatIdentity; at: number }
  | { type: 'code-hello'; code: string; requesterId: string }
  | { type: 'code-sync'; to: string; room: ChatRoom; messages: ChatMessage[] };

export interface LivePeer extends ChatIdentity {
  lastSeen: number;
  roomId?: string | null;
}

export interface LiveRelayOptions {
  identity: ChatIdentity;
  roomId?: string | null;
  onEvent: (event: LiveEvent) => void;
  onPeers: (peers: LivePeer[]) => void;
  onStatus: (status: ChatRelayStatus) => void;
}

export interface LiveRelay {
  send: (event: LiveEvent) => void;
  updateIdentity: (identity: ChatIdentity) => void;
  updateRoom: (roomId: string | null) => void;
  close: () => void;
}

export const cloudRelayConfigured = authConfigured;

const CHANNEL_NAME = 'trainer-companion-chat-v1';
const PEER_TTL = 45_000;
const HEARTBEAT = 18_000;

/**
 * Live chat is a relay, not a cloud archive. When a Supabase project is
 * configured it uses a project-wide Realtime broadcast channel; without one,
 * browser tabs talk through BroadcastChannel. In both cases the durable copy
 * remains the local chat store on this device.
 */
export function createLiveRelay(
  options: LiveRelayOptions,
  client: SupabaseClient | null = null,
): LiveRelay {
  const peers = new Map<string, LivePeer>();
  const timers: Array<ReturnType<typeof setInterval>> = [];
  let closed = false;
  let currentIdentity = options.identity;
  let currentRoomId = options.roomId ?? null;

  const announcePeers = () => {
    const now = Date.now();
    for (const [id, peer] of peers) {
      if (now - peer.lastSeen > PEER_TTL) peers.delete(id);
    }
    options.onPeers([...peers.values()]);
  };

  const receive = (event: LiveEvent) => {
    if (closed || !event || typeof event !== 'object') return;
    if (event.type === 'typing') {
      if (!event.identity || typeof event.identity.id !== 'string' || typeof event.identity.name !== 'string') {
        return;
      }
      peers.set(event.identity.id, {
        ...event.identity,
        lastSeen: Date.now(),
        roomId: event.roomId || null,
      });
      announcePeers();
    }
    options.onEvent(event);
  };

  if (client) {
    options.onStatus('connecting');
    let ready = false;
    const pending: LiveEvent[] = [];
    const channel = client.channel(CHANNEL_NAME, {
      config: {
        broadcast: { self: false },
        presence: { key: options.identity.id },
      },
    });
    channel.on('broadcast', { event: 'chat' }, (incoming) => {
      const payload = (incoming as { payload?: unknown }).payload;
      if (payload && typeof payload === 'object' && 'type' in payload) {
        receive(payload as LiveEvent);
      }
    });
    channel.on('presence', { event: 'sync' }, () => {
      const state = channel.presenceState() as Record<
        string,
        Array<{ identity?: ChatIdentity; at?: number; roomId?: string | null }>
      >;
      peers.clear();
      for (const entries of Object.values(state)) {
        for (const entry of entries) {
          if (entry.identity && entry.identity.id !== options.identity.id) {
            peers.set(entry.identity.id, {
              ...entry.identity,
              lastSeen: entry.at ?? Date.now(),
              roomId: entry.roomId ?? null,
            });
          }
        }
      }
      announcePeers();
    });
    const send: LiveRelay['send'] = (event) => {
      if (!ready) {
        // Opening a code room can happen while the channel is still
        // subscribing. Keep the hello/welcome queued instead of dropping it.
        pending.push(event);
        if (pending.length > 64) pending.shift();
        return;
      }
      void channel.send({ type: 'broadcast', event: 'chat', payload: event }).catch(() => undefined);
    };
    channel.subscribe((status) => {
      if (closed) return;
      if (status === 'SUBSCRIBED') {
        options.onStatus('cloud');
        void channel
          .track({ identity: currentIdentity, at: Date.now(), roomId: currentRoomId })
          .catch(() => undefined);
        if (!ready) {
          ready = true;
          for (const event of pending.splice(0)) send(event);
        }
      } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
        ready = false;
        options.onStatus('off');
      }
    });
    timers.push(
      setInterval(() => {
        if (closed) return;
        void channel
          .track({ identity: currentIdentity, at: Date.now(), roomId: currentRoomId })
          .catch(() => undefined);
      }, HEARTBEAT),
    );
    timers.push(setInterval(announcePeers, 10_000));

    return {
      send,
      updateIdentity: (identity) => {
        currentIdentity = identity;
        if (ready) {
          void channel.track({ identity, at: Date.now(), roomId: currentRoomId }).catch(() => undefined);
        }
      },
      updateRoom: (roomId) => {
        currentRoomId = roomId;
        if (ready) {
          void channel.track({ identity: currentIdentity, at: Date.now(), roomId }).catch(() => undefined);
        }
      },
      close: () => {
        closed = true;
        pending.length = 0;
        for (const timer of timers) clearInterval(timer);
        void client.removeChannel(channel);
      },
    };
  }

  if (typeof BroadcastChannel === 'undefined') {
    options.onStatus('off');
    return {
      send: () => undefined,
      updateIdentity: () => undefined,
      updateRoom: () => undefined,
      close: () => undefined,
    };
  }

  let local: BroadcastChannel;
  try {
    local = new BroadcastChannel(CHANNEL_NAME);
  } catch {
    options.onStatus('off');
    return {
      send: () => undefined,
      updateIdentity: () => undefined,
      updateRoom: () => undefined,
      close: () => undefined,
    };
  }

  options.onStatus('local');
  const send = (event: LiveEvent) => {
    try {
      local.postMessage(event);
    } catch {
      // The local store is authoritative; a closed tab cannot take chat down.
    }
  };
  local.onmessage = (message) => {
    const event = message.data as LiveEvent;
    if (!event || typeof event !== 'object') return;
    if (event.type === 'typing') {
      receive(event);
      return;
    }
    if (event.type === 'message' && event.message) {
      peers.set(event.message.authorId, {
        id: event.message.authorId,
        name: event.message.authorName,
        handle: event.message.authorHandle,
        team: '',
        accent: event.message.authorAccent,
        lastSeen: Date.now(),
        roomId: event.message.roomId,
      });
      announcePeers();
    }
    options.onEvent(event);
  };
  send({
    type: 'typing',
    roomId: currentRoomId ?? '',
    identity: currentIdentity,
    at: Date.now(),
  });
  timers.push(
    setInterval(() => {
      send({
        type: 'typing',
        roomId: currentRoomId ?? '',
        identity: currentIdentity,
        at: Date.now(),
      });
    }, HEARTBEAT),
  );
  timers.push(setInterval(announcePeers, 10_000));

  return {
    send,
    updateIdentity: (identity) => {
      currentIdentity = identity;
      if (closed) return;
      send({ type: 'typing', roomId: currentRoomId ?? '', identity, at: Date.now() });
    },
    updateRoom: (roomId) => {
      currentRoomId = roomId;
      if (closed) return;
      send({ type: 'typing', roomId: roomId ?? '', identity: currentIdentity, at: Date.now() });
    },
    close: () => {
      closed = true;
      for (const timer of timers) clearInterval(timer);
      local.close();
    },
  };
}
