import { describe, expect, it } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  CloudBackupRequestError,
  cloudBackupMetaFromRow,
  deleteAllCloudBackups,
  deleteCloudBackup,
  downloadCloudBackup,
  listCloudBackups,
  uploadCloudBackup,
} from '../src/cloud/client';

interface Call {
  method: string;
  args: unknown[];
}

function fakeClient(result: { data: unknown; error: { message?: string } | null }) {
  const calls: Call[] = [];
  const builder: Record<string, unknown> = {};
  for (const method of ['select', 'insert', 'delete', 'eq', 'order', 'limit']) {
    builder[method] = (...args: unknown[]) => {
      calls.push({ method, args });
      return builder;
    };
  }
  builder.single = () => Promise.resolve(result);
  builder.then = (
    resolve: (value: unknown) => unknown,
    reject?: (reason: unknown) => unknown,
  ) => Promise.resolve(result).then(resolve, reject);
  const client = {
    from: (table: string) => {
      calls.push({ method: 'from', args: [table] });
      return builder;
    },
  } as unknown as SupabaseClient;
  return { client, calls };
}

const row = {
  id: 'backup-1',
  created_at: '2026-12-03T12:00:00.000Z',
  schema_version: 1,
  catalog_version: 'bundle.v1',
  platform: 'web',
  box_count: 12,
  party_count: 2,
  payload_bytes: 1234,
};

describe('cloud backup rows', () => {
  it('maps a PostgREST row and tolerates a bad timestamp', () => {
    expect(cloudBackupMetaFromRow(row)).toMatchObject({
      id: 'backup-1',
      createdAt: Date.parse('2026-12-03T12:00:00.000Z'),
      boxCount: 12,
      partyCount: 2,
      payloadBytes: 1234,
      platform: 'web',
    });
    expect(cloudBackupMetaFromRow({ ...row, created_at: 'not a date' })?.createdAt).toBe(0);
    expect(cloudBackupMetaFromRow({})).toBeNull();
    expect(cloudBackupMetaFromRow({ ...row, platform: 'windows' })?.platform).toBe('unknown');
  });
});

describe('cloud backup queries', () => {
  it('lists newest first and filters invalid rows', async () => {
    const { client, calls } = fakeClient({ data: [row, { id: '' }], error: null });
    const rows = await listCloudBackups(client);
    expect(rows).toHaveLength(1);
    expect(calls.map((call) => call.method)).toEqual(['from', 'select', 'order', 'limit']);
    expect(calls[0]?.args[0]).toBe('trainer_backups');
    expect(calls[2]?.args).toEqual(['created_at', { ascending: false }]);
  });

  it('inserts a snapshot without a client-supplied owner', async () => {
    const { client, calls } = fakeClient({ data: row, error: null });
    const saved = await uploadCloudBackup(client, {
      payload: 'abc',
      payloadBytes: 3,
      summary: { box: 12, parties: 2 },
      schemaVersion: 1,
      catalogVersion: 'bundle.v1',
      platform: 'web',
    });
    expect(saved.id).toBe('backup-1');
    const insert = calls.find((call) => call.method === 'insert');
    expect(insert?.args[0]).toMatchObject({
      box_count: 12,
      party_count: 2,
      payload: 'abc',
      payload_bytes: 3,
      schema_version: 1,
    });
    expect(insert?.args[0]).not.toHaveProperty('user_id');
  });

  it('downloads the payload by id', async () => {
    const { client, calls } = fakeClient({ data: { payload: 'encoded' }, error: null });
    await expect(downloadCloudBackup(client, 'backup-1')).resolves.toBe('encoded');
    expect(calls.find((call) => call.method === 'eq')?.args).toEqual(['id', 'backup-1']);
  });

  it('surfaces Supabase errors and requires a signed-in user for bulk delete', async () => {
    const failed = fakeClient({ data: null, error: { message: 'permission denied' } });
    await expect(listCloudBackups(failed.client)).rejects.toBeInstanceOf(CloudBackupRequestError);
    await expect(deleteAllCloudBackups(failed.client, '')).rejects.toThrow(/Sign in/i);

    const deleted = fakeClient({ data: null, error: null });
    await deleteCloudBackup(deleted.client, 'backup-1');
    expect(deleted.calls.find((call) => call.method === 'delete')).toBeTruthy();

    const deletedAll = fakeClient({ data: null, error: null });
    await deleteAllCloudBackups(deletedAll.client, 'user-1');
    expect(deletedAll.calls.find((call) => call.method === 'eq')?.args).toEqual([
      'user_id',
      'user-1',
    ]);
  });
});
