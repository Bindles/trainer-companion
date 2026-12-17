import { gzipSync, gunzipSync, strFromU8, strToU8 } from 'fflate';
import type { OwnedPokemon, PartySlot, PokemonFlags } from '@pt/engine';
import type { PortableSnapshot, SavedParty } from '../db/types';
import { mergeSettings, type Settings } from '../settings';

/**
 * A cloud snapshot is deliberately smaller than a local export. It carries the
 * box, saved parties and trainer settings so a new device can be useful after
 * one sign-in, but not scans, chat or an entitlement that belongs to a store
 * account. The payload is compressed and base64 encoded for a Postgres text
 * column; Supabase never sees a local file path or a screenshot.
 */
export const CLOUD_BACKUP_FORMAT = 'trainer-companion-cloud-backup';
export const CLOUD_BACKUP_VERSION = 1;
export const MAX_CLOUD_BACKUP_JSON_BYTES = 4 * 1024 * 1024;
export const MAX_CLOUD_BACKUP_PAYLOAD_BYTES = 900 * 1024;
export const MAX_CLOUD_BACKUPS = 5;

export type BackupPlatform = 'ios' | 'android' | 'web' | 'unknown';

export interface CloudBackupData {
  box: OwnedPokemon[];
  parties: SavedParty[];
  settings: Settings;
}

export interface CloudBackupEnvelope {
  format: typeof CLOUD_BACKUP_FORMAT;
  version: typeof CLOUD_BACKUP_VERSION;
  createdAt: number;
  platform: BackupPlatform;
  catalogVersion: string;
  data: CloudBackupData;
}

export interface CloudBackupSummary {
  box: number;
  parties: number;
}

export interface EncodedCloudBackup {
  payload: string;
  payloadBytes: number;
  summary: CloudBackupSummary;
  envelope: CloudBackupEnvelope;
}

export type CloudBackupErrorCode = 'invalid' | 'unsupported_version' | 'too_large' | 'corrupt';

export class CloudBackupError extends Error {
  readonly code: CloudBackupErrorCode;

  constructor(code: CloudBackupErrorCode, message: string) {
    super(message);
    this.name = 'CloudBackupError';
    this.code = code;
  }
}

export type CloudBackupAccess = 'not_configured' | 'signed_out' | 'ready';

/**
 * Pure access matrix, so the UI and tests agree on the order of the gates.
 * Manual backup is account-scoped, not plan-scoped: RLS is the real boundary,
 * and a client-side Pro check would not make the server any safer.
 */
export function cloudBackupAccess(input: {
  configured: boolean;
  signedIn: boolean;
}): CloudBackupAccess {
  if (!input.configured) return 'not_configured';
  if (!input.signedIn) return 'signed_out';
  return 'ready';
}


export function backupPlatform(os: string): BackupPlatform {
  return os === 'ios' || os === 'android' || os === 'web' ? os : 'unknown';
}

const BASE64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

export function bytesToBase64(bytes: Uint8Array): string {
  let output = '';
  let index = 0;
  for (; index + 2 < bytes.length; index += 3) {
    const chunk = (bytes[index]! << 16) | (bytes[index + 1]! << 8) | bytes[index + 2]!;
    output +=
      BASE64[(chunk >> 18) & 63]! +
      BASE64[(chunk >> 12) & 63]! +
      BASE64[(chunk >> 6) & 63]! +
      BASE64[chunk & 63]!;
  }
  const remaining = bytes.length - index;
  if (remaining === 1) {
    const chunk = bytes[index]! << 16;
    output += BASE64[(chunk >> 18) & 63]! + BASE64[(chunk >> 12) & 63]! + '==';
  } else if (remaining === 2) {
    const chunk = (bytes[index]! << 16) | (bytes[index + 1]! << 8);
    output +=
      BASE64[(chunk >> 18) & 63]! +
      BASE64[(chunk >> 12) & 63]! +
      BASE64[(chunk >> 6) & 63]! +
      '=';
  }
  return output;
}

