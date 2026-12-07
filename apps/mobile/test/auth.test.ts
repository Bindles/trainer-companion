import { describe, expect, it } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { signOutWithClient } from '../src/auth/sign-out';
import {
  accountHandle,
  accountProfilePatch,
  initialsFor,
  isAuthCallbackUrl,
  isOAuthCancellation,
  parseAuthCallback,
  profileFromIdentity,
  shouldSeedAccountProfile,
} from '../src/auth/helpers';

describe('account profile seeding', () => {
  const profile = { name: 'Ash Ketchum', email: 'ash@pallet.town' };

  it('fills a default local identity from the signed-in account', () => {
    expect(
      accountProfilePatch({ displayName: 'Local Trainer', handle: 'local.trainer' }, profile),
    ).toEqual({ displayName: 'Ash Ketchum', handle: 'ashketchum' });
  });

  it('keeps a name or handle the trainer already edited', () => {
    expect(accountProfilePatch({ displayName: 'Red', handle: 'local.trainer' }, profile)).toEqual({
      displayName: 'Red',
      handle: 'ashketchum',
    });
    expect(accountProfilePatch({ displayName: 'Red', handle: 'red' }, profile)).toBeNull();
  });

  it('trims a provider name to the stored profile length', () => {
    const patch = accountProfilePatch(
      { displayName: '', handle: '' },
      { name: 'A'.repeat(40), email: null },
    );
    expect(patch?.displayName).toHaveLength(28);
    expect(patch?.handle).toBe('a'.repeat(20));
  });
});

describe('account seeding order', () => {
  const state = {
    settingsLoading: false,
    settingsFailed: false,
    profileId: 'user-1',
    seededProfileId: null as string | null,
  };

  it('waits for the saved settings, so the seed is not overwritten by the load', () => {
    const duringSplash = { ...state, settingsLoading: true };
    // The effect must not write to the defaults: the snapshot that lands a
    // moment later replaces the whole settings object.
    expect(shouldSeedAccountProfile(duringSplash)).toBe(false);
    expect(shouldSeedAccountProfile(state)).toBe(true);
  });

  it('seeds onto the loaded settings, not the defaults', () => {
    const loaded = { displayName: 'Local Trainer', handle: 'local.trainer' };
    const patch = accountProfilePatch(loaded, { name: 'Ash Ketchum', email: 'ash@pallet.town' });
    expect({ ...loaded, ...patch }).toEqual({ displayName: 'Ash Ketchum', handle: 'ashketchum' });
  });

  it('seeds once per account and again only for a different account', () => {
    expect(shouldSeedAccountProfile({ ...state, seededProfileId: 'user-1' })).toBe(false);
    expect(shouldSeedAccountProfile({ ...state, seededProfileId: 'user-2' })).toBe(true);
  });

  it('does not seed when the settings could not be read', () => {
    expect(shouldSeedAccountProfile({ ...state, settingsFailed: true })).toBe(false);
    expect(shouldSeedAccountProfile({ ...state, profileId: null })).toBe(false);
  });
});

