import { deflateSync, inflateSync } from 'fflate';
import type { PartyConfig, PartyResult, PartySlot } from './types.js';

export const SHARE_PREFIX = 'PT1.';
export const MAX_SHARE_LENGTH = 400;

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

/** UTF-8 without relying on TextEncoder, which not every JS runtime exposes. */
function utf8Encode(text: string): Uint8Array {
  const bytes: number[] = [];
  for (const char of text) {
    const code = char.codePointAt(0)!;
    if (code < 0x80) bytes.push(code);
    else if (code < 0x800) bytes.push(0xc0 | (code >> 6), 0x80 | (code & 63));
    else if (code < 0x10000) bytes.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 63), 0x80 | (code & 63));
    else bytes.push(0xf0 | (code >> 18), 0x80 | ((code >> 12) & 63), 0x80 | ((code >> 6) & 63), 0x80 | (code & 63));
  }
  return new Uint8Array(bytes);
}

function utf8Decode(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; ) {
    const first = bytes[i]!;
    let code: number;
    let size: number;
    if (first < 0x80) {
      code = first;
      size = 1;
    } else if ((first & 0xe0) === 0xc0) {
      code = ((first & 31) << 6) | (bytes[i + 1]! & 63);
      size = 2;
    } else if ((first & 0xf0) === 0xe0) {
      code = ((first & 15) << 12) | ((bytes[i + 1]! & 63) << 6) | (bytes[i + 2]! & 63);
      size = 3;
    } else {
      code = ((first & 7) << 18) | ((bytes[i + 1]! & 63) << 12) | ((bytes[i + 2]! & 63) << 6) | (bytes[i + 3]! & 63);
      size = 4;
    }
    out += String.fromCodePoint(code);
    i += size;
  }
  return out;
}

function toBase64Url(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i]!;
    const b = i + 1 < bytes.length ? bytes[i + 1]! : 0;
    const c = i + 2 < bytes.length ? bytes[i + 2]! : 0;
    const triple = (a << 16) | (b << 8) | c;
    out += ALPHABET[(triple >> 18) & 63];
    out += ALPHABET[(triple >> 12) & 63];
    if (i + 1 < bytes.length) out += ALPHABET[(triple >> 6) & 63];
    if (i + 2 < bytes.length) out += ALPHABET[triple & 63];
  }
  return out;
}

function fromBase64Url(text: string): Uint8Array {
  const clean = text.replace(/=+$/g, '');
  const out: number[] = [];
  let buffer = 0;
  let bits = 0;
  for (const ch of clean) {
    const value = ALPHABET.indexOf(ch);
    if (value < 0) throw new Error('Invalid base64url character');
    buffer = (buffer << 6) | value;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      out.push((buffer >> bits) & 0xff);
    }
  }
  return new Uint8Array(out);
}

const PRESET_IDS = ['solo', 'duo', 'party_of_3', 'remote_lobby_of_6', 'raid_hour_crowd', 'custom'] as const;
const FRIENDSHIP_IDS = ['none', 'good', 'great', 'ultra', 'best', 'forever'] as const;
const WEATHER_IDS = ['sunny', 'clear', 'rainy', 'partly_cloudy', 'cloudy', 'windy', 'snow', 'fog', 'none'] as const;
const DODGE_IDS = ['none', 'realistic', 'perfect'] as const;
const MODE_IDS = ['max_dps', 'max_tdo', 'survive_clock', 'cheapest', 'keep_one_each'] as const;

/** Two URL-safe base64 characters hold the 12 bits of one 0–15 IV triple. */
function packIvs(ivs: { atk: number; def: number; sta: number }): string {
  const bits = ((ivs.atk & 15) << 8) | ((ivs.def & 15) << 4) | (ivs.sta & 15);
  return ALPHABET[(bits >> 6) & 63]! + ALPHABET[bits & 63]!;
}

