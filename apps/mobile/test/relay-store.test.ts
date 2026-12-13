import { beforeEach, describe, expect, it, vi } from 'vitest';

const memory = vi.hoisted(() => ({ store: new Map<string, string>() }));

vi.mock('../src/platform/kv', () => ({
  kv: {
    read: async (key: string) => memory.store.get(key) ?? null,
    write: async (key: string, value: string) => {
      memory.store.set(key, value);
    },
    remove: async (key: string) => {
      memory.store.delete(key);
    },
  },
}));

import {
  clearRelayLocalOnly,
  clearStoredRelayEndpoint,
  readRelayLocalOnly,
  readStoredRelayEndpoint,
  RELAY_LOCAL_ONLY_KEY,
  RELAY_STORAGE_KEY,
  writeRelayLocalOnly,
  writeStoredRelayEndpoint,
} from '../src/chat/relay-store';

describe('relay device preference', () => {
  beforeEach(() => {
    memory.store.clear();
  });

  it('stores and reads the local-only choice separately from an endpoint', async () => {
    expect(await readRelayLocalOnly()).toBe(false);
    await writeRelayLocalOnly();
    expect(memory.store.get(RELAY_LOCAL_ONLY_KEY)).toBe('1');
    expect(await readRelayLocalOnly()).toBe(true);
  });

  it('does not turn a stored endpoint into local-only', async () => {
    await writeStoredRelayEndpoint({
      url: 'https://abcdefgh.supabase.co',
      key: 'sb_publishable_abc123',
    });
    expect(await readRelayLocalOnly()).toBe(false);
    expect(await readStoredRelayEndpoint()).toMatchObject({
      url: 'https://abcdefgh.supabase.co',
    });
  });

  it('lets a saved custom endpoint opt out of local-only mode', async () => {
    await writeRelayLocalOnly();
    await clearRelayLocalOnly();
    expect(await readRelayLocalOnly()).toBe(false);
  });

  it('clears the endpoint and the local-only choice together', async () => {
    await writeStoredRelayEndpoint({
      url: 'https://abcdefgh.supabase.co',
      key: 'sb_publishable_abc123',
    });
    await writeRelayLocalOnly();
    await clearStoredRelayEndpoint();
    expect(memory.store.has(RELAY_STORAGE_KEY)).toBe(false);
    expect(memory.store.has(RELAY_LOCAL_ONLY_KEY)).toBe(false);
  });
});
