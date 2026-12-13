import type { ChatMessage, ChatRoom } from '../chat/types';
import {
  clearPersisted,
  isPersistedShape,
  normalizePersisted,
  PERSISTED_PARTS,
  readPersistedStrict,
  StorageWriteError,
  type Persisted,
  type PersistedPart,
  type WebStore,
  type WebStoreChange,
} from './storage';

const DB_NAME = 'trainer-companion';
const DB_VERSION = 1;
const STATE_STORE = 'state';
const CURRENT_KEY = 'current';
const REVISION_KEY = 'revision';
/** One record per top-level collection, so a save clones only what changed. */
const PART_PREFIX = 'part:';
const CHAT_KEY = PART_PREFIX + 'chat';
const CHAT_ORDER_KEY = PART_PREFIX + 'chat-order';
const CHAT_MESSAGE_PREFIX = PART_PREFIX + 'chat-message:';
const TOP_LEVEL_PARTS = PERSISTED_PARTS.filter((part) => part !== 'chat');
const BACKEND_KEY = 'trainer-companion:backend';
const DIRTY_KEY = 'trainer-companion:idb-dirty';
const FALLBACK_PREFIX = 'trainer-companion:idb-fallback:';
/** Metadata written by the previous single-fallback version, kept for migration. */
const LEGACY_FALLBACK_META_KEY = 'trainer-companion:idb-fallback';
const WRITER_KEY = 'trainer-companion:idb-writer';
const WRITER_CLAIM_PREFIX = 'trainer-companion:idb-writer-active:';

interface RevisionInfo {
  revision: number;
  at: number;
}

interface FallbackRecord {
  /** null for a fallback from the previous single-slot format. */
  key: string | null;
  state: Persisted;
  revision: number;
  writerId: string;
  nonce: string;
  at: number;
  /** The save lost a revision race. Preserve it, but never migrate it over the winner. */
  stale: boolean;
}

/** A save built on a revision another tab has already replaced. */
export class StaleWriteError extends Error {
  constructor() {
    super('Another tab saved a newer revision.');
    this.name = 'StaleWriteError';
  }
}

export function hasIndexedDbBackend(): boolean {
  try {
    return typeof localStorage !== 'undefined' && localStorage.getItem(BACKEND_KEY) === 'indexeddb';
  } catch {
    return false;
  }
}

function markIndexedDbBackend(): void {
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(BACKEND_KEY, 'indexeddb');
  } catch {
    // The marker is an availability guard, not the data itself.
  }
}

function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('IndexedDB request failed'));
  });
}

function transactionDone(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error ?? new Error('IndexedDB transaction failed'));
    transaction.onabort = () => reject(transaction.error ?? new Error('IndexedDB transaction aborted'));
  });
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STATE_STORE)) {
        request.result.createObjectStore(STATE_STORE);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Could not open IndexedDB'));
    request.onblocked = () => reject(new Error('IndexedDB upgrade blocked by another tab'));
  });
}

/** A per-tab identity, so one tab never clears another tab's fallback. */
function newWriterId(): string {
  try {
    return globalThis.crypto.randomUUID();
  } catch {
    return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  }
}

/** Stable identity for this browser tab, so reopening it owns its fallback. */
function tabWriterId(): string {
  try {
    let id = sessionStorage.getItem(WRITER_KEY);
    // A duplicated tab can inherit sessionStorage. Do not let two live tabs
    // share one fallback key just because they started from the same copy.
    if (id && localStorage.getItem(WRITER_CLAIM_PREFIX + id)) id = null;
    if (!id) {
      id = newWriterId();
      sessionStorage.setItem(WRITER_KEY, id);
    }
    localStorage.setItem(WRITER_CLAIM_PREFIX + id, String(Date.now()));
    return id;
  } catch {
    return newWriterId();
  }
}

function parseRevision(value: unknown): RevisionInfo {
  if (typeof value === 'number') return { revision: value, at: 0 };
  if (value && typeof value === 'object') {
    const record = value as { revision?: unknown; at?: unknown };
    if (typeof record.revision === 'number') {
      return { revision: record.revision, at: typeof record.at === 'number' ? record.at : 0 };
    }
  }
  return { revision: 0, at: 0 };
}

