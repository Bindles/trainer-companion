import { describe, expect, it } from 'vitest';
import { buildToday, STALE_AFTER_SECONDS } from '../src/today.js';
import { demoBox } from '../../data/src/fixtures.js';
import { bundle } from './helpers.js';

const liveNow = Date.UTC(2026, 11, 1, 12);

// Keep freshness tests independent of the ingest timestamp. A fresh ingest
// moves oldestSourceAt to today while the curated sample boss windows stay
// fixed, so use a sample clock inside a boss window with all sources healthy.
const freshCatalogue = {
  ...bundle,
  meta: {
    ...bundle.meta,
    oldestSourceAt: liveNow - 29 * 60 * 1000,
    sources: bundle.meta.sources.map((source) => ({ ...source, status: 'ok' as const })),
  },
};

describe('Today', () => {
  it('returns live events, bosses and three computed suggestions', () => {
    const model = buildToday({ now: liveNow, catalogue: freshCatalogue, box: demoBox(liveNow) });
    expect(model.stale).toBe(false);
    expect(model.events.length).toBeGreaterThan(0);
    expect(model.bosses.length).toBeGreaterThan(0);
    expect(model.bosses.some((b) => b.live)).toBe(true);
    expect(model.suggestions).toHaveLength(3);
    expect(model.suggestions.map((s) => s.kind)).toEqual(expect.arrayContaining(['chase', 'raid', 'power_up']));
  });

  it('measures freshness in seconds, not milliseconds', () => {
    // Regression: the model once compared `now - oldestSourceAt` in ms to a
    // threshold in seconds, so a 29-minute-old bundle looked six hours stale.
    const model = buildToday({ now: liveNow, catalogue: freshCatalogue, box: demoBox(liveNow) });
    expect(model.stale).toBe(false);
    expect(model.freshnessSeconds).toBe(29 * 60);
    expect(model.bosses.some((b) => b.live)).toBe(true);
  });

  it('suppresses every live claim once the bundle is older than six hours', () => {
    const staleNow = freshCatalogue.meta.oldestSourceAt + (STALE_AFTER_SECONDS + 1) * 1000;
    const model = buildToday({ now: staleNow, catalogue: freshCatalogue, box: demoBox(staleNow) });
    expect(model.stale).toBe(true);
    expect(model.staleReason).toMatch(/six hours|unavailable/i);
    expect(model.bosses.every((b) => !b.live)).toBe(true);
    expect(model.suggestions[0]!.textEn).toMatch(/refresh/i);
  });

  it('drops a stale source without emptying the whole model', () => {
    const catalogue = {
      ...freshCatalogue,
      meta: {
        ...freshCatalogue.meta,
        sources: freshCatalogue.meta.sources.map((s) => (s.id === 'pokeminers' ? { ...s, status: 'failed' as const } : s)),
      },
    };
    const model = buildToday({ now: liveNow, catalogue, box: demoBox(liveNow) });
    expect(model.stale).toBe(true);
    expect(model.events.length).toBeGreaterThan(0);
  });
});
