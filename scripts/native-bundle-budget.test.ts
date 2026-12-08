import { describe, expect, it } from 'vitest';
import { PERFORMANCE_BUDGETS } from './performance-budgets';
import { nativeBundleChecks } from './native-bundle-budget';

const budget = PERFORMANCE_BUDGETS.native;
const MB = 1_000_000;
const CURRENT = { hbcBytes: 4_042_927, jsBytes: 2_930_354 };

describe('nativeBundleChecks', () => {
  it('keeps the intended current ceilings', () => {
    expect(budget).toEqual({ hbcMegabytes: 4.06, jsMegabytes: 2.94 });
  });

  it('passes artifacts under both ceilings', () => {
    const checks = nativeBundleChecks(3_700_000, 2_700_000, budget);
    expect(checks.map((check) => check.ok)).toEqual([true, true]);
  });

  it('fails an HBC overrun without hiding the JS result', () => {
    const checks = nativeBundleChecks(budget.hbcMegabytes * MB + 1, 2_700_000, budget);
    expect(checks[0]?.ok).toBe(false);
    expect(checks[1]?.ok).toBe(true);
    expect(checks[0]?.detail).toContain('MB budget');
  });

  it('fails a JS overrun and reports its actual size', () => {
    const checks = nativeBundleChecks(3_700_000, budget.jsMegabytes * MB + 1, budget);
    expect(checks[0]?.ok).toBe(true);
    expect(checks[1]?.ok).toBe(false);
    expect(checks[1]?.detail).toContain('MB budget');
  });

  it('fails a 13% increase in either artifact', () => {
    const checks = nativeBundleChecks(
      CURRENT.hbcBytes * 1.13,
      CURRENT.jsBytes * 1.13,
      budget,
    );
    expect(checks.map((check) => check.ok)).toEqual([false, false]);
  });

  it('labels the platform so both exports are visible', () => {
    const checks = nativeBundleChecks(3_700_000, 2_700_000, budget, 'iOS');
    expect(checks.map((check) => check.name)).toEqual(['iOS HBC bundle', 'iOS JS bundle']);
  });

  it('allows an artifact exactly at the ceiling', () => {
    const checks = nativeBundleChecks(
      budget.hbcMegabytes * MB,
      budget.jsMegabytes * MB,
      budget,
    );
    expect(checks.every((check) => check.ok)).toBe(true);
  });
});
