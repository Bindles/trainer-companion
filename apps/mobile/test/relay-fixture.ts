import type { SupabaseClient } from '@supabase/supabase-js';
import { createLiveRelay, type LiveEvent, type LiveRelay } from '../src/chat/live';
import type { ChatIdentity, ChatMessage, ChatRelayStatus } from '../src/chat/types';

/**
 * A small in-process broadcast bus that mirrors the Supabase channel contract
 * used by the relay: only subscribers of the same topic receive a frame, and
 * `broadcast.self` decides whether the sender hears its own frame.
 */
export interface FakeChannelOptions {
  config?: { broadcast?: { self?: boolean } };
}

export class FakeChannel {
  readonly topic: string;
  readonly allowSelf: boolean;
  status: ChatRelayStatus | 'closed' = 'closed';
  private broker: FakeBroker;
  private statusCallback: ((status: string) => void) | null = null;
  private listeners = new Map<string, (message: { payload: unknown }) => void>();

  constructor(broker: FakeBroker, topic: string, options?: FakeChannelOptions) {
    this.broker = broker;
    this.topic = topic;
    this.allowSelf = options?.config?.broadcast?.self === true;
  }

  on(type: string, filter: { event: string }, callback: (message: { payload: unknown }) => void) {
    if (type === 'broadcast') this.listeners.set(filter.event, callback);
    return this;
  }

  subscribe(callback: (status: string) => void) {
    this.status = 'cloud';
    this.statusCallback = callback;
    queueMicrotask(() => callback('SUBSCRIBED'));
    return this;
  }

  async track(): Promise<void> {}

  presenceState(): Record<string, unknown[]> {
    return {};
  }

  async send(message: { type: 'broadcast'; event: string; payload: LiveEvent }): Promise<'ok'> {
    this.broker.publish(this, message.event, message.payload);
    return 'ok';
  }

  deliver(event: string, payload: LiveEvent): void {
    this.listeners.get(event)?.({ payload });
  }

  emitStatus(status: string): void {
    this.statusCallback?.(status);
  }

  close(): void {
    this.status = 'closed';
    this.statusCallback?.('CLOSED');
  }
}

export class FakeBroker {
  private channels = new Set<FakeChannel>();

  channel(topic: string, options?: FakeChannelOptions): FakeChannel {
    const channel = new FakeChannel(this, topic, options);
    this.channels.add(channel);
    return channel;
  }

  latestChannel(): FakeChannel | null {
    return [...this.channels].at(-1) ?? null;
  }

  publish(sender: FakeChannel, event: string, payload: LiveEvent): void {
    for (const channel of this.channels) {
      if (channel === sender) {
        if (channel.allowSelf) channel.deliver(event, payload);
        continue;
      }
      if (channel.topic === sender.topic) channel.deliver(event, payload);
    }
  }

  async removeChannel(channel: FakeChannel): Promise<void> {
    this.channels.delete(channel);
    channel.close();
  }
}

export const relayIdentity = (id: string): ChatIdentity => ({
  id,
  name: `Trainer ${id}`,
  handle: id,
  team: 'Mystic',
  accent: 'moss',
});

export const relayMessage = (overrides: Partial<ChatMessage>): ChatMessage => ({
  id: `msg:${Math.random().toString(36).slice(2)}`,
  roomId: 'room:unset',
  authorId: 'trainer-a',
  authorName: 'Trainer A',
  authorHandle: 'a',
  authorAccent: 'moss',
  body: '',
  createdAt: Date.UTC(2026, 11, 8, 12),
  editedAt: null,
  deletedAt: null,
  replyToId: null,
  reactions: [],
  card: null,
  pinned: false,
  kind: 'text',
  ...overrides,
});

export interface RelayClient {
  relay: LiveRelay;
  events: LiveEvent[];
  statuses: ChatRelayStatus[];
}

export function connectRelay(broker: FakeBroker, id: string): RelayClient {
  const events: LiveEvent[] = [];
  const statuses: ChatRelayStatus[] = [];
  const relay = createLiveRelay(
    {
      identity: relayIdentity(id),
      roomId: null,
      onEvent: (event) => events.push(event),
      onPeers: () => undefined,
      onStatus: (status) => statuses.push(status),
    },
    broker as unknown as SupabaseClient,
  );
  return { relay, events, statuses };
}

export const relayTick = (ms = 10) => new Promise((resolve) => setTimeout(resolve, ms));