function unpackIvs(code: string): [number, number, number] | null {
  if (code.length !== 2) return null;
  const high = ALPHABET.indexOf(code[0]!);
  const low = ALPHABET.indexOf(code[1]!);
  if (high < 0 || low < 0) return null;
  const bits = (high << 6) | low;
  return [(bits >> 8) & 15, (bits >> 4) & 15, bits & 15];
}

/**
 * Compact, versioned payload. Slot tuples, numeric enum indexes and packed IVs
 * exist for one reason: a typical six-Pokémon party must survive a
 * 400-character chat message even when its real form and move ids are long.
 */
export interface SharePayload {
  v: 2;
  b: string;
  /** [preset, players, friendship, partySize, weather, dodge, mode, flags, megaFormId] */
  c: [number, number, number, number, number, number, number, number, string | null];
  /** [formId, levelX2, fast, charged, packedIvs] */
  s: Array<[string, number, string, string, string]>;
}

const enumIndex = <T extends readonly string[]>(values: T, value: T[number]): number => {
  const index = values.indexOf(value);
  return index < 0 ? 0 : index;
};

export interface ShareResult {
  code: string;
  length: number;
  overLimit: boolean;
}

export function encodeParty(result: PartyResult): ShareResult {
  const flags =
    (result.config.lobby.remote ? 1 : 0) |
    (result.config.lobby.partyPower ? 2 : 0) |
    (result.config.filters.allowShadow ? 4 : 0) |
    (result.config.filters.requireOwnedMoves ? 8 : 0) |
    (result.config.filters.keepOneEach ? 16 : 0);
  const payload: SharePayload = {
    v: 2,
    b: result.bossFormId,
    c: [
      enumIndex(PRESET_IDS, result.config.preset),
      result.config.lobby.players,
      enumIndex(FRIENDSHIP_IDS, result.config.lobby.friendship),
      result.config.lobby.partySize,
      enumIndex(WEATHER_IDS, result.config.lobby.weather),
      enumIndex(DODGE_IDS, result.config.lobby.dodge),
      enumIndex(MODE_IDS, result.config.mode),
      flags,
      result.config.lobby.megaFormId,
    ],
    s: result.slots.map((slot) => [
      slot.formId,
      slot.levelX2,
      slot.fastMove,
      slot.chargedMove,
      packIvs(slot.ivs),
    ]),
  };
  const json = utf8Encode(JSON.stringify(payload));
  const compressed = deflateSync(json, { level: 9 });
  const code = SHARE_PREFIX + toBase64Url(compressed);
  return { code, length: code.length, overLimit: code.length > MAX_SHARE_LENGTH };
}

export type DecodeResult =
  | { ok: true; payload: SharePayload }
  | { ok: false; error: string };

/**
 * Decoding is free: a share you cannot open is not a share. Corrupt input is a
 * typed failure, never an exception the UI has to catch.
 */
export function decodeShareCode(code: string): DecodeResult {
  const body = code.trim().startsWith(SHARE_PREFIX)
    ? code.trim().slice(SHARE_PREFIX.length)
    : code.trim();
  if (!body) return { ok: false, error: 'Empty party code' };
  try {
    const bytes = fromBase64Url(body);
    const json = inflateSync(bytes);
    const parsed = JSON.parse(utf8Decode(json)) as unknown;
    return validatePayload(parsed);
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : 'Could not decode party code' };
  }
}

const isIndex = (value: unknown, length: number): value is number =>
  Number.isInteger(value) && (value as number) >= 0 && (value as number) < length;

