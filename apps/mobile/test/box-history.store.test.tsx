// @vitest-environment happy-dom
/**
 * Store wiring for Pro box history: recording, coalescing, persistence,
 * Pro gating and undo through the real AppProvider and memory repository.
 */
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EMPTY_FLAGS, type Catalogue, type OwnedPokemon } from '@pt/engine';
import bundleJson from '../assets/bundle.v1.json';
import { seedChat } from '../src/chat/seed';
import { createMemoryRepository } from '../src/db/memory';
import type { Persisted, WebStore } from '../src/db/storage';
import type { Repository, RepositoryOptions } from '../src/db/types';
import type { BoxHistoryEntry } from '../src/box-history';
import { defaultSettings } from '../src/settings';
import { AppProvider, useApp } from '../src/store';

const harness = vi.hoisted(() => ({
  bundle: null as unknown,
  store: null as unknown,
  makeRepo: null as unknown,
}));

vi.mock('react-native', async () => await import('react-native-web'));
vi.mock('../src/data/catalogue', () => ({ loadCatalogue: async () => harness.bundle }));
vi.mock('../src/db', () => ({
  createRepository: async (bundle: unknown, options: unknown) => {
    const make = harness.makeRepo as (b: unknown, o: unknown) => Promise<Repository>;
    return make(bundle, options);
  },
  readRecoverableState: async () => null,
}));
vi.mock('../src/metrics', () => ({
  setMetricsOptIn: vi.fn(async () => {}),
  track: vi.fn(),
  removeMetrics: vi.fn(async () => {}),
}));
vi.mock('../src/native/autoCapture', () => ({
  consumeAutoCaptureResult: vi.fn(async () => null),
  onAutoCaptureResult: vi.fn(() => () => {}),
  setAutoCaptureNotifications: vi.fn(async () => {}),
}));
vi.mock('../src/platform/notifications', () => ({
  consumeAutoScanNotification: vi.fn(async () => null),
  onNotificationResponse: vi.fn(() => () => {}),
}));
vi.mock('../src/ocr/profiles', () => ({
  loadProfiles: vi.fn(async () => []),
  refreshProfiles: vi.fn(async () => ({ updated: false, count: 0, reason: null })),
}));
vi.mock('../src/ocr/failures', () => ({ clearFailures: vi.fn(async () => {}) }));
vi.mock('../src/chat/relay-store', () => ({ clearStoredRelayEndpoint: vi.fn(async () => {}) }));
vi.mock('../src/chat/relay-quota', () => ({ clearRelayQuota: vi.fn(async () => {}) }));
vi.mock('../src/moderation', () => ({ clearModerationStore: vi.fn(async () => {}) }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function owned(overrides: Partial<OwnedPokemon> = {}): OwnedPokemon {
  return {
    id: 'mon-1',
    formId: 'garchomp',
    nickname: null,
    cp: 1500,
    levelX2: 40,
    ivAtk: 15,
    ivDef: 14,
    ivSta: 13,
    fastMove: null,
    chargedMove: null,
    caughtAt: 1,
    flags: { ...EMPTY_FLAGS },
    tags: [],
    notes: null,
    scanId: null,
    thumbnailUri: null,
    createdAt: 10,
    updatedAt: 10,
    deletedAt: null,
    ...overrides,
  };
}

class SnapshotStore implements WebStore {
  readonly kind = 'memory' as const;
  state: Persisted;

  constructor(state: Persisted) {
    this.state = structuredClone(state);
  }

  async load(): Promise<Persisted> {
    return structuredClone(this.state);
  }

  async save(state: Persisted): Promise<void> {
    this.state = structuredClone(state);
  }
}

function stateFor(box: OwnedPokemon[], pro: boolean): Persisted {
  const settings = defaultSettings();
  settings.language = 'en';
  return {
    box,
    parties: [],
    scans: [],
    settings,
    entitlement: pro
      ? { plan: 'founder', expiresAt: null, source: 'promo' }
      : { plan: 'none', expiresAt: null, source: 'none' },
    chat: seedChat(0, false),
    seeded: true,
  };
}

let latest: ReturnType<typeof useApp> | null = null;
function Probe() {
  latest = useApp();
  return null;
}

let root: Root | null = null;
let container: HTMLElement | null = null;
let store: SnapshotStore;
let repo: Repository | null = null;

async function mount(state: Persisted) {
  store = new SnapshotStore(state);
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  await act(async () => {
    root?.render(
      <AppProvider>
        <Probe />
      </AppProvider>,
    );
  });
  const deadline = Date.now() + 3_000;
  while (Date.now() < deadline) {
    if (latest && !latest.loading) return latest;
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 10));
    });
  }
  throw new Error(`store did not finish loading: ${latest?.error ?? 'timeout'}`);
}

async function settle() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 20));
  });
}

