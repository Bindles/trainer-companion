import { createClient } from '@supabase/supabase-js';
import type { SupabaseClient } from '@supabase/supabase-js';

/**
 * Shared construction for the lazy relay client. Kept separate from the
 * platform loaders so the native one can install the URL polyfill before this
 * module (and @supabase/realtime-js) evaluates.
 *
 * No session is persisted here. The auth client under `src/auth` owns the
 * signed-in session; this client only carries the project key for Realtime.
 */
export function createRelayClient(url: string, key: string): SupabaseClient {
  return createClient(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}
