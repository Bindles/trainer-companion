import { beforeEach, describe, expect, it, vi } from 'vitest';

const memory = vi.hoisted(() => ({
  store: new Map<string, string>(),
  failWrites: false,
}));

vi.mock('../src/platform/kv', () => ({
  kv: {
    read: async (key: string) => memory.store.get(key) ?? null,
    write: async (key: string, value: string) => {
      if (memory.failWrites) throw new Error('storage full');
      memory.store.set(key, value);
    },
    remove: async (key: string) => {
      memory.store.delete(key);
    },
  },
}));

import {
  applyRelayQuota,
  clearRelayQuota,
  readRelayQuota,
  RELAY_QUOTA_KEY,
  relayQuotaSnapshot,
  takeRelayQuota,
} from '../src/chat/relay-quota';

const HOUR = 60 * 60_000;
const DAY = 24 * HOUR;

describe('community relay quotas', () => {
  beforeEach(async () => {
    memory.store.clear();
    memory.failWrites = false;
    await clearRelayQuota();
  });

  it('allows 120 messages in an hour, then refuses until the window resets', () => {
    let state = { windows: {} };
    let last;
    for (let index = 0; index < 120; index += 1) {
      const next = applyRelayQuota(state, 'message', 1_000);
      state = next.state;
      last = next.result;
    }
    expect(last).toMatchObject({ ok: true, limit: 120, used: 120, remaining: 0 });

    const blocked = applyRelayQuota(state, 'message', 1_000 + HOUR - 1);
    expect(blocked.result).toMatchObject({ ok: false, remaining: 0 });
    const reset = applyRelayQuota(state, 'message', 1_000 + HOUR);
    expect(reset.result).toMatchObject({ ok: true, used: 1, remaining: 119 });
  });

  it('uses separate 20-room and 12-listing daily windows', () => {
    let state = { windows: {} };
    for (let index = 0; index < 20; index += 1) {
      state = applyRelayQuota(state, 'room', 0).state;
    }
    expect(applyRelayQuota(state, 'room', DAY - 1).result.ok).toBe(false);
    expect(applyRelayQuota(state, 'room', DAY).result.ok).toBe(true);

    let listingState = { windows: {} };
    for (let index = 0; index < 12; index += 1) {
      listingState = applyRelayQuota(listingState, 'listing', 0).state;
    }
    expect(applyRelayQuota(listingState, 'listing', 0).result.ok).toBe(false);
  });

  it('persists counters and reads the remaining amounts', async () => {
    expect(await takeRelayQuota('message', 1_000)).toMatchObject({ ok: true, used: 1 });
    expect(await takeRelayQuota('room', 1_000)).toMatchObject({ ok: true, used: 1 });
    expect(memory.store.get(RELAY_QUOTA_KEY)).toBeTruthy();

    const snapshot = await readRelayQuota(1_000);
    expect(snapshot.message.remaining).toBe(119);
    expect(snapshot.room.remaining).toBe(19);
    expect(snapshot.listing.remaining).toBe(12);
    expect(relayQuotaSnapshot({ windows: {} }, 0).message.remaining).toBe(120);
  });

  it('fails open when private-mode storage refuses a write', async () => {
    memory.failWrites = true;
    expect(await takeRelayQuota('message', 1_000)).toMatchObject({ ok: true });
  });
});
