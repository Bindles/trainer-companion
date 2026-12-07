import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import type { OAuthBrowserResult } from './oauth-types';

try {
  WebBrowser.maybeCompleteAuthSession();
} catch {
  // A development shell may not provide the auth session module.
}

export function oauthRedirectUrl(): string {
  // expo-linking is the URL builder `makeRedirectUri` was built on. Using it
  // directly keeps expo-auth-session (and its crypto/application providers)
  // out of the optional-auth path.
  return Linking.createURL('auth/callback', { scheme: 'trainercompanion' });
}

export async function openOAuth(url: string, redirectTo: string): Promise<OAuthBrowserResult> {
  const result = await WebBrowser.openAuthSessionAsync(url, redirectTo);
  if (result.type === 'success') return { type: 'success', url: result.url };
  if (result.type === 'locked') {
    return {
      type: 'error',
      message: 'Another sign-in is already open. Close it and try again.',
    };
  }
  return { type: 'cancel' };
}
