import { describe, expect, it } from 'vitest';
import {
  configFromShare,
  decodeShareCode,
  encodeParty,
  slotFromShare,
  validatePayload,
  type SharePayload,
} from '../src/share.js';
import type { PartyConfig, PartyResult } from '../src/types.js';
import { forms, moves, syntheticParty } from './helpers.js';

/** Deterministic PRNG so a failure is reproducible from its seed. */
function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const pick = <T,>(rng: () => number, values: readonly T[]): T =>
  values[Math.floor(rng() * values.length)]!;

const PRESETS = ['solo', 'duo', 'party_of_3', 'remote_lobby_of_6', 'raid_hour_crowd', 'custom'] as const;
const FRIENDSHIPS = ['none', 'good', 'great', 'ultra', 'best', 'forever'] as const;
const WEATHERS = ['sunny', 'clear', 'rainy', 'partly_cloudy', 'cloudy', 'windy', 'snow', 'fog', 'none'] as const;
const DODGES = ['none', 'realistic', 'perfect'] as const;
const MODES = ['max_dps', 'max_tdo', 'survive_clock', 'cheapest', 'keep_one_each'] as const;
const FORM_IDS = [...forms.keys()];
const MOVE_IDS = [...moves.keys()];

function variedParty(seed: number): PartyResult {
  const rng = mulberry32(seed);
  const party = syntheticParty(seed);
  const config: PartyConfig = {
    preset: pick(rng, PRESETS),
    lobby: {
      players: 1 + Math.floor(rng() * 20),
      remote: rng() < 0.5,
      friendship: pick(rng, FRIENDSHIPS),
      partySize: 1 + Math.floor(rng() * 4),
      partyPower: rng() < 0.5,
      megaFormId: null,
      megaLevel: 0,
      weather: pick(rng, WEATHERS),
      dodge: pick(rng, DODGES),
      remotePenalty: 0.9,
    },
    mode: pick(rng, MODES),
    filters: {
      allowShadow: rng() < 0.5,
      requireOwnedMoves: rng() < 0.5,
      keepOneEach: rng() < 0.5,
    },
  };
  const slotCount = 1 + Math.floor(rng() * 6);
  party.config = config;
  party.slots = party.slots.slice(0, slotCount).map((slot) => ({
    ...slot,
    formId: pick(rng, FORM_IDS),
    levelX2: 2 + Math.floor(rng() * 101),
    fastMove: pick(rng, MOVE_IDS),
    chargedMove: pick(rng, MOVE_IDS),
    ivs: {
      atk: Math.floor(rng() * 16),
      def: Math.floor(rng() * 16),
      sta: Math.floor(rng() * 16),
    },
  }));
  return party;
}

function assertUiReadablePayload(payload: SharePayload): void {
  expect(payload.v).toBe(2);
  expect(typeof payload.b).toBe('string');
  expect(payload.b.length).toBeGreaterThan(0);
  expect(payload.c).toHaveLength(9);
  expect(payload.s.length).toBeGreaterThanOrEqual(1);
  expect(payload.s.length).toBeLessThanOrEqual(6);

  const config = configFromShare(payload);
  expect(PRESETS).toContain(config.preset);
  expect(FRIENDSHIPS).toContain(config.lobby.friendship);
  expect(WEATHERS).toContain(config.lobby.weather);
  expect(DODGES).toContain(config.lobby.dodge);
  expect(MODES).toContain(config.mode);
  expect(config.lobby.players).toBeGreaterThanOrEqual(1);
  expect(config.lobby.players).toBeLessThanOrEqual(20);
  expect(config.lobby.partySize).toBeGreaterThanOrEqual(1);
  expect(config.lobby.partySize).toBeLessThanOrEqual(4);

  for (const slot of payload.s) {
    const hydrated = slotFromShare(slot);
    expect(typeof hydrated.formId).toBe('string');
    expect(hydrated.formId.length).toBeGreaterThan(0);
    expect(hydrated.levelX2).toBeGreaterThanOrEqual(2);
    expect(hydrated.levelX2).toBeLessThanOrEqual(102);
    expect(typeof hydrated.fastMove).toBe('string');
    expect(typeof hydrated.chargedMove).toBe('string');
    for (const iv of [hydrated.ivs.atk, hydrated.ivs.def, hydrated.ivs.sta]) {
      expect(Number.isInteger(iv)).toBe(true);
      expect(iv).toBeGreaterThanOrEqual(0);
      expect(iv).toBeLessThanOrEqual(15);
    }
  }
}

const RANDOM_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_.~!*()[]{}:;,=/+? \n\tあ漢🙂é';

function randomText(rng: () => number, length: number): string {
  let out = '';
  for (let i = 0; i < length; i++) out += RANDOM_CHARS[Math.floor(rng() * RANDOM_CHARS.length)]!;
  return out;
}

