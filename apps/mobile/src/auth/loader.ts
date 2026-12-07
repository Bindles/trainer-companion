import 'react-native-url-polyfill/auto';
import { Platform } from 'react-native';
import { createClient } from '@supabase/supabase-js';
import type { SupabaseClient } from '@supabase/supabase-js';
import { authConfig, authConfigured } from './config';
import { authStorage } from './storage';

let clientPromise: Promise<SupabaseClient | null> | null = null;

/**
 * Load Supabase on demand, once. This module is the asynchronous chunk: the
 * URL polyfill and the Supabase client are imported here, never at startup.
 */
export function loadSupabaseClient(): Promise<SupabaseClient | null> {
  if (!authConfigured) return Promise.resolve(null);
  if (clientPromise) return clientPromise;

  clientPromise = Promise.resolve()
    .then(() => {
      const client = createClient(authConfig.url, authConfig.key, {
        auth: {
          storage: authStorage,
          storageKey: authConfig.storageKey,
          autoRefreshToken: true,
          persistSession: true,
          // Web OAuth is a full-page redirect; native uses the PKCE callback
          // URL supplied to the in-app browser instead.
          detectSessionInUrl: Platform.OS === 'web',
          flowType: 'pkce',
        },
      });
      return client;
    })
    .catch((error) => {
      // A transient chunk or configuration failure should not poison every
      // later sign-in attempt.
      clientPromise = null;
      throw error;
    });

  return clientPromise;
}
