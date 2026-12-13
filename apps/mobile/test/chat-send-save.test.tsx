// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { ChatProvider, useChat } from '../src/chat/ChatProvider';
import { createCodeRoom } from '../src/chat/flows';
import type { ChatMessage, ChatRoom } from '../src/chat/types';
import { defaultSettings } from '../src/settings';
import { FakeBroker, connectRelay, relayTick } from './relay-fixture';

type ChatApi = ReturnType<typeof useChat>;
type SaveMessage = (message: ChatMessage) => Promise<void>;
type SaveRoom = (room: ChatRoom) => Promise<void>;

interface AppStub {
  chat: { rooms: ChatRoom[]; messages: ChatMessage[] };
  settings: ReturnType<typeof defaultSettings>;
  setSetting: (...args: unknown[]) => void;
  saveChatMessage: SaveMessage;
  saveChatRoom: SaveRoom;
  showNotice: (message: string, tone?: string) => void;
  tr: (en: string, ja?: string) => string;
}

const appState = vi.hoisted(() => ({ current: null as AppStub | null }));
const relayState = vi.hoisted(() => ({
  current: null as { configured: boolean; client: SupabaseClient | null } | null,
}));

vi.mock('../src/store', () => ({ useApp: () => appState.current }));
vi.mock('../src/auth/AuthProvider', () => ({ useAuth: () => ({ profile: null }) }));
vi.mock('../src/chat/RelayProvider', () => ({ useRelay: () => relayState.current }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const ROOM = createCodeRoom('ABC123', 'general', 'moss', Date.UTC(2026, 11, 8, 12));
const SAVE_FAILURE_COPY = 'The message was sent, but some chat data could not be saved on this device.';

let root: Root | null = null;
let container: HTMLElement | null = null;
let guest: ReturnType<typeof connectRelay> | null = null;

function stub(saveMessage: SaveMessage, saveRoom: SaveRoom): AppStub {
  const settings = defaultSettings();
  settings.profile.localId = 'trainer-a';
  settings.profile.displayName = 'Trainer A';
  settings.profile.handle = 'trainer-a';
  return {
    chat: { rooms: [ROOM], messages: [] },
    settings,
    setSetting: vi.fn(),
    saveChatMessage: vi.fn(saveMessage),
    saveChatRoom: vi.fn(saveRoom),
    showNotice: vi.fn(),
    tr: (en: string) => en,
  };
}

async function mount(saveMessage: SaveMessage, saveRoom: SaveRoom): Promise<ChatApi> {
  appState.current = stub(saveMessage, saveRoom);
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

  guest = connectRelay(broker, 'trainer-b');
  await act(async () => {
    await relayTick(20);
  });
  return captured;
}

async function waitForMessage(body: string) {
  const deadline = Date.now() + 2_000;
  while (Date.now() < deadline) {
    const found = guest?.events.find(
      (event) => event.type === 'message' && event.message.body === body,
    );
    if (found) return found;
    await act(async () => {
      await relayTick(10);
    });
  }
  throw new Error('the relay did not deliver the message');
}

afterEach(() => {
  if (root) act(() => root?.unmount());
  guest?.relay.close();
  container?.remove();
  root = null;
  container = null;
  guest = null;
  appState.current = null;
  relayState.current = null;
  vi.clearAllMocks();
});

describe('chat send with slow or failed saves', () => {
  it('sends to the relay while both saves are still pending', async () => {
    let released = false;
    let release!: () => void;
    const pending = new Promise<void>((resolve) => {
      release = () => {
        released = true;
        resolve();
      };
    });
    const chat = await mount(() => pending, () => pending);

    let sent: ChatMessage | null = null;
    await act(async () => {
      sent = await chat.postToRoom(ROOM, { body: 'Slow save' });
    });

    expect(sent?.body).toBe('Slow save');
    expect(appState.current?.saveChatMessage).toHaveBeenCalled();
    expect(appState.current?.saveChatRoom).toHaveBeenCalled();
    expect(released).toBe(false);

    const event = await waitForMessage('Slow save');
    expect(event.type).toBe('message');
    expect(released).toBe(false);
    expect(appState.current?.showNotice).not.toHaveBeenCalled();

    await act(async () => {
      release();
      await relayTick(0);
    });
  });

  it('reports a rejected save and still sends, without an unhandled rejection', async () => {
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown) => unhandled.push(reason);
    process.on('unhandledRejection', onUnhandled);
    try {
      const chat = await mount(
        () => Promise.reject(new Error('message save failed')),
        () => Promise.reject(new Error('room save failed')),
      );

      let sent: ChatMessage | null = null;
      await act(async () => {
        sent = await chat.postToRoom(ROOM, { body: 'Failed save' });
      });

      expect(sent?.body).toBe('Failed save');
      expect(appState.current?.saveChatMessage).toHaveBeenCalled();
      expect(appState.current?.saveChatRoom).toHaveBeenCalled();
      const event = await waitForMessage('Failed save');
      expect(event.type).toBe('message');

      await act(async () => {
        await relayTick(25);
      });
      expect(appState.current?.showNotice).toHaveBeenCalledTimes(1);
      expect(appState.current?.showNotice).toHaveBeenCalledWith(SAVE_FAILURE_COPY, 'warning');
      expect(unhandled).toEqual([]);
    } finally {
      process.off('unhandledRejection', onUnhandled);
    }
  });
});