interface StoredSnapshot {
  state: Persisted | null;
  revision: number;
  at: number;
  /** Written by an older build as one `current` record. */
  legacy: boolean;
  /** Chat messages are separate records instead of one chat blob. */
  chatChunked: boolean;
}

/**
 * Read the revision and every part in one transaction. An older build wrote one
 * `current` record; it is read only while no part exists, then migrated.
 * Chat messages have their own records: the order is read first, then every
 * message request is issued inside its success callback, so the readonly
 * transaction stays active until the last message arrives.
 */
function readStoredSnapshot(objectStore: IDBObjectStore): Promise<StoredSnapshot> {
  const revisionRequest = objectStore.get(REVISION_KEY);
  const currentRequest = objectStore.get(CURRENT_KEY);
  const partRequests = TOP_LEVEL_PARTS.map((part) => objectStore.get(PART_PREFIX + part));
  const chatRequest = objectStore.get(CHAT_KEY);
  const orderRequest = objectStore.get(CHAT_ORDER_KEY);

  const chatPromise = new Promise<{ order: string[] | null; messages: ChatMessage[] }>(
    (resolve, reject) => {
      orderRequest.onsuccess = () => {
        const value = orderRequest.result;
        if (!Array.isArray(value)) {
          resolve({ order: null, messages: [] });
          return;
        }
        const order = value.map(String);
        Promise.all(
          order.map((id) => requestResult(objectStore.get(CHAT_MESSAGE_PREFIX + id))),
        ).then(
          (messages) => resolve({ order, messages: messages as ChatMessage[] }),
          reject,
        );
      };
      orderRequest.onerror = () =>
        reject(orderRequest.error ?? new Error('IndexedDB chat order read failed'));
    },
  );

  return Promise.all([
    requestResult(revisionRequest),
    requestResult(currentRequest),
    ...partRequests.map((request) => requestResult(request)),
    requestResult(chatRequest),
    chatPromise,
  ]).then((values) => {
    const info = parseRevision(values[0]);
    const current = values[1];
    const partValues = values.slice(2, 2 + TOP_LEVEL_PARTS.length);
    const chatValue = values[2 + TOP_LEVEL_PARTS.length] as
      | { rooms?: unknown; messages?: unknown }
      | undefined;
    const chatParts = values[3 + TOP_LEVEL_PARTS.length] as {
      order: string[] | null;
      messages: ChatMessage[];
    };
    const present = partValues.filter((value) => value !== undefined && value !== null).length;

    if (present > 0) {
      // A partial set would silently lose a collection. Refuse it instead.
      if (present !== TOP_LEVEL_PARTS.length || !chatValue || !Array.isArray(chatValue.rooms)) {
        throw new Error('The local database snapshot is incomplete.');
      }
      const rooms = chatValue.rooms as ChatRoom[];
      let messages: ChatMessage[];
      let chatChunked: boolean;
      // The first split format kept one chat record with its messages. Accept it
      // and let the next chat save convert it.
      if (Array.isArray(chatValue.messages)) {
        messages = chatValue.messages as ChatMessage[];
        if (messages.some((message) => !message || typeof message.id !== 'string')) {
          throw new Error('The local database snapshot is unreadable.');
        }
        chatChunked = false;
      } else {
        // A hole in the order would render an undefined message. Treat it as an
        // incomplete snapshot so the recovery path runs instead.
        if (
          chatParts.order === null ||
          chatParts.order.length !== chatParts.messages.length ||
          chatParts.messages.some(
            (message, index) => !message || message.id !== chatParts.order![index],
          )
        ) {
          throw new Error('The local database snapshot is incomplete.');
        }
        messages = chatParts.messages;
        chatChunked = true;
      }
      const state = {
        ...Object.fromEntries(TOP_LEVEL_PARTS.map((part, index) => [part, partValues[index]])),
        chat: { rooms, messages },
      } as unknown as Persisted;
      if (!isPersistedShape(state)) {
        throw new Error('The local database snapshot is unreadable.');
      }
      return { state, revision: info.revision, at: info.at, legacy: false, chatChunked };
    }
    if (current !== undefined && current !== null) {
      if (!isPersistedShape(current)) {
        throw new Error('The local database snapshot is unreadable.');
      }
      return {
        state: current as Persisted,
        revision: info.revision,
        at: info.at,
        legacy: true,
        chatChunked: false,
      };
    }
    return { state: null, revision: info.revision, at: info.at, legacy: false, chatChunked: false };
  });
}

