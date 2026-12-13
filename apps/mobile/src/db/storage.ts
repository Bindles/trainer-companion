import type { EntitlementState, OwnedPokemon } from '@pt/engine';
import { seedChat } from '../chat/seed';
import type { ChatState } from '../chat/types';
import { mergeSettings, type Settings } from '../settings';
import type { SavedParty, ScanRecord } from './types';

export const WEB_STORE_KEY = 'trainer-companion:v1';

export interface Persisted {
  box: OwnedPokemon[];
  parties: SavedParty[];
  scans: ScanRecord[];
  settings: Settings;
  entitlement: EntitlementState;
  chat: ChatState;
  seeded: boolean;
}

/** Top-level records a web store may write independently. */
export const PERSISTED_PARTS = [
  'box',
  'parties',
  'scans',
  'settings',
  'entitlement',
  'chat',
  'seeded',
] as const;

export type PersistedPart = (typeof PERSISTED_PARTS)[number];

/** Finer hint for a split store. It may still ignore this and write everything. */
export interface WebStoreChange {
  chat?: {
    /** Messages written since the last save. Empty means only the rooms changed. */
    messageIds?: readonly string[];
    /** Messages trimmed by the 1,200 cap, whose records can be deleted. */
    removedIds?: readonly string[];
  };
}

/**
 * The repository keeps its state in memory and hands snapshots to this
 * adapter. Native has SQLite; web uses IndexedDB when available and falls back
 * to the original localStorage snapshot when it is not.
 */
export interface WebStore {
  readonly kind: 'memory' | 'indexeddb';
  load(): Promise<Persisted | null>;
  /**
   * Save `state`. `parts` names the top-level records that changed, so a store
   * with split records can clone only those. It is a hint: a whole-snapshot
   * store may ignore it and write everything. Omitted means every part.
   */
  save(
    state: Persisted,
    parts?: readonly PersistedPart[],
    change?: WebStoreChange,
  ): Promise<void> | void;
  close?(): void;
}

/** Both the primary database and the localStorage fallback rejected a write. */
export class StorageWriteError extends Error {
  constructor(message = 'Local storage could not save the latest change.', options?: { cause?: unknown }) {
    super(message, options);
    this.name = 'StorageWriteError';
  }
}

/** The local snapshot exists but cannot be read or parsed. */
export class StorageReadError extends Error {
  constructor(message = 'Local storage could not be read.', options?: { cause?: unknown }) {
    super(message, options);
    this.name = 'StorageReadError';
  }
}

export function normalizePersisted(parsed: Partial<Persisted> | null | undefined): Persisted | null {
  if (!parsed || typeof parsed !== 'object') return null;
  return {
    box: parsed.box ?? [],
    parties: parsed.parties ?? [],
    scans: parsed.scans ?? [],
    settings: mergeSettings(parsed.settings),
    entitlement: parsed.entitlement ?? { plan: 'none', expiresAt: null, source: 'none' },
    chat: parsed.chat ?? seedChat(),
    seeded: Boolean(parsed.seeded),
  };
}

/** A stored snapshot must at least carry both collection arrays. */
export function isPersistedShape(value: unknown): value is Partial<Persisted> {
  return (
    Boolean(value) &&
    typeof value === 'object' &&
    Array.isArray((value as Partial<Persisted>).box) &&
    Array.isArray((value as Partial<Persisted>).parties)
  );
}

function storage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

export function readPersisted(): Persisted | null {
  const store = storage();
  if (!store) return null;
  try {
    const raw = store.getItem(WEB_STORE_KEY);
    if (!raw) return null;
    return normalizePersisted(JSON.parse(raw) as Partial<Persisted>);
  } catch {
    return null;
  }
}

/** Raw local snapshot for diagnostics when parsing or shape validation fails. */
export function readRawPersisted(): string | null {
  const store = storage();
  if (!store) return null;
  try {
    return store.getItem(WEB_STORE_KEY);
  } catch {
    return null;
  }
}

/**
 * Unlike readPersisted, this distinguishes an absent snapshot from a denied,
 * corrupt or otherwise unreadable one. The localStorage-only repository uses
 * it so a read failure cannot look like a fresh install and seed demo data
 * over data that will be readable again after the browser recovers.
 */
export function readPersistedStrict(): Persisted | null {
  let store: Storage;
  try {
    if (typeof localStorage === 'undefined') return null;
    store = localStorage;
  } catch (error) {
    throw new StorageReadError('Local storage is unavailable.', { cause: error });
  }

  let raw: string | null;
  try {
    raw = store.getItem(WEB_STORE_KEY);
  } catch (error) {
    throw new StorageReadError('Local storage could not be read.', { cause: error });
  }
  if (!raw) return null;

  try {
    const parsed = JSON.parse(raw) as Partial<Persisted> | null;
    if (!isPersistedShape(parsed)) {
      throw new Error('The local snapshot does not have a collection and parties list.');
    }
    return normalizePersisted(parsed);
  } catch (error) {
    throw new StorageReadError('The local snapshot is unreadable or corrupt.', { cause: error });
  }
}

export function writePersisted(state: Persisted): boolean {
  const store = storage();
  if (!store) return false;
  try {
    store.setItem(WEB_STORE_KEY, JSON.stringify(state));
    return true;
  } catch {
    // Private-mode quota failures must not take the app down.
    return false;
  }
}

export function clearPersisted(): void {
  const store = storage();
  if (!store) return;
  try {
    store.removeItem(WEB_STORE_KEY);
  } catch {
    // Nothing to clean up if storage is unavailable.
  }
}

export function createLocalStorageStore(): WebStore {
  return {
    kind: 'memory',
    async load() {
      return readPersistedStrict();
    },
    save(state) {
      if (!writePersisted(state)) throw new StorageWriteError();
    },
  };
}
