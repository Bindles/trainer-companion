import type { KvStore } from './kv';

const PREFIX = 'tc.kv.';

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
      return storage()?.getItem(`${PREFIX}${key}`) ?? null;
    } catch {
      return null;
    }
  },
  async write(key, value) {
    try {
      storage()?.setItem(`${PREFIX}${key}`, value);
    } catch {
      // Private-mode quota failures are non-fatal; the in-memory copy still works.
    }
  },
  async remove(key) {
    try {
      storage()?.removeItem(`${PREFIX}${key}`);
    } catch {
      // Ignore storage failures.
    }
  },
};

export type { KvStore } from './kv';
