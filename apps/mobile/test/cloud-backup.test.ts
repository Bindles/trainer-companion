import { describe, expect, it } from 'vitest';
import { EMPTY_FLAGS, type Catalogue, type OwnedPokemon, type PartySlot } from '@pt/engine';
import { addBoxHistory } from '../src/box-history';
import type { PortableSnapshot, SavedParty, ScanRecord } from '../src/db/types';
import { createMemoryRepository } from '../src/db/memory';
import { defaultSettings } from '../src/settings';
import {
  CLOUD_BACKUP_VERSION,
  CloudBackupError,
  MAX_CLOUD_BACKUP_PAYLOAD_BYTES,
  backupToPortableSnapshot,
  base64ToBytes,
  bytesToBase64,
  cloudBackupAccess,
  decodeCloudBackup,
  encodeCloudBackup,
  sanitizeCloudPokemon,
  validateCloudBackupEnvelope,
} from '../src/cloud/backup';

const mon: OwnedPokemon = {
  id: 'p1',
  formId: 'venusaur',
  nickname: null,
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
  notes: 'keep',
  scanId: null,
  thumbnailUri: 'file:///device-only-crop.jpg',
  createdAt: 10,
  updatedAt: 20,
  deletedAt: null,
};

const slot: PartySlot = {
  pokemonId: 'p1',
  formId: 'venusaur',
  levelX2: 51,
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
  id: 'party-1',
  name: 'Grass crew',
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
  pokemonIds: ['p1'],
  slots: [slot],
  frozenAt: null,
  createdAt: 10,
  updatedAt: 20,
  deletedAt: null,
};

const scan: ScanRecord = {
  id: 'scan-1',
  createdAt: 30,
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
    profile: { ...base.profile, displayName: 'Ash Ketchum', handle: 'ashketchum' },
    language: 'en' as const,
  };
}

function encode(overrides: Partial<Parameters<typeof encodeCloudBackup>[0]> = {}) {
  return encodeCloudBackup({
    box: [mon],
    parties: [party],
    settings: settings(),
    platform: 'web',
    catalogVersion: 'bundle.v1',
    createdAt: 123,
    ...overrides,
  });
}