export function base64ToBytes(text: string): Uint8Array {
  if (typeof text !== 'string' || text.length === 0 || text.length % 4 !== 0) {
    throw new CloudBackupError('corrupt', 'The backup payload is not valid base64.');
  }
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(text)) {
    throw new CloudBackupError('corrupt', 'The backup payload has an unexpected format.');
  }
  const padding = text.endsWith('==') ? 2 : text.endsWith('=') ? 1 : 0;
  const output = new Uint8Array((text.length / 4) * 3 - padding);
  let offset = 0;
  for (let index = 0; index < text.length; index += 4) {
    const a = BASE64.indexOf(text[index]!);
    const b = BASE64.indexOf(text[index + 1]!);
    const c = text[index + 2] === '=' ? 0 : BASE64.indexOf(text[index + 2]!);
    const d = text[index + 3] === '=' ? 0 : BASE64.indexOf(text[index + 3]!);
    if (a < 0 || b < 0 || c < 0 || d < 0) {
      throw new CloudBackupError('corrupt', 'The backup payload has an unexpected character.');
    }
    const chunk = (a << 18) | (b << 12) | (c << 6) | d;
    if (offset < output.length) output[offset++] = (chunk >> 16) & 0xff;
    if (offset < output.length) output[offset++] = (chunk >> 8) & 0xff;
    if (offset < output.length) output[offset++] = chunk & 0xff;
  }
  return output;
}

function object(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function text(value: unknown, max: number): string {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new CloudBackupError('invalid', 'A record in the backup is missing a required name.');
  }
  return value.trim().slice(0, max);
}

function optionalText(value: unknown, max: number): string | null {
  return typeof value === 'string' && value.trim() ? value.trim().slice(0, max) : null;
}

function integer(value: unknown, min: number, max: number, label: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || Math.round(value) !== value) {
    throw new CloudBackupError('invalid', `${label} must be a whole number.`);
  }
  return Math.max(min, Math.min(max, value));
}

function number(value: unknown, fallback = 0): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function optionalNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

const PARTY_PRESETS = [
  'solo',
  'duo',
  'party_of_3',
  'remote_lobby_of_6',
  'raid_hour_crowd',
  'custom',
] as const;
const PARTY_MODES = ['max_dps', 'max_tdo', 'survive_clock', 'cheapest', 'keep_one_each'] as const;
const FRIENDSHIPS = ['none', 'good', 'great', 'ultra', 'best', 'forever'] as const;
const WEATHERS = ['clear', 'sunny', 'rainy', 'partly_cloudy', 'cloudy', 'windy', 'snow', 'fog', 'none'] as const;
const DODGES = ['none', 'realistic', 'perfect'] as const;

function enumOr<T extends string>(
  value: unknown,
  allowed: readonly T[],
  fallback: T,
  label: string,
): T {
  if (value === undefined || value === null) return fallback;
  if (typeof value !== 'string' || !allowed.includes(value as T)) {
    throw new CloudBackupError('invalid', `${label} is not a supported value.`);
  }
  return value as T;
}

function booleanOr(value: unknown, fallback: boolean, label: string): boolean {
  if (value === undefined || value === null) return fallback;
  if (typeof value !== 'boolean') throw new CloudBackupError('invalid', `${label} must be true or false.`);
  return value;
}

function integerOr(
  value: unknown,
  fallback: number,
  min: number,
  max: number,
  label: string,
): number {
  if (value === undefined || value === null) return fallback;
  if (typeof value !== 'number' || !Number.isFinite(value) || Math.round(value) !== value) {
    throw new CloudBackupError('invalid', `${label} must be a whole number.`);
  }
  if (value < min || value > max) {
    throw new CloudBackupError('invalid', `${label} is outside the supported range.`);
  }
  return value;
}

function finiteOr(value: unknown, fallback: number, min: number, max: number, label: string): number {
  if (value === undefined || value === null) return fallback;
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) {
    throw new CloudBackupError('invalid', `${label} is outside the supported range.`);
  }
  return value;
}

function nullableText(value: unknown, max: number, label: string): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'string') throw new CloudBackupError('invalid', `${label} must be text.`);
  return value.trim().slice(0, max) || null;
}

function strings(value: unknown, max: number, itemLength: number): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((entry): entry is string => typeof entry === 'string')
    .slice(0, max)
    .map((entry) => entry.slice(0, itemLength));
}

function flags(value: unknown): PokemonFlags {
  const record = object(value) ?? {};
  return {
    lucky: record.lucky === true,
    shadow: record.shadow === true,
    purified: record.purified === true,
    bestBuddy: record.bestBuddy === true,
    favourite: record.favourite === true,
    shiny: record.shiny === true,
    legendary: record.legendary === true,
    mythical: record.mythical === true,
  };
}

