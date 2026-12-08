import type { Catalogue } from '@pt/engine';
import { seedChat } from '../apps/mobile/src/chat/seed';
import { createIndexedDbStore } from '../apps/mobile/src/db/idb';
import { createMemoryRepository } from '../apps/mobile/src/db/memory';
import type { Persisted } from '../apps/mobile/src/db/storage';
import type { Repository } from '../apps/mobile/src/db/types';
import { defaultSettings, type Settings } from '../apps/mobile/src/settings';

const DB_NAME = 'trainer-companion';
const DIRTY_KEY = 'trainer-companion:idb-dirty';
const FALLBACK_PREFIX = 'trainer-companion:idb-fallback:';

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

export interface TabsApi {
  seed(): Promise<TabsView>;
  open(): Promise<TabsView>;
  saveSettings(patch: Partial<Settings>): Promise<TabsView>;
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
    const stateRequest = store.get('current');
    const revisionRequest = store.get('revision');
    const [state, revision] = await Promise.all([
      new Promise<unknown>((resolve, reject) => {
        stateRequest.onsuccess = () => resolve(stateRequest.result);
        stateRequest.onerror = () => reject(stateRequest.error);
      }),
      new Promise<unknown>((resolve, reject) => {
        revisionRequest.onsuccess = () => resolve(revisionRequest.result);
        revisionRequest.onerror = () => reject(revisionRequest.error);
      }),
    ]);
    await done;
    return {
      state: (state as Persisted | undefined) ?? null,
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

window.__tabs = { seed, open, saveSettings, failIdbWrites, restoreIdbWrites, view, close };
