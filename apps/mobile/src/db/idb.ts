import {
  clearPersisted,
  isPersistedShape,
  normalizePersisted,
  readPersistedStrict,
  StorageWriteError,
  type Persisted,
  type WebStore,
} from './storage';

const DB_NAME = 'trainer-companion';
const DB_VERSION = 1;
const STATE_STORE = 'state';
const CURRENT_KEY = 'current';
const REVISION_KEY = 'revision';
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
 * stale whole snapshot.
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

  const reportConflict = () => {
    const count = readFallbackRecords().length + (readLegacyFallback() ? 1 : 0);
    if (count > 0) options.onFallbackConflict?.(count);
  };

  const read = async (): Promise<{ state: Persisted | null; revision: number; at: number }> => {
    const transaction = db.transaction(STATE_STORE, 'readonly');
    const done = transactionDone(transaction);
    const objectStore = transaction.objectStore(STATE_STORE);
    const stateRequest = objectStore.get(CURRENT_KEY);
    const revisionRequest = objectStore.get(REVISION_KEY);
    const [state, revision] = await Promise.all([requestResult(stateRequest), requestResult(revisionRequest)]);
    await done;
    const info = parseRevision(revision);
    if (state !== undefined && state !== null && !isPersistedShape(state)) {
      throw new Error('The local database snapshot is unreadable.');
    }
    return {
      state: (state as Persisted | undefined) ?? null,
      revision: info.revision,
      at: info.at,
    };
  };

  /**
   * Read the revision and write the state + next revision in one transaction.
   * The get's onsuccess callback issues both puts synchronously, so the
   * transaction stays active; awaiting the promise would let it auto-commit.
   */
  const write = async (state: Persisted, expectedRevision: number): Promise<number> => {
    const transaction = db.transaction(STATE_STORE, 'readwrite');
    const done = transactionDone(transaction);
    const objectStore = transaction.objectStore(STATE_STORE);
    let stale = false;
    let failure: unknown = null;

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
        objectStore.put(state, CURRENT_KEY);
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
    return expectedRevision + 1;
  };

  let tail: Promise<void> = Promise.resolve();

  return {
    kind: 'indexeddb',
    async load() {
      const records = readFallbackRecords();
      const legacy = records.length === 0 ? readLegacyFallback() : null;
      const candidates = legacy ? [...records, legacy] : records;

      let current: { state: Persisted | null; revision: number; at: number };
      try {
        current = await read();
      } catch (error) {
        // A fallback is recovery data, not a working database. Loading it as if
        // normal would hide an unreadable primary store and let the app report
        // Saved while the next write has nowhere durable to go. Surface the
        // failure so the app can offer Retry and an export of the fallback.
        throw new Error('Local database could not be read. Retry, or export recovery data.', { cause: error });
      }
      baseRevision = current.revision;

      let fallback = newestFallback(candidates.filter((record) => !record.stale));
      if (fallback && isNewer(fallback, current)) {
        try {
          baseRevision = await write(fallback.state, current.revision);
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
          baseRevision = await write(fallback.state, current.revision);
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
        baseRevision = await write(legacyState, current.revision);
        clearLegacySnapshot();
      } catch {
        // Keep the legacy snapshot in place; the repository can still run and
        // a later save will retry IndexedDB or fall back to localStorage.
      }
      return legacyState;
    },
    save(state) {
      const run = tail.then(async () => {
        try {
          const next = await write(state, baseRevision);
          baseRevision = next;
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
        const objectStore = transaction.objectStore(STATE_STORE);
        const currentRequest = objectStore.get(CURRENT_KEY);
        const revisionRequest = objectStore.get(REVISION_KEY);
        const [current, revision] = await Promise.all([
          requestResult(currentRequest),
          requestResult(revisionRequest),
        ]);
        await done;
        const state = isPersistedShape(current) ? normalizePersisted(current) : null;
        const info = parseRevision(revision);
        const fallback = newestFallback(readFallbackRecords().filter((record) => !record.stale));
        if (fallback && isNewer(fallback, { state, revision: info.revision, at: info.at })) {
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