describe('auth profile mapping', () => {
  it('maps a Google identity without exposing provider-specific fields', () => {
    const profile = profileFromIdentity({
      id: 'user-1',
      email: 'ash@pallet.town',
      created_at: '2025-01-02T03:04:05.000Z',
      last_sign_in_at: '2026-04-05T06:07:08.000Z',
      app_metadata: { provider: 'google', providers: ['google'] },
      user_metadata: {
        full_name: 'Ash Ketchum',
        avatar_url: 'https://example.com/ash.png',
      },
    });

    expect(profile).toMatchObject({
      id: 'user-1',
      email: 'ash@pallet.town',
      name: 'Ash Ketchum',
      provider: 'google',
      avatarUrl: 'https://example.com/ash.png',
    });
    expect(profile.createdAt).toBe(Date.parse('2025-01-02T03:04:05.000Z'));
    expect(profile.lastSignInAt).toBe(Date.parse('2026-04-05T06:07:08.000Z'));
    expect(accountHandle(profile)).toBe('@ashketchum');
  });

  it('falls back to a readable email name and handles missing metadata', () => {
    const profile = profileFromIdentity({
      id: 'user-2',
      email: 'misty.water@cerulean.gym',
      app_metadata: { provider: 'email' },
      user_metadata: null,
    });

    expect(profile.name).toBe('Misty Water');
    expect(profile.avatarUrl).toBeNull();
    expect(profile.createdAt).toBeNull();
    expect(profile.provider).toBe('email');
  });

  it('uses identity provider when app metadata does not name one', () => {
    const profile = profileFromIdentity({
      id: 'user-3',
      email: 'brock@pewter.gym',
      identities: [{ provider: 'github' }],
    });
    expect(profile.provider).toBe('github');
  });

  it('creates stable initials for names and email fallbacks', () => {
    expect(initialsFor('Ash Ketchum')).toBe('AK');
    expect(initialsFor(null, 'misty.water@example.com')).toBe('MW');
    expect(initialsFor('')).toBe('TC');
    expect(initialsFor('サトシ')).toBe('サ');
  });
});

describe('scope-aware sign-out', () => {
  function client(session: unknown, error: { message: string } | null) {
    return {
      auth: {
        signOut: async () => ({ error }),
        getSession: async () => ({ data: { session }, error: null }),
      },
    } as unknown as SupabaseClient;
  }

  it('accepts a local sign-out when revocation failed but the session is already gone', async () => {
    await expect(
      signOutWithClient(client(null, { message: 'network unavailable' }), 'local'),
    ).resolves.toBeNull();
  });

  it('never treats a failed global sign-out as success', async () => {
    await expect(
      signOutWithClient(client(null, { message: 'network unavailable' }), 'global'),
    ).resolves.toMatchObject({ message: 'network unavailable' });
  });
});

describe('auth callback parsing', () => {
  it('reads the PKCE code and flow id from a native callback query', () => {
    expect(
      parseAuthCallback('trainercompanion://auth/callback?code=abc123&sb_flow_id=flow-1&state=xyz'),
    ).toEqual({
      code: 'abc123',
      flowId: 'flow-1',
      accessToken: null,
      refreshToken: null,
      error: null,
    });
  });

  it('reads implicit-flow tokens from the fragment', () => {
    expect(
      parseAuthCallback(
        'https://preview.example/account#access_token=at%2B1&refresh_token=rt%2B2&expires_in=3600',
      ),
    ).toEqual({
      code: null,
      flowId: null,
      accessToken: 'at+1',
      refreshToken: 'rt+2',
      error: null,
    });
  });

  it('prefers a human-readable OAuth error description', () => {
    expect(
      parseAuthCallback(
        'trainercompanion://auth/callback?error=access_denied&error_description=User+cancelled+the+request',
      ).error,
    ).toBe('User cancelled the request');
  });

  it('treats a provider dismissal as a cancel, not a failed sign-in', () => {
    expect(isOAuthCancellation('access_denied')).toBe(true);
    expect(isOAuthCancellation('Access denied')).toBe(true);
    expect(isOAuthCancellation('User denied the request')).toBe(true);
    expect(isOAuthCancellation('User cancelled the request')).toBe(true);
    expect(isOAuthCancellation('The user canceled the request')).toBe(true);
    expect(isOAuthCancellation('provider is not enabled')).toBe(false);
    expect(isOAuthCancellation(null)).toBe(false);
  });

  it('recognises only callback-shaped URLs, not ordinary deep links', () => {
    expect(isAuthCallbackUrl('trainercompanion://auth/callback?code=abc')).toBe(true);
    expect(isAuthCallbackUrl('trainercompanion://auth/callback?error=access_denied')).toBe(true);
    expect(isAuthCallbackUrl('https://example.com/account?code=abc')).toBe(true);
    expect(isAuthCallbackUrl('https://example.com/account?error=server_error')).toBe(true);
    expect(isAuthCallbackUrl('trainercompanion://boss/charizard')).toBe(false);
    expect(isAuthCallbackUrl('https://example.com/account')).toBe(false);
  });
});
