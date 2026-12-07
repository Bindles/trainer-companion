import type { SupabaseClient } from '@supabase/supabase-js';
import {
  MAX_CLOUD_BACKUPS,
  MAX_CLOUD_BACKUP_PAYLOAD_BYTES,
  type BackupPlatform,
  type CloudBackupSummary,
} from './backup';

export const CLOUD_BACKUP_TABLE = 'trainer_backups';

const META_COLUMNS =
  'id,created_at,schema_version,catalog_version,platform,box_count,party_count,payload_bytes';

export interface CloudBackupMeta {
  id: string;
  createdAt: number;
  schemaVersion: number;
  catalogVersion: string;
  platform: BackupPlatform;
  boxCount: number;
  partyCount: number;
  payloadBytes: number;
}

interface BackupRow {
  id?: unknown;
  created_at?: unknown;
  schema_version?: unknown;
  catalog_version?: unknown;
  platform?: unknown;
  box_count?: unknown;
  party_count?: unknown;
  payload_bytes?: unknown;
  payload?: unknown;
}

export class CloudBackupRequestError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'CloudBackupRequestError';
  }
}

function fail(error: { message?: string } | null): never {
  throw new CloudBackupRequestError(
    error?.message?.trim() || 'The cloud backup service could not complete that request.',
  );
}

function whole(value: unknown, fallback = 0): number {
  return typeof value === 'number' && Number.isFinite(value) ? Math.max(0, Math.round(value)) : fallback;
}

export function cloudBackupMetaFromRow(value: unknown): CloudBackupMeta | null {
  const row = value as BackupRow | null;
  if (!row || typeof row.id !== 'string' || !row.id) return null;
  const platform =
    row.platform === 'ios' || row.platform === 'android' || row.platform === 'web'
      ? row.platform
      : 'unknown';
  const createdAt = typeof row.created_at === 'string' ? Date.parse(row.created_at) : NaN;
  return {
    id: row.id,
    createdAt: Number.isFinite(createdAt) ? createdAt : 0,
    schemaVersion: whole(row.schema_version, 1),
    catalogVersion: typeof row.catalog_version === 'string' ? row.catalog_version : '',
    platform,
    boxCount: whole(row.box_count),
    partyCount: whole(row.party_count),
    payloadBytes: whole(row.payload_bytes),
  };
}

export async function listCloudBackups(
  client: SupabaseClient,
  limit = MAX_CLOUD_BACKUPS,
): Promise<CloudBackupMeta[]> {
  const { data, error } = await client
    .from(CLOUD_BACKUP_TABLE)
    .select(META_COLUMNS)
    .order('created_at', { ascending: false })
    .limit(Math.max(1, Math.min(100, limit)));
  if (error) fail(error);
  return (Array.isArray(data) ? data : [])
    .map(cloudBackupMetaFromRow)
    .filter((row): row is CloudBackupMeta => row !== null);
}

export async function uploadCloudBackup(
  client: SupabaseClient,
  input: {
    payload: string;
    payloadBytes: number;
    summary: CloudBackupSummary;
    schemaVersion: number;
    catalogVersion: string;
    platform: BackupPlatform;
  },
): Promise<CloudBackupMeta> {
  if (!input.payload || input.payload.length > MAX_CLOUD_BACKUP_PAYLOAD_BYTES) {
    throw new CloudBackupRequestError('This backup is too large to upload.');
  }
  const { data, error } = await client
    .from(CLOUD_BACKUP_TABLE)
    .insert({
      schema_version: input.schemaVersion,
      catalog_version: input.catalogVersion,
      platform: input.platform,
      box_count: input.summary.box,
      party_count: input.summary.parties,
      payload: input.payload,
      payload_bytes: input.payloadBytes,
    })
    .select(META_COLUMNS)
    .single();
  if (error) fail(error);
  const meta = cloudBackupMetaFromRow(data);
  if (!meta) throw new CloudBackupRequestError('The cloud service did not return the saved backup.');
  return meta;
}

export async function downloadCloudBackup(client: SupabaseClient, id: string): Promise<string> {
  const { data, error } = await client
    .from(CLOUD_BACKUP_TABLE)
    .select('payload')
    .eq('id', id)
    .single();
  if (error) fail(error);
  const payload = (data as BackupRow | null)?.payload;
  if (typeof payload !== 'string' || !payload) {
    throw new CloudBackupRequestError('The backup payload is missing.');
  }
  return payload;
}

export async function deleteCloudBackup(client: SupabaseClient, id: string): Promise<void> {
  const { error } = await client.from(CLOUD_BACKUP_TABLE).delete().eq('id', id);
  if (error) fail(error);
}

/**
 * Deleting without a filter is intentionally refused by Supabase. The user id
 * filter is also a second tenancy check on top of RLS; a client can only ever
 * match its own rows.
 */
export async function deleteAllCloudBackups(
  client: SupabaseClient,
  userId: string,
): Promise<void> {
  if (!userId) throw new CloudBackupRequestError('Sign in again to manage cloud backups.');
  const { error } = await client.from(CLOUD_BACKUP_TABLE).delete().eq('user_id', userId);
  if (error) fail(error);
}

/**
 * The database trigger enforces five rows per user. This client-side pass keeps
 * the list tidy without requiring the trigger result, and silently ignores a
 * prune failure because the just-created backup is still valid.
 */
export async function pruneCloudBackups(
  client: SupabaseClient,
  keep = MAX_CLOUD_BACKUPS,
): Promise<void> {
  try {
    const rows = await listCloudBackups(client, Math.max(keep + 20, 50));
    await Promise.all(rows.slice(keep).map((row) => deleteCloudBackup(client, row.id)));
  } catch {
    // Never turn a successful upload into a failure because pruning failed.
  }
}
