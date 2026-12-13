import type { Catalogue } from '@pt/engine';
import { seedChat } from '../apps/mobile/src/chat/seed';
import { createIndexedDbStore } from '../apps/mobile/src/db/idb';
import { createMemoryRepository } from '../apps/mobile/src/db/memory';
import { PERSISTED_PARTS, type Persisted } from '../apps/mobile/src/db/storage';
import type { Repository } from '../apps/mobile/src/db/types';
import { defaultSettings, type Settings } from '../apps/mobile/src/settings';

const DB_NAME = 'trainer-companion';
const DIRTY_KEY = 'trainer-companion:idb-dirty';
const FALLBACK_PREFIX = 'trainer-companion:idb-fallback:';
const TOP_LEVEL_PARTS = PERSISTED_PARTS.filter((part) => part !== 'chat');

export interface TabsView {
  revision: number;
  displayName: string;
  dirty: boolean;
  fallbackName: string | null;
  fallbackNames: string[];
  externalName: string | null;
  conflictCount: number;
}

interface IdbContent {
  state: Persisted | null;
  revision: number;
}

export interface StorageShape {
  current: boolean;
  parts: number;
  messages: number;
  messageIds: string[];
  order: number;
}

export interface TabsApi {
  seed(): Promise<TabsView>;
  /** Write the previous build's single-record `current` snapshot. */
  seedLegacy(): Promise<void>;
  /** Seed 1,200 chat messages, oldest first, to exercise the cap. */
  seedCap(count?: number): Promise<void>;
  /** Seed an order with one message record missing. */
  seedHole(): Promise<void>;
  shape(): Promise<StorageShape>;
  open(): Promise<TabsView>;
  saveSettings(patch: Partial<Settings>): Promise<TabsView>;
  sendChat(id: string): Promise<TabsView>;
  failIdbWrites(): void;
  restoreIdbWrites(): void;
  view(): Promise<TabsView>;
  close(): Promise<void>;
}

let repo: Repository | null = null;
let lastExternalName: string | null = null;
let lastConflictCount = 0;
const originalPut = IDBObjectStore.prototype.put;

function baseState(): Persisted {
  return {
    box: [],
    parties: [],
    scans: [],
    settings: defaultSettings(),
    entitlement: { plan: 'none', expiresAt: null, source: 'none' },
    chat: seedChat(1, false),
    seeded: true,
  };
}

function deleteDatabase(): Promise<void> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.deleteDatabase(DB_NAME);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error ?? new Error('Could not delete the test database'));
    request.onblocked = () => reject(new Error('Test database deletion was blocked'));
  });
}

function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function readIdb(): Promise<IdbContent> {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DB_NAME);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains('state')) request.result.createObjectStore('state');
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Could not open the test database'));
    request.onblocked = () => reject(new Error('Test database open was blocked'));
  });
  try {
    if (!db.objectStoreNames.contains('state')) return { state: null, revision: 0 };
    const transaction = db.transaction('state', 'readonly');
    const done = new Promise<void>((resolve, reject) => {
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error ?? new Error('Read transaction failed'));
      transaction.onabort = () => reject(transaction.error ?? new Error('Read transaction aborted'));
    });
    const store = transaction.objectStore('state');
    const orderRequest = store.get('part:chat-order');
    const messagesPromise = new Promise<unknown[]>((resolve, reject) => {
      orderRequest.onsuccess = () => {
        const order = orderRequest.result;
        if (!Array.isArray(order)) {
          resolve([]);
          return;
        }
        Promise.all(
          order.map((id) => requestResult(store.get('part:chat-message:' + String(id)))),
        ).then(resolve, reject);
      };
      orderRequest.onerror = () => reject(orderRequest.error);
    });
    const [current, revision, ...rest] = await Promise.all([
      requestResult(store.get('current')),
      requestResult(store.get('revision')),
      ...TOP_LEVEL_PARTS.map((part) => requestResult(store.get('part:' + part))),
      requestResult(store.get('part:chat')),
      messagesPromise,
    ]);
    await done;
    const partValues = rest.slice(0, TOP_LEVEL_PARTS.length);
    const chat = rest[TOP_LEVEL_PARTS.length] as { rooms?: unknown; messages?: unknown } | undefined;
    const messages = rest[TOP_LEVEL_PARTS.length + 1] as unknown[];
    const state = chat && Array.isArray(chat.rooms)
      ? ({
          ...Object.fromEntries(TOP_LEVEL_PARTS.map((part, index) => [part, partValues[index]])),
          chat: Array.isArray(chat.messages)
            ? { rooms: chat.rooms, messages: chat.messages }
            : { rooms: chat.rooms, messages },
        } as unknown as Persisted)
      : ((current as Persisted | undefined) ?? null);
    return {
      state,
      revision: parseRevision(revision),
    };
  } finally {
    db.close();
  }
}

