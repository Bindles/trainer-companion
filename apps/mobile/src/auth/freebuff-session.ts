import type { AuthProfile } from './helpers';

/**
 * Sign in with Freebuff is a server session, never a browser token. The app
 * only talks to the same-origin auth routes mounted by the site Worker; the
 * HttpOnly cookie never reaches React or localStorage.
 */
export interface FreebuffSessionUser {
  sub: string;
  email?: string;
  email_verified?: boolean;
  name?: string;
  picture?: string;
}

function profileName(user: FreebuffSessionUser): string {
  const named = user.name?.trim();
  if (named) return named.slice(0, 28);
  const email = user.email?.trim();
  if (email) {
    const local = email.split('@')[0] ?? '';
    const readable = local
      .replace(/[._-]+/g, ' ')
      .split(' ')
      .filter(Boolean)
      .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
      .join(' ');
    if (readable) return readable.slice(0, 28);
  }
  return 'Trainer';
}

/** Map the stable server session subject into the app's existing auth shape. */
export function profileFromFreebuffUser(user: FreebuffSessionUser): AuthProfile {
  return {
    id: user.sub,
    email: user.email?.trim() || null,
    name: profileName(user),
    avatarUrl: user.picture?.trim() || null,
    provider: 'freebuff',
    // Freebuff's session endpoint exposes identity, not account timestamps.
    createdAt: null,
    lastSignInAt: null,
  };
}

export function freebuffSignInUrl(returnTo = '/account'): string {
  const safeReturn = returnTo.startsWith('/') && !returnTo.startsWith('//') ? returnTo : '/account';
  return `/auth/freebuff/signin?returnTo=${encodeURIComponent(safeReturn)}`;
}

export interface FreebuffSessionResponse {
  user: FreebuffSessionUser | null;
}

/** Read the server session. 401/404 are failures here, not an empty session. */
export async function loadFreebuffSession(
  fetcher: typeof fetch = fetch,
): Promise<FreebuffSessionUser | null> {
  const response = await fetcher('/auth/freebuff/session', {
    headers: { Accept: 'application/json' },
    credentials: 'same-origin',
    cache: 'no-store',
  });
  if (!response.ok) {
    throw new Error(
      response.status === 404
        ? 'Sign in with Freebuff is not mounted on this host.'
        : 'The Freebuff session could not be loaded.',
    );
  }
  const body = (await response.json()) as FreebuffSessionResponse;
  return body?.user ?? null;
}

/** Sign-out is a same-origin POST; it clears the HttpOnly session cookie. */
export async function freebuffSignOut(fetcher: typeof fetch = fetch): Promise<void> {
  const body = new URLSearchParams({ returnTo: '/account' });
  const response = await fetcher('/auth/freebuff/signout', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
  });
  if (!response.ok) throw new Error('The Freebuff session could not be ended.');
}
