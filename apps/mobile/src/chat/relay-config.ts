import { authConfig, resolveAuthConfig } from '../auth/config';

/**
 * The optional cross-device relay is a Supabase Realtime project. The URL and
 * publishable key are public client configuration, not secrets. They can come
 * from the build (EXPO_PUBLIC_*) or from the setup screen on this device, so an
 * already-installed build can be pointed at a project without a rebuild.
 *
 * This module is pure on purpose: it is imported by the startup shell, so it
 * must not evaluate the Supabase client or touch storage.
 */

export interface RelayEndpoint {
  url: string;
  key: string;
}

export type RelayKeyKind = 'publishable' | 'anon' | 'unknown' | 'secret';

export type RelaySource = 'community' | 'build' | 'device';

export interface RelayConfig extends RelayEndpoint {
  source: RelaySource;
  /** Host only, for display: never print the key back at the user. */
  project: string;
  keyKind: 'publishable' | 'anon';
}

export type RelayIssueField = 'url' | 'key';

const COMMUNITY_URL = process.env.EXPO_PUBLIC_COMMUNITY_RELAY_URL?.trim() ?? '';
const COMMUNITY_KEY = process.env.EXPO_PUBLIC_COMMUNITY_RELAY_KEY?.trim() ?? '';

export type RelayValidation =
  | { ok: true; endpoint: RelayEndpoint; project: string; keyKind: 'publishable' | 'anon' }
  | { ok: false; field: RelayIssueField; error: string };

const BASE64_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

/**
 * Hermes does not guarantee `atob`, and Node's `Buffer` is not a client API,
 * so the fallback is a tiny decoder. JWT claims are ASCII JSON; the role is
 * readable without a UTF-8 pass.
 */
function decodeBase64Url(input: string): string {
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
  if (typeof atob === 'function') {
    try {
      return atob(padded);
    } catch {
      return '';
    }
  }
  let output = '';
  let buffer = 0;
  let bits = 0;
  for (const char of padded) {
    if (char === '=') break;
    const value = BASE64_ALPHABET.indexOf(char);
    if (value < 0) continue;
    buffer = (buffer << 6) | value;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      output += String.fromCharCode((buffer >> bits) & 0xff);
    }
  }
  return output;
}

/**
 * Refuses a secret key before it can reach a browser bundle or localStorage.
 * Publishable keys are prefixed, legacy keys are JWTs whose role claim is
 * `anon`; the service-role JWT shares the shape but is a server credential.
 */
export function inspectRelayKey(raw: string): { kind: RelayKeyKind; error: string | null } {
  const key = raw.trim();
  if (!key) return { kind: 'unknown', error: null };
  if (/^sb_secret_/i.test(key) || /service_role/i.test(key)) {
    return {
      kind: 'secret',
      error:
        'That looks like a secret or service-role key. Use the publishable (or anon) key; a secret key must never be placed in a client.',
    };
  }
  if (/^sb_publishable_/i.test(key)) return { kind: 'publishable', error: null };
  const parts = key.split('.');
  if (parts.length === 3) {
    const role = /"role"\s*:\s*"([^"]+)"/.exec(decodeBase64Url(parts[1] ?? ''))?.[1];
    if (role === 'service_role') {
      return {
        kind: 'secret',
        error:
          'That is a service-role key. Use the publishable (or anon) key; a service-role key bypasses every access rule and must stay on a server.',
      };
    }
    if (role === 'anon') return { kind: 'anon', error: null };
    return {
      kind: 'unknown',
      error: 'That JWT is not an anon key. Copy the project’s anon public key, or its publishable key.',
    };
  }
  return {
    kind: 'unknown',
    error: 'That does not look like a Supabase publishable or anon key. Copy it from Project Settings → API.',
  };
}

function projectFromUrl(url: string): string {
  const match = /^[a-z][a-z0-9+.-]*:\/\/([^/?#]+)/i.exec(url.trim());
  return match?.[1]?.toLowerCase() ?? '';
}

/**
 * Validates the two values a user can paste. The URL must be the project
 * origin (no `/rest/v1` suffix); HTTP is accepted only on loopback, matching
 * the local Supabase development stack.
 */
export function validateRelayEndpoint(rawUrl: string, rawKey: string): RelayValidation {
  const url = rawUrl.trim().replace(/\/+$/, '');
  const key = rawKey.trim();
  if (!url) {
    return {
      ok: false,
      field: 'url',
      error: 'Enter the project URL, for example https://abcdefgh.supabase.co.',
    };
  }
  if (!key) {
    return { ok: false, field: 'key', error: 'Enter the publishable (or anon) key.' };
  }
  const config = resolveAuthConfig(url, key);
  if (!config.configured) {
    return {
      ok: false,
      field: 'url',
      error: config.error ?? 'That project URL is not valid.',
    };
  }
  const withoutScheme = url.replace(/^[a-z][a-z0-9+.-]*:\/\//i, '');
  const path = withoutScheme.slice(withoutScheme.indexOf('/') >= 0 ? withoutScheme.indexOf('/') : withoutScheme.length);
  if (path && path !== '/') {
    return {
      ok: false,
      field: 'url',
      error: 'Use the project URL only, without a path such as /rest/v1 or /realtime.',
    };
  }
  const inspected = inspectRelayKey(key);
  if (inspected.error) return { ok: false, field: 'key', error: inspected.error };
  if (inspected.kind !== 'publishable' && inspected.kind !== 'anon') {
    return { ok: false, field: 'key', error: 'That does not look like a Supabase publishable or anon key.' };
  }
  return {
    ok: true,
    endpoint: { url, key },
    project: projectFromUrl(url),
    keyKind: inspected.kind,
  };
}

/** A build can bake the relay in through the public Supabase environment. */
export function buildRelayEndpoint(): RelayEndpoint | null {
  if (!authConfig.configured) return null;
  const inspected = inspectRelayKey(authConfig.key);
  if (inspected.kind !== 'publishable' && inspected.kind !== 'anon') return null;
  return { url: authConfig.url.replace(/\/+$/, ''), key: authConfig.key };
}

/**
 * The operator can ship one shared relay so no user has to create a Supabase
 * project. The same public-key validation protects this path as a device-saved
 * endpoint. A missing or invalid value falls through to the build's auth
 * project, then to local-only/BYO.
 */
export function communityRelayEndpoint(): RelayEndpoint | null {
  if (!COMMUNITY_URL || !COMMUNITY_KEY) return null;
  const result = validateRelayEndpoint(COMMUNITY_URL, COMMUNITY_KEY);
  return result.ok ? result.endpoint : null;
}

export interface RelayDefault {
  endpoint: RelayEndpoint;
  source: 'community' | 'build';
}

/** Community wins over the auth build project; a device endpoint wins over both. */
export function chooseRelayDefault(
  community: RelayEndpoint | null,
  build: RelayEndpoint | null,
): RelayDefault | null {
  if (community) return { endpoint: community, source: 'community' };
  if (build) return { endpoint: build, source: 'build' };
  return null;
}

export function resolveRelayDefault(): RelayDefault | null {
  return chooseRelayDefault(communityRelayEndpoint(), buildRelayEndpoint());
}

/** Short, non-sensitive label for the configured project. */
export function relayProjectLabel(url: string): string {
  return projectFromUrl(url) || url;
}