function parseRevision(value: unknown): number {
  if (typeof value === 'number') return value;
  if (value && typeof value === 'object') {
    const revision = (value as { revision?: unknown }).revision;
    if (typeof revision === 'number') return revision;
  }
  return 0;
}

function readFallback(): { name: string | null; names: string[]; dirty: boolean } {
  try {
    const records: { name: string | null; revision: number; at: number }[] = [];
    for (let index = 0; index < localStorage.length; index += 1) {
      const key = localStorage.key(index);
      if (!key?.startsWith(FALLBACK_PREFIX)) continue;
      const raw = localStorage.getItem(key);
      if (!raw) continue;
      const parsed = JSON.parse(raw) as { state?: Persisted; revision?: unknown; at?: unknown };
      records.push({
        name: parsed.state?.settings.profile.displayName ?? null,
        revision: typeof parsed.revision === 'number' ? parsed.revision : 0,
        at: typeof parsed.at === 'number' ? parsed.at : 0,
      });
    }
    records.sort((a, b) => b.revision - a.revision || b.at - a.at);
    return {
      name: records[0]?.name ?? null,
      names: records.map((record) => record.name ?? '(unnamed)'),
      dirty: records.length > 0 || localStorage.getItem(DIRTY_KEY) === '1',
    };
  } catch {
    return { name: null, names: [], dirty: false };
  }
}

async function view(): Promise<TabsView> {
  const idb = await readIdb();
  const fallback = readFallback();
  return {
    revision: idb.revision,
    displayName: idb.state?.settings.profile.displayName ?? '(missing)',
    dirty: fallback.dirty,
    fallbackName: fallback.name,
    fallbackNames: fallback.names,
    externalName: lastExternalName,
    conflictCount: lastConflictCount,
  };
}

async function seed(): Promise<TabsView> {
  if (repo) await close();
  await deleteDatabase();
  try {
    localStorage.clear();
  } catch {
    // The browser test starts from an empty context.
  }
  lastExternalName = null;
  lastConflictCount = 0;
  const store = await createIndexedDbStore();
  if (!store) throw new Error('IndexedDB is unavailable');
  await store.save(baseState());
  store.close?.();
  return view();
}

async function seedLegacy(fallbackName?: string): Promise<void> {
  if (repo) await close();
  await deleteDatabase();
  try {
    localStorage.clear();
  } catch {
    // The browser test starts from an empty context.
  }
  lastExternalName = null;
  lastConflictCount = 0;
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains('state')) {
        request.result.createObjectStore('state');
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction('state', 'readwrite');
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error);
      const store = transaction.objectStore('state');
      store.put(baseState(), 'current');
      store.put({ revision: 7, at: 1 }, 'revision');
    });
  } finally {
    db.close();
  }
  if (fallbackName) {
    const state = baseState();
    state.settings = {
      ...state.settings,
      profile: { ...state.settings.profile, displayName: fallbackName },
    };
    localStorage.setItem(
      FALLBACK_PREFIX + 'legacy-tab',
      JSON.stringify({
        state,
        revision: 8,
        writerId: 'legacy-tab',
        nonce: 'legacy-fallback',
        at: 2,
        stale: false,
      }),
    );
    localStorage.setItem(DIRTY_KEY, '1');
  }
}

async function seedCap(count = 1200): Promise<void> {
  if (repo) await close();
  await deleteDatabase();
  try {
    localStorage.clear();
  } catch {
    // The browser test starts from an empty context.
  }
  lastExternalName = null;
  lastConflictCount = 0;
  const seed = seedChat(1, false);
  const base = seed.messages[0]!;
  const messages = Array.from({ length: count }, (_, index) => ({
    ...base,
    id: `cap-${index}`,
  }));
  const store = await createIndexedDbStore();
  if (!store) throw new Error('IndexedDB is unavailable');
  await store.save({ ...baseState(), chat: { rooms: seed.rooms, messages } });
  store.close?.();
}

