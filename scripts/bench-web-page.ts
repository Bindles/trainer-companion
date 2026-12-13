/**
 * Browser-side harness for `scripts/bench-web-repository.ts`.
 *
 * This file is bundled by the benchmark runner and loaded in Chromium. Do not
 * run it directly; it has no Node entry point. It
 * imports the real web repository and IndexedDB store, then measures the work a
 * save actually does on the main thread:
 *
 *   putSync   structured clone + IDBObjectStore.put, synchronous
 *   action    the repository call the UI awaits (includes that clone)
 *
 * The raw-IDB path exists to separate the cost of the snapshot's shape from the
 * cost of the repository around it. The localStorage path measures the fallback
 * with the same state, including whether it can store the state at all.
 */
import type { Catalogue } from '@pt/engine';
import type { ChatMessage, ChatRoom } from '../apps/mobile/src/chat/types';
import type { Repository, ScanRecord } from '../apps/mobile/src/db/types';
import { createIndexedDbStore } from '../apps/mobile/src/db/idb';
import { createMemoryRepository } from '../apps/mobile/src/db/memory';
import {
  createLocalStorageStore,
  WEB_STORE_KEY,
  type Persisted,
  type PersistedPart,
  type WebStore,
  type WebStoreChange,
} from '../apps/mobile/src/db/storage';
import type {
  ActionResult,
  BurstResult,
  LocalActionResult,
  LocalRawResult,
  MemoryResult,
  Meta,
  RawResult,
  Summary,
} from './bench-web-types.js';

const DB_NAME = 'trainer-companion';
const RAW_DB_NAME = 'trainer-companion-bench-raw';
const RAW_STORE = 'state';
const CURRENT_KEY = 'current';
const PART_PREFIX = 'part:';

/** Every top-level record the repository writes is a state record. */
function isStateKey(key: IDBValidKey | undefined): boolean {
  return key === CURRENT_KEY || (typeof key === 'string' && key.startsWith(PART_PREFIX));
}
const DIRTY_KEY = 'trainer-companion:idb-dirty';

// The repository only reads catalogue metadata for catalogCounts(), which this
// benchmark never calls. Keeping the catalogue empty avoids loading 650 KB of
// unrelated data into the page.
const EMPTY_CATALOGUE = {
  forms: [],
  moves: [],
  bosses: [],
  events: [],
  cups: [],
  meta: { version: 'web-bench', schemaVersion: 1 },
} as unknown as Catalogue;

export interface BenchApi {
  setState(state: Persisted): Meta;
  meta(): Meta;
  /** The repository's own sizeBytes(), after loading the passed state. */
  repoSize(): Promise<number>;
  rawIdb(iterations: number): Promise<RawResult>;
  idbAction(action: string, iterations: number, spacingMs: number): Promise<ActionResult>;
  idbBurst(count: number, spacingMs: number, coalesceMs: number, sequential: boolean): Promise<BurstResult>;
  localStorageRaw(): Promise<LocalRawResult>;
  localAction(action: string, iterations: number, spacingMs: number): Promise<LocalActionResult>;
  repoMemory(iterations: number): Promise<MemoryResult>;
}

declare global {
  interface Window {
    __bench: BenchApi;
  }
}

let state: Persisted | null = null;
let stateBytes = 0;
let stateChars = 0;

function requireState(): Persisted {
  if (!state) throw new Error('benchmark state has not been set');
  return state;
}

function round(value: number): number {
  return Math.round(value * 10) / 10;
}

