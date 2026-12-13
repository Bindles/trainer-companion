import { beforeEach, describe, expect, it } from 'vitest';
import type { KvStore } from '../src/platform/kv';
import {
  clearMetrics,
  configureMetricsStorage,
  METRICS_STORAGE_KEY,
  metricsSummary,
  readMetrics,
  removeMetrics,
  setMetricsOptIn,
  track,
  type MetricEvent,
} from '../src/metrics';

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
  configureMetricsStorage(store);
});

describe('opt-in usage metrics', () => {
  it('ignores events until the trainer opts in', async () => {
    await setMetricsOptIn(false);
    await track('app_open');
    await track('scan_saved');
    expect(await readMetrics()).toBeNull();
    expect(store.data.size).toBe(0);
  });

  it('creates an install id and zeroed counters on opt-in', async () => {
    await setMetricsOptIn(true);
    const state = await readMetrics();
    expect(state?.enabled).toBe(true);
    expect(state?.installId).toMatch(/^install-[a-z0-9]+-[a-z0-9]+$/);
    expect(state?.counters).toEqual({
      app_open: 0,
      scan_saved: 0,
      party_saved: 0,
      export_json: 0,
    });
  });

  it('counts the four known events when enabled', async () => {
    await setMetricsOptIn(true);
    await track('app_open');
    await track('app_open');
    await track('scan_saved');
    await track('party_saved');
    await track('export_json');
    const state = await readMetrics();
    expect(state?.counters).toEqual({
      app_open: 2,
      scan_saved: 1,
      party_saved: 1,
      export_json: 1,
    });
    expect(metricsSummary(state!)).toContain('total=5');
  });

  it('stops counting when turned off and keeps the existing counts', async () => {
    await setMetricsOptIn(true);
    await track('scan_saved');
    await setMetricsOptIn(false);
    await track('scan_saved');
    const state = await readMetrics();
    expect(state?.enabled).toBe(false);
    expect(state?.counters.scan_saved).toBe(1);
  });

  it('clears counts but keeps the install id and opt-in choice', async () => {
    await setMetricsOptIn(true);
    await track('party_saved');
    const before = await readMetrics();
    await clearMetrics();
    const after = await readMetrics();
    expect(after?.installId).toBe(before?.installId);
    expect(after?.enabled).toBe(true);
    expect(after?.counters.party_saved).toBe(0);
  });

  it('removes the whole record for a device wipe', async () => {
    await setMetricsOptIn(true);
    await track('scan_saved');
    expect(store.data.has(METRICS_STORAGE_KEY)).toBe(true);
    await removeMetrics();
    expect(store.data.has(METRICS_STORAGE_KEY)).toBe(false);
    expect(await readMetrics()).toBeNull();
  });

  it('sanitizes stored counts and caps them', async () => {
    await setMetricsOptIn(true);
    const first = await readMetrics();
    store.data.set(
      METRICS_STORAGE_KEY,
      JSON.stringify({
        ...first,
        counters: { app_open: -2, scan_saved: 999_999, bogus: 40 },
      }),
    );
    configureMetricsStorage(store);
    const loaded = await readMetrics();
    expect(loaded?.counters.app_open).toBe(0);
    expect(loaded?.counters.scan_saved).toBe(999_999);
    expect(Object.keys(loaded?.counters ?? {})).toEqual([
      'app_open',
      'scan_saved',
      'party_saved',
      'export_json',
    ]);
    await track('scan_saved');
    await track('scan_saved');
    expect((await readMetrics())?.counters.scan_saved).toBe(1_000_000);
  });

  it('ignores unknown events and unreadable rows', async () => {
    await setMetricsOptIn(true);
    await track('page_view' as MetricEvent);
    expect(metricsSummary((await readMetrics())!)).toContain('total=0');

    store.data.set(METRICS_STORAGE_KEY, 'not json');
    configureMetricsStorage(store);
    expect(await readMetrics()).toBeNull();

    store.data.set(METRICS_STORAGE_KEY, JSON.stringify({ installId: 'x' }));
    configureMetricsStorage(store);
    expect(await readMetrics()).toBeNull();
  });
});