function readFallbackMeta(): { revision: number; writerId: string; nonce: string } | null {
  try {
    const raw = localStorage.getItem(LEGACY_FALLBACK_META_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { revision?: unknown; writerId?: unknown; nonce?: unknown };
    if (
      typeof parsed.revision !== 'number' ||
      typeof parsed.writerId !== 'string' ||
      typeof parsed.nonce !== 'string'
    ) {
      return null;
    }
    return { revision: parsed.revision, writerId: parsed.writerId, nonce: parsed.nonce };
  } catch {
    return null;
  }
}

function readFallbackRecords(): FallbackRecord[] {
  try {
    if (typeof localStorage === 'undefined') return [];
    const records: FallbackRecord[] = [];
    for (let index = 0; index < localStorage.length; index += 1) {
      try {
        const key = localStorage.key(index);
        if (!key?.startsWith(FALLBACK_PREFIX)) continue;
        const raw = localStorage.getItem(key);
        if (!raw) continue;
        const parsed = JSON.parse(raw) as Partial<FallbackRecord>;
        const state = isPersistedShape(parsed.state) ? normalizePersisted(parsed.state) : null;
        if (
          !state ||
          typeof parsed.revision !== 'number' ||
          typeof parsed.writerId !== 'string' ||
          typeof parsed.nonce !== 'string' ||
          typeof parsed.at !== 'number'
        ) {
          continue;
        }
        records.push({
          key,
          state,
          revision: parsed.revision,
          writerId: parsed.writerId,
          nonce: parsed.nonce,
          at: parsed.at,
          stale: parsed.stale === true,
        });
      } catch {
        // One corrupt fallback must not hide the other tabs' valid records.
      }
    }
    return records;
  } catch {
    return [];
  }
}

function readLegacyFallback(): FallbackRecord | null {
  try {
    if (typeof localStorage === 'undefined' || localStorage.getItem(DIRTY_KEY) !== '1') return null;
    const state = readPersistedStrict();
    if (!state) return null;
    const meta = readFallbackMeta();
    return {
      key: null,
      state,
      revision: meta?.revision ?? 0,
      writerId: meta?.writerId ?? '',
      nonce: meta?.nonce ?? '',
      // A pre-revision fallback has no timestamp. Its revision is unchanged,
      // so on a revision tie it is still the dirty edit that lost its save.
      at: 1,
      stale: false,
    };
  } catch {
    return null;
  }
}

function newestFallback(candidates: FallbackRecord[]): FallbackRecord | null {
  return (
    candidates
      .slice()
      .sort((a, b) => b.revision - a.revision || b.at - a.at || b.nonce.localeCompare(a.nonce))[0] ?? null
  );
}

function isNewer(candidate: FallbackRecord, current: { state: Persisted | null; revision: number; at: number }): boolean {
  if (current.state === null) return true;
  if (candidate.revision !== current.revision) return candidate.revision > current.revision;
  return candidate.at > current.at;
}

function writeLegacy(state: Persisted, revision: number, writerId: string, stale = false): boolean {
  try {
    if (typeof localStorage === 'undefined') return false;
    const record: Omit<FallbackRecord, 'key'> = {
      state,
      revision,
      writerId,
      nonce: newWriterId(),
      at: Date.now(),
      stale,
    };
    localStorage.setItem(FALLBACK_PREFIX + writerId, JSON.stringify(record));
    localStorage.setItem(DIRTY_KEY, '1');
    return true;
  } catch {
    // Emergency fallback only; a quota failure is not fatal.
    return false;
  }
}

function clearEmptyFallbackStorage(): void {
  if (readFallbackRecords().length > 0) return;
  // A legacy fallback can coexist with a newer per-tab record. Do not delete
  // it just because the per-tab record was recovered; it still needs a load
  // or explicit resolution of its own.
  if (readLegacyFallback()) return;
  clearPersisted();
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(DIRTY_KEY);
      localStorage.removeItem(LEGACY_FALLBACK_META_KEY);
    }
  } catch {
    // A stale marker is harmless; the backend remains authoritative.
  }
}

