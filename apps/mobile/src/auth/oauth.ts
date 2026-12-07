import type { OAuthBrowserResult } from './oauth-types';

export function oauthRedirectUrl(): string {
  if (typeof window !== 'undefined') return `${window.location.origin}/account`;
  return '/account';
}

/** The browser harness uses a full-page Supabase redirect, not a popup. */
export async function openOAuth(_url: string, _redirectTo: string): Promise<OAuthBrowserResult> {
  return { type: 'cancel' };
}