describe('cloud backup codec', () => {
  it('round-trips the box, parties and settings and drops device-local crops', () => {
    const encoded = encode();
    expect(encoded.summary).toEqual({ box: 1, parties: 1 });
    expect(encoded.payloadBytes).toBe(encoded.payload.length);
    // The stable device/chat identity is never uploaded; restore keeps the local one.
    expect(encoded.envelope.data.settings.profile.localId).toBe('');

    const decoded = decodeCloudBackup(encoded.payload);
    expect(decoded.version).toBe(CLOUD_BACKUP_VERSION);
    expect(decoded.createdAt).toBe(123);
    expect(decoded.catalogVersion).toBe('bundle.v1');
    expect(decoded.data.box).toHaveLength(1);
    expect(decoded.data.box[0]).toMatchObject({
      id: 'p1',
      formId: 'venusaur',
      cp: 2500,
      ivAtk: 15,
      thumbnailUri: null,
      flags: { shiny: true },
    });
    expect(decoded.data.parties[0]).toMatchObject({
      name: 'Grass crew',
      pokemonIds: ['p1'],
      slots: [{ pokemonId: 'p1', cp: 2500 }],
    });
    expect(decoded.data.settings.profile.displayName).toBe('Ash Ketchum');
  });

  it('rejects malformed party configs instead of casting them into the engine', () => {
    const envelope = encode().envelope;
    const original = envelope.data.parties[0]!;
    const withLobby = (patch: Record<string, unknown>) => ({
      ...envelope,
      data: {
        ...envelope.data,
        parties: [
          {
            ...original,
            config: {
              ...original.config,
              lobby: { ...original.config.lobby, ...patch },
            },
          },
        ],
      },
    });

    expect(() => validateCloudBackupEnvelope(withLobby({ players: 'many' }))).toThrow(
      CloudBackupError,
    );
    expect(() => validateCloudBackupEnvelope(withLobby({ remotePenalty: 4 }))).toThrow(
      CloudBackupError,
    );
    expect(() =>
      validateCloudBackupEnvelope({
        ...envelope,
        data: {
          ...envelope.data,
          parties: [{ ...original, config: { ...original.config, mode: 'not-a-mode' } }],
        },
      }),
    ).toThrow(CloudBackupError);
    expect(() =>
      validateCloudBackupEnvelope({
        ...envelope,
        data: {
          ...envelope.data,
          parties: [{ ...original, config: { ...original.config, filters: 'not-an-object' } }],
        },
      }),
    ).toThrow(CloudBackupError);

    const withSlot = (patch: Record<string, unknown>) => ({
      ...envelope,
      data: {
        ...envelope.data,
        parties: [{ ...original, slots: [{ ...original.slots[0]!, ...patch }] }],
      },
    });
    expect(() => validateCloudBackupEnvelope(withSlot({ dps: -5 }))).toThrow(CloudBackupError);
    expect(() => validateCloudBackupEnvelope(withSlot({ damageShare: 2 }))).toThrow(
      CloudBackupError,
    );

    // A backup written before weather/dodge/mega fields existed gets safe defaults.
    const legacy = validateCloudBackupEnvelope(
      withLobby({ megaLevel: undefined, weather: undefined, dodge: undefined, remotePenalty: undefined }),
    );
    expect(legacy.data.parties[0]?.config.lobby).toMatchObject({
      megaLevel: 0,
      weather: 'none',
      dodge: 'none',
      remotePenalty: 0.9,
    });
  });

  it('does not carry deleted records or a local export format', () => {
    const encoded = encode({
      box: [mon, { ...mon, id: 'p2', deletedAt: 50 }],
      parties: [party, { ...party, id: 'party-2', deletedAt: 50 }],
    });
    const decoded = decodeCloudBackup(encoded.payload);
    expect(decoded.data.box.map((entry) => entry.id)).toEqual(['p1']);
    expect(decoded.data.parties.map((entry) => entry.id)).toEqual(['party-1']);
    expect(decoded.format).toBe('trainer-companion-cloud-backup');
  });

  it('rejects a corrupt payload instead of half-importing it', () => {
    expect(() => decodeCloudBackup('not base64!!')).toThrow(CloudBackupError);
    expect(() => decodeCloudBackup('AAAA')).toThrow(/decompress|read/i);
    expect(() => decodeCloudBackup('A'.repeat(MAX_CLOUD_BACKUP_PAYLOAD_BYTES + 4))).toThrow(
      /larger/i,
    );
  });

  it('refuses a newer schema', () => {
    expect(() =>
      validateCloudBackupEnvelope({
        format: 'trainer-companion-cloud-backup',
        version: 99,
        data: { box: [], parties: [], settings: {} },
      }),
    ).toThrow(/newer version/i);
  });

  it('refuses malformed Pokémon and party records with a typed error', () => {
    expect(() => sanitizeCloudPokemon({ ...mon, cp: '2500' })).toThrow(CloudBackupError);
    expect(() =>
      validateCloudBackupEnvelope({
        format: 'trainer-companion-cloud-backup',
        version: 1,
        data: { box: [mon], parties: [{ id: 'x', name: 'broken' }], settings: {} },
      }),
    ).toThrow(/party/i);
  });

  it('keeps other trainers’ codes out of the cloud payload', () => {
    const encoded = encodeCloudBackup({
      box: [],
      parties: [],
      settings: {
        ...settings(),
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
      },
      platform: 'web',
      catalogVersion: 'test',
    });
    const decoded = decodeCloudBackup(encoded.payload);
    expect(decoded.data.settings.social.friends).toEqual([]);
  });

  it('keeps the local hunt wishlist out of the cloud and preserves it on restore', () => {
    const hunt = { dex: 25, variant: 'shiny' as const, found: false, addedAt: 1 };
    const encoded = encode({ settings: { ...settings(), hunts: [hunt] } });
    expect(encoded.envelope.data.settings.hunts).toEqual([]);

    const current: PortableSnapshot = {
      box: [],
      parties: [],
      settings: { ...settings(), hunts: [hunt] },
    };
    const restored = backupToPortableSnapshot(decodeCloudBackup(encoded.payload).data, current);
    expect(restored.settings.hunts).toEqual([hunt]);
  });

  it('keeps event checklist progress local and preserves it on restore', () => {
    const done = ['winter-event/bonus:0'];
    const encoded = encode({ settings: { ...settings(), eventChecklistDone: done } });
    expect(encoded.envelope.data.settings.eventChecklistDone).toEqual([]);

    const current: PortableSnapshot = {
      box: [],
      parties: [],
      settings: { ...settings(), eventChecklistDone: done },
    };
    const restored = backupToPortableSnapshot(decodeCloudBackup(encoded.payload).data, current);
    expect(restored.settings.eventChecklistDone).toEqual(done);
  });

  it('keeps box history local and clears it on a cloud restore', () => {
    const history = addBoxHistory(
      [],
      'edit',
      [{ pokemonId: mon.id, before: { ...mon, ivAtk: 10 }, after: mon }],
      50,
    );
    const current: PortableSnapshot = {
      box: [mon],
      parties: [],
      settings: { ...settings(), boxHistory: history },
    };
    const encoded = encode({ settings: current.settings });
    expect(encoded.envelope.data.settings.boxHistory).toEqual([]);

    const decoded = decodeCloudBackup(encoded.payload);
    const restored = backupToPortableSnapshot(decoded.data, current);
    expect(restored.settings.boxHistory).toEqual([]);
  });

  it('keeps Pro alert rules local and clears them on a cloud restore', () => {
    const rules = [
      { id: 'rule-boss', kind: 'boss' as const, formId: 'garchomp', createdAt: 100 },
      { id: 'rule-weather', kind: 'weather' as const, type: 'water' as const, createdAt: 200 },
    ];
    const current: PortableSnapshot = {
      box: [],
      parties: [],
      settings: { ...settings(), alertRules: rules },
    };
    const encoded = encode({ settings: current.settings });
    expect(encoded.envelope.data.settings.alertRules).toEqual([]);

    const decoded = decodeCloudBackup(encoded.payload);
    const restored = backupToPortableSnapshot(decoded.data, current);
    expect(restored.settings.alertRules).toEqual([]);
  });

  it('round-trips binary bytes through base64', () => {
    const bytes = Uint8Array.from({ length: 257 }, (_, index) => index % 256);
    expect(Array.from(base64ToBytes(bytesToBase64(bytes)))).toEqual(Array.from(bytes));
    expect(base64ToBytes(bytesToBase64(Uint8Array.of(1, 2, 3)))).toEqual(Uint8Array.of(1, 2, 3));
  });

  it('builds only portable fields while keeping local crops and identity', () => {
    const current: PortableSnapshot = {
      box: [
        { ...mon, id: 'old' },
        { ...mon, id: 'p1', thumbnailUri: 'file:///local-p1.png' },
      ],
      parties: [],
      settings: {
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
      },
    };
    const restored = backupToPortableSnapshot(decodeCloudBackup(encode().payload).data, current);
    expect(restored.box.map((entry) => entry.id)).toEqual(['p1']);
    expect(restored.parties.map((entry) => entry.id)).toEqual(['party-1']);
    // The raid circle never leaves the device, even when settings are restored.
    expect(restored.settings.social.friends.map((friend) => friend.name)).toEqual(['Misty']);
    // Same-device crops and the device's chat identity survive a restore.
    expect(restored.box[0]?.thumbnailUri).toBe('file:///local-p1.png');
    expect(restored.settings.profile.localId).toBe('this-device');
  });

  it('replaces only the portable tables, preserving a full local scan window, chat and entitlement', async () => {
    const repo = await createMemoryRepository({} as Catalogue, { seedDemo: false, now: 1 });
    for (let index = 0; index < 500; index += 1) {
      await repo.saveScan({ ...scan, id: `scan-${index}`, createdAt: index });
    }
    await repo.saveEntitlement({ plan: 'annual', expiresAt: null, source: 'promo' });
    const before = await repo.exportSnapshot();

    const restored = await repo.replacePortable((current) => ({
      box: [mon],
      parties: [party],
      settings: current.settings,
    }));
    const after = await repo.exportSnapshot();

    expect(restored.box.map((entry) => entry.id)).toEqual(['p1']);
    expect(after.box.map((entry) => entry.id)).toEqual(['p1']);
    expect(after.parties.map((entry) => entry.id)).toEqual(['party-1']);
    expect(after.scans).toHaveLength(500);
    expect(after.chat).toEqual(before.chat);
    expect(after.entitlement).toEqual(before.entitlement);
  });
});

describe('cloud backup gates', () => {
  it('requires configuration and sign-in, but not a local Pro flag', () => {
    expect(cloudBackupAccess({ configured: false, signedIn: true })).toBe('not_configured');
    expect(cloudBackupAccess({ configured: true, signedIn: false })).toBe('signed_out');
    expect(cloudBackupAccess({ configured: true, signedIn: true })).toBe('ready');
  });
});