/** Only after the legacy snapshot itself has been written to IndexedDB. */
function clearLegacySnapshot(): void {
  clearPersisted();
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(DIRTY_KEY);
      localStorage.removeItem(LEGACY_FALLBACK_META_KEY);
    }
  } catch {
    // A stale marker is harmless; the backend remains authoritative.
  }
}

/**
 * Remove one fallback record only if it still holds the exact nonce that was
 * read/migrated. Another tab can write its own per-tab record without being
 * deleted by this cleanup.
 */
function clearFallbackRecord(record: FallbackRecord): void {
  try {
    if (record.key !== null) {
      const raw = localStorage.getItem(record.key);
      if (raw) {
        const current = JSON.parse(raw) as Partial<FallbackRecord>;
        if (current.nonce !== record.nonce) return;
        localStorage.removeItem(record.key);
      }
    } else {
      if (readFallbackRecords().length > 0) return;
      clearPersisted();
    }
    clearEmptyFallbackStorage();
  } catch {
    // Keep the record; the next load can retry.
  }
}

/**
 * IndexedDB-backed web store. It writes the state object directly, so the
 * common save path does not JSON.stringify the whole collection on the main
 * thread. Every save is a compare-and-swap on a revision record: a tab whose
 * base revision was replaced by another tab aborts instead of writing its
 * stale state.
 *
 * Each tab's failed write gets its own fallback record. Two tabs can fail
 * independently without overwriting each other; the next load migrates the
 * newest non-stale record (revision, then time) and leaves the rest untouched.
 * A stale attempt is a conflict, not a candidate to migrate: it is reported
 * and retained so it can never silently replace the revision that won.
 */