/**
 * Rebuild only the fields the app understands. This drops device-local
 * thumbnail paths, so a snapshot restored on another phone never points at a
 * missing file, and rejects a corrupt record rather than half-importing it.
 */
export function sanitizeCloudPokemon(value: unknown): OwnedPokemon {
  const record = object(value);
  if (!record) throw new CloudBackupError('invalid', 'The backup contains an invalid Pokémon.');
  return {
    id: text(record.id, 100),
    formId: text(record.formId, 100),
    nickname: optionalText(record.nickname, 40),
    cp: integer(record.cp, 1, 100_000, 'CP'),
    levelX2: integer(record.levelX2, 1, 101, 'Level'),
    ivAtk: integer(record.ivAtk, 0, 15, 'Attack IV'),
    ivDef: integer(record.ivDef, 0, 15, 'Defence IV'),
    ivSta: integer(record.ivSta, 0, 15, 'Stamina IV'),
    fastMove: optionalText(record.fastMove, 100),
    chargedMove: optionalText(record.chargedMove, 100),
    caughtAt: optionalNumber(record.caughtAt),
    flags: flags(record.flags),
    tags: strings(record.tags, 20, 40),
    notes: optionalText(record.notes, 140),
    scanId: optionalText(record.scanId, 100),
    thumbnailUri: null,
    createdAt: number(record.createdAt),
    updatedAt: number(record.updatedAt),
    deletedAt: null,
  };
}

function sanitizeSlot(value: unknown): PartySlot {
  const record = object(value);
  const ivs = object(record?.ivs);
  if (!record || !ivs) throw new CloudBackupError('invalid', 'A party slot in the backup is invalid.');
  return {
    pokemonId: text(record.pokemonId, 100),
    formId: text(record.formId, 100),
    levelX2: integer(record.levelX2, 1, 101, 'Slot level'),
    fastMove: optionalText(record.fastMove, 100) ?? '',
    chargedMove: optionalText(record.chargedMove, 100) ?? '',
    dps: finiteOr(record.dps, 0, 0, 1_000_000, 'Slot DPS'),
    tdo: finiteOr(record.tdo, 0, 0, 1_000_000_000, 'Slot TDO'),
    damageShare: finiteOr(record.damageShare, 0, 0, 1, 'Slot damage share'),
    ivs: {
      atk: integer(ivs.atk, 0, 15, 'Slot attack IV'),
      def: integer(ivs.def, 0, 15, 'Slot defence IV'),
      sta: integer(ivs.sta, 0, 15, 'Slot stamina IV'),
    },
    cp: integer(record.cp, 1, 100_000, 'Slot CP'),
    powerUpDust: integer(record.powerUpDust ?? 0, 0, 10_000_000, 'Power-up dust'),
    powerUpCandy: integer(record.powerUpCandy ?? 0, 0, 1_000_000, 'Power-up candy'),
    powerUpXl: integer(record.powerUpXl ?? 0, 0, 1_000_000, 'Power-up XL candy'),
    reasons: strings(record.reasons, 12, 120),
  };
}

export function sanitizeCloudParty(value: unknown): SavedParty {
  const record = object(value);
  const config = object(record?.config);
  const lobby = object(config?.lobby);
  const filters = object(config?.filters);
  if (!record || !config || !lobby || !filters) {
    throw new CloudBackupError('invalid', 'A saved party in the backup is invalid.');
  }
  const slots = Array.isArray(record.slots) ? record.slots.map(sanitizeSlot) : [];
  const megaAlreadyUsed = lobby.megaAlreadyUsed;
  if (megaAlreadyUsed !== undefined && typeof megaAlreadyUsed !== 'boolean') {
    throw new CloudBackupError('invalid', 'A lobby mega flag in the backup is invalid.');
  }
  return {
    id: text(record.id, 100),
    name: text(record.name, 60),
    bossFormId: nullableText(record.bossFormId, 100, 'Party boss'),
    config: {
      preset: enumOr(config.preset, PARTY_PRESETS, 'custom', 'Party preset'),
      lobby: {
        players: integerOr(lobby.players, 1, 1, 20, 'Party players'),
        remote: booleanOr(lobby.remote, false, 'Party remote flag'),
        friendship: enumOr(lobby.friendship, FRIENDSHIPS, 'none', 'Party friendship'),
        partySize: integerOr(lobby.partySize, 1, 1, 4, 'Party size'),
        partyPower: booleanOr(lobby.partyPower, false, 'Party power flag'),
        megaFormId: nullableText(lobby.megaFormId, 100, 'Party mega'),
        megaLevel: integerOr(lobby.megaLevel, 0, 0, 3, 'Party mega level') as 0 | 1 | 2 | 3,
        weather: enumOr(lobby.weather, WEATHERS, 'none', 'Party weather'),
        dodge: enumOr(lobby.dodge, DODGES, 'none', 'Party dodge strategy'),
        remotePenalty: finiteOr(lobby.remotePenalty, 0.9, 0.1, 2, 'Party remote penalty'),
        ...(megaAlreadyUsed === undefined ? {} : { megaAlreadyUsed }),
      },
      mode: enumOr(config.mode, PARTY_MODES, 'max_dps', 'Party mode'),
      filters: {
        allowShadow: booleanOr(filters.allowShadow, false, 'Shadow filter'),
        requireOwnedMoves: booleanOr(filters.requireOwnedMoves, false, 'Owned-move filter'),
        keepOneEach: booleanOr(filters.keepOneEach, false, 'One-each filter'),
      },
    },
    pokemonIds: strings(record.pokemonIds, 6, 100),
    slots: slots.slice(0, 6),
    frozenAt: optionalNumber(record.frozenAt),
    createdAt: number(record.createdAt),
    updatedAt: number(record.updatedAt),
    deletedAt: null,
  };
}