function summary(values: number[]): Summary {
  if (values.length === 0) return { n: 0, p50: 0, p95: 0, max: 0 };
  const sorted = [...values].sort((a, b) => a - b);
  const at = (fraction: number) => sorted[Math.min(sorted.length - 1, Math.ceil(fraction * sorted.length) - 1)]!;
  return {
    n: values.length,
    p50: round(at(0.5)),
    p95: round(at(0.95)),
    max: round(sorted[sorted.length - 1]!),
  };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function deleteDatabase(name: string): Promise<void> {
  await new Promise<void>((resolve) => {
    let settled = false;
    const done = () => {
      if (settled) return;
      settled = true;
      resolve();
    };
    const request = indexedDB.deleteDatabase(name);
    request.onsuccess = done;
    request.onerror = done;
    // A blocked delete means a connection is still open, which is a benchmark
    // setup bug. Do not hang the whole run on it.
    request.onblocked = () => setTimeout(done, 1_000);
  });
}

async function clearAll(): Promise<void> {
  try {
    localStorage.clear();
  } catch {
    // Storage can be unavailable in private mode; the store will report it.
  }
  await deleteDatabase(DB_NAME);
  await deleteDatabase(RAW_DB_NAME);
}

function makeBenchMessage(index: number, now: number): ChatMessage {
  return {
    id: `bench:message:${index}:${now}`,
    roomId: 'room:raid-lounge',
    authorId: 'bench:trainer',
    authorName: 'Bench Trainer',
    authorHandle: 'bench.trainer',
    authorAccent: 'moss',
    body: `Benchmark message ${index}. Lobby code 482 913 775, two spots open for the next raid.`,
    createdAt: now,
    editedAt: null,
    deletedAt: null,
    replyToId: null,
    reactions: [],
    card: null,
    pinned: false,
    kind: 'text',
  };
}

function makeBenchScan(index: number, now: number): ScanRecord {
  const result = {
    status: 'ok' as const,
    message: 'Benchmark appraisal.',
    profileId: 'ios-appraisal',
    profileVersion: 5,
    formId: 'mewtwo',
    nameEn: 'Mewtwo',
    nameJa: 'ミュウツー',
    cp: 4100,
    levelX2: 80,
    level: 40,
    ivs: { atk: 15, def: 15, sta: 15 },
    bestBuddy: false,
    bars: {
      atk: { iv: 15, fill: 1, confidence: 0.95, sampledPixels: 128 },
      def: { iv: 15, fill: 1, confidence: 0.95, sampledPixels: 128 },
      sta: { iv: 15, fill: 1, confidence: 0.95, sampledPixels: 128 },
    },
    confidence: { cp: 0.96, species: 0.94, iv: 0.92, overall: 0.94 },
    candidates: [{ formId: 'mewtwo', nameEn: 'Mewtwo', nameJa: 'ミュウツー', score: 0.96 }],
    savable: true,
  };
  return {
    id: `bench:scan:${index}:${now}`,
    createdAt: now,
    platform: 'ios',
    profileId: 'ios-appraisal',
    status: 'ok',
    raw: `CP 4100\nHP 193/193\nMEWTWO\n15 / 15 / 15\nAppraisal: 45/45`,
    result,
  };
}

async function perform(repo: Repository, action: string, index: number): Promise<void> {
  const now = Date.now();
  switch (action) {
    case 'chat':
      await repo.saveChatMessage(makeBenchMessage(index, now));
      return;
    case 'pokemon': {
      const snapshot = await repo.load();
      const mon = snapshot.box[index % Math.max(1, snapshot.box.length)];
      if (!mon) throw new Error('benchmark box is empty');
      await repo.savePokemon({ ...mon, updatedAt: now + index, cp: Math.max(10, mon.cp - 1) });
      return;
    }
    case 'settings': {
      const snapshot = await repo.load();
      await repo.saveSettings({ ...snapshot.settings, dustBudget: 200_000 + index });
      return;
    }
    case 'scan':
      await repo.saveScan(makeBenchScan(index, now));
      return;
    default:
      throw new Error(`unknown benchmark action: ${action}`);
  }
}

let restorePut: (() => void) | null = null;
let putSamples: number[] = [];
let putHeapPeak = 0;

function heapUsed(): number {
  const memory = (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory;
  return memory?.usedJSHeapSize ?? 0;
}

function beginPutProbe(): void {
  putSamples = [];
  putHeapPeak = 0;
  const original = IDBObjectStore.prototype.put;
  IDBObjectStore.prototype.put = function (
    this: IDBObjectStore,
    value: unknown,
    key?: IDBValidKey,
  ): IDBRequest {
    const start = performance.now();
    const request = key === undefined ? original.call(this, value) : original.call(this, value, key);
    // Only the state records carry snapshot data. The revision record is a
    // tiny counter and would otherwise double every write count.
    if (isStateKey(key)) {
      putSamples.push(performance.now() - start);
      const heap = heapUsed();
      if (heap > putHeapPeak) putHeapPeak = heap;
    }
    return request;
  } as typeof IDBObjectStore.prototype.put;
  restorePut = () => {
    IDBObjectStore.prototype.put = original;
  };
}

function endPutProbe(): number[] {
  restorePut?.();
  restorePut = null;
  return putSamples;
}

function openRawDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(RAW_DB_NAME, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(RAW_STORE)) {
        request.result.createObjectStore(RAW_STORE);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('raw IndexedDB open failed'));
    request.onblocked = () => reject(new Error('raw IndexedDB open was blocked'));
  });
}

