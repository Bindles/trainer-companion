import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { EMPTY_FLAGS, type Catalogue, type OwnedPokemon, type PartySlot } from '@pt/engine';
import { signOutWithClient } from '../src/auth/sign-out';
import { decodeCloudBackup, encodeCloudBackup } from '../src/cloud/backup';
import { restorePortableCloudBackup } from '../src/cloud/restore';
import {
  CLOUD_BACKUP_TABLE,
  deleteAllCloudBackups,
  downloadCloudBackup,
  listCloudBackups,
  uploadCloudBackup,
} from '../src/cloud/client';
import { createMemoryRepository } from '../src/db/memory';
import type { SavedParty, ScanRecord } from '../src/db/types';
import { defaultSettings } from '../src/settings';

/**
 * These tests are intentionally opt-in: the normal suite must run offline and
 * without a database. Start a local Supabase stack, apply
 * infra/supabase/migrations/0001_trainer_backups.sql, then run:
 *
 *   SUPABASE_INTEGRATION=1 \
 *   SUPABASE_TEST_URL=http://127.0.0.1:54321 \
 *   SUPABASE_TEST_ANON_KEY=... \
 *   SUPABASE_TEST_SERVICE_ROLE_KEY=... \
 *   npm run test:supabase
 *
 * The service-role key is used only by this test to create and clean up users;
 * every row operation under test uses the public anon key and a user session.
 */
const SUPABASE_URL = (process.env.SUPABASE_TEST_URL ?? '').replace(/\/+$/, '');
const ANON_KEY = process.env.SUPABASE_TEST_ANON_KEY ?? '';
const SERVICE_ROLE_KEY = process.env.SUPABASE_TEST_SERVICE_ROLE_KEY ?? '';

const CLIENT_OPTIONS = {
  auth: {
    persistSession: false,
    autoRefreshToken: false,
    detectSessionInUrl: false,
  },
} as const;

const mon: OwnedPokemon = {
  id: 'integration-p1',
  formId: 'venusaur',
  nickname: 'Integration Venusaur',
  cp: 2500,
  levelX2: 51,
  ivAtk: 15,
  ivDef: 15,
  ivSta: 15,
  fastMove: 'vine-whip',
  chargedMove: 'frenzy-plant',
  caughtAt: 1,
  flags: { ...EMPTY_FLAGS, shiny: true },
  tags: ['raid'],
  notes: 'integration',
  scanId: null,
  thumbnailUri: 'file:///device-only-crop.jpg',
  createdAt: 10,
  updatedAt: 20,
  deletedAt: null,
};

const slot: PartySlot = {
  pokemonId: mon.id,
  formId: mon.formId,
  levelX2: mon.levelX2,
  fastMove: 'vine-whip',
  chargedMove: 'frenzy-plant',
  dps: 10,
  tdo: 500,
  damageShare: 0.4,
  ivs: { atk: 15, def: 15, sta: 15 },
  cp: 2500,
  powerUpDust: 1000,
  powerUpCandy: 10,
  powerUpXl: 0,
  reasons: ['bulk'],
};

const party: SavedParty = {
  id: 'integration-party',
  name: 'Integration grass crew',
  bossFormId: 'kyogre',
  config: {
    preset: 'party_of_3',
    lobby: {
      players: 1,
      remote: false,
      friendship: 'best',
      partySize: 1,
      partyPower: false,
      megaFormId: null,
      megaLevel: 0,
      weather: 'none',
      dodge: 'none',
      remotePenalty: 0.9,
    },
    mode: 'max_dps',
    filters: { allowShadow: false, requireOwnedMoves: false, keepOneEach: false },
  },
  pokemonIds: [mon.id],
  slots: [slot],
  frozenAt: null,
  createdAt: 10,
  updatedAt: 20,
  deletedAt: null,
};

const scan: ScanRecord = {
  id: 'integration-scan',
  createdAt: 1,
  platform: 'web',
  profileId: null,
  status: 'ok',
  raw: '',
  result: {} as ScanRecord['result'],
};

function settings() {
  const base = defaultSettings();
  return {
    ...base,
    profile: { ...base.profile, displayName: 'Integration Trainer', handle: 'integration.trainer' },
    language: 'en' as const,
  };
}

function backup() {
  return encodeCloudBackup({
    box: [mon],
    parties: [party],
    settings: settings(),
    platform: 'web',
    catalogVersion: 'integration-bundle',
    createdAt: 123,
  });
}

let admin: SupabaseClient;
const createdUserIds: string[] = [];

async function createUser(label: string) {
  const email = `tc-${label}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.com`;
  const password = 'correct-horse-battery-staple';
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: `Integration ${label}` },
  });
  if (error || !data.user) throw new Error(`Could not create ${label} user: ${error?.message ?? 'no user'}`);
  createdUserIds.push(data.user.id);
  return { id: data.user.id, email, password };
}

