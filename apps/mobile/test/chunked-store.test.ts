import { describe, expect, it } from 'vitest';
import { createChunkedStorage, type SecureStoreLike } from '../src/auth/chunked-store';

function fakeStore() {
  const values = new Map<string, string>();
  let failChunkWrite: number | null = null;
  let chunkWrites = 0;
  const store: SecureStoreLike = {
    async getItemAsync(key) {
      return values.get(key) ?? null;
    },
    async setItemAsync(key, value) {
      if (/__chunk_\d+$/.test(key)) {
        const index = chunkWrites;
        chunkWrites += 1;
        if (failChunkWrite === index) {
          failChunkWrite = null;
          throw new Error('keychain rejected the chunk');
        }
      }
      values.set(key, value);
    },
    async deleteItemAsync(key) {
      values.delete(key);
    },
  };
  return {
    store,
    values,
    failOnChunk(index: number) {
      failChunkWrite = index;
    },
  };
}

describe('chunked secure storage', () => {
  it('round-trips a session and removes every chunk', async () => {
    const fake = fakeStore();
    const storage = createChunkedStorage(fake.store, 8);
    const value = JSON.stringify({ token: 'a'.repeat(4200), name: 'トレーナー' });

    await storage.setItem('sb-session', value);
    expect(await storage.getItem('sb-session')).toBe(value);
    expect([...fake.values.keys()].some((key) => /__chunk_\d+$/.test(key))).toBe(true);

    await storage.removeItem('sb-session');
    expect(await storage.getItem('sb-session')).toBeNull();
    expect(fake.values.size).toBe(0);
  });

  it('sweeps a partially written chunk set after a keychain failure', async () => {
    const fake = fakeStore();
    const storage = createChunkedStorage(fake.store, 8);
    const value = 'x'.repeat(4200);

    fake.failOnChunk(1);
    await storage.setItem('sb-session', value);

    expect(await storage.getItem('sb-session')).toBeNull();
    expect(fake.values.size).toBe(0);
  });

  it('reads a legacy unchunked value when no count marker exists', async () => {
    const fake = fakeStore();
    const storage = createChunkedStorage(fake.store, 8);
    fake.values.set('sb-session', 'legacy-session');

    expect(await storage.getItem('sb-session')).toBe('legacy-session');
  });

  it('sweeps orphaned chunks left by a process that died mid-write', async () => {
    const fake = fakeStore();
    const storage = createChunkedStorage(fake.store, 8);
    fake.values.set('sb-session__chunk_0', 'bearer-token-fragment');
    fake.values.set('sb-session__chunk_1', 'more-fragment');

    expect(await storage.getItem('sb-session')).toBeNull();
    expect(fake.values.size).toBe(0);
  });
});