export async function createIndexedDbStore(
  options: { onFallbackConflict?: (count: number) => void } = {},
): Promise<WebStore | null> {
  if (typeof indexedDB === 'undefined') return null;

  let db: IDBDatabase;
  try {
    db = await openDatabase();
  } catch {
    return null;
  }
  markIndexedDbBackend();
  db.onversionchange = () => db.close();

  const writerId = tabWriterId();
  let baseRevision = 0;
  /** True once every part record exists, so a subset write cannot orphan state. */
  let partsReady = false;
  /** True once chat messages are stored as one record per message. */
  let chatReady = false;
  /** Message ids currently stored, so an evicted message record can be removed. */
  let knownMessageIds: string[] = [];

  const reportConflict = () => {
    const count = readFallbackRecords().length + (readLegacyFallback() ? 1 : 0);
    if (count > 0) options.onFallbackConflict?.(count);
  };

  const read = async (): Promise<StoredSnapshot> => {
    const transaction = db.transaction(STATE_STORE, 'readonly');
    const done = transactionDone(transaction);
    const stored = await readStoredSnapshot(transaction.objectStore(STATE_STORE));
    await done;
    return stored;
  };

  /**
   * Read the revision and write the changed parts + next revision in one
   * transaction. The get's onsuccess callback issues every put synchronously,
   * so the transaction stays active; awaiting the promise would auto-commit.
   */
  const write = async (
    state: Persisted,
    expectedRevision: number,
    parts: readonly PersistedPart[] = PERSISTED_PARTS,
    change?: WebStoreChange,
  ): Promise<{ revision: number; messageIds: string[] | null }> => {
    const transaction = db.transaction(STATE_STORE, 'readwrite');
    const done = transactionDone(transaction);
    const objectStore = transaction.objectStore(STATE_STORE);
    let stale = false;
    let failure: unknown = null;
    let messageIds: string[] | null = null;

    const revisionRequest = objectStore.get(REVISION_KEY);
    revisionRequest.onsuccess = () => {
      const current = parseRevision(revisionRequest.result);
      if (current.revision !== expectedRevision) {
        stale = true;
        try {
          transaction.abort();
        } catch {
          // The transaction may already be aborting.
        }
        return;
      }
      try {
        // A chat save clones only the records it changed; the box, scans and the
        // rest keep their stored copies. All parts still commit with the
        // revision in one transaction, so a reader never sees a half save.
        for (const part of parts) {
          if (part !== 'chat') objectStore.put(state[part], PART_PREFIX + part);
        }
        if (parts.includes('chat')) {
          const order = state.chat.messages.map((message) => message.id);
          messageIds = order;
          objectStore.put({ rooms: state.chat.rooms }, CHAT_KEY);
          objectStore.put(order, CHAT_ORDER_KEY);
          if (!chatReady || !change?.chat) {
            // A full chat write after a load, a migration or a whole-state save.
            for (const message of state.chat.messages) {
              objectStore.put(message, CHAT_MESSAGE_PREFIX + message.id);
            }
            // A full write is rare, so one cleanup set is acceptable here.
            const keep = new Set(order);
            for (const id of knownMessageIds) {
              if (!keep.has(id)) objectStore.delete(CHAT_MESSAGE_PREFIX + id);
            }
          } else {
            for (const id of change.chat.messageIds ?? []) {
              const message = state.chat.messages.find((entry) => entry.id === id);
              if (message) objectStore.put(message, CHAT_MESSAGE_PREFIX + id);
            }
            // The repository names the messages that the cap dropped, so the
            // hot path never builds a 1,200-entry set or scans every id.
            for (const id of change.chat.removedIds ?? []) {
              objectStore.delete(CHAT_MESSAGE_PREFIX + id);
            }
          }
        }
        if (parts.length === PERSISTED_PARTS.length) objectStore.delete(CURRENT_KEY);
        objectStore.put({ revision: current.revision + 1, at: Date.now() }, REVISION_KEY);
      } catch (error) {
        failure = error;
        try {
          transaction.abort();
        } catch {
          // The transaction may already be aborting.
        }
      }
    };
    revisionRequest.onerror = () => {
      failure = revisionRequest.error ?? new Error('IndexedDB revision read failed');
    };

    try {
      await done;
    } catch (error) {
      if (stale) throw new StaleWriteError();
      throw failure ?? error;
    }
    return { revision: expectedRevision + 1, messageIds };
  };

  let tail: Promise<void> = Promise.resolve();

  return {
    kind: 'indexeddb',
    async load() {
      const records = readFallbackRecords();
      const legacy = records.length === 0 ? readLegacyFallback() : null;
      const candidates = legacy ? [...records, legacy] : records;

      let current: StoredSnapshot;
      try {
        current = await read();
      } catch (error) {
        // A fallback is recovery data, not a working database. Loading it as if
        // normal would hide an unreadable primary store and let the app report
        // Saved while the next write has nowhere durable to go. Surface the
        // failure so the app can offer Retry and an export of the fallback.
        throw new Error('Local database could not be read. Retry, or export recovery data.', { cause: error });
      }
      // Compare a fallback with the revision that was stored before migration.
      // A failed save at N+1 must still win over the migrated N+1 record, or the
      // trainer's last edit is stranded as a tie.
      const storedRevision = current.revision;
      baseRevision = current.revision;
      if (current.legacy && current.state) {
        try {
          const next = await write(current.state, current.revision, PERSISTED_PARTS);
          baseRevision = next.revision;
          knownMessageIds = next.messageIds ?? [];
          partsReady = true;
          chatReady = true;
        } catch {
          // Keep the legacy record. A later full save can migrate it instead.
        }
      } else {
        partsReady = current.state !== null;
        chatReady = current.chatChunked;
        knownMessageIds = current.state ? current.state.chat.messages.map((message) => message.id) : [];
      }

      let fallback = newestFallback(candidates.filter((record) => !record.stale));
      if (
        fallback &&
        isNewer(fallback, { state: current.state, revision: storedRevision, at: current.at })
      ) {
        try {
          const next = await write(fallback.state, baseRevision);
          baseRevision = next.revision;
          knownMessageIds = next.messageIds ?? [];
          partsReady = true;
          chatReady = true;
          clearFallbackRecord(fallback);
        } catch (error) {
          throw new StorageWriteError(
            'Recovery data could not be moved into the local database. Retry, or export it first.',
            { cause: error },
          );
        }
        reportConflict();
        return normalizePersisted(fallback.state);
      }

      if (current.state) {
        reportConflict();
        return normalizePersisted(current.state);
      }

      // With no current state at all, even a stale-attempt record is the only
      // data available; recover it rather than returning an empty repository.
      fallback = newestFallback(candidates);
      if (fallback) {
        try {
          const next = await write(fallback.state, baseRevision);
          baseRevision = next.revision;
          knownMessageIds = next.messageIds ?? [];
          partsReady = true;
          chatReady = true;
          clearFallbackRecord(fallback);
        } catch (error) {
          throw new StorageWriteError(
            'Recovery data could not be moved into the local database. Retry, or export it first.',
            { cause: error },
          );
        }
        reportConflict();
        return normalizePersisted(fallback.state);
      }

      const legacyState = readPersistedStrict();
      if (!legacyState) return null;
      try {
        const next = await write(legacyState, baseRevision);
        baseRevision = next.revision;
        knownMessageIds = next.messageIds ?? [];
        partsReady = true;
        chatReady = true;
        clearLegacySnapshot();
      } catch {
        // Keep the legacy snapshot in place; the repository can still run and
        // a later save will retry IndexedDB or fall back to localStorage.
      }
      return legacyState;
    },
    save(state, parts = PERSISTED_PARTS, change?: WebStoreChange) {
      // Before the first full write or load, a subset would leave an incomplete
      // snapshot. Write everything in that case.
      const writing = partsReady ? parts : PERSISTED_PARTS;
      const run = tail.then(async () => {
        try {
          const next = await write(state, baseRevision, writing, change);
          baseRevision = next.revision;
          if (next.messageIds !== null) {
            knownMessageIds = next.messageIds;
            chatReady = true;
          }
          partsReady = true;
        } catch (error) {
          // A stale snapshot must never be written over the newer revision.
          // It must not become a dirty fallback either: on the next load that
          // would compete with the newer state it just lost to.
          if (error instanceof StaleWriteError) {
            // Keep the rejected attempt as a conflict record. It is flagged so
            // a later load never migrates it over the newer revision that won.
            writeLegacy(state, baseRevision + 1, writerId, true);
            throw error;
          }
          if (!writeLegacy(state, baseRevision + 1, writerId)) {
            throw new StorageWriteError('IndexedDB and localStorage both rejected the latest change.');
          }
        }
      });
      // Reset the queue on failure so one stale save does not wedge later
      // attempts; every later attempt will keep rejecting until a reload.
      tail = run.then(
        () => undefined,
        () => undefined,
      );
      return run;
    },
    close() {
      try {
        if (typeof localStorage !== 'undefined') {
          localStorage.removeItem(WRITER_CLAIM_PREFIX + writerId);
        }
      } catch {
        // A stale claim only makes the next tab choose a fresh writer id.
      }
      db.close();
    },
  };
}

