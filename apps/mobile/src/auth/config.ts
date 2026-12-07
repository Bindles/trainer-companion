/**
 * Supabase configuration without the Supabase client.
 *
 * This module is evaluated by the app shell on every launch. Keep it free of
 * `@supabase/supabase-js` and the URL polyfill: the client is a lazy chunk,
 * loaded only for a stored session, the account screen, or an auth callback.
 */

const EXPOSED_URL = process.env.EXPO_PUBLIC_SUPABASE_URL?.trim() ?? '';
// Vite always defines both names (possibly as an empty string), so nullish
// coalescing would stop at the empty publishable value and ignore a legacy
// anon key. Fall back on empty as well as undefined.
export function resolveAuthKey(publishable: string | undefined, anon: string | undefined): string {
  return publishable?.trim() || anon?.trim() || '';
}

const EXPOSED_KEY = resolveAuthKey(
  process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY,
);

export interface AuthConfig {
  url: string;
  key: string;
  /** Same key Supabase's client derives by default, so existing sessions load. */
  storageKey: string;
  configured: boolean;
  error: string | null;
}

function parseUrl(value: string): { protocol: string; hostname: string } | null {
  // Deliberately not `new URL`: startup must not need the URL polyfill. The
  // Supabase URL is a plain absolute http(s) URL, so a small parser is enough.
  const match = /^([a-z][a-z0-9+.-]*):\/\/([^/?#]+)/i.exec(value.trim());
  if (!match) return null;
  const protocol = `${match[1]!.toLowerCase()}:`;
  let authority = match[2]!;
  const userInfo = authority.lastIndexOf('@');
  if (userInfo >= 0) authority = authority.slice(userInfo + 1);

  let hostname: string;
  if (authority.startsWith('[')) {
    const end = authority.indexOf(']');
    if (end < 0) return null;
    hostname = authority.slice(0, end + 1);
  } else {
    const port = authority.indexOf(':');
    hostname = port >= 0 ? authority.slice(0, port) : authority;
  }
  if (!hostname) return null;
  return { protocol, hostname: hostname.toLowerCase() };
}

/** Pure resolver, exported so setup validation can be tested without env. */
export function resolveAuthConfig(rawUrl: string, rawKey: string): AuthConfig {
  const url = rawUrl.trim();
  const key = rawKey.trim();
  const empty: AuthConfig = { url, key, storageKey: '', configured: false, error: null };
  if (!url || !key) return empty;

  const parsed = parseUrl(url);
  if (!parsed) {
    return {
      ...empty,
      error: 'The Supabase configuration is not a valid URL.',
    };
  }
  const loopback =
    parsed.hostname === 'localhost' ||
    parsed.hostname === '127.0.0.1' ||
    parsed.hostname === '::1' ||
    parsed.hostname === '[::1]';
  // Tokens must not travel over plaintext to a remote host. Local Supabase is
  // the one intentional exception, so development uses HTTP on loopback only.
  if (parsed.protocol !== 'https:' && !(parsed.protocol === 'http:' && loopback)) {
    return {
      ...empty,
      error: 'The Supabase URL must use https:// (http:// is only allowed for localhost/loopback).',
    };
  }

  const project = parsed.hostname.split('.')[0] ?? parsed.hostname;
  return {
    url,
    key,
    storageKey: `sb-${project}-auth-token`,
    configured: true,
    error: null,
  };
}

export const authConfig = resolveAuthConfig(EXPOSED_URL, EXPOSED_KEY);
export const authConfigured = authConfig.configured;
export const authConfigError = authConfig.error;
