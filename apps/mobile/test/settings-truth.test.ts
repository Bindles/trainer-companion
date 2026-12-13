import { describe, expect, it } from 'vitest';
import { defaultSettings, isQuietHour, mergeSettings, sanitizeQuietHours } from '../src/settings';

describe('truthful notification settings', () => {
  it('ships only the daily reset switch and no dead analytics opt-out', () => {
    const settings = defaultSettings();
    expect(settings.notifications).toEqual({ dailyReset: false, quietHours: [23, 7] });
    expect('analyticsOptOut' in settings).toBe(false);
  });

  it('drops legacy rotation, hatch and analytics fields from an old snapshot', () => {
    const merged = mergeSettings({
      analyticsOptOut: false,
      notifications: { rotation: true, hatch: true, dailyReset: true, quietHours: [1, 5] },
    } as never);
    expect(merged.notifications).toEqual({ dailyReset: true, quietHours: [1, 5] });
    expect('analyticsOptOut' in merged).toBe(false);
  });

  it('sanitizes quiet hours from an import', () => {
    expect(sanitizeQuietHours([99, -1])).toEqual([23, 7]);
    expect(sanitizeQuietHours([3.7, '4'])).toEqual([4, 4]);
    expect(sanitizeQuietHours('nope')).toEqual([23, 7]);
  });

  it('treats quiet hours as a half-open window that can wrap midnight', () => {
    expect(isQuietHour(23, [23, 7])).toBe(true);
    expect(isQuietHour(0, [23, 7])).toBe(true);
    expect(isQuietHour(6, [23, 7])).toBe(true);
    expect(isQuietHour(7, [23, 7])).toBe(false);
    expect(isQuietHour(22, [23, 7])).toBe(false);
    expect(isQuietHour(8, [8, 12])).toBe(true);
    expect(isQuietHour(12, [8, 12])).toBe(false);
    expect(isQuietHour(3, [0, 0])).toBe(false);
    expect(isQuietHour(1, [22, 2])).toBe(true);
    expect(isQuietHour(2, [22, 2])).toBe(false);
    expect(isQuietHour(-1, [23, 7])).toBe(true);
  });

  it('coerces a malformed daily-reset flag instead of accepting a truthy string', () => {
    const base = defaultSettings().notifications;
    expect(mergeSettings({ notifications: { ...base, dailyReset: 'false' as never } }).notifications.dailyReset).toBe(false);
    expect(mergeSettings({ notifications: { ...base, dailyReset: 1 as never } }).notifications.dailyReset).toBe(false);
    expect(mergeSettings({ notifications: { ...base, dailyReset: true } }).notifications.dailyReset).toBe(true);
  });
});

describe('usage-count opt-in', () => {
  it('is off by default and only an explicit true turns it on', () => {
    expect(defaultSettings().metricsOptIn).toBe(false);
    expect(mergeSettings({}).metricsOptIn).toBe(false);
    expect(mergeSettings({ metricsOptIn: true }).metricsOptIn).toBe(true);
    expect(mergeSettings({ metricsOptIn: 'yes' as never }).metricsOptIn).toBe(false);
  });

  it('does not infer usage-count opt-in from a legacy analytics opt-out', () => {
    const merged = mergeSettings({ analyticsOptOut: false } as never);
    expect(merged.metricsOptIn).toBe(false);
    expect('analyticsOptOut' in merged).toBe(false);
  });
});
