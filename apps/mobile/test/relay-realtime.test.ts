import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import { createClient } from '@supabase/supabase-js';
import { WebSocketServer, WebSocket as WsWebSocket, type WebSocket } from 'ws';
import { probeRelay } from '../src/chat/relay-client';
import { createLiveRelay, type LiveEvent } from '../src/chat/live';
import type { ChatIdentity, ChatRelayStatus } from '../src/chat/types';

/**
 * A minimal Phoenix/Realtime v1 server. It implements only what the app's
 * broadcast relay uses: join, heartbeat, broadcast fan-out, presence track and
 * leave. Two real Supabase clients connect to it, so this exercises the actual
 * WebSocket transport and payload shape without a hosted project or Docker.
 */

interface RealtimeServer {
  url: string;
  close: () => Promise<void>;
}

interface UserBroadcast {
  topic: string;
  event: string;
  payload: Uint8Array;
  encoding: number;
}

/** Supabase v2 binary user-broadcast push: kind 3, then five length bytes. */
function decodeUserBroadcastPush(raw: Buffer): UserBroadcast | null {
  if (raw[0] !== 3 || raw.length < 7) return null;
  let offset = 1;
  const joinRefLength = raw[offset++]!;
  const refLength = raw[offset++]!;
  const topicLength = raw[offset++]!;
  const eventLength = raw[offset++]!;
  const metadataLength = raw[offset++]!;
  const encoding = raw[offset++]!;
  offset += joinRefLength + refLength;
  const decoder = new TextDecoder();
  const topic = decoder.decode(raw.subarray(offset, offset + topicLength));
  offset += topicLength;
  const event = decoder.decode(raw.subarray(offset, offset + eventLength));
  offset += eventLength + metadataLength;
  return { topic, event, payload: raw.subarray(offset), encoding };
}

/** Server fan-out frame: kind 4, then four length bytes and the payload. */
function encodeUserBroadcast(broadcast: UserBroadcast): Uint8Array {
  const encoder = new TextEncoder();
  const topic = encoder.encode(broadcast.topic);
  const event = encoder.encode(broadcast.event);
  const header = new Uint8Array(5);
  header[0] = 4;
  header[1] = topic.byteLength;
  header[2] = event.byteLength;
  header[3] = 0;
  header[4] = broadcast.encoding;
  const frame = new Uint8Array(5 + topic.byteLength + event.byteLength + broadcast.payload.byteLength);
  frame.set(header, 0);
  frame.set(topic, 5);
  frame.set(event, 5 + topic.byteLength);
  frame.set(broadcast.payload, 5 + topic.byteLength + event.byteLength);
  return frame;
}

interface Frame {
  joinRef: string | null;
  ref: string | null;
  topic: string;
  event: string;
  payload: Record<string, unknown>;
  /** Phoenix v2 encodes frames as [join_ref, ref, topic, event, payload]. */
  array: boolean;
}

function parseFrame(raw: string): Frame | null {
  let decoded: unknown;
  try {
    decoded = JSON.parse(raw);
  } catch {
    return null;
  }
  if (Array.isArray(decoded)) {
    const [joinRef, ref, topic, event, payload] = decoded as [
      string | null,
      string | null,
      string,
      string,
      Record<string, unknown> | null,
    ];
    return { joinRef, ref, topic, event, payload: payload ?? {}, array: true };
  }
  const message = decoded as {
    topic?: string;
    event?: string;
    payload?: Record<string, unknown>;
    ref?: string | null;
    join_ref?: string | null;
  };
  return {
    joinRef: message.join_ref ?? null,
    ref: message.ref ?? null,
    topic: message.topic ?? '',
    event: message.event ?? '',
    payload: message.payload ?? {},
    array: false,
  };
}

