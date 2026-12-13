import { parseProfileSet, SCREEN_PROFILES } from '@pt/scanner/profiles';
import type { ScanProfileSet, ScreenProfile } from '@pt/scanner';
import type { KvStore } from '../platform/kv';

const KEY = 'ocr-profiles.v1';

export interface ProfileRefresh {
  updated: boolean;
  count: number;
  publishedAt: number | null;
  reason?: string;
}

export function configuredProfileUrl(): string {
  return process.env.EXPO_PUBLIC_OCR_PROFILES_URL?.trim() ?? '';
}

/** A profile can move crops and change confidence; never fetch it over plain HTTP. */
export function isSecureProfileUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

async function backend(store?: KvStore): Promise<KvStore> {
  return store ?? (await import('../platform/kv')).kv;
}

export async function loadCachedProfileSet(store?: KvStore): Promise<ScanProfileSet | null> {
  const kv = await backend(store);
  const raw = await kv.read(KEY);
  if (!raw) return null;
  try {
    return parseProfileSet(JSON.parse(raw));
  } catch {
    return null;
  }
}

/**
 * Overrides are additive data, not code: a malformed or missing cache falls
 * back to the bundle, and the last good set stays available offline.
 */
export async function loadProfiles(store?: KvStore): Promise<readonly ScreenProfile[]> {
  const cached = await loadCachedProfileSet(store);
  return cached && cached.profiles.length > 0 ? cached.profiles : SCREEN_PROFILES;
}

export async function saveProfiles(set: ScanProfileSet, store?: KvStore): Promise<void> {
  const validated = parseProfileSet(set);
  const kv = await backend(store);
  await kv.write(KEY, JSON.stringify(validated));
}

export async function clearProfiles(store?: KvStore): Promise<void> {
  const kv = await backend(store);
  await kv.remove(KEY);
}

/**
 * Fetch and validate a profile set. The caller decides when to call this; the
 * app never blocks a scan on the network. A set older than the cached one is
 * rejected so a stale mirror cannot roll back a game-layout fix.
 */
export async function refreshProfiles(
  url = configuredProfileUrl(),
  store?: KvStore,
  fetchImpl: typeof fetch = fetch,
): Promise<ProfileRefresh> {
  if (!url) {
    return {
      updated: false,
      count: SCREEN_PROFILES.length,
      publishedAt: null,
      reason: 'No OCR profile URL is configured; the bundled profiles are in use.',
    };
  }
  if (!isSecureProfileUrl(url)) {
    return {
      updated: false,
      count: SCREEN_PROFILES.length,
      publishedAt: null,
      reason: 'OCR profile updates must use HTTPS.',
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8_000);
  try {
    const response = await fetchImpl(url, {
      signal: controller.signal,
      headers: { accept: 'application/json' },
    });
    if (!response.ok) {
      return {
        updated: false,
        count: SCREEN_PROFILES.length,
        publishedAt: null,
        reason: `Profile update failed with HTTP ${response.status}.`,
      };
    }
    const parsed = parseProfileSet(await response.json());
    const cached = await loadCachedProfileSet(store);
    if (cached && cached.publishedAt > parsed.publishedAt) {
      return {
        updated: false,
        count: cached.profiles.length,
        publishedAt: cached.publishedAt,
        reason: 'A newer profile set is already cached.',
      };
    }
    await saveProfiles(parsed, store);
    return { updated: true, count: parsed.profiles.length, publishedAt: parsed.publishedAt };
  } catch (error) {
    return {
      updated: false,
      count: SCREEN_PROFILES.length,
      publishedAt: null,
      reason: error instanceof Error ? error.message : 'The profile update could not be read.',
    };
  } finally {
    clearTimeout(timer);
  }
}
