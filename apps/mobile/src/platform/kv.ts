import { File, Paths } from 'expo-file-system';

/** Minimal async key-value contract; the web adapter uses localStorage. */
export interface KvStore {
  read(key: string): Promise<string | null>;
  write(key: string, value: string): Promise<void>;
  remove(key: string): Promise<void>;
}

const PREFIX = 'trainer-companion-';

function fileFor(key: string): File {
  const safe = key.replace(/[^a-z0-9._-]/gi, '_');
  return new File(Paths.document, `${PREFIX}${safe}.json`);
}

/**
 * Native storage for small OCR artefacts: cached screen profiles and a bounded
 * failure queue. Nothing here is uploaded, and deleting a key is explicit.
 */
export const kv: KvStore = {
  async read(key) {
    try {
      const file = fileFor(key);
      return file.exists ? await file.text() : null;
    } catch {
      return null;
    }
  },
  async write(key, value) {
    try {
      await fileFor(key).write(value);
    } catch {
      // A full disk must not break scanning; the caller keeps its in-memory copy.
    }
  },
  async remove(key) {
    try {
      const file = fileFor(key);
      if (file.exists) file.delete();
    } catch {
      // Ignore missing/unreadable files.
    }
  },
};
