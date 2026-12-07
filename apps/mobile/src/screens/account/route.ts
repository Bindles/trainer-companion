export type AccountRoute = 'dashboard' | 'gate';

/**
 * No configured provider means there is no sign-in to complete, so the local
 * dashboard is shown directly. A configured build still gates signed-out users
 * until they sign in or choose the local preview.
 */
export function accountRoute(
  configured: boolean,
  hasProfile: boolean,
  preview: boolean,
): AccountRoute {
  return !configured || hasProfile || preview ? 'dashboard' : 'gate';
}
