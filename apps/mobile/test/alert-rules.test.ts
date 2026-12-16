import { describe, expect, it } from 'vitest';
import type { RaidBoss } from '@pt/engine';
import {
  createBossAlert,
  createWeatherAlert,
  evaluateAlertRules,
  sanitizeAlertRules,
  type AlertRule,
} from '../src/alerts';
import { defaultSettings, mergeSettings } from '../src/settings';

const NOW = Date.UTC(2026, 11, 15, 12, 0);

function boss(overrides: Partial<RaidBoss> = {}): RaidBoss {
  return {
    id: 'boss:garchomp',
    formId: 'garchomp',
    tier: 5,
    kind: 'normal',
    bossCp: 50000,
    bossHp: 15000,
    bossAtk: 230,
    bossDef: 189,
    movesets: [{ fast: 'DRAGON_TAIL', charged: 'OUTRAGE' }],
    startsAt: NOW - 60_000,
    endsAt: NOW + 600_000,
    ...overrides,
  };
}

describe('alert rules model', () => {
  it('creates boss and weather rules with distinct ids', () => {
    const first = createBossAlert('garchomp', NOW);
    const second = createWeatherAlert('water', NOW + 1);
    expect(first).toMatchObject({ kind: 'boss', formId: 'garchomp', createdAt: NOW });
    expect(second).toMatchObject({ kind: 'weather', type: 'water', createdAt: NOW + 1 });
    expect(first.id).not.toBe(second.id);
  });

  it('sanitizes imports, drops bad rows, and removes duplicate targets and ids', () => {
    const rules = sanitizeAlertRules([
      { id: 'a', kind: 'boss', formId: 'garchomp', createdAt: 10 },
      { id: 'b', kind: 'boss', formId: 'garchomp', createdAt: 11 },
      { id: 'c', kind: 'weather', type: 'water', createdAt: 12 },
      { id: 'd', kind: 'weather', type: 'water', createdAt: 13 },
      { id: 'e', kind: 'weather', type: 'not-a-type', createdAt: 14 },
      { id: 'f', kind: 'weather', type: 'fire', createdAt: Number.NaN },
      { id: '', kind: 'boss', formId: 'snorlax', createdAt: 15 },
      { id: 'g', kind: 'boss', formId: '   ', createdAt: 16 },
      { id: 'h', kind: 'other', formId: 'snorlax', createdAt: 17 },
      null,
      'nope',
      { id: 'a', kind: 'weather', type: 'fire', createdAt: 18 },
    ]);

    expect(rules).toEqual([
      { id: 'a', kind: 'boss', formId: 'garchomp', createdAt: 10 },
      { id: 'c', kind: 'weather', type: 'water', createdAt: 12 },
    ]);
    expect(sanitizeAlertRules('nope')).toEqual([]);
    expect(sanitizeAlertRules({})).toEqual([]);
  });

  it('keeps unlimited valid rules instead of applying a product cap', () => {
    const raw = Array.from({ length: 250 }, (_, index) => ({
      id: `rule-${index}`,
      kind: 'boss',
      formId: `form-${index}`,
      createdAt: index,
    }));
    expect(sanitizeAlertRules(raw)).toHaveLength(250);
  });

  it('matches a boss rule only while that boss is live', () => {
    const rule = createBossAlert('garchomp', NOW);
    const live = evaluateAlertRules([rule], {
      bosses: [boss()],
      now: NOW,
      weather: 'none',
      stale: false,
      sampleRotation: false,
    })[0]!;
    expect(live.matched).toBe(true);
    expect(live.live).toBe(true);
    expect(live.paused).toBe(false);
    expect(live.sample).toBe(false);
    expect(live.bosses.map((entry) => entry.id)).toEqual(['boss:garchomp']);

    const upcoming = evaluateAlertRules([rule], {
      bosses: [boss({ startsAt: NOW + 60_000, endsAt: NOW + 600_000 })],
      now: NOW,
      weather: 'none',
      stale: false,
      sampleRotation: false,
    })[0]!;
    expect(upcoming.matched).toBe(false);
    expect(upcoming.bosses).toEqual([]);
  });

  it('flags stale and sample boss matches instead of calling them live', () => {
    const rule = createBossAlert('garchomp', NOW);
    const stale = evaluateAlertRules([rule], {
      bosses: [boss()],
      now: NOW,
      weather: 'none',
      stale: true,
      sampleRotation: false,
    })[0]!;
    expect(stale.matched).toBe(true);
    expect(stale.live).toBe(false);
    expect(stale.paused).toBe(true);
    expect(stale.sample).toBe(false);

    const sample = evaluateAlertRules([rule], {
      bosses: [boss()],
      now: NOW,
      weather: 'none',
      stale: false,
      sampleRotation: true,
    })[0]!;
    expect(sample.live).toBe(false);
    expect(sample.sample).toBe(true);
    expect(sample.paused).toBe(false);

    const both = evaluateAlertRules([rule], {
      bosses: [boss()],
      now: NOW,
      weather: 'none',
      stale: true,
      sampleRotation: true,
    })[0]!;
    expect(both.live).toBe(false);
    expect(both.sample).toBe(true);
    expect(both.paused).toBe(true);
  });

  it('matches a weather rule against the manual weather boost table', () => {
    const rules = [createWeatherAlert('water', NOW), createWeatherAlert('fire', NOW)];
    const results = evaluateAlertRules(rules, {
      bosses: [],
      now: NOW,
      weather: 'rainy',
      stale: true,
      sampleRotation: true,
    });
    expect(results[0]).toMatchObject({ matched: true, weather: 'rainy', live: false, paused: false, sample: false });
    expect(results[1]).toMatchObject({ matched: false, weather: 'rainy' });
    expect(results[0]!.bosses).toEqual([]);

    const none = evaluateAlertRules(rules, {
      bosses: [],
      now: NOW,
      weather: 'none',
      stale: false,
      sampleRotation: false,
    });
    expect(none.every((result) => !result.matched)).toBe(true);
  });
});

describe('alert rules in settings', () => {
  it('defaults to no rules and sanitizes imported rules', () => {
    expect(defaultSettings().alertRules).toEqual([]);
    const merged = mergeSettings({
      alertRules: [
        { id: 'a', kind: 'boss', formId: 'garchomp', createdAt: 10 },
        { id: 'bad', kind: 'weather', type: 'water', createdAt: 'nope' },
      ] as unknown as AlertRule[],
    });
    expect(merged.alertRules).toEqual([{ id: 'a', kind: 'boss', formId: 'garchomp', createdAt: 10 }]);
    expect(mergeSettings(undefined).alertRules).toEqual([]);
  });
});
