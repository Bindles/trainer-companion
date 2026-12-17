import { afterEach, describe, expect, it, vi } from 'vitest';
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
    expect(reset.flare).toBeNull();
    expect(reset.alertRules).toEqual([]);
    expect(reset.groups).toEqual([]);
    expect(reset.catchPosts).toEqual([]);
    expect(reset.favouriteMarks).toEqual({});
    expect(reset.notifications.dailyReset).toBe(false);
    expect(reset.profile.displayName).toBe(defaultSettings().profile.displayName);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('removes browser fallback snapshots after the primary wipe succeeds', async () => {
    const values = new Map<string, string>([
      ['trainer-companion:idb-fallback:tab-a', '{"box":[1]}'],
      ['trainer-companion:idb-fallback:tab-b', '{"box":[2]}'],
      ['trainer-companion:idb-fallback', 'legacy metadata'],
      ['trainer-companion:idb-dirty', '1'],
      ['trainer-companion:v1', 'legacy snapshot'],
      ['trainer-companion:auth', 'keep this'],
    ]);
    vi.stubGlobal('localStorage', {
      get length() {
        return values.size;
      },
      key: (index: number) => [...values.keys()][index] ?? null,
      removeItem: (key: string) => {
        values.delete(key);
      },
    });

    await wipeLocalUserData({
      deleteAllUserData: async () => undefined,
      clearRelayEndpoint: async () => undefined,
      clearRelayQuota: async () => undefined,
      clearFailures: async () => undefined,
      clearMetrics: async () => undefined,
      clearModeration: async () => undefined,
      language: 'en',
    });

    expect([...values.keys()]).toEqual(['trainer-companion:auth']);
  });

  it('keeps browser recovery copies when the primary wipe fails', async () => {
    const values = new Map<string, string>([
      ['trainer-companion:idb-fallback:tab-a', '{"box":[1]}'],
      ['trainer-companion:idb-dirty', '1'],
    ]);
    vi.stubGlobal('localStorage', {
      get length() {
        return values.size;
      },
      key: (index: number) => [...values.keys()][index] ?? null,
      removeItem: (key: string) => {
        values.delete(key);
      },
    });

    await expect(
      wipeLocalUserData({
        deleteAllUserData: async () => {
          throw new Error('primary wipe failed');
        },
        clearRelayEndpoint: async () => undefined,
        clearRelayQuota: async () => undefined,
        clearFailures: async () => undefined,
        clearMetrics: async () => undefined,
        clearModeration: async () => undefined,
        language: 'en',
      }),
    ).rejects.toThrow('primary wipe failed');

    // The user must still be able to export this copy after a failed wipe.
    expect([...values.keys()]).toEqual([
      'trainer-companion:idb-fallback:tab-a',
      'trainer-companion:idb-dirty',
    ]);
  });
});