export function summarizeCloudBackup(data: CloudBackupData): CloudBackupSummary {
  return { box: data.box.length, parties: data.parties.length };
}

/**
 * Trainer codes gathered from other people stay on the device. The cloud
 * snapshot carries the trainer's own profile, preferences and saved teams, but
 * never the local raid circle, device-local box history or local alert rules.
 */
export function portableCloudSettings(settings: Settings): Settings {
  const portable = mergeSettings({
    ...settings,
    social: { friends: [] },
    hunts: [],
    eventChecklistDone: [],
    meetups: [],
    boxHistory: [],
    alertRules: [],
    flare: null,
    groups: [],
    catchPosts: [],
  });
  return {
    ...portable,
    // localId identifies this device's chat identity. It is not portable and is
    // always kept from the restoring device, so the payload carries no value.
    profile: { ...portable.profile, localId: '' },
    // Hunt targets are a local wishlist; a restore must not merge someone else's
    // list into this device.
    hunts: [],
    eventChecklistDone: [],
    meetups: [],
    // Alert rules describe this device's watched targets and are not portable.
    alertRules: [],
    // A flare points at a live chat room on this device, not a portable plan.
    flare: null,
    // Groups and catch posts are local social state, like friends and meetups.
    // Favourite colour marks stay portable because they belong to the Box.
    groups: [],
    catchPosts: [],
    // Measurement is a per-device choice. A backup must never opt a new device
    // in; the restore path keeps the choice already made on that device.
    metricsOptIn: false,
  };
}

/**
 * Validate an already-parsed envelope. Export used by the decoder and tests so
 * a schema change has one gate rather than one per UI action.
 */
export function validateCloudBackupEnvelope(value: unknown): CloudBackupEnvelope {
  const record = object(value);
  if (!record) throw new CloudBackupError('invalid', 'That is not a Trainer Companion backup.');
  if (record.format !== CLOUD_BACKUP_FORMAT) {
    throw new CloudBackupError('invalid', 'That is not a Trainer Companion backup.');
  }
  if (record.version !== CLOUD_BACKUP_VERSION) {
    throw new CloudBackupError(
      'unsupported_version',
      'This backup was made by a newer version of Trainer Companion.',
    );
  }
  const data = object(record.data);
  if (!data || !Array.isArray(data.box) || !Array.isArray(data.parties) || !object(data.settings)) {
    throw new CloudBackupError('invalid', 'The backup is missing its collection data.');
  }
  const box = data.box
    .filter((entry) => object(entry)?.deletedAt == null)
    .map(sanitizeCloudPokemon);
  const parties = data.parties
    .filter((entry) => object(entry)?.deletedAt == null)
    .map(sanitizeCloudParty);
  const settings = mergeSettings(data.settings as Partial<Settings>);
  if (box.length > 20_000 || parties.length > 2_000) {
    throw new CloudBackupError('invalid', 'The backup is larger than this app can restore.');
  }
  return {
    format: CLOUD_BACKUP_FORMAT,
    version: CLOUD_BACKUP_VERSION,
    createdAt: number(record.createdAt),
    platform:
      record.platform === 'ios' || record.platform === 'android' || record.platform === 'web'
        ? record.platform
        : 'unknown',
    catalogVersion: typeof record.catalogVersion === 'string' ? record.catalogVersion.slice(0, 100) : '',
    data: { box, parties, settings },
  };
}