beforeEach(() => {
  latest = null;
  repo = null;
  harness.bundle = bundleJson as unknown as Catalogue;
  harness.makeRepo = async (bundle: unknown, options: unknown) => {
    repo = await createMemoryRepository(bundle as Catalogue, {
      seedDemo: false,
      now: 1_000,
      store,
      ...(options as RepositoryOptions),
    });
    return repo;
  };
});

afterEach(async () => {
  if (root) act(() => root?.unmount());
  container?.remove();
  await repo?.close().catch(() => undefined);
  root = null;
  container = null;
  latest = null;
  repo = null;
});

describe('box history in the app store', () => {
  it('does not record for free trainers and records a power-up after Pro is granted', async () => {
    const mon = owned();
    const app = await mount(stateFor([mon], false));
    expect(app.pro).toBe(false);

    await act(async () => {
      await app.savePokemon({ ...mon, ivAtk: 10 });
    });
    expect(latest!.box[0]!.ivAtk).toBe(10);
    expect(latest!.boxHistory).toEqual([]);

    await act(async () => {
      await latest!.grantPro('founder');
    });
    expect(latest!.pro).toBe(true);

    const current = latest!.box[0]!;
    await act(async () => {
      await latest!.savePokemon({ ...current, levelX2: 42, cp: 1600 });
    });
    expect(latest!.box[0]).toMatchObject({ levelX2: 42, cp: 1600 });
    expect(latest!.boxHistory).toHaveLength(1);
    expect(latest!.boxHistory[0]).toMatchObject({ kind: 'power_up' });
    expect(latest!.boxHistory[0]!.items[0]!.before.levelX2).toBe(40);
    expect(latest!.boxHistory[0]!.items[0]!.after?.levelX2).toBe(42);

    await settle();
    expect(store.state.box[0]).toMatchObject({ levelX2: 42, cp: 1600 });
    expect(store.state.settings.boxHistory[0]?.kind).toBe('power_up');
  });

  it('coalesces rapid edits, undoes a bulk transfer and then the edit', async () => {
    const first = owned({ id: 'a', createdAt: 10 });
    const second = owned({ id: 'b', formId: 'snorlax', createdAt: 20 });
    const app = await mount(stateFor([second, first], true));
    expect(app.pro).toBe(true);

    await act(async () => {
      await app.savePokemon({ ...first, notes: 'one' });
      await app.savePokemon({ ...first, notes: 'two' });
    });
    expect(latest!.boxHistory.filter((entry) => entry.kind === 'edit')).toHaveLength(1);
    expect(latest!.boxHistory[0]!.items[0]!.before.notes).toBeNull();
    expect(latest!.box.find((mon) => mon.id === 'a')?.notes).toBe('two');

    await act(async () => {
      await latest!.transferPokemons([first.id, second.id]);
    });
    expect(latest!.box).toHaveLength(0);
    expect(latest!.boxHistory[0]).toMatchObject({ kind: 'transfer' });
    expect(latest!.boxHistory[0]!.items).toHaveLength(2);

    await settle();
    expect(store.state.box.every((mon) => mon.deletedAt !== null)).toBe(true);

    let undone: unknown;
    await act(async () => {
      undone = await latest!.undoBoxHistory();
    });
    expect(undone).toBeTruthy();
    expect(latest!.box.map((mon) => mon.id)).toEqual(['b', 'a']);
    expect(latest!.box.every((mon) => mon.deletedAt === null)).toBe(true);
    expect(latest!.box.find((mon) => mon.id === 'a')?.notes).toBe('two');
    expect(latest!.boxHistory.some((entry) => entry.kind === 'transfer')).toBe(false);

    await act(async () => {
      await latest!.undoBoxHistory();
    });
    expect(latest!.box.find((mon) => mon.id === 'a')?.notes).toBeNull();
    expect(latest!.boxHistory).toHaveLength(0);

    await settle();
    expect(store.state.box.map((mon) => mon.id)).toEqual(['b', 'a']);
    expect(store.state.box.every((mon) => mon.deletedAt === null)).toBe(true);
    expect(store.state.box.find((mon) => mon.id === 'a')?.notes).toBeNull();
    expect(store.state.settings.boxHistory).toEqual([]);
  });

  it('keeps history in a local export, clears it on wipe and cloud restore, and imports old files safely', async () => {
    const app = await mount(stateFor([owned()], true));
    await act(async () => {
      await app.savePokemon({ ...app.box[0]!, notes: 'remember' });
    });

    let exported = '';
    await act(async () => {
      exported = await latest!.exportJson();
    });
    const parsed = JSON.parse(exported) as { settings: { boxHistory?: unknown[] }; format?: string };
    expect(parsed.format).toBe('trainer-companion-export');
    expect(parsed.settings.boxHistory).toHaveLength(1);
    expect(latest!.exportCsv()).toContain('ivAtk');

    await act(async () => {
      await latest!.deleteAllUserData();
    });
    expect(latest!.box).toEqual([]);
    expect(latest!.boxHistory).toEqual([]);
    expect(store.state.settings.boxHistory).toEqual([]);

    await act(async () => {
      await latest!.importJson(exported);
    });
    expect(latest!.box[0]!.notes).toBe('remember');
    expect(latest!.boxHistory).toHaveLength(1);

    delete parsed.settings.boxHistory;
    await act(async () => {
      await latest!.importJson(JSON.stringify(parsed));
    });
    expect(latest!.box).toHaveLength(1);
    expect(latest!.boxHistory).toEqual([]);

    await act(async () => {
      await latest!.savePokemon({ ...latest!.box[0]!, notes: 'local only' });
    });
    await act(async () => {
      await latest!.restoreCloudBackup({
        box: [owned({ id: 'cloud-1', notes: 'from cloud' })],
        parties: [],
        settings: { ...latest!.settings, boxHistory: latest!.boxHistory },
      });
    });
    expect(latest!.box.map((mon) => mon.id)).toEqual(['cloud-1']);
    expect(latest!.box[0]!.notes).toBe('from cloud');
    expect(latest!.boxHistory).toEqual([]);
    await settle();
    expect(store.state.box.map((mon) => mon.id)).toEqual(['cloud-1']);
    expect(store.state.settings.boxHistory).toEqual([]);
  });

  it('records a rename and a single transfer, and undo restores both', async () => {
    const mon = owned();
    const app = await mount(stateFor([mon], true));

    let renamed = 0;
    await act(async () => {
      renamed = await latest!.renamePokemonMany([app.box[0]!]);
    });
    expect(renamed).toBe(1);
    expect(latest!.boxHistory[0]).toMatchObject({ kind: 'rename' });
    const nickname = latest!.box[0]!.nickname;
    expect(nickname).toBeTruthy();

    await act(async () => {
      await latest!.transferPokemon(mon.id);
    });
    expect(latest!.box).toHaveLength(0);
    expect(latest!.boxHistory[0]).toMatchObject({ kind: 'transfer' });

    await act(async () => {
      await latest!.undoBoxHistory();
    });
    expect(latest!.box).toHaveLength(1);
    expect(latest!.box[0]!.nickname).toBe(nickname);
    expect(latest!.box[0]!.deletedAt).toBeNull();

    await act(async () => {
      await latest!.undoBoxHistory();
    });
    expect(latest!.box[0]!.nickname).toBeNull();
    expect(latest!.boxHistory).toEqual([]);
    await settle();
    expect(store.state.box[0]!.nickname).toBeNull();
  });

  it('saves a bulk edit batch as one undoable entry', async () => {
    const first = owned({ id: 'a', createdAt: 10 });
    const second = owned({ id: 'b', formId: 'snorlax', createdAt: 20 });
    const app = await mount(stateFor([first, second], true));
    const targets = app.box.map((entry) => ({ ...entry, tags: ['raid'] }));

    await act(async () => {
      await latest!.savePokemons(app.box);
    });
    expect(latest!.boxHistory).toEqual([]);

    await act(async () => {
      await latest!.savePokemons([owned({ id: 'ghost' })]);
    });
    await settle();
    expect(latest!.box.some((entry) => entry.id === 'ghost')).toBe(false);
    expect(store.state.box.some((entry) => entry.id === 'ghost')).toBe(false);
    expect(latest!.boxHistory).toEqual([]);

    await act(async () => {
      await latest!.savePokemons(targets);
    });
    expect(latest!.box.every((entry) => entry.tags.includes('raid'))).toBe(true);
    expect(latest!.boxHistory).toHaveLength(1);
    expect(latest!.boxHistory[0]).toMatchObject({ kind: 'edit' });
    expect(latest!.boxHistory[0]!.items).toHaveLength(2);

    await act(async () => {
      await latest!.undoBoxHistory();
    });
    expect(latest!.box.every((entry) => entry.tags.length === 0)).toBe(true);
    expect(latest!.boxHistory).toEqual([]);
    await settle();
    expect(store.state.box.every((entry) => entry.tags.length === 0)).toBe(true);
  });

  it('drops a stale edit undo instead of writing a hidden row back to storage', async () => {
    const before = owned();
    const after = owned({ ivAtk: 10 });
    const stale: BoxHistoryEntry = {
      id: 'stale',
      at: Date.UTC(2026, 11, 15, 12),
      kind: 'edit',
      items: [{ pokemonId: before.id, before, after }],
    };
    const state = stateFor([], true);
    state.settings.boxHistory = [stale];
    await mount(state);

    let undone: unknown = 'not-called';
    await act(async () => {
      undone = await latest!.undoBoxHistory();
    });
    expect(undone).toBeNull();
    expect(latest!.box).toEqual([]);
    expect(latest!.boxHistory).toEqual([]);
    await settle();
    expect(store.state.box).toEqual([]);
    expect(store.state.settings.boxHistory).toEqual([]);
  });
});
