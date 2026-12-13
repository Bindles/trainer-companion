import { kv, type KvStore } from './platform/kv';

/**
 * Opt-in, count-only usage data that never leaves the device.
 *
 * There is no analytics endpoint in this build. The module exists so the
 * Settings switch and the transparency panel describe exactly what is stored:
 * a random install id, two timestamps and four integer counters. No box
 * contents, species, names, screenshots, room codes or identities are stored.
 */
export const METRICS_STORAGE_KEY = 'usage-metrics-v1';

export type MetricEvent = 'app_open' | 'scan_saved' | 'party_saved' | 'export_json';

export const METRIC_EVENTS: readonly MetricEvent[] = [
  'app_open',
  'scan_saved',
  'party_saved',
  'export_json',
];

export interface MetricsState {
  version: 1;
  installId: string;
  firstSeenAt: number;
  lastSeenAt: number;
  enabled: boolean;
  counters: Record<MetricEvent, number>;
}

const MAX_COUNT = 1_000_000;
let cached: MetricsState | null | undefined;
let storageOverride: KvStore | null = null;
let queue: Promise<void> = Promise.resolve();

function emptyCounters(): Record<MetricEvent, number> {
  return { app_open: 0, scan_saved: 0, party_saved: 0, export_json: 0 };
}

/** Tests inject a memory store; the app uses the platform kv adapter. */
export function configureMetricsStorage(store: KvStore | null): void {
  storageOverride = store;
  cached = undefined;
  queue = Promise.resolve();
}

function storage(): KvStore {
  return storageOverride ?? kv;
}

function installId(): string {
  return `install-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function sanitize(value: unknown): MetricsState | null {
  if (!value || typeof value !== 'object') return null;
  const record = value as Record<string, unknown>;
  const id = typeof record.installId === 'string' ? record.installId.trim().slice(0, 80) : '';
  if (id.length < 8) return null;
  const counters = emptyCounters();
  const rawCounters =
    record.counters && typeof record.counters === 'object'
      ? (record.counters as Record<string, unknown>)
      : {};
  for (const event of METRIC_EVENTS) {
    const count = Math.round(Number(rawCounters[event]));
    counters[event] = Number.isFinite(count) && count > 0 ? Math.min(MAX_COUNT, count) : 0;
  }
  const firstSeenAt = Number(record.firstSeenAt);
  const lastSeenAt = Number(record.lastSeenAt);
  return {
    version: 1,
    installId: id,
    firstSeenAt: Number.isFinite(firstSeenAt) && firstSeenAt > 0 ? firstSeenAt : Date.now(),
    lastSeenAt: Number.isFinite(lastSeenAt) && lastSeenAt > 0 ? lastSeenAt : Date.now(),
    enabled: record.enabled === true,
    counters,
  };
}

async function write(store: KvStore, state: MetricsState): Promise<void> {
  cached = state;
  try {
    await store.write(METRICS_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // A full disk or private-mode quota must not break a save. The in-memory
    // copy still gives the panel something honest to show this session.
  }
}

export async function readMetrics(): Promise<MetricsState | null> {
  if (cached !== undefined) return cached;
  const store = storage();
  try {
    const raw = await store.read(METRICS_STORAGE_KEY);
    if (!raw) {
      cached = null;
      return null;
    }
    const state = sanitize(JSON.parse(raw));
    cached = state;
    return state;
  } catch {
    // Do not cache a failed read: a later attempt may succeed.
    return null;
  }
}

/**
 * Persists the explicit choice. Turning it off writes no new record when none
 * exists; turning it on creates the install id and zeroed counters.
 */
export async function setMetricsOptIn(enabled: boolean): Promise<void> {
  const current = await readMetrics();
  const now = Date.now();
  if (!current) {
    if (!enabled) return;
    await write(storage(), {
      version: 1,
      installId: installId(),
      firstSeenAt: now,
      lastSeenAt: now,
      enabled: true,
      counters: emptyCounters(),
    });
    return;
  }
  if (current.enabled === enabled) return;
  await write(storage(), { ...current, enabled, lastSeenAt: now });
}

async function trackNow(event: MetricEvent): Promise<void> {
  if (!METRIC_EVENTS.includes(event)) return;
  const current = await readMetrics();
  if (!current?.enabled) return;
  await write(storage(), {
    ...current,
    lastSeenAt: Date.now(),
    counters: {
      ...current.counters,
      [event]: Math.min(MAX_COUNT, current.counters[event] + 1),
    },
  });
}

/** Fire-and-forget. Serialized so two quick saves cannot lose a count. */
export function track(event: MetricEvent): Promise<void> {
  queue = queue.then(() => trackNow(event)).catch(() => undefined);
  return queue;
}

/** Resets the counters but keeps the install id and the opt-in choice. */
export async function clearMetrics(): Promise<void> {
  const current = await readMetrics();
  if (!current) return;
  const now = Date.now();
  await write(storage(), {
    ...current,
    firstSeenAt: now,
    lastSeenAt: now,
    counters: emptyCounters(),
  });
}

/**
 * Deletes the whole local record, including the install id. Used by the
 * device wipe; ordinary "clear counts" keeps the opt-in choice.
 */
export async function removeMetrics(): Promise<void> {
  cached = null;
  try {
    await storage().remove(METRICS_STORAGE_KEY);
  } catch {
    // A missing store is already the desired state.
  }
}

/** Compact, stable text for a support export or a test assertion. */
export function metricsSummary(state: MetricsState): string {
  const total = METRIC_EVENTS.reduce((sum, event) => sum + state.counters[event], 0);
  return `${METRIC_EVENTS.map((event) => `${event}=${state.counters[event]}`).join(' ')} total=${total}`;
}
