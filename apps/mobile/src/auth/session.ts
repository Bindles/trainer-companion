import { authConfig, authConfigured } from './config';
import { authStorage } from './storage';

export { authConfig, authConfigured, authConfigError } from './config';

/**
 * Storage-only session probe. This is the only auth code the app shell runs
 * before deciding whether to download/evaluate the Supabase chunk; it never
 * imports Supabase or the URL polyfill.
 */
export async function hasStoredAuth(): Promise<boolean> {
  if (!authConfigured || !authConfig.storageKey) return false;
  try {
    const payload = await authStorage.getItem(authConfig.storageKey);
    if (!payload) return false;
    const parsed = JSON.parse(payload) as { access_token?: unknown; refresh_token?: unknown } | null;
    return Boolean(parsed?.access_token || parsed?.refresh_token);
  } catch {
    return false;
  }
}
