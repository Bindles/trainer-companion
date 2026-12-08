import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AppState, Linking, Platform } from 'react-native';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  isAuthCallbackUrl,
  isOAuthCancellation,
  parseAuthCallback,
  profileFromIdentity,
  type AuthProfile,
  type AuthProviderId,
} from './helpers';
import { authConfigError, authConfigured, hasStoredAuth } from './session';
import { signOutWithClient } from './sign-out';
import {
  freebuffAuthConfigured,
  freebuffSignInUrl,
  freebuffSignOut,
  loadFreebuffSession,
  profileFromFreebuffUser,
} from './freebuff';

export type AuthErrorCode =
  | 'not_configured'
  | 'provider_failed'
  | 'callback_failed'
  | 'session_failed'
  | 'sign_out_failed';

export interface AuthError {
  code: AuthErrorCode;
  detail?: string;
}

export type AuthMethod = 'none' | 'supabase' | 'freebuff';

const AUTH_METHOD: AuthMethod = freebuffAuthConfigured
  ? 'freebuff'
  : authConfigured
    ? 'supabase'
    : 'none';

interface AuthContextValue {
  configured: boolean;
  /** Whether the Supabase client and its cloud backup are configured. */
  cloudConfigured: boolean;
  method: AuthMethod;
  loading: boolean;
  profile: AuthProfile | null;
  preview: boolean;
  busyProvider: AuthProviderId | null;
  error: AuthError | null;
  /** The lazy Supabase client, when a session or account flow has loaded it. */
  client: SupabaseClient | null;
  /** Load Supabase on demand; null when this build has no project configured. */
  ensureClient: () => Promise<SupabaseClient | null>;
  signIn: (provider: AuthProviderId) => Promise<void>;
  /** Local leaves other device sessions alone; global revokes every session. */
  signOut: (scope?: 'local' | 'global') => Promise<boolean>;
  enterPreview: () => void;
  exitPreview: () => void;
  clearError: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function detailFrom(error: unknown): string | undefined {
  if (!error) return undefined;
  if (error instanceof Error) return error.message;
  if (typeof error === 'object' && 'message' in error && typeof error.message === 'string') {
    return error.message;
  }
  return undefined;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [profile, setProfile] = useState<AuthProfile | null>(null);
  const [client, setClient] = useState<SupabaseClient | null>(null);
  const [loading, setLoading] = useState(AUTH_METHOD !== 'none');
  const [preview, setPreview] = useState(false);
  const [busyProvider, setBusyProvider] = useState<AuthProviderId | null>(null);
  const [error, setError] = useState<AuthError | null>(null);
  const lastHandledUrl = useRef<string | null>(null);
  const pendingFlowId = useRef<string | null>(null);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const ensureClient = useCallback(async (): Promise<SupabaseClient | null> => {
    if (AUTH_METHOD !== 'supabase') return null;
    // Imported here, not at module load: startup never evaluates Supabase or
    // the URL polyfill unless a persisted session exists or an account action
    // asks for the client. Let callers turn a chunk-load failure into the
    // error that fits their flow (session restore vs. provider sign-in).
    const { loadSupabaseClient } = await import('./loader');
    const loaded = await loadSupabaseClient();
    if (loaded && mounted.current) setClient(loaded);
    return loaded;
  }, []);

  useEffect(() => {
    if (AUTH_METHOD !== 'freebuff') return;
    let active = true;
    setLoading(true);
    void loadFreebuffSession()
      .then((user) => {
        if (!active) return;
        setProfile(user ? profileFromFreebuffUser(user) : null);
        setError(null);
      })
      .catch((sessionError) => {
        if (!active) return;
        setError({ code: 'session_failed', detail: detailFrom(sessionError) });
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (AUTH_METHOD === 'freebuff') return;
    if (AUTH_METHOD !== 'supabase') {
      setLoading(false);
      return;
    }
    let active = true;
    void (async () => {
      // Reading the session key is cheap and does not import Supabase. A cold
      // auth callback has no session yet, so its URL also forces the load.
      let callback = false;
      if (Platform.OS === 'web' && typeof window !== 'undefined') {
        callback = isAuthCallbackUrl(window.location.href);
      } else if (Platform.OS !== 'web') {
        try {
          const initialUrl = await Linking.getInitialURL();
          callback = Boolean(initialUrl && isAuthCallbackUrl(initialUrl));
        } catch {
          callback = false;
        }
      }
      const stored = await hasStoredAuth();
      if (!active) return;
      if (!stored && !callback) {
        setLoading(false);
        return;
      }
      try {
        const loaded = await ensureClient();
        if (active && !loaded) setLoading(false);
      } catch (loadError) {
        if (!active) return;
        setError({ code: 'session_failed', detail: detailFrom(loadError) });
        setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [ensureClient]);

  useEffect(() => {
    if (!client) return;
    let active = true;
    setLoading(true);
    void client.auth
      .getSession()
      .then(({ data, error: sessionError }) => {
        if (!active) return;
        if (sessionError) {
          setError({ code: 'session_failed', detail: detailFrom(sessionError) });
          setLoading(false);
          return;
        }
        setProfile(data.session ? profileFromIdentity(data.session.user) : null);
        if (data.session) setError(null);
        setLoading(false);
      })
      .catch((sessionError) => {
        if (!active) return;
        setError({ code: 'session_failed', detail: detailFrom(sessionError) });
        setLoading(false);
      });

    const {
      data: { subscription },
    } = client.auth.onAuthStateChange((_event, session) => {
      if (!active) return;
      setProfile(session ? profileFromIdentity(session.user) : null);
      setLoading(false);
      if (session) {
        setPreview(false);
        setError(null);
      }
    });

    // Supabase pauses token refresh on mobile while the app is backgrounded.
    // Resume it explicitly so a session does not go stale silently.
    const appStateSubscription =
      Platform.OS === 'web'
        ? null
        : AppState.addEventListener('change', (state) => {
            if (state === 'active') client.auth.startAutoRefresh();
            else client.auth.stopAutoRefresh();
          });
    if (Platform.OS !== 'web' && AppState.currentState === 'active') {
      client.auth.startAutoRefresh();
    }

    return () => {
      active = false;
      appStateSubscription?.remove();
      if (Platform.OS !== 'web') client.auth.stopAutoRefresh();
      subscription.unsubscribe();
    };
  }, [client]);

  const completeRedirect = useCallback(
    async (activeClient: SupabaseClient, url: string, flowIdOverride?: string | null) => {
      const parsed = parseAuthCallback(url);
      const flowId = parsed.flowId ?? flowIdOverride ?? null;
      if (parsed.error) {
        // Dismissing the provider sheet is a normal choice, not a failed sign-in.
        if (!isOAuthCancellation(parsed.error)) {
          setError({ code: 'callback_failed', detail: parsed.error });
        }
        return;
      }
      if (parsed.code) {
        const { error: exchangeError } = await activeClient.auth.exchangeCodeForSession(
          parsed.code,
          flowId ? { flowId } : undefined,
        );
        if (exchangeError) throw exchangeError;
        return;
      }
      if (parsed.accessToken && parsed.refreshToken) {
        const { error: sessionError } = await activeClient.auth.setSession({
          access_token: parsed.accessToken,
          refresh_token: parsed.refreshToken,
        });
        if (sessionError) throw sessionError;
        return;
      }
      setError({ code: 'callback_failed', detail: 'The sign-in redirect did not include a session.' });
    },
    [],
  );

  const handleCallback = useCallback(
    async (
      url: string,
      flowIdOverride?: string | null,
      activeClient: SupabaseClient | null = client,
    ) => {
      const target = activeClient ?? client;
      if (!target || !isAuthCallbackUrl(url) || lastHandledUrl.current === url) return;
      lastHandledUrl.current = url;
      try {
        await completeRedirect(target, url, flowIdOverride);
      } catch (callbackError) {
        const detail = detailFrom(callbackError);
        if (!isOAuthCancellation(detail)) {
          setError({ code: 'callback_failed', detail });
        }
      }
    },
    [client, completeRedirect],
  );

  useEffect(() => {
    if (Platform.OS !== 'web' || !client || typeof window === 'undefined') return;
    // Supabase exchanges a successful web code itself (detectSessionInUrl).
    // Read provider errors here so a rejected redirect is not silent.
    const parsed = parseAuthCallback(window.location.href);
    if (parsed.error && !isOAuthCancellation(parsed.error)) {
      setError({ code: 'callback_failed', detail: parsed.error });
    }
  }, [client]);

  useEffect(() => {
    if (Platform.OS === 'web' || !client) return;
    const subscription = Linking.addEventListener('url', ({ url }) => {
      void handleCallback(url, pendingFlowId.current);
    });
    void Linking.getInitialURL()
      .then((url) => {
        if (url) return handleCallback(url, pendingFlowId.current);
      })
      .catch(() => undefined);
    return () => subscription.remove();
  }, [client, handleCallback]);

  const signIn = useCallback(
    async (provider: AuthProviderId) => {
      setError(null);
      if (AUTH_METHOD === 'freebuff') {
        setBusyProvider('freebuff');
        try {
          window.location.assign(freebuffSignInUrl('/account'));
        } catch (redirectError) {
          setError({ code: 'provider_failed', detail: detailFrom(redirectError) });
          setBusyProvider(null);
        }
        return;
      }
      if (!authConfigured) {
        setError({ code: 'not_configured', detail: authConfigError ?? undefined });
        return;
      }
      if (provider === 'freebuff') {
        setError({
          code: 'provider_failed',
          detail: 'Freebuff sign-in is not enabled for this build.',
        });
        return;
      }
      const supabaseProvider = provider;
      setBusyProvider(provider);
      try {
        const activeClient = client ?? (await ensureClient());
        if (!activeClient) {
          setError({
            code: 'provider_failed',
            detail: 'The sign-in module could not be loaded. Check your connection and try again.',
          });
          return;
        }

        // Keep the browser/native OAuth helpers in their own deferred import
        // as well: they are only needed after the user taps a provider.
        const { oauthRedirectUrl, openOAuth } = await import('./oauth');
        const redirectTo = oauthRedirectUrl();
        if (Platform.OS === 'web') {
          const { error: oauthError } = await activeClient.auth.signInWithOAuth({
            provider: supabaseProvider,
            options: { redirectTo },
          });
          if (oauthError) throw oauthError;
          return;
        }

        const { data, error: oauthError } = await activeClient.auth.signInWithOAuth({
          provider: supabaseProvider,
          options: { redirectTo, skipBrowserRedirect: true },
        });
        if (oauthError) throw oauthError;
        if (!data.url) {
          throw new Error('Supabase did not return an authorisation URL for this provider.');
        }

        // The verifier is stored per-flow; carry its id through the native
        // browser round trip so the right slot is exchanged on return.
        pendingFlowId.current = (data as { flowId?: string | null }).flowId ?? null;
        const result = await openOAuth(data.url, redirectTo);
        if (result.type === 'success') {
          await handleCallback(result.url, pendingFlowId.current, activeClient);
        } else if (result.type === 'error' && !isOAuthCancellation(result.message)) {
          setError({ code: 'provider_failed', detail: result.message });
        }
        // Dismissal is a normal user action: no error banner.
      } catch (signInError) {
        const detail = detailFrom(signInError);
        if (!isOAuthCancellation(detail)) {
          setError({ code: 'provider_failed', detail });
        }
      } finally {
        pendingFlowId.current = null;
        setBusyProvider(null);
      }
    },
    [client, ensureClient, handleCallback],
  );

  const signOut = useCallback(
    async (scope: 'local' | 'global' = 'local'): Promise<boolean> => {
      if (AUTH_METHOD === 'freebuff') {
        setError(null);
        try {
          await freebuffSignOut();
          setProfile(null);
          setPreview(false);
          return true;
        } catch (signOutFailure) {
          setError({ code: 'sign_out_failed', detail: detailFrom(signOutFailure) });
          return false;
        }
      }
      if (!authConfigured) {
        setProfile(null);
        setPreview(false);
        return true;
      }
      setError(null);
      try {
        const activeClient = client ?? (await ensureClient());
        if (!activeClient) {
          // The client failed to load, but there is no server session we can
          // safely operate on. Clear the local view instead of hanging.
          setProfile(null);
          setPreview(false);
          return true;
        }
        const signOutFailure = await signOutWithClient(activeClient, scope);
        if (signOutFailure) throw signOutFailure;
        setProfile(null);
        setPreview(false);
        return true;
      } catch (signOutFailure) {
        setError({ code: 'sign_out_failed', detail: detailFrom(signOutFailure) });
        return false;
      }
    },
    [client, ensureClient],
  );

  const enterPreview = useCallback(() => {
    setError(null);
    setPreview(true);
  }, []);

  const exitPreview = useCallback(() => {
    setPreview(false);
    setError(null);
  }, []);

  const clearError = useCallback(() => setError(null), []);

  const value: AuthContextValue = {
    configured: AUTH_METHOD !== 'none',
    cloudConfigured: authConfigured,
    method: AUTH_METHOD,
    loading,
    profile,
    preview,
    busyProvider,
    error,
    client,
    ensureClient,
    signIn,
    signOut,
    enterPreview,
    exitPreview,
    clearError,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside AuthProvider');
  return value;
}