describe('party share code fuzzing', () => {
  it('never throws on random or mutated input, and only accepts readable payloads', () => {
    const rng = mulberry32(0x5eed);
    const inputs: string[] = [
      '',
      ' ',
      'PT1.',
      'pt1.abc',
      'PT1.!',
      'PT1.a',
      'PT1.' + 'A'.repeat(9_999),
      'PT1.' + 'あ'.repeat(500),
      'not a code',
      '\u0000\u0001\u0002',
    ];

    // A valid code gives the mutation phase realistic material.
    const valid = encodeParty(variedParty(1)).code;
    for (let i = 1; i < valid.length; i += 7) inputs.push(valid.slice(0, i));
    for (let i = 0; i < valid.length; i += 11) {
      const flipped = valid.slice(0, i) + (valid[i] === 'A' ? 'B' : 'A') + valid.slice(i + 1);
      inputs.push(flipped);
    }

    for (let i = 0; i < 1_200; i++) {
      const length = Math.floor(rng() * 420);
      const text = randomText(rng, length);
      inputs.push(rng() < 0.5 ? `PT1.${text}` : text);
    }

    for (const input of inputs) {
      let outcome: ReturnType<typeof decodeShareCode> | undefined;
      expect(() => {
        outcome = decodeShareCode(input);
      }, JSON.stringify(input.slice(0, 32))).not.toThrow();
      const decoded = outcome!;
      expect(decoded.ok).toBeTypeOf('boolean');
      if (decoded.ok) assertUiReadablePayload(decoded.payload);
      else {
        expect(typeof decoded.error).toBe('string');
        expect(decoded.error.length).toBeGreaterThan(0);
      }
    }
  });

  it('round-trips varied parties and keeps every field the UI reads', () => {
    for (let seed = 0; seed < 250; seed++) {
      const party = variedParty(seed);
      const encoded = encodeParty(party);
      const decoded = decodeShareCode(encoded.code);
      expect(decoded.ok, `seed ${seed}`).toBe(true);
      if (!decoded.ok) throw new Error(decoded.error);
      assertUiReadablePayload(decoded.payload);
      expect(decoded.payload.b).toBe(party.bossFormId);
      expect(decoded.payload.s).toHaveLength(party.slots.length);
      for (let index = 0; index < party.slots.length; index++) {
        const expected = party.slots[index]!;
        const actual = slotFromShare(decoded.payload.s[index]!);
        expect(actual.formId).toBe(expected.formId);
        expect(actual.levelX2).toBe(expected.levelX2);
        expect(actual.fastMove).toBe(expected.fastMove);
        expect(actual.chargedMove).toBe(expected.chargedMove);
        expect(actual.ivs).toEqual(expected.ivs);
      }
    }
  });

  it('rejects every malformed field instead of throwing', () => {
    const decoded = decodeShareCode(encodeParty(variedParty(7)).code);
    if (!decoded.ok) throw new Error('expected a valid base payload');
    const base = JSON.parse(JSON.stringify(decoded.payload)) as Record<string, unknown>;

    const cases: Array<[string, (payload: Record<string, any>) => void]> = [
      ['missing version', (p) => delete p.v],
      ['unknown version', (p) => (p.v = 3)],
      ['empty boss', (p) => (p.b = '')],
      ['numeric boss', (p) => (p.b = 1)],
      ['short config', (p) => p.c.pop()],
      ['long config', (p) => p.c.push(0)],
      ['bad player count', (p) => (p.c[1] = 0)],
      ['bad party size', (p) => (p.c[3] = 5)],
      ['bad flag bits', (p) => (p.c[7] = 32)],
      ['bad preset index', (p) => (p.c[0] = 99)],
      ['bad mega form', (p) => (p.c[8] = 42)],
      ['no slots', (p) => (p.s = [])],
      ['too many slots', (p) => (p.s = Array(7).fill(p.s[0]))],
      ['short slot', (p) => p.s[0].pop()],
      ['bad slot level', (p) => (p.s[0][1] = 103)],
      ['non-integer level', (p) => (p.s[0][1] = 80.5)],
      ['bad IV string', (p) => (p.s[0][4] = 'zzz')],
      ['empty form id', (p) => (p.s[0][0] = '')],
      ['numeric move id', (p) => (p.s[0][2] = 5)],
    ];

    for (const [name, mutate] of cases) {
      const copy = JSON.parse(JSON.stringify(base)) as Record<string, any>;
      mutate(copy);
      let outcome: ReturnType<typeof validatePayload> | undefined;
      expect(() => {
        outcome = validatePayload(copy);
      }, name).not.toThrow();
      const result = outcome!;
      expect(result.ok, name).toBe(false);
      if (!result.ok) expect(result.error.length).toBeGreaterThan(0);
    }
  });
});