async function rawPut(db: IDBDatabase, value: Persisted): Promise<{ sync: number; total: number }> {
  const start = performance.now();
  const transaction = db.transaction(RAW_STORE, 'readwrite');
  const done = new Promise<void>((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error ?? new Error('raw transaction failed'));
    transaction.onabort = () => reject(transaction.error ?? new Error('raw transaction aborted'));
  });
  transaction.objectStore(RAW_STORE).put(value, 'current');
  const sync = performance.now() - start;
  await done;
  return { sync, total: performance.now() - start };
}

async function rawIdb(iterations: number): Promise<RawResult> {
  const value = requireState();
  await deleteDatabase(RAW_DB_NAME);
  const db = await openRawDatabase();
  try {
    for (let index = 0; index < 3; index += 1) await rawPut(db, value);
    const sync: number[] = [];
    const total: number[] = [];
    for (let index = 0; index < iterations; index += 1) {
      const sample = await rawPut(db, value);
      sync.push(sample.sync);
      total.push(sample.total);
    }
    return { putSync: summary(sync), txTotal: summary(total), bytes: stateBytes };
  } finally {
    db.close();
    await deleteDatabase(RAW_DB_NAME);
  }
}

async function openIdbRepository(coalesceMs = 120): Promise<{ repo: Repository; store: WebStore }> {
  const value = requireState();
  await clearAll();
  const store = await createIndexedDbStore();
  if (!store) throw new Error('IndexedDB is unavailable');
  // Seed through the real store, not raw IndexedDB, then let the repository
  // load the same record it would load after a refresh.
  await store.save(value);
  const repo = await createMemoryRepository(EMPTY_CATALOGUE, { seedDemo: false, store, coalesceMs });
  await repo.load();
  return { repo, store };
}

/**
 * Count save promises that actually resolve without leaving the dirty fallback
 * marker. `put` returning is not the same as a completed, non-fallback write:
 * the store catches a failed transaction and writes localStorage instead.
 */
function probeSaves(store: WebStore): { calls: () => number; failures: () => number } {
  let calls = 0;
  let failures = 0;
  const original = store.save.bind(store);
  store.save = (next: Persisted, changes?: readonly PersistedPart[], change?: WebStoreChange) => {
    // Forward every argument: dropping the change hint would turn each measured
    // chat save into a full chat rewrite.
    const result = original(next, changes, change);
    return Promise.resolve(result).then(() => {
      calls += 1;
      try {
        if (localStorage.getItem(DIRTY_KEY) === '1') failures += 1;
      } catch {
        failures += 1;
      }
    });
  };
  return { calls: () => calls, failures: () => failures };
}

/** The size of the state the repository actually loaded, not the state Node sent. */
async function repoSize(): Promise<number> {
  const { repo } = await openIdbRepository();
  try {
    return await repo.sizeBytes();
  } finally {
    await repo.close();
    await deleteDatabase(DB_NAME);
  }
}

async function idbAction(action: string, iterations: number, spacingMs: number): Promise<ActionResult> {
  const seeded = requireState();
  const { repo, store } = await openIdbRepository();
  // Let any setup work settle with one unmeasured warm save.
  await sleep(120);
  await perform(repo, action, iterations);
  const saves = probeSaves(store);
  const actionSamples: number[] = [];
  beginPutProbe();
  try {
    for (let index = 0; index < iterations; index += 1) {
      await sleep(spacingMs);
      const start = performance.now();
      await perform(repo, action, index);
      actionSamples.push(performance.now() - start);
    }
  } finally {
    await repo.close();
  }
  const puts = endPutProbe();
  if (puts.length === 0) {
    throw new Error(`${action} produced no IndexedDB write`);
  }
  // A chat action writes its message record plus the order record; other
  // actions write one part. Allow three so the bound covers either shape.
  if (puts.length > iterations * 3) {
    throw new Error(`${action} produced ${puts.length} writes for ${iterations} actions`);
  }
  // The repository coalesces saves while one is in flight, so a batch can
  // produce fewer, or more, record writes than save calls: fewer batches than
  // actions is the design, and each chat batch writes its message records plus
  // the order. Only a missing or impossible count is a failure.
  if (saves.calls() === 0 || saves.calls() > puts.length) {
    throw new Error(
      `${action} save call count ${saves.calls()} was not between 1 and ${puts.length} writes`,
    );
  }
  if (saves.failures() !== 0) {
    throw new Error(`${saves.failures()} ${action} saves fell back to localStorage`);
  }
  // Reopen the database and prove the final record, not only that save
  // promises resolved. Coalescing may merge writes; the last action must still
  // be present after the final flush.
  const verifyStore = await createIndexedDbStore();
  if (!verifyStore) throw new Error('IndexedDB was unavailable for the final readback');
  let persisted: Persisted | null = null;
  try {
    persisted = (await verifyStore.load!()) ?? null;
  } finally {
    verifyStore.close?.();
  }
  await deleteDatabase(DB_NAME);
  if (!persisted) throw new Error(`${action} left no persisted record`);
  if (persisted.box.length !== seeded.box.length || persisted.chat.messages.length !== seeded.chat.messages.length) {
    throw new Error(`${action} final record has the wrong collection size`);
  }
  if (action === 'chat') {
    const lastId = persisted.chat.messages[persisted.chat.messages.length - 1]?.id ?? '';
    if (!lastId.startsWith(`bench:message:${iterations - 1}:`)) {
      throw new Error('final IndexedDB record is missing the last chat send');
    }
  }
  return {
    action,
    actions: summary(actionSamples),
    putSync: summary(puts),
    writes: puts.length,
    bytes: stateBytes,
  };
}

