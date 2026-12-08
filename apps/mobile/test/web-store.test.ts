import { describe, expect, it } from 'vitest';
import type { Catalogue } from '@pt/engine';
import { createMemoryRepository } from '../src/db/memory';
import type { Persisted, WebStore } from '../src/db/storage';
import { defaultSettings } from '../src/settings';

class FakeStore implements WebStore {
  readonly kind = 'indexeddb' as const;
  saves: Persisted[] = [];
  fail = false;
  gate: Promise<void> | null = null;

  async load(): Promise<Persisted | null> {
    return null;
  }

  async save(state: Persisted): Promise<void> {
    if (this.gate) await this.gate;
    if (this.fail) throw new Error('disk full');
    this.saves.push(structuredClone(state));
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
