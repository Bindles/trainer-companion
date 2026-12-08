export type AuthProviderId = 'google' | 'apple' | 'github' | 'freebuff';
export type IdentityProvider = AuthProviderId | 'email' | 'unknown';
export type AccountProvider = IdentityProvider | 'preview';

export interface AuthProfile {
  id: string;
  email: string | null;
  name: string;
  avatarUrl: string | null;
  provider: IdentityProvider;
  createdAt: number | null;
  lastSignInAt: number | null;
}

export interface AuthIdentity {
  id: string;
  email?: string | null;
  created_at?: string | null;
  last_sign_in_at?: string | null;
  app_metadata?: Record<string, unknown> | null;
  user_metadata?: Record<string, unknown> | null;
  identities?: Array<{ provider?: string | null }> | null;
}

export interface ParsedAuthCallback {
  code: string | null;
  flowId: string | null;
  accessToken: string | null;
  refreshToken: string | null;
  error: string | null;
}

const PROVIDERS: IdentityProvider[] = ['google', 'apple', 'github', 'email'];

function text(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

function epoch(value: unknown): number | null {
  const raw = text(value);
  if (!raw) return null;
  const parsed = Date.parse(raw);
  return Number.isFinite(parsed) ? parsed : null;
}

function metadataText(metadata: Record<string, unknown> | null | undefined, keys: string[]): string | null {
  if (!metadata) return null;
  for (const key of keys) {
    const value = text(metadata[key]);
    if (value) return value;
  }
  return null;
}

export function normalizeProvider(value: unknown): IdentityProvider {
  const raw = text(value)?.toLowerCase();
  if (raw && (PROVIDERS as string[]).includes(raw)) return raw as IdentityProvider;
  return 'unknown';
}

export function providerFromIdentity(identity: AuthIdentity): IdentityProvider {
  const fromApp = normalizeProvider(identity.app_metadata?.provider);
  if (fromApp !== 'unknown') return fromApp;
  for (const entry of identity.identities ?? []) {
    const provider = normalizeProvider(entry.provider);
    if (provider !== 'unknown') return provider;
  }
  return identity.email ? 'email' : 'unknown';
}

export function displayNameFromIdentity(identity: AuthIdentity): string {
  const metadata = identity.user_metadata;
  const explicit = metadataText(metadata, ['full_name', 'name', 'display_name', 'preferred_username']);
  if (explicit) return explicit;
  const email = text(identity.email);
  if (email) {
    const local = email.split('@')[0] ?? 'Trainer';
    return local
      .replace(/[._-]+/g, ' ')
      .split(' ')
      .filter(Boolean)
      .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
      .join(' ');
  }
  return 'Trainer';
}

export function avatarFromIdentity(identity: AuthIdentity): string | null {
  return metadataText(identity.user_metadata, ['avatar_url', 'picture', 'image']);
}

export function profileFromIdentity(identity: AuthIdentity): AuthProfile {
  return {
    id: identity.id,
    email: text(identity.email),
    name: displayNameFromIdentity(identity),
    avatarUrl: avatarFromIdentity(identity),
    provider: providerFromIdentity(identity),
    createdAt: epoch(identity.created_at),
    lastSignInAt: epoch(identity.last_sign_in_at),
  };
}

export function initialsFor(name: string | null | undefined, email?: string | null): string {
  if (!name?.trim() && !email?.trim()) return 'TC';
  const source = name?.trim() || email?.split('@')[0] || 'TC';
  const words = source
    .replace(/[._-]+/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return 'TC';
  const first = Array.from(words[0]!)[0] ?? '';
  const second = words.length > 1 ? (Array.from(words[words.length - 1]!)[0] ?? '') : '';
  const result = `${first}${second}`.toUpperCase();
  return result || 'TC';
}

export function providerLabel(provider: IdentityProvider): string {
  switch (provider) {
    case 'google':
      return 'Google';
    case 'apple':
      return 'Apple';
    case 'github':
      return 'GitHub';
    case 'freebuff':
      return 'Freebuff';
    case 'email':
      return 'Email';
    default:
      return 'Trainer ID';
  }
}

export function accountHandle(profile: Pick<AuthProfile, 'name' | 'email'>): string {
  const raw = profile.name || profile.email?.split('@')[0] || 'trainer';
  const handle = raw
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '')
    .slice(0, 20);
  return `@${handle || 'trainer'}`;
}

/**
 * Whether the account may name the local trainer yet. The saved settings decide
 * which name/handle are "still default", so seeding while they are loading
 * would write against the defaults and be overwritten by the snapshot that
 * lands a moment later.
 */
export function shouldSeedAccountProfile(state: {
  /** Saved settings are still loading; anything written now is discarded. */
  settingsLoading: boolean;
  settingsFailed: boolean;
  profileId: string | null;
  seededProfileId: string | null;
}): boolean {
  if (state.settingsLoading || state.settingsFailed) return false;
  if (!state.profileId) return false;
  return state.seededProfileId !== state.profileId;
}

/**
 * Fills a still-default local trainer identity from the signed-in account, so a
 * provider sign-in names the trainer without a second form. A name or handle
 * the trainer already edited is never overwritten.
 */
export function accountProfilePatch(
  local: { displayName: string; handle: string },
  profile: Pick<AuthProfile, 'name' | 'email'>,
): { displayName: string; handle: string } | null {
  const name = local.displayName.trim();
  const handle = local.handle.trim();
  const fillName = !name || name === 'Local Trainer';
  const fillHandle = !handle || handle === 'local.trainer';
  if (!fillName && !fillHandle) return null;
  return {
    displayName: fillName
      ? (profile.name.trim() || local.displayName).slice(0, 28)
      : local.displayName,
    handle: fillHandle
      ? accountHandle(profile).replace(/^@/, '').slice(0, 24)
      : local.handle,
  };
}

function decode(value: string): string {
  try {
    return decodeURIComponent(value.replace(/\+/g, ' '));
  } catch {
    return value;
  }
}

function parseParams(raw: string): Record<string, string> {
  const params: Record<string, string> = {};
  for (const part of raw.split('&')) {
    if (!part) continue;
    const [key, ...rest] = part.split('=');
    if (!key) continue;
    params[decode(key)] = decode(rest.join('='));
  }
  return params;
}

/**
 * Reads both OAuth response shapes Supabase can return: PKCE puts a short
 * `code` in the query string, while the implicit flow returns tokens in the
 * fragment. Native redirects can arrive with either.
 */
export function parseAuthCallback(url: string): ParsedAuthCallback {
  const hashIndex = url.indexOf('#');
  const beforeHash = hashIndex >= 0 ? url.slice(0, hashIndex) : url;
  const hash = hashIndex >= 0 ? url.slice(hashIndex + 1) : '';
  const query = beforeHash.split('?')[1] ?? '';
  const params = { ...parseParams(query), ...parseParams(hash) };
  const error = params.error_description || params.error || null;
  return {
    code: params.code || null,
    flowId: params.sb_flow_id || null,
    accessToken: params.access_token || null,
    refreshToken: params.refresh_token || null,
    error,
  };
}

export function isOAuthCancellation(message: string | null | undefined): boolean {
  if (!message) return false;
  return /access[\s_-]?denied|user (?:cancelled|canceled|denied)|the user (?:cancelled|canceled|denied)|cancelled the request|canceled the request|cancelled by the user|canceled by the user/i.test(
    message,
  );
}

export function isAuthCallbackUrl(url: string): boolean {
  if (!url) return false;
  if (/(?:^|\/)auth\/callback(?:[?#]|$)/.test(url)) return true;
  // Include `error` and `refresh_token`: a provider rejection or an implicit
  // callback can carry only those keys, and the callback handler must see them.
  return /[?&#](?:code|access_token|refresh_token|error|error_description)=/.test(url);
}