function chatSendParts(index: number): { message: ChatMessage; room: ChatRoom } {
  const now = Date.now();
  const room = requireState().chat.rooms[0];
  if (!room) throw new Error('benchmark chat has no rooms');
  return {
    message: makeBenchMessage(index, now),
    room: { ...room, updatedAt: now, lastReadAt: now },
  };
}

async function idbBurst(
  count: number,
  spacingMs: number,
  coalesceMs: number,
  sequential: boolean,
): Promise<BurstResult> {
  const { repo, store } = await openIdbRepository(coalesceMs);
  await sleep(120);
  await perform(repo, 'chat', count);
  const saves = probeSaves(store);
  beginPutProbe();
  const start = performance.now();
  const inFlight: Promise<void>[] = [];
  try {
    for (let index = 0; index < count; index += 1) {
      const { message, room } = chatSendParts(index);
      if (sequential) {
        // The old send path: wait for the message write, then the room write.
        await repo.saveChatMessage(message);
        await repo.saveChatRoom(room);
      } else {
        // The new send path: fire both saves and let the repository batch them
        // while the message goes to the relay.
        inFlight.push(
          Promise.all([repo.saveChatMessage(message), repo.saveChatRoom(room)]).then(() => undefined),
        );
      }
      await sleep(spacingMs);
    }
    await Promise.all(inFlight);
  } finally {
    await repo.close();
  }
  const elapsedMs = performance.now() - start;
  const puts = endPutProbe();
  await deleteDatabase(DB_NAME);
  if (puts.length === 0) throw new Error('burst produced no IndexedDB write');
  // Each send writes its message record, the order and the rooms. A message
  // save and its room save can land as two batches, so allow five records.
  if (puts.length > count * 5) throw new Error(`burst produced ${puts.length} writes for ${count} sends`);
  if (saves.failures() !== 0) {
    throw new Error(`${saves.failures()} burst saves fell back to localStorage`);
  }
  if (saves.calls() === 0 || saves.calls() > puts.length) {
    throw new Error(`burst save call count ${saves.calls()} was not between 1 and ${puts.length} writes`);
  }
  return {
    actions: count,
    writes: puts.length,
    elapsedMs: round(elapsedMs),
    putSyncTotalMs: round(puts.reduce((sum, value) => sum + value, 0)),
    putSync: summary(puts),
    bytes: stateBytes,
  };
}

async function repoMemory(iterations: number): Promise<MemoryResult> {
  const { repo } = await openIdbRepository();
  await sleep(120);
  await perform(repo, 'chat', iterations);
  const gc = (globalThis as unknown as { gc?: () => void }).gc;
  gc?.();
  await sleep(0);
  gc?.();
  const beforeBytes = heapUsed();
  let peakBytes = beforeBytes;
  beginPutProbe();
  try {
    for (let index = 0; index < iterations; index += 1) {
      await perform(repo, 'chat', index);
      const heap = heapUsed();
      if (heap > peakBytes) peakBytes = heap;
    }
  } finally {
    endPutProbe();
    await repo.close();
    await deleteDatabase(DB_NAME);
  }
  gc?.();
  await sleep(0);
  gc?.();
  const afterBytes = heapUsed();
  return {
    iterations,
    beforeBytes,
    peakBytes: Math.max(peakBytes, putHeapPeak),
    afterBytes,
    retainedBytes: afterBytes - beforeBytes,
  };
}