export function encodeCloudBackup(input: {
  box: readonly OwnedPokemon[];
  parties: readonly SavedParty[];
  settings: Settings;
  platform: BackupPlatform;
  catalogVersion: string;
  createdAt?: number;
}): EncodedCloudBackup {
  const data: CloudBackupData = {
    box: input.box
      .filter((mon) => mon.deletedAt === null)
      .map(sanitizeCloudPokemon),
    parties: input.parties
      .filter((party) => party.deletedAt === null)
      .map(sanitizeCloudParty),
    settings: portableCloudSettings(input.settings),
  };
  const envelope: CloudBackupEnvelope = {
    format: CLOUD_BACKUP_FORMAT,
    version: CLOUD_BACKUP_VERSION,
    createdAt: input.createdAt ?? Date.now(),
    platform: input.platform,
    catalogVersion: input.catalogVersion.slice(0, 100),
    data,
  };
  const raw = strToU8(JSON.stringify(envelope));
  if (raw.byteLength > MAX_CLOUD_BACKUP_JSON_BYTES) {
    throw new CloudBackupError('too_large', 'This collection is too large for a cloud backup.');
  }
  const payload = bytesToBase64(gzipSync(raw, { level: 6 }));
  if (payload.length > MAX_CLOUD_BACKUP_PAYLOAD_BYTES) {
    throw new CloudBackupError('too_large', 'This collection is too large for a cloud backup.');
  }
  return { payload, payloadBytes: payload.length, summary: summarizeCloudBackup(data), envelope };
}

export function decodeCloudBackup(payload: string): CloudBackupEnvelope {
  if (typeof payload !== 'string' || payload.length === 0) {
    throw new CloudBackupError('corrupt', 'The backup is empty.');
  }
  if (payload.length > MAX_CLOUD_BACKUP_PAYLOAD_BYTES) {
    throw new CloudBackupError('too_large', 'The backup is larger than this app can restore.');
  }
  const bytes = base64ToBytes(payload);
  let json: string;
  try {
    json = strFromU8(gunzipSync(bytes));
  } catch {
    throw new CloudBackupError('corrupt', 'The backup could not be decompressed.');
  }
  if (strToU8(json).byteLength > MAX_CLOUD_BACKUP_JSON_BYTES) {
    throw new CloudBackupError('too_large', 'The backup is larger than this app can restore.');
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    throw new CloudBackupError('corrupt', 'The backup could not be read.');
  }
  return validateCloudBackupEnvelope(parsed);
}

/**
 * Build only the portable part of a restore. Scan history, chat, entitlement
 * and unrelated local tables are not in this type, so a cloud restore cannot
 * replace (or truncate) them.
 */
export function backupToPortableSnapshot(
  data: CloudBackupData,
  current: PortableSnapshot,
): PortableSnapshot {
  // Thumbnails are stripped from the upload, but a same-device restore should
  // keep the local crops. Chat identity also stays with this device's profile.
  const thumbnails = new Map(
    current.box.map((entry) => [entry.id, entry.thumbnailUri] as const),
  );
  return {
    box: data.box.map((entry) => ({
      ...entry,
      thumbnailUri: thumbnails.get(entry.id) ?? null,
    })),
    parties: data.parties,
    // The snapshot never contains the raid circle, so keep the local one.
    settings: mergeSettings({
      ...data.settings,
      profile: {
        ...data.settings.profile,
        localId: current.settings.profile.localId,
      },
      social: { friends: current.settings.social?.friends ?? [] },
      hunts: current.settings.hunts ?? [],
      eventChecklistDone: current.settings.eventChecklistDone ?? [],
      meetups: current.settings.meetups ?? [],
      // The undo log belongs to this device's box snapshot and is not portable.
      boxHistory: [],
      // Alert rules belong to this device and clear on a cloud restore.
      alertRules: [],
      // Flares point at local chat rooms outside the backup, so a restore clears them.
      flare: null,
      // Groups and catch posts are local social state, like meetups.
      groups: current.settings.groups ?? [],
      catchPosts: current.settings.catchPosts ?? [],
    }),
  };
}
