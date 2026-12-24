import { describe, expect, it } from 'vitest';
import type { Catalogue } from '@pt/engine';
import rawBundle from '../assets/bundle.v1.json';
import { seedChat } from '../src/chat/seed';
import { createMemoryRepository } from '../src/db/memory';
import type { Persisted, WebStore } from '../src/db/storage';
import { demoBox } from '../src/demo';
import { defaultSettings } from '../src/settings';

const bundle = rawBundle as unknown as Catalogue;
const NOW = Date.parse('2026-12-02T04:00:00Z');

class SeedStore implements WebStore {
  readonly kind = 'indexeddb' as const;
  state: Persisted | null = null;

  async load(): Promise<Persisted | null> {
    return this.state ? structuredClone(this.state) : null;
  }

  async save(state: Persisted): Promise<void> {
    this.state = structuredClone(state);
  }
}

describe('web demo seed', () => {
  it('seeds 24 Pokémon, 2 saved parties and 3 scan records for a fresh demo profile', async () => {
    const store = new SeedStore();
    const repo = await createMemoryRepository(bundle, { seedDemo: true, now: NOW, store, coalesceMs: 0 });
    const snapshot = await repo.load();

    expect(snapshot.box).toHaveLength(24);
    expect(snapshot.parties.map((party) => party.name)).toEqual(['Mewtwo raid hour', 'Garchomp Mega duo']);
    expect(snapshot.parties.filter((party) => party.frozenAt !== null)).toHaveLength(1);
    expect(snapshot.parties.filter((party) => party.frozenAt === null)).toHaveLength(1);
    expect(snapshot.scans).toHaveLength(3);
    expect(snapshot.scans.filter((scan) => scan.status === 'ok')).toHaveLength(2);
    expect(snapshot.scans.filter((scan) => scan.status === 'rejected')).toHaveLength(1);
    // The repository keeps the normal first-run default; `/demo` is what skips the tour.
    expect(snapshot.settings.onboardingDone).toBe(false);
    await repo.close();
  });

  it('backfills parties and scans for a demo profile seeded before the update', async () => {
    const store = new SeedStore();
    store.state = {
      box: demoBox(NOW),
      parties: [],
      scans: [],
      settings: defaultSettings(),
      entitlement: { plan: 'none', expiresAt: null, source: 'none' },
      chat: seedChat(NOW, true),
      seeded: true,
    };
    const before = store.state.box.map((pokemon) => pokemon.id);

    const repo = await createMemoryRepository(bundle, { seedDemo: true, now: NOW, store, coalesceMs: 0 });
    const snapshot = await repo.load();

    expect(snapshot.box.map((pokemon) => pokemon.id)).toEqual(before);
    expect(snapshot.parties).toHaveLength(2);
    expect(snapshot.scans).toHaveLength(3);
    await repo.close();
    expect(store.state.parties).toHaveLength(2);
    expect(store.state.scans).toHaveLength(3);
  });
});
