import { chunkSessionValue } from './session-storage';

export interface SecureStoreLike {
  getItemAsync(key: string): Promise<string | null>;
  setItemAsync(key: string, value: string): Promise<void>;
  deleteItemAsync(key: string): Promise<void>;
}

const CHUNK_SUFFIX = '__chunk_';
const COUNT_SUFFIX = '__chunk_count';
const DEFAULT_MAX_CHUNKS = 24;

/**
 * A small chunked adapter over Expo SecureStore. SecureStore rejects values
 * above a platform-dependent size, but a Supabase session can exceed it.
 *
 * Cleanup always sweeps the bounded chunk range, not only the previous count:
 * a process killed mid-write leaves chunks whose count was never committed,
 * and those chunks must not survive as bearer credentials.
 */
export function createChunkedStorage(
  store: SecureStoreLike,
  maxChunks = DEFAULT_MAX_CHUNKS,
) {
  const chunkKey = (key: string, index: number) => `${key}${CHUNK_SUFFIX}${index}`;

  async function readChunkCount(key: string): Promise<number | null> {
    try {
      const raw = await store.getItemAsync(`${key}${COUNT_SUFFIX}`);
      if (raw === null) return null;
      const count = Number(raw);
      return Number.isInteger(count) && count >= 0 ? count : null;
    } catch {
      return null;
    }
  }

  async function removeStored(key: string): Promise<void> {
    const deletions = [store.deleteItemAsync(key), store.deleteItemAsync(`${key}${COUNT_SUFFIX}`)];
    for (let index = 0; index < maxChunks; index += 1) {
      deletions.push(store.deleteItemAsync(chunkKey(key, index)));
    }
    await Promise.allSettled(deletions);
  }

  return {
    async getItem(key: string): Promise<string | null> {
      try {
        const count = await readChunkCount(key);
        if (count === null) {
          // Compatibility with a session written before chunking was added.
          const legacy = await store.getItemAsync(key);
          if (legacy !== null) return legacy;
          // No committed session and no count: a killed write may have left
          // chunks behind. Sweep them before returning an unauthenticated state.
          await removeStored(key);
          return null;
        }
        if (count === 0) return '';
        if (count > maxChunks) {
          await removeStored(key);
          return null;
        }
        const chunks = await Promise.all(
          Array.from({ length: count }, (_, index) => store.getItemAsync(chunkKey(key, index))),
        );
        if (chunks.some((chunk) => chunk === null)) {
          await removeStored(key);
          return null;
        }
        return chunks.join('');
      } catch {
        return null;
      }
    },

    async setItem(key: string, value: string): Promise<void> {
      try {
        const chunks = chunkSessionValue(value);
        if (chunks.length > maxChunks) {
          await removeStored(key);
          return;
        }
        await removeStored(key);
        for (let index = 0; index < chunks.length; index += 1) {
          await store.setItemAsync(chunkKey(key, index), chunks[index]!);
        }
        await store.setItemAsync(`${key}${COUNT_SUFFIX}`, String(chunks.length));
      } catch {
        // Persistence is best effort; a valid in-memory session must not become
        // a failed sign-in because the keychain rejected a payload. Sweep every
        // possible chunk so a partial write cannot leave credentials behind.
        await removeStored(key);
      }
    },

    async removeItem(key: string): Promise<void> {
      await removeStored(key);
    },
  };
}