async function localStorageRaw(): Promise<LocalRawResult> {
  const value = requireState();
  try {
    localStorage.clear();
  } catch {
    // Report the failure below when setItem runs.
  }
  const stringifyStart = performance.now();
  const json = JSON.stringify(value);
  const stringifyMs = performance.now() - stringifyStart;
  let fits = true;
  let error: string | null = null;
  let setItemMs = 0;
  try {
    const start = performance.now();
    localStorage.setItem(WEB_STORE_KEY, json);
    setItemMs = performance.now() - start;
  } catch (failure) {
    fits = false;
    error = failure instanceof Error ? `${failure.name}: ${failure.message}` : String(failure);
  }
  let storedChars = 0;
  if (fits) {
    try {
      storedChars = localStorage.getItem(WEB_STORE_KEY)?.length ?? 0;
      localStorage.clear();
    } catch {
      // The measurement already succeeded; cleanup failure is not the result.
    }
  }
  return {
    fits,
    error,
    chars: json.length,
    bytes: new TextEncoder().encode(json).length,
    stringifyMs: round(stringifyMs),
    setItemMs: round(setItemMs),
    storedChars,
  };
}

async function localAction(action: string, iterations: number, spacingMs: number): Promise<LocalActionResult> {
  const value = requireState();
  try {
    localStorage.clear();
  } catch {
    // setItem below reports the real failure.
  }
  const json = JSON.stringify(value);
  try {
    localStorage.setItem(WEB_STORE_KEY, json);
  } catch (failure) {
    return {
      fits: false,
      error: failure instanceof Error ? `${failure.name}: ${failure.message}` : String(failure),
      actions: summary([]),
      saves: summary([]),
      writes: 0,
      bytes: stateBytes,
    };
  }

  const store = createLocalStorageStore();
  const saveSamples: number[] = [];
  const originalSave = store.save.bind(store);
  store.save = async (next, changes) => {
    const start = performance.now();
    await originalSave(next, changes);
    saveSamples.push(performance.now() - start);
  };
  const repo = await createMemoryRepository(EMPTY_CATALOGUE, { seedDemo: false, store });
  await repo.load();
  await sleep(120);
  await perform(repo, action, iterations);
  saveSamples.length = 0;
  const actionSamples: number[] = [];
  try {
    for (let index = 0; index < iterations; index += 1) {
      await sleep(spacingMs);
      const start = performance.now();
      await perform(repo, action, index);
      actionSamples.push(performance.now() - start);
    }
  } finally {
    await repo.close();
  }
  // A quota failure is swallowed by writePersisted and the repository still
  // resolves. Read back the final snapshot before clearing it.
  let persisted: Persisted | null = null;
  try {
    const raw = localStorage.getItem(WEB_STORE_KEY);
    persisted = raw ? (JSON.parse(raw) as Persisted) : null;
  } catch {
    persisted = null;
  }
  if (!persisted) throw new Error('localStorage did not retain the saved snapshot');
  if (persisted.box.length !== value.box.length || persisted.chat.messages.length !== value.chat.messages.length) {
    throw new Error('localStorage retained a different collection size');
  }
  if (action === 'chat') {
    const lastId = persisted.chat.messages[persisted.chat.messages.length - 1]?.id ?? '';
    if (!lastId.startsWith(`bench:message:${iterations - 1}:`)) {
      throw new Error('localStorage did not retain the final chat save');
    }
  }
  try {
    localStorage.clear();
  } catch {
    // Best-effort cleanup.
  }
  if (saveSamples.length !== iterations) {
    throw new Error(`expected ${iterations} localStorage saves for ${action}, saw ${saveSamples.length}`);
  }
  return {
    fits: true,
    error: null,
    actions: summary(actionSamples),
    saves: summary(saveSamples),
    writes: saveSamples.length,
    bytes: stateBytes,
  };
}

function setState(next: Persisted): Meta {
  state = next;
  const json = JSON.stringify(next);
  stateBytes = new TextEncoder().encode(json).length;
  stateChars = json.length;
  return meta();
}

function meta(): Meta {
  const value = requireState();
  return {
    chars: stateChars,
    bytes: stateBytes,
    pokemon: value.box.length,
    messages: value.chat.messages.length,
    scans: value.scans.length,
    parties: value.parties.length,
    friends: value.settings.social.friends.length,
    cupTeams: value.settings.pvp.teams.length,
  };
}

window.__bench = {
  setState,
  meta,
  repoSize,
  rawIdb,
  idbAction,
  idbBurst,
  localStorageRaw,
  localAction,
  repoMemory,
};
