import { kv } from '../platform/kv';
import { validateRelayEndpoint, type RelayEndpoint } from './relay-config';

/**
 * Device-local relay credentials. Deliberately outside the settings snapshot:
 * a backup/export must not carry the project configuration to another device,
 * and clearing local data removes it like any other local preference.
 *
 * The key is public client configuration, but it is still stored out of the
 * app's normal backup path so a shared JSON export cannot silently reconfigure
 * somebody else's relay.
 */
export const RELAY_STORAGE_KEY = 'social-relay';
export const RELAY_LOCAL_ONLY_KEY = 'social-relay-local-only';

export async function readStoredRelayEndpoint(): Promise<RelayEndpoint | null> {
  const raw = await kv.read(RELAY_STORAGE_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as { url?: unknown; key?: unknown } | null;
    const result = validateRelayEndpoint(String(parsed?.url ?? ''), String(parsed?.key ?? ''));
    return result.ok ? result.endpoint : null;
  } catch {
    return null;
  }
}

export async function writeStoredRelayEndpoint(endpoint: RelayEndpoint): Promise<void> {
  await kv.write(RELAY_STORAGE_KEY, JSON.stringify({ url: endpoint.url, key: endpoint.key }));
}

export async function readRelayLocalOnly(): Promise<boolean> {
  return (await kv.read(RELAY_LOCAL_ONLY_KEY)) === '1';
}

export async function writeRelayLocalOnly(): Promise<void> {
  await kv.write(RELAY_LOCAL_ONLY_KEY, '1');
}

export async function clearRelayLocalOnly(): Promise<void> {
  await kv.remove(RELAY_LOCAL_ONLY_KEY);
}

/** Removing the custom endpoint also returns the device to the build default. */
export async function clearStoredRelayEndpoint(): Promise<void> {
  await kv.remove(RELAY_STORAGE_KEY);
  await kv.remove(RELAY_LOCAL_ONLY_KEY);
}