async function signIn(user: { email: string; password: string }) {
  const client = createClient(SUPABASE_URL, ANON_KEY, CLIENT_OPTIONS);
  const { error } = await client.auth.signInWithPassword({
    email: user.email,
    password: user.password,
  });
  if (error) throw new Error(`Could not sign in ${user.email}: ${error.message}`);
  return client;
}

describe('local Supabase integration', () => {
  beforeAll(() => {
    if (!SUPABASE_URL || !ANON_KEY || !SERVICE_ROLE_KEY) {
      throw new Error(
        'SUPABASE_INTEGRATION=1 requires SUPABASE_TEST_URL, SUPABASE_TEST_ANON_KEY and SUPABASE_TEST_SERVICE_ROLE_KEY.',
      );
    }
    let parsed: URL;
    try {
      parsed = new URL(SUPABASE_URL);
    } catch {
      throw new Error('SUPABASE_TEST_URL must be a valid URL.');
    }
    const loopback =
      parsed.hostname === 'localhost' ||
      parsed.hostname === '127.0.0.1' ||
      parsed.hostname === '::1' ||
      parsed.hostname === '[::1]';
    if (!loopback) {
      throw new Error(
        'Refusing to run destructive integration tests against a non-local Supabase URL. Use localhost or 127.0.0.1.',
      );
    }
    admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, CLIENT_OPTIONS);
  });

  afterAll(async () => {
    if (!admin) return;
    await Promise.all(
      createdUserIds.map((id) => admin.auth.admin.deleteUser(id).catch(() => undefined)),
    );
  });

  it('enforces owner-only select, insert and delete for two users', async () => {
    const first = await createUser('owner');
    const second = await createUser('other');
    const firstClient = await signIn(first);
    const secondClient = await signIn(second);

    const saved = backup();
    const uploaded = await uploadCloudBackup(firstClient, {
      payload: saved.payload,
      payloadBytes: saved.payloadBytes,
      summary: saved.summary,
      schemaVersion: 1,
      catalogVersion: 'integration-bundle',
      platform: 'web',
    });
    expect(uploaded.boxCount).toBe(1);
    expect((await listCloudBackups(firstClient)).map((row) => row.id)).toContain(uploaded.id);

    // The other signed-in user sees an ordinary empty list, not the owner's row.
    expect(await listCloudBackups(secondClient)).toEqual([]);
    await expect(downloadCloudBackup(secondClient, uploaded.id)).rejects.toThrow();

    // A client cannot create a row owned by another user, even by sending user_id.
    const crossInsert = await secondClient.from(CLOUD_BACKUP_TABLE).insert({
      user_id: first.id,
      schema_version: 1,
      catalog_version: 'integration-bundle',
      platform: 'web',
      box_count: 1,
      party_count: 0,
      payload: saved.payload,
      payload_bytes: saved.payloadBytes,
    });
    expect(crossInsert.error).not.toBeNull();

    // Snapshots are immutable: authenticated has no update grant.
    const update = await firstClient
      .from(CLOUD_BACKUP_TABLE)
      .update({ payload: 'tampered' })
      .eq('id', uploaded.id);
    expect(update.error).not.toBeNull();

    // RLS hides another user's delete; it is a no-op rather than a cross-account write.
    await secondClient.from(CLOUD_BACKUP_TABLE).delete().eq('id', uploaded.id);
    expect((await listCloudBackups(firstClient)).map((row) => row.id)).toContain(uploaded.id);

    const anon = createClient(SUPABASE_URL, ANON_KEY, CLIENT_OPTIONS);
    expect((await anon.from(CLOUD_BACKUP_TABLE).select('id')).error).not.toBeNull();
    expect(
      (
        await anon.from(CLOUD_BACKUP_TABLE).insert({
          schema_version: 1,
          catalog_version: 'integration-bundle',
          platform: 'web',
          box_count: 0,
          party_count: 0,
          payload: 'abc',
          payload_bytes: 3,
        })
      ).error,
    ).not.toBeNull();

    // Bulk delete is owner-scoped too: the second account's row must survive.
    await uploadCloudBackup(secondClient, {
      payload: saved.payload,
      payloadBytes: saved.payloadBytes,
      summary: saved.summary,
      schemaVersion: 1,
      catalogVersion: 'integration-bundle-other',
      platform: 'web',
    });
    await deleteAllCloudBackups(firstClient, first.id);
    expect(await listCloudBackups(firstClient)).toEqual([]);
    expect(await listCloudBackups(secondClient)).toHaveLength(1);
  });

  it('caps each account at five snapshots without affecting another account', async () => {
    const first = await createUser('prune-a');
    const second = await createUser('prune-b');
    const firstClient = await signIn(first);
    const secondClient = await signIn(second);
    const saved = backup();

    for (let index = 0; index < 6; index += 1) {
      await uploadCloudBackup(firstClient, {
        payload: saved.payload,
        payloadBytes: saved.payloadBytes,
        summary: saved.summary,
        schemaVersion: 1,
        catalogVersion: `integration-bundle-${index}`,
        platform: 'web',
      });
    }
    await uploadCloudBackup(secondClient, {
      payload: saved.payload,
      payloadBytes: saved.payloadBytes,
      summary: saved.summary,
      schemaVersion: 1,
      catalogVersion: 'integration-bundle-other',
      platform: 'web',
    });

    expect(await listCloudBackups(firstClient)).toHaveLength(5);
    expect(await listCloudBackups(secondClient)).toHaveLength(1);
  });

  it('round-trips a real backup and restores only portable fields plus local identity', async () => {
    const owner = await createUser('restore');
    const client = await signIn(owner);
    const saved = backup();
    expect(saved.envelope.data.settings.profile.localId).toBe('');
    const uploaded = await uploadCloudBackup(client, {
      payload: saved.payload,
      payloadBytes: saved.payloadBytes,
      summary: saved.summary,
      schemaVersion: 1,
      catalogVersion: 'integration-bundle',
      platform: 'web',
    });

    const payload = await downloadCloudBackup(client, uploaded.id);
    const decoded = decodeCloudBackup(payload);
    expect(decoded.data.box).toHaveLength(1);
    expect(decoded.data.box[0]?.nickname).toBe('Integration Venusaur');
    expect(decoded.data.box[0]?.thumbnailUri).toBeNull();
    expect(decoded.data.parties[0]?.name).toBe('Integration grass crew');
    expect(decoded.data.settings.profile.displayName).toBe('Integration Trainer');

    // Exercise the exact repository restore function used by the store, with a
    // full local scan window and non-portable local state around it.
    const repo = await createMemoryRepository({} as Catalogue, { seedDemo: false, now: 1 });
    await repo.savePokemon({ ...mon, thumbnailUri: 'file:///this-device-crop.jpg' });
    await repo.saveSettings({
      ...settings(),
      profile: { ...settings().profile, localId: 'this-device' },
      social: {
        friends: [
          {
            id: 'friend-1',
            name: 'Misty',
            trainerCode: '123456789012',
            team: 'mystic',
            note: '',
            addedAt: 1,
            lastRoomId: null,
          },
        ],
      },
    });
    for (let index = 0; index < 500; index += 1) {
      await repo.saveScan({ ...scan, id: `integration-scan-${index}`, createdAt: index });
    }
    await repo.saveEntitlement({ plan: 'annual', expiresAt: null, source: 'promo' });
    const before = await repo.exportSnapshot();

    const restored = await restorePortableCloudBackup(repo, decoded.data);
    const after = await repo.exportSnapshot();
    expect(restored.box[0]?.nickname).toBe('Integration Venusaur');
    // The same device keeps its local crop and chat identity.
    expect(restored.box[0]?.thumbnailUri).toBe('file:///this-device-crop.jpg');
    expect(restored.settings.profile.localId).toBe('this-device');
    // The raid circle is device-local and is not replaced by the backup.
    expect(restored.settings.social.friends.map((friend) => friend.name)).toEqual(['Misty']);
    expect(after.box.map((entry) => entry.id)).toEqual([mon.id]);
    expect(after.parties.map((entry) => entry.id)).toEqual([party.id]);
    expect(after.scans).toHaveLength(500);
    expect(after.chat).toEqual(before.chat);
    expect(after.entitlement).toEqual(before.entitlement);

    await deleteAllCloudBackups(client, owner.id);
    expect(await listCloudBackups(client)).toEqual([]);
  });

  it('global sign-out revokes another session; local sign-out leaves it valid', async () => {
    const globalUser = await createUser('global');
    const globalA = await signIn(globalUser);
    const globalB = await signIn(globalUser);
    const globalBRefresh = (await globalB.auth.getSession()).data.session?.refresh_token;
    expect(globalBRefresh).toBeTruthy();

    expect(await signOutWithClient(globalA, 'global')).toBeNull();
    const revoked = await globalB.auth.refreshSession({ refresh_token: globalBRefresh! });
    expect(revoked.error).not.toBeNull();

    const localUser = await createUser('local');
    const localA = await signIn(localUser);
    const localB = await signIn(localUser);
    const localBRefresh = (await localB.auth.getSession()).data.session?.refresh_token;
    expect(localBRefresh).toBeTruthy();

    expect(await signOutWithClient(localA, 'local')).toBeNull();
    const stillValid = await localB.auth.refreshSession({ refresh_token: localBRefresh! });
    expect(stillValid.error).toBeNull();
    expect(stillValid.data.session).not.toBeNull();
  });
});