async function startRealtimeServer(): Promise<RealtimeServer> {
  const http: Server = createServer((_request, response) => {
    response.statusCode = 404;
    response.end('not found');
  });
  const wss = new WebSocketServer({ server: http, path: '/realtime/v1/websocket' });
  /** topic → socket → the join ref and broadcast config for that subscription. */
  const rooms = new Map<string, Map<WebSocket, { joinRef: string | null; self: boolean }>>();

  const send = (
    socket: WebSocket,
    frame: {
      joinRef: string | null;
      ref: string | null;
      topic: string;
      event: string;
      payload: Record<string, unknown>;
      array: boolean;
    },
  ) => {
    if (socket.readyState !== socket.OPEN) return;
    const body = frame.array
      ? [frame.joinRef, frame.ref, frame.topic, frame.event, frame.payload]
      : {
          join_ref: frame.joinRef,
          ref: frame.ref,
          topic: frame.topic,
          event: frame.event,
          payload: frame.payload,
        };
    socket.send(JSON.stringify(body));
  };

  wss.on('connection', (socket) => {
    const joined = new Set<string>();

    socket.on('message', (raw) => {
      const buffer = Buffer.isBuffer(raw)
        ? raw
        : Array.isArray(raw)
          ? Buffer.concat(raw)
          : Buffer.from(raw as ArrayBuffer);
      const broadcast = decodeUserBroadcastPush(buffer);
      if (broadcast) {
        for (const [peer, subscription] of rooms.get(broadcast.topic) ?? []) {
          if (peer === socket && !subscription.self) continue;
          if (peer.readyState === 1) peer.send(encodeUserBroadcast(broadcast));
        }
        return;
      }
      const frame = parseFrame(buffer.toString());
      if (!frame) return;
      const { topic, event, payload, ref, joinRef, array } = frame;

      if (event === 'phx_join') {
        const room = rooms.get(topic) ?? new Map<WebSocket, { joinRef: string | null; self: boolean }>();
        const config = (payload.config ?? {}) as { broadcast?: { self?: boolean } };
        room.set(socket, { joinRef: joinRef ?? ref, self: config.broadcast?.self === true });
        rooms.set(topic, room);
        joined.add(topic);
        send(socket, {
          joinRef: joinRef ?? ref,
          ref,
          topic,
          event: 'phx_reply',
          payload: { status: 'ok', response: {} },
          array,
        });
        send(socket, {
          joinRef: joinRef ?? ref,
          ref: null,
          topic,
          event: 'presence_state',
          payload: {},
          array,
        });
        return;
      }
      if (event === 'heartbeat') {
        send(socket, {
          joinRef,
          ref,
          topic: 'phoenix',
          event: 'phx_reply',
          payload: { status: 'ok', response: {} },
          array,
        });
        return;
      }
      if (event === 'phx_leave') {
        rooms.get(topic)?.delete(socket);
        joined.delete(topic);
        send(socket, {
          joinRef,
          ref,
          topic,
          event: 'phx_reply',
          payload: { status: 'ok', response: {} },
          array,
        });
        return;
      }
      if (event === 'presence') {
        send(socket, {
          joinRef,
          ref,
          topic,
          event: 'phx_reply',
          payload: { status: 'ok', response: {} },
          array,
        });
        return;
      }
      if (event === 'broadcast') {
        const broadcastEvent = String(payload.event ?? '');
        const body = payload.payload ?? null;
        for (const [peer, subscription] of rooms.get(topic) ?? []) {
          if (peer === socket && !subscription.self) continue;
          // Each subscriber must receive its own join ref, or the client drops
          // the frame as belonging to a different channel instance.
          send(peer, {
            joinRef: subscription.joinRef,
            ref: null,
            topic,
            event: broadcastEvent,
            payload: body as Record<string, unknown>,
            array,
          });
        }
        send(socket, {
          joinRef,
          ref,
          topic,
          event: 'phx_reply',
          payload: { status: 'ok', response: {} },
          array,
        });
        return;
      }
      if (ref) {
        send(socket, {
          joinRef,
          ref,
          topic,
          event: 'phx_reply',
          payload: { status: 'ok', response: {} },
          array,
        });
      }
    });

    socket.on('close', () => {
      for (const topic of joined) rooms.get(topic)?.delete(socket);
      joined.clear();
    });
  });

  await new Promise<void>((resolve) => http.listen(0, '127.0.0.1', () => resolve()));
  const port = (http.address() as AddressInfo).port;

  return {
    url: `http://127.0.0.1:${port}`,
    close: async () => {
      for (const socket of wss.clients) socket.terminate();
      await new Promise<void>((resolve) => wss.close(() => resolve()));
      await new Promise<void>((resolve) => http.close(() => resolve()));
    },
  };
}