async function seedHole(): Promise<void> {
  if (repo) await close();
  await deleteDatabase();
  try {
    localStorage.clear();
  } catch {
    // The browser test starts from an empty context.
  }
  lastExternalName = null;
  lastConflictCount = 0;
  const seed = seedChat(1, false);
  const base = baseState();
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains('state')) {
        request.result.createObjectStore('state');
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction('state', 'readwrite');
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error);
      const store = transaction.objectStore('state');
      for (const part of TOP_LEVEL_PARTS) store.put(base[part], 'part:' + part);
      store.put({ rooms: seed.rooms }, 'part:chat');
      // The order names two messages; only the newer record exists.
      store.put(['hole-1', 'hole-2'], 'part:chat-order');
      store.put({ ...seed.messages[0], id: 'hole-2' }, 'part:chat-message:hole-2');
      store.put({ revision: 3, at: 1 }, 'revision');
    });
  } finally {
    db.close();
  }
}

async function sendChat(id: string): Promise<TabsView> {
  if (!repo) throw new Error('Open the repository before sending a message');
  const base = seedChat(0, true).messages[0]!;
  await repo.saveChatMessage({ ...base, id });
  // saveChatMessage resolves after the mutation; close drains the write.
  await repo.close();
  repo = null;
  return view();
}

async function shape(): Promise<StorageShape> {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  try {
    return await new Promise<StorageShape>((resolve, reject) => {
      const transaction = db.transaction('state', 'readonly');
      const store = transaction.objectStore('state');
      const current = store.get('current');
      const keys = store.getAllKeys();
      const order = store.get('part:chat-order');
      transaction.oncomplete = () => {
        const list = keys.result.map(String);
        resolve({
          current: current.result !== undefined,
          parts: list.filter((key) => key.startsWith('part:')).length,
          messages: list.filter((key) => key.startsWith('part:chat-message:')).length,
          messageIds: list
            .filter((key) => key.startsWith('part:chat-message:'))
            .map((key) => key.slice('part:chat-message:'.length)),
          order: Array.isArray(order.result) ? order.result.length : 0,
        });
      };
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error);
    });
  } finally {
    db.close();
  }
}

async function open(): Promise<TabsView> {
  if (repo) throw new Error('The repository is already open');
  lastExternalName = null;
  lastConflictCount = 0;
  const store = await createIndexedDbStore({
    onFallbackConflict: (count) => {
      lastConflictCount = count;
    },
  });
  if (!store) throw new Error('IndexedDB is unavailable');
  repo = await createMemoryRepository({} as Catalogue, {
    seedDemo: false,
    now: 1,
    store,
    onExternalChange: (snapshot) => {
      lastExternalName = snapshot.settings.profile.displayName;
    },
  });
  await repo.load();
  return view();
}

async function saveSettings(patch: Partial<Settings>): Promise<TabsView> {
  if (!repo) throw new Error('Open the repository before saving');
  const snapshot = await repo.exportSnapshot();
  const settings: Settings = {
    ...snapshot.settings,
    ...patch,
    profile: { ...snapshot.settings.profile, ...(patch.profile ?? {}) },
  };
  await repo.saveSettings(settings);
  // saveSettings resolves after the mutation; close drains the coalesced write.
  await repo.close();
  repo = null;
  return view();
}

function failIdbWrites(): void {
  IDBObjectStore.prototype.put = function () {
    throw new Error('forced IndexedDB write failure');
  } as typeof IDBObjectStore.prototype.put;
}

function restoreIdbWrites(): void {
  IDBObjectStore.prototype.put = originalPut;
}

async function close(): Promise<void> {
  if (!repo) return;
  await repo.close();
  repo = null;
}

declare global {
  interface Window {
    __tabs: TabsApi;
  }
}

window.__tabs = {
  seed,
  seedLegacy,
  seedCap,
  seedHole,
  shape,
  open,
  saveSettings,
  sendChat,
  failIdbWrites,
  restoreIdbWrites,
  view,
  close,
};
