import type { SupabaseClient } from '@supabase/supabase-js';

/**
 * Scope-aware sign-out shared by AuthProvider and the integration suite.
 *
 * A local sign-out may report a revocation error after it has already removed
 * the local session; that is still a successful local sign-out. A global
 * sign-out must revoke other devices, so it never gets that fallback.
 */
export async function signOutWithClient(
  client: SupabaseClient,
  scope: 'local' | 'global',
): Promise<unknown | null> {
  const { error } = await client.auth.signOut({ scope });
  if (!error) return null;
  if (scope === 'local') {
    const { data, error: readError } = await client.auth.getSession();
    if (!readError && !data.session) return null;
  }
  return error;
}
