import { describe, expect, it } from 'vitest';
import { wipeLocalUserData } from '../src/local-wipe';
import { defaultSettings } from '../src/settings';

describe('local wipe', () => {
  it('clears every store in order and returns defaults, never the old settings', async () => {
    const calls: string[] = [];
    const reset = await wipeLocalUserData({
      deleteAllUserData: async () => {
        calls.push('tables');
      },
      clearRelayEndpoint: async () => {
        calls.push('relay');
      },
      clearRelayQuota: async () => {
        calls.push('relay quota');
      },
      clearFailures: async () => {
        calls.push('failures');
      },
      clearMetrics: async () => {
        calls.push('metrics');
      },
      clearModeration: async () => {
        calls.push('moderation');
      },
      language: 'ja',
    });

    // The new metrics and moderation records are the stores the old wipe
    // missed, so their order is part of the regression check.
    expect(calls).toEqual(['tables', 'relay', 'relay quota', 'failures', 'metrics', 'moderation']);
    expect(reset.language).toBe('ja');
    expect(reset.metricsOptIn).toBe(false);
    expect(reset.social.friends).toEqual([]);
    expect(reset.pvp.teams).toEqual([]);
    expect(reset.meetups).toEqual([]);
    expect(reset.hunts).toEqual([]);
    expect(reset.notifications.dailyReset).toBe(false);
    expect(reset.profile.displayName).toBe(defaultSettings().profile.displayName);
  });
});
