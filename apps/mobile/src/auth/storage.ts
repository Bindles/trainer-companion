function webStorageAvailable(): boolean {
  try {
    return typeof window !== 'undefined' && Boolean(window.localStorage);
  } catch {
    return false;
  }
}

/** Browser session storage: localStorage is the normal origin-scoped boundary. */
export const authStorage = {
  async getItem(key: string): Promise<string | null> {
    if (!webStorageAvailable()) return null;
    try {
      return window.localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  async setItem(key: string, value: string): Promise<void> {
    if (!webStorageAvailable()) return;
    try {
      window.localStorage.setItem(key, value);
    } catch {
      // Private-mode quota failures must not break in-memory auth state.
    }
  },
  async removeItem(key: string): Promise<void> {
    if (!webStorageAvailable()) return;
    try {
      window.localStorage.removeItem(key);
    } catch {
      // Ignore storage failures.
    }
  },
};
