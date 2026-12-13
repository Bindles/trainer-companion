/**
 * Minimal async key-value contract for small local artefacts.
 *
 * The real adapters are platform files: `kv.native.ts` uses expo-file-system,
 * and `kv.web.ts` uses localStorage. This base file is the safe fallback for
 * tests and any environment without a platform-specific store, so a module
 * that imports the contract never pulls React Native or Expo into a test.
 */
export interface KvStore {
  read(key: string): Promise<string | null>;
  write(key: string, value: string): Promise<void>;
  remove(key: string): Promise<void>;
}

const memory = new Map<string, string>();

function storage(): Storage | null {
  try {
    return typeof window !== 'undefined' && window.localStorage ? window.localStorage : null;
  } catch {
    return null;
  }
}

export const kv: KvStore = {
  async read(key) {
    try {
      return storage()?.getItem(key) ?? memory.get(key) ?? null;
    } catch {
      return memory.get(key) ?? null;
    }
  },
  async write(key, value) {
    try {
      const store = storage();
      if (store) store.setItem(key, value);
      else memory.set(key, value);
    } catch {
      memory.set(key, value);
    }
  },
  async remove(key) {
    try {
      storage()?.removeItem(key);
    } catch {
      // Ignore storage failures.
    }
    memory.delete(key);
  },
};
