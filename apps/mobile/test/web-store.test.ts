import { describe, expect, it } from 'vitest';
import type { Catalogue } from '@pt/engine';
import { seedChat } from '../src/chat/seed';
import { createMemoryRepository } from '../src/db/memory';
import {
  PERSISTED_PARTS,
  type Persisted,
  type PersistedPart,
  type WebStore,
  type WebStoreChange,
} from '../src/db/storage';
import { defaultSettings } from '../src/settings';

class FakeStore implements WebStore {
  readonly kind = 'indexeddb' as const;
  saves: Persisted[] = [];
  writes: { state: Persisted; parts: readonly PersistedPart[]; change: WebStoreChange | undefined }[] = [];
  fail = false;
  failStale = false;
  gate: Promise<void> | null = null;

  async load(): Promise<Persisted | null> {
    return null;
  }

  async save(
    state: Persisted,
    parts?: readonly PersistedPart[],
    change?: WebStoreChange,
  ): Promise<void> {
    if (this.gate) await this.gate;
    if (this.fail) throw new Error('disk full');
    if (this.failStale) {
      this.failStale = false;
      const error = new Error('Another tab saved a newer revision.');
      error.name = 'StaleWriteError';
      throw error;
    }
    this.saves.push(structuredClone(state));
    this.writes.push({ state, parts: parts ?? PERSISTED_PARTS, change });
  }
}

async function repository(store: FakeStore) {
  return createMemoryRepository({} as Catalogue, { seedDemo: false, now: 1, store });
}

