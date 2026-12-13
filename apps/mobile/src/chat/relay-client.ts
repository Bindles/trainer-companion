import type { SupabaseClient } from '@supabase/supabase-js';
import type { RelayEndpoint } from './relay-config';

/**
 * The relay client is loaded on demand so the startup bundle never contains
 * Supabase or its URL polyfill. It is intentionally separate from the sign-in
 * client: Realtime only needs the public key, and a trainer must be able to use
 * cross-device rooms without creating an account.
 *
 * No session is persisted here. The auth client under `src/auth` owns the
 * signed-in session; this client only carries the project key for Realtime.
 */

let cached: { id: string; promise: Promise<SupabaseClient> } | null = null;
const createdClients = new Set<SupabaseClient>();

function endpointId(endpoint: RelayEndpoint): string {
  return `${endpoint.url}\u0000${endpoint.key}`;
}

export function loadRelayClient(endpoint: RelayEndpoint): Promise<SupabaseClient> {
  const id = endpointId(endpoint);
  if (cached?.id === id) return cached.promise;
  // The platform loader installs the URL polyfill on native before Supabase's
  // Realtime client evaluates. Web and tests resolve the loader without it.
  const promise = import('./relay-loader')
    .then(({ createRelayClient }) => {
      const client = createRelayClient(endpoint.url, endpoint.key);
      createdClients.add(client);
      return client;
    })
    .catch((error) => {
      // A transient chunk-load failure must not poison every later attempt.
      if (cached?.id === id) cached = null;
      throw error;
    });
  cached = { id, promise };
  return promise;
}

/** Drop cached clients when the endpoint changes or the user removes it. */
export function forgetRelayClient(): void {
  cached = null;
  for (const client of createdClients) {
    void client.removeAllChannels().catch(() => undefined);
  }
  createdClients.clear();
}

export interface RelayProbeResult {
  ok: boolean;
  error?: string;
}

/**
 * Opens and joins a throwaway Realtime channel. This is the same connection the
 * rooms use, so a successful probe proves the URL, key and Realtime service
 * work together — not merely that a URL is well formed.
 */
export async function probeRelay(
  endpoint: RelayEndpoint,
  timeoutMs = 12_000,
): Promise<RelayProbeResult> {
  let client: SupabaseClient;
  try {
    // A probe is throwaway: use a fresh client instead of the room client so
    // testing several endpoints cannot leave the room connection behind or
    // grow the shared client cache.
    const { createRelayClient } = await import('./relay-loader');
    client = createRelayClient(endpoint.url, endpoint.key);
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : 'The relay client could not be loaded.',
    };
  }

  return new Promise<RelayProbeResult>((resolve) => {
    let settled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let channel: ReturnType<SupabaseClient['channel']> | null = null;
    const finish = (result: RelayProbeResult) => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      void client.removeAllChannels().finally(() => client.realtime.disconnect());
      resolve(result);
    };
    try {
      channel = client.channel(`trainer-companion-setup-${Date.now().toString(36)}`, {
        config: { broadcast: { self: true } },
      });
      timer = setTimeout(
        () =>
          finish({
            ok: false,
            error:
              'The relay did not answer in time. Check the project URL, the key, and that Realtime is enabled for the project.',
          }),
        timeoutMs,
      );
      channel.subscribe((status) => {
        if (status === 'SUBSCRIBED') finish({ ok: true });
        else if (status === 'CHANNEL_ERROR') {
          finish({
            ok: false,
            error:
              'The project refused the Realtime connection. Check that the key is the publishable/anon key and that Realtime is enabled.',
          });
        } else if (status === 'TIMED_OUT') {
          finish({ ok: false, error: 'The Realtime connection timed out. Try again on a different network.' });
        } else if (status === 'CLOSED') {
          finish({ ok: false, error: 'The Realtime connection closed before it was ready. Try again.' });
        }
      });
    } catch (error) {
      finish({
        ok: false,
        error: error instanceof Error ? error.message : 'The relay connection could not be started.',
      });
    }
  });
}