/**
 * Best-effort snapshot for the recovery screen. This deliberately bypasses the
 * normal repository load: it tries IndexedDB read-only, then the newest
 * per-tab fallback and finally the legacy localStorage snapshot. It never
 * writes, and it never reads auth keys.
 */
export async function readRecoverableState(): Promise<Persisted | null> {
  try {
    if (typeof indexedDB !== 'undefined') {
      const database = await openDatabase();
      try {
        const transaction = database.transaction(STATE_STORE, 'readonly');
        const done = transactionDone(transaction);
        const stored = await readStoredSnapshot(transaction.objectStore(STATE_STORE));
        await done;
        const state = stored.state ? normalizePersisted(stored.state) : null;
        const fallback = newestFallback(readFallbackRecords().filter((record) => !record.stale));
        if (fallback && isNewer(fallback, { state, revision: stored.revision, at: stored.at })) {
          return normalizePersisted(fallback.state);
        }
        if (state) return state;
      } finally {
        database.close();
      }
    }
  } catch {
    // A blocked or unreadable database still leaves localStorage recoverable.
  }

  const fallback = newestFallback(readFallbackRecords().filter((record) => !record.stale));
  if (fallback) return normalizePersisted(fallback.state);
  try {
    return readPersistedStrict();
  } catch {
    return null;
  }
}