describe('web repository persistence', () => {
  it('flushes the latest snapshot even when saves arrive while a write is in flight', async () => {
    const store = new FakeStore();
    let release!: () => void;
    store.gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const repo = await repository(store);

    const first = repo.saveSettings({ ...defaultSettings(), onboardingDone: true });
    // Let the first save enter the fake store's gate before the second arrives.
    await new Promise((resolve) => setTimeout(resolve, 0));
    const closing = repo.close();
    const second = repo.saveSettings({ ...defaultSettings(), onboardingDone: false });
    release();
    await first;
    await second;
    await closing;

    expect(store.saves.at(-1)?.settings.onboardingDone).toBe(false);
  });

  it('coalesces rapid chat saves into one chat write', async () => {
    const store = new FakeStore();
    // A long window keeps the test deterministic when the CI host stalls.
    const repo = await createMemoryRepository({} as Catalogue, {
      seedDemo: false,
      now: 1,
      store,
      coalesceMs: 10_000,
    });
    const base = seedChat(0, true).messages[0]!;
    await repo.saveChatMessage({ ...base, id: 'batch-1' });
    expect(store.saves).toHaveLength(1);

    const second = repo.saveChatMessage({ ...base, id: 'batch-2' });
    await new Promise((resolve) => setTimeout(resolve, 20));
    const third = repo.saveChatMessage({ ...base, id: 'batch-3' });
    await repo.close();
    await Promise.all([second, third]);

    expect(store.saves).toHaveLength(2);
    expect(store.saves.at(-1)?.chat.messages.some((message) => message.id === 'batch-3')).toBe(true);
  });

  it('does not apply a rejected chat removal hint to the reloaded snapshot', async () => {
    const store = new FakeStore();
    const seed = seedChat(0, true);
    const base = seed.messages[0]!;
    // Start at the 1,200-message cap so the rejected send has a removal hint.
    const messages = Array.from({ length: 1200 }, (_, index) => ({ ...base, id: `cap-${index}` }));
    store.load = async () => ({
      box: [],
      parties: [],
      scans: [],
      settings: defaultSettings(),
      entitlement: { plan: 'none', expiresAt: null, source: 'none' },
      chat: { rooms: seed.rooms, messages },
      seeded: true,
    });
    const repo = await repository(store);

    store.failStale = true;
    await repo.saveChatMessage({ ...base, id: 'rejected-send' });
    await repo.saveChatRoom({ ...seed.rooms[0]!, topic: 'after stale' });

    const last = store.writes.at(-1);
    expect(last?.parts).toEqual(['chat']);
    // The reloaded snapshot still holds cap-0. The rejected batch named it for
    // removal, so a narrow write here would delete a message Chat still shows.
    expect(last?.change).toBeUndefined();
    expect(last?.state.chat.messages[0]?.id).toBe('cap-0');
  });

  it('writes only the collection that changed', async () => {
    const store = new FakeStore();
    // A loaded snapshot means no seed write can land in the middle of this test.
    store.load = async () => ({
      box: [],
      parties: [],
      scans: [],
      settings: defaultSettings(),
      entitlement: { plan: 'none', expiresAt: null, source: 'none' },
      chat: seedChat(0, true),
      seeded: true,
    });
    const repo = await repository(store);
    const seed = seedChat(0, true);
    const base = seed.messages[0]!;

    await repo.saveChatMessage({ ...base, id: 'part-chat' });
    expect(store.writes.at(-1)?.parts).toEqual(['chat']);
    expect(store.writes.at(-1)?.change?.chat?.messageIds).toContain('part-chat');

    await repo.saveChatRoom({ ...seed.rooms[0]!, topic: 'part room' });
    expect(store.writes.at(-1)?.parts).toEqual(['chat']);

    await repo.saveSettings(defaultSettings());
    expect(store.writes.at(-1)?.parts).toEqual(['settings']);

    await repo.savePokemonMany([]);
    expect(store.writes.at(-1)?.parts).toEqual(['box']);

    await repo.deleteAllUserData();
    expect([...store.writes.at(-1)!.parts].sort()).toEqual([...PERSISTED_PARTS].sort());
  });

  it('flushes a batched chat save when closing', async () => {
    const store = new FakeStore();
    const repo = await repository(store);
    const base = seedChat(0, true).messages[0]!;
    await repo.saveChatMessage({ ...base, id: 'flush-1' });

    const batched = repo.saveChatMessage({ ...base, id: 'flush-2' });
    await repo.close();
    await batched;

    expect(store.saves.at(-1)?.chat.messages.some((message) => message.id === 'flush-2')).toBe(true);
  });

  it('fails the repository instead of seeding demo data when storage cannot be read', async () => {
    const store = new FakeStore();
    store.load = async () => {
      throw new Error('database unavailable');
    };

    await expect(repository(store)).rejects.toThrow('database unavailable');
    expect(store.saves).toHaveLength(0);
  });

  it('does not reject a save or wedge later writes when storage fails', async () => {
    const store = new FakeStore();
    store.fail = true;
    const repo = await repository(store);

    await expect(repo.saveSettings(defaultSettings())).resolves.toBeUndefined();
    await expect(repo.close()).resolves.toBeUndefined();

    store.fail = false;
    await repo.saveSettings({ ...defaultSettings(), onboardingDone: true });
    await repo.close();
    expect(store.saves.at(-1)?.settings.onboardingDone).toBe(true);
  });

  it('reports a storage failure and retries the current snapshot', async () => {
    const store = new FakeStore();
    store.fail = true;
    const failures: Error[] = [];
    const repo = await createMemoryRepository({} as Catalogue, {
      seedDemo: false,
      now: 1,
      store,
      onStorageFailure: (error) => failures.push(error),
    });

    await repo.saveSettings({ ...defaultSettings(), onboardingDone: true });
    expect(failures).toHaveLength(1);
    expect(store.saves).toHaveLength(0);
    expect(await repo.retry?.()).toBe(false);

    store.fail = false;
    expect(await repo.retry?.()).toBe(true);
    expect(store.saves.at(-1)?.settings.onboardingDone).toBe(true);
  });

  it('does not report success when retry loses the race to another tab', async () => {
    const store = new FakeStore();
    store.fail = true;
    const staleWrites: Error[] = [];
    const repo = await createMemoryRepository({} as Catalogue, {
      seedDemo: false,
      now: 1,
      store,
      onStaleWrite: (error) => staleWrites.push(error),
    });
    await repo.saveSettings({ ...defaultSettings(), onboardingDone: true });

    store.fail = false;
    const current = await repo.exportSnapshot();
    store.load = async () => ({
      ...current,
      seeded: true,
      settings: { ...current.settings, onboardingDone: false },
    });
    store.save = async () => {
      const stale = new Error('another tab won');
      stale.name = 'StaleWriteError';
      throw stale;
    };

    expect(await repo.retry?.()).toBe(false);
    expect(staleWrites).toHaveLength(1);
  });
});
