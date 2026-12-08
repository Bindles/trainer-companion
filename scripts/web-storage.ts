import type { Page } from 'playwright';

export const APP_STATE_KEY = 'trainer-companion:v1';
export const APP_DB_NAME = 'trainer-companion';
export const APP_FALLBACK_PREFIX = 'trainer-companion:idb-fallback:';

export interface StoredWebState {
  settings?: {
    onboardingDone?: boolean;
    profile?: { displayName?: string };
  };
  box?: Array<{
    id?: string;
    nickname?: string | null;
    flags?: { favourite?: boolean };
  }>;
  [key: string]: unknown;
}

/**
 * Read the repository's real web storage. Chromium uses IndexedDB; the
 * browserless harness has no IndexedDB and still exercises localStorage.
 * The schema names mirror apps/mobile/src/db/idb.ts.
 */
export async function readWebState(page: Page): Promise<StoredWebState | null> {
  return page.evaluate(async ({ key, dbName }) => {
    const legacy = (): StoredWebState | null => {
      try {
        const raw = localStorage.getItem(key);
        return raw ? (JSON.parse(raw) as StoredWebState) : null;
      } catch {
        return null;
      }
    };
    if (typeof indexedDB === 'undefined') return legacy();
    try {
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open(dbName);
        request.onupgradeneeded = () => {
          if (!request.result.objectStoreNames.contains('state')) request.result.createObjectStore('state');
        };
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
        request.onblocked = () => reject(new Error('IndexedDB blocked'));
      });
      if (!db.objectStoreNames.contains('state')) {
        db.close();
        return legacy();
      }
      const state = await new Promise<unknown>((resolve, reject) => {
        const transaction = db.transaction('state', 'readonly');
        const request = transaction.objectStore('state').get('current');
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
        transaction.onabort = () => reject(transaction.error);
      });
      db.close();
      return (state as StoredWebState | undefined) ?? legacy();
    } catch {
      return legacy();
    }
  }, { key: APP_STATE_KEY, dbName: APP_DB_NAME });
}

export async function readWebStateLength(page: Page): Promise<number> {
  const state = await readWebState(page);
  return state ? JSON.stringify(state).length : 0;
}

/** Read the newest per-tab dirty fallback, if any. */
export async function readWebFallback(page: Page): Promise<StoredWebState | null> {
  return page.evaluate((prefix) => {
    try {
      const records: { state: StoredWebState; revision: number; at: number }[] = [];
      for (let index = 0; index < localStorage.length; index += 1) {
        const key = localStorage.key(index);
        if (!key?.startsWith(prefix)) continue;
        const raw = localStorage.getItem(key);
        if (!raw) continue;
        const parsed = JSON.parse(raw) as {
          state?: StoredWebState;
          revision?: unknown;
          at?: unknown;
        };
        if (!parsed.state) continue;
        records.push({
          state: parsed.state,
          revision: typeof parsed.revision === 'number' ? parsed.revision : 0,
          at: typeof parsed.at === 'number' ? parsed.at : 0,
        });
      }
      records.sort((a, b) => b.revision - a.revision || b.at - a.at);
      return records[0]?.state ?? null;
    } catch {
      return null;
    }
  }, APP_FALLBACK_PREFIX);
}
