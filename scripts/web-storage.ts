import type { Page } from 'playwright';

/**
 * `tsx` compiles callback functions with an esbuild `__name` helper. Playwright
 * serialises the function source into the page, where that helper does not
 * exist. Define it once before the first evaluate (and on every navigation),
 * so the measurement and E2E callbacks keep working under both tsx and Bun.
 */
const nameHelperPages = new WeakSet<Page>();
async function ensureNameHelper(page: Page): Promise<void> {
  if (nameHelperPages.has(page)) return;
  const script = 'globalThis.__name = globalThis.__name || ((fn) => fn);';
  await page.addInitScript(script);
  await page.evaluate(script);
  nameHelperPages.add(page);
}

export const APP_STATE_KEY = 'trainer-companion:v1';
export const APP_DB_NAME = 'trainer-companion';
export const APP_FALLBACK_PREFIX = 'trainer-companion:idb-fallback:';
/** Mirrors PERSISTED_PARTS in apps/mobile/src/db/storage.ts. */
export const APP_STATE_PARTS = [
  'box',
  'parties',
  'scans',
  'settings',
  'entitlement',
  'chat',
  'seeded',
] as const;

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
  await ensureNameHelper(page);
  return page.evaluate(async ({ key, dbName, parts, partPrefix }) => {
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
      const read = await new Promise<{ current: unknown; state: Record<string, unknown> }>((resolve, reject) => {
        const transaction = db.transaction('state', 'readonly');
        const objectStore = transaction.objectStore('state');
        const request = <T>(source: IDBRequest<T>) =>
          new Promise<T>((ok, fail) => {
            source.onsuccess = () => ok(source.result);
            source.onerror = () => fail(source.error);
          });
        const orderRequest = objectStore.get('part:chat-order');
        const messagesPromise = new Promise<unknown[]>((ok, fail) => {
          orderRequest.onsuccess = () => {
            const order = orderRequest.result;
            if (!Array.isArray(order)) {
              ok([]);
              return;
            }
            Promise.all(
              order.map((id) => request(objectStore.get('part:chat-message:' + String(id)))),
            ).then(ok, fail);
          };
          orderRequest.onerror = () => fail(orderRequest.error);
        });
        Promise.all([
          request(objectStore.get('current')),
          ...parts.map((part) => request(objectStore.get(partPrefix + part))),
          messagesPromise,
        ]).then((values) => {
          const partValues = values.slice(1, 1 + parts.length);
          const messages = values[1 + parts.length] as unknown[];
          const state = Object.fromEntries(parts.map((part, index) => [part, partValues[index]]));
          const chat = state.chat as { rooms?: unknown; messages?: unknown } | undefined;
          if (chat && !Array.isArray(chat.messages) && Array.isArray(chat.rooms)) {
            state.chat = { rooms: chat.rooms, messages };
          }
          resolve({ current: values[0], state });
        }, reject);
      });
      db.close();
      if (parts.every((part) => read.state[part] !== undefined && read.state[part] !== null)) {
        return read.state as StoredWebState;
      }
      return (read.current as StoredWebState | undefined) ?? legacy();
    } catch {
      return legacy();
    }
  }, { key: APP_STATE_KEY, dbName: APP_DB_NAME, parts: APP_STATE_PARTS, partPrefix: 'part:' });
}

export async function readWebStateLength(page: Page): Promise<number> {
  const state = await readWebState(page);
  return state ? JSON.stringify(state).length : 0;
}

/** Read the newest per-tab dirty fallback, if any. */
export async function readWebFallback(page: Page): Promise<StoredWebState | null> {
  await ensureNameHelper(page);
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
