import { kv, type KvStore } from '../platform/kv';

/**
 * The five most recent successful Quick Find queries.
 *
 * This is a separate key from the app snapshot on purpose: a recent search is
 * useful history, not collection data, and it must never enter a JSON or cloud
 * backup. The module never throws: a full disk or a private-mode quota must not
 * break the search modal.
 */
export const QUICK_FIND_RECENTS_KEY = 'quick-find-recents-v1';
export const MAX_QUICK_FIND_RECENTS = 5;
export const MAX_QUICK_FIND_RECENT_LENGTH = 80;

let storageOverride: KvStore | null = null;

/** Tests inject a memory store; the app uses the platform kv adapter. */
export function configureQuickFindRecentsStorage(store: KvStore | null): void {
  storageOverride = store;
}

function storage(): KvStore {
  return storageOverride ?? kv;
}

function cleanQuery(value: string): string {
  return value.replace(/\s+/g, ' ').trim().slice(0, MAX_QUICK_FIND_RECENT_LENGTH).trim();
}

/**
 * The same case/accent folding as `normalizeQuickFindQuery`, kept here so this
 * small local-history module does not pull the lazy Quick Find index into the
 * startup entry.
 */
function recentKey(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/^#+\s*/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Accepts stored or incoming values. Keeps the first spelling of a repeated
 * query, ignores malformed rows, and caps the list so an import or a bad write
 * cannot grow it without bound.
 */
export function sanitizeQuickFindRecents(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const recents: string[] = [];
  for (const entry of value) {
    if (typeof entry !== 'string') continue;
    const query = cleanQuery(entry);
    const key = recentKey(query);
    if (!query || !key || seen.has(key)) continue;
    seen.add(key);
    recents.push(query);
    if (recents.length >= MAX_QUICK_FIND_RECENTS) break;
  }
  return recents;
}

export async function readQuickFindRecents(): Promise<string[]> {
  try {
    const raw = await storage().read(QUICK_FIND_RECENTS_KEY);
    if (!raw) return [];
    return sanitizeQuickFindRecents(JSON.parse(raw));
  } catch {
    // Unreadable storage or malformed JSON is an empty history, not an error.
    return [];
  }
}

/** Newest first. Called only when a result is chosen, never on every keystroke. */
export async function rememberQuickFindQuery(raw: string): Promise<void> {
  const query = cleanQuery(raw);
  if (!query) return;
  try {
    const current = await readQuickFindRecents();
    const next = sanitizeQuickFindRecents([query, ...current]);
    await storage().write(QUICK_FIND_RECENTS_KEY, JSON.stringify(next));
  } catch {
    // A failed write must not stop navigation.
  }
}

export async function clearQuickFindRecents(): Promise<void> {
  try {
    await storage().remove(QUICK_FIND_RECENTS_KEY);
  } catch {
    // A missing or unreadable key is already the desired state.
  }
}
