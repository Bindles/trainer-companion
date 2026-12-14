import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { KvStore } from '../src/platform/kv';
import { wipeLocalUserData } from '../src/local-wipe';
import {
  clearQuickFindRecents,
  configureQuickFindRecentsStorage,
  MAX_QUICK_FIND_RECENTS,
  MAX_QUICK_FIND_RECENT_LENGTH,
  QUICK_FIND_RECENTS_KEY,
  readQuickFindRecents,
  rememberQuickFindQuery,
  sanitizeQuickFindRecents,
} from '../src/search/quickFindRecents';

function memoryStore(): KvStore & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    async read(key) {
      return data.get(key) ?? null;
    },
    async write(key, value) {
      data.set(key, value);
    },
    async remove(key) {
      data.delete(key);
    },
  };
}

let store: ReturnType<typeof memoryStore>;

beforeEach(() => {
  store = memoryStore();
  configureQuickFindRecentsStorage(store);
});

afterEach(() => {
  configureQuickFindRecentsStorage(null);
});

describe('Quick Find recent searches', () => {
  it('sanitizes, trims, de-duplicates case-insensitively and ignores bad rows', () => {
    expect(
      sanitizeQuickFindRecents(['  Pikachu  ', 'PIKACHU', 'Mew', '', 42, null, '  ']),
    ).toEqual(['Pikachu', 'Mew']);
    expect(sanitizeQuickFindRecents('not a list')).toEqual([]);
    expect(sanitizeQuickFindRecents(undefined)).toEqual([]);
  });

  it('keeps the newest query first and moves a repeat to the front', async () => {
    await rememberQuickFindQuery('Pikachu');
    await rememberQuickFindQuery('Mew');
    await rememberQuickFindQuery('  pikachu  ');

    expect(await readQuickFindRecents()).toEqual(['pikachu', 'Mew']);
  });

  it('keeps at most five entries and caps a query at eighty characters', async () => {
    for (const query of ['one', 'two', 'three', 'four', 'five', 'six']) {
      await rememberQuickFindQuery(query);
    }
    expect(await readQuickFindRecents()).toEqual(['six', 'five', 'four', 'three', 'two']);

    await rememberQuickFindQuery('x'.repeat(MAX_QUICK_FIND_RECENT_LENGTH + 40));
    const recents = await readQuickFindRecents();
    expect(recents[0]).toHaveLength(MAX_QUICK_FIND_RECENT_LENGTH);
  });

  it('does not store an empty query', async () => {
    await rememberQuickFindQuery('   ');
    expect(store.data.has(QUICK_FIND_RECENTS_KEY)).toBe(false);
    expect(await readQuickFindRecents()).toEqual([]);
  });

  it('reads a malformed stored value as an empty history', async () => {
    store.data.set(QUICK_FIND_RECENTS_KEY, 'not json');
    expect(await readQuickFindRecents()).toEqual([]);

    store.data.set(QUICK_FIND_RECENTS_KEY, JSON.stringify({ query: 'pikachu' }));
    expect(await readQuickFindRecents()).toEqual([]);
  });

  it('clears the history', async () => {
    await rememberQuickFindQuery('pikachu');
    expect(store.data.has(QUICK_FIND_RECENTS_KEY)).toBe(true);

    await clearQuickFindRecents();
    expect(store.data.has(QUICK_FIND_RECENTS_KEY)).toBe(false);
    expect(await readQuickFindRecents()).toEqual([]);
  });

  it('never throws when storage fails', async () => {
    const broken: KvStore = {
      async read() {
        throw new Error('read failed');
      },
      async write() {
        throw new Error('write failed');
      },
      async remove() {
        throw new Error('remove failed');
      },
    };
    configureQuickFindRecentsStorage(broken);

    await expect(readQuickFindRecents()).resolves.toEqual([]);
    await expect(rememberQuickFindQuery('pikachu')).resolves.toBeUndefined();
    await expect(clearQuickFindRecents()).resolves.toBeUndefined();
  });

  it('is cleared by the device wipe', async () => {
    await rememberQuickFindQuery('pikachu');

    await wipeLocalUserData({
      deleteAllUserData: async () => undefined,
      clearRelayEndpoint: async () => undefined,
      clearRelayQuota: async () => undefined,
      clearFailures: async () => undefined,
      clearMetrics: async () => undefined,
      clearModeration: async () => undefined,
      language: 'en',
    });

    expect(await readQuickFindRecents()).toEqual([]);
    expect(store.data.has(QUICK_FIND_RECENTS_KEY)).toBe(false);
  });
});