export function validatePayload(value: unknown): DecodeResult {
  if (!value || typeof value !== 'object') return { ok: false, error: 'Not a party payload' };
  const p = value as Partial<SharePayload>;
  if (p.v !== 2) return { ok: false, error: 'Unsupported party code version' };
  if (typeof p.b !== 'string' || !p.b) return { ok: false, error: 'Missing boss' };
  if (!Array.isArray(p.c) || p.c.length !== 9) return { ok: false, error: 'Missing configuration' };
  const c = p.c;
  if (!isIndex(c[0], PRESET_IDS.length)) return { ok: false, error: 'Unknown preset' };
  if (!Number.isInteger(c[1]) || c[1] < 1 || c[1] > 20) return { ok: false, error: 'Bad player count' };
  if (!isIndex(c[2], FRIENDSHIP_IDS.length)) return { ok: false, error: 'Unknown friendship level' };
  if (!Number.isInteger(c[3]) || c[3] < 1 || c[3] > 4) return { ok: false, error: 'Bad party size' };
  if (!isIndex(c[4], WEATHER_IDS.length)) return { ok: false, error: 'Unknown weather' };
  if (!isIndex(c[5], DODGE_IDS.length)) return { ok: false, error: 'Unknown dodge strategy' };
  if (!isIndex(c[6], MODE_IDS.length)) return { ok: false, error: 'Unknown mode' };
  if (!Number.isInteger(c[7]) || c[7] < 0 || c[7] > 31) return { ok: false, error: 'Bad flags' };
  if (c[8] !== null && typeof c[8] !== 'string') return { ok: false, error: 'Bad mega form' };
  if (!Array.isArray(p.s) || p.s.length === 0 || p.s.length > 6) return { ok: false, error: 'Bad slot list' };
  for (const slot of p.s) {
    if (!Array.isArray(slot) || slot.length !== 5) return { ok: false, error: 'Bad slot' };
    const [formId, levelX2, fast, charged, ivs] = slot;
    if (typeof formId !== 'string' || !formId) return { ok: false, error: 'Bad form id' };
    if (!Number.isInteger(levelX2) || levelX2 < 2 || levelX2 > 102) return { ok: false, error: 'Bad level' };
    if (typeof fast !== 'string' || typeof charged !== 'string') return { ok: false, error: 'Bad moves' };
    if (typeof ivs !== 'string' || unpackIvs(ivs) === null) return { ok: false, error: 'Bad IVs' };
  }
  return { ok: true, payload: p as SharePayload };
}

/** Rehydrate the compact payload into the config the rest of the app speaks. */
export function configFromShare(payload: SharePayload): PartyConfig {
  const [preset, players, friendship, partySize, weather, dodge, mode, flags, megaFormId] = payload.c;
  return {
    preset: PRESET_IDS[preset] ?? 'custom',
    lobby: {
      players,
      remote: (flags & 1) === 1,
      friendship: FRIENDSHIP_IDS[friendship] ?? 'none',
      partySize,
      partyPower: (flags & 2) === 2,
      megaFormId,
      megaLevel: 0,
      weather: WEATHER_IDS[weather] ?? 'none',
      dodge: DODGE_IDS[dodge] ?? 'none',
      remotePenalty: 0.9,
    },
    mode: MODE_IDS[mode] ?? 'max_dps',
    filters: {
      allowShadow: (flags & 4) === 4,
      requireOwnedMoves: (flags & 8) === 8,
      keepOneEach: (flags & 16) === 16,
    },
  };
}

/** A party of six, rendered as the ordered list the in-game party screen wants. */
export function sharedPartyText(payload: SharePayload, names?: Map<string, string>): string {
  return payload.s
    .map((slot, index) => `${index + 1}. ${names?.get(slot[0]) ?? slot[0]} L${slot[1] / 2}`)
    .join('\n');
}

export function slotFromShare(slot: SharePayload['s'][number]): Pick<PartySlot, 'formId' | 'levelX2' | 'fastMove' | 'chargedMove' | 'ivs'> {
  return {
    formId: slot[0],
    levelX2: slot[1],
    fastMove: slot[2],
    chargedMove: slot[3],
    ivs: (() => {
      const ivs = unpackIvs(slot[4]) ?? [0, 0, 0];
      return { atk: ivs[0], def: ivs[1], sta: ivs[2] };
    })(),
  };
}