const identity = (id: string): ChatIdentity => ({
  id,
  name: `Trainer ${id}`,
  handle: id,
  team: 'Mystic',
  accent: 'moss',
});

async function waitFor<T>(read: () => T | null, timeoutMs = 6_000): Promise<T> {
  const started = Date.now();
  for (;;) {
    const value = read();
    if (value !== null) return value;
    if (Date.now() - started > timeoutMs) throw new Error('timed out waiting for relay state');
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
}

let running: RealtimeServer | null = null;
afterEach(async () => {
  await running?.close();
  running = null;
});

describe('real Realtime transport', () => {
  it('connects two clients, passes the probe, and relays a frame', async () => {
    running = await startRealtimeServer();
    const endpoint = { url: running.url, key: 'sb_publishable_loopback_test' };

    const probe = await probeRelay(endpoint, 6_000);
    expect(probe).toEqual({ ok: true });

    // Bun's built-in WebSocket compresses a frame without negotiating
    // permessage-deflate with the `ws` test server. Use the `ws` implementation
    // inside the test harness so both ends speak the same extension set; the app
    // itself still uses the runtime's native WebSocket. A separate client per
    // device is required because one client dedupes a topic to one channel.
    class UncompressedWebSocket extends WsWebSocket {
      constructor(address: string) {
        super(address, { perMessageDeflate: false });
        // Supabase's binary broadcast decoder checks for ArrayBuffer; ws defaults
        // to a Node Buffer, which would decode as an empty message.
        this.binaryType = 'arraybuffer';
      }
    }
    const clientOptions = { realtime: { transport: UncompressedWebSocket } } as const;
    const clientA = createClient(endpoint.url, endpoint.key, clientOptions);
    const clientB = createClient(endpoint.url, endpoint.key, clientOptions);
    const receivedA: LiveEvent[] = [];
    const receivedB: LiveEvent[] = [];
    const statusesA: ChatRelayStatus[] = [];
    const statusesB: ChatRelayStatus[] = [];
    const relayA = createLiveRelay(
      {
        identity: identity('trainer-a'),
        roomId: null,
        onEvent: (event) => receivedA.push(event),
        onPeers: () => undefined,
        onStatus: (status) => statusesA.push(status),
      },
      clientA as unknown as Parameters<typeof createLiveRelay>[1],
    );
    const relayB = createLiveRelay(
      {
        identity: identity('trainer-b'),
        roomId: null,
        onEvent: (event) => receivedB.push(event),
        onPeers: () => undefined,
        onStatus: (status) => statusesB.push(status),
      },
      clientB as unknown as Parameters<typeof createLiveRelay>[1],
    );

    try {
      await waitFor(() => (statusesA.includes('cloud') && statusesB.includes('cloud') ? true : null));
      relayA.send({
        type: 'code-hello',
        code: 'ABC123',
        requesterId: 'trainer-a',
      });
      const hello = await waitFor(() => receivedB.find((event) => event.type === 'code-hello') ?? null);
      expect(hello).toMatchObject({ type: 'code-hello', code: 'ABC123', requesterId: 'trainer-a' });

      relayB.send({ type: 'typing', roomId: 'room:ABC123', identity: identity('trainer-b'), at: Date.now() });
      const typing = await waitFor(() => receivedA.find((event) => event.type === 'typing') ?? null);
      expect(typing).toMatchObject({ type: 'typing', roomId: 'room:ABC123' });
    } finally {
      relayA.close();
      relayB.close();
      clientA.realtime.disconnect();
      clientB.realtime.disconnect();
    }
  }, 20_000);
});
