import { describe, expect, it } from 'vitest';
import { decodeShareCode, encodeParty, MAX_SHARE_LENGTH, SHARE_PREFIX, slotFromShare, validatePayload } from '../src/share.js';
import { forms, moves, syntheticParty } from './helpers.js';

describe('party share codes', () => {
  it('round-trips 1,000 generated parties losslessly', () => {
    for (let seed = 0; seed < 1000; seed++) {
      const party = syntheticParty(seed);
      const encoded = encodeParty(party);
      expect(encoded.code.startsWith(SHARE_PREFIX)).toBe(true);
      const decoded = decodeShareCode(encoded.code);
      expect(decoded.ok).toBe(true);
      if (!decoded.ok) throw new Error(decoded.error);
      expect(decoded.payload.s).toHaveLength(6);
      expect(decoded.payload.b).toBe(party.bossFormId);
      expect(decoded.payload.s[0]![0]).toBe(party.slots[0]!.formId);
      expect(decoded.payload.s[0]![1]).toBe(party.slots[0]!.levelX2);
      expect(slotFromShare(decoded.payload.s[0]!).ivs).toEqual(party.slots[0]!.ivs);
      expect(decoded.payload.s[0]![2]).toBe(party.slots[0]!.fastMove);
      expect(decoded.payload.c[1]).toBe(party.config.lobby.players);
    }
  });

  it('keeps a typical party under the 400-character chat limit', () => {
    const encoded = encodeParty(syntheticParty(1));
    expect(encoded.length).toBeLessThan(MAX_SHARE_LENGTH);
    expect(encoded.overLimit).toBe(false);
  });

  it('stays under 400 characters with the longest real form and move ids', () => {
    // The first version used short synthetic ids and passed while a real
    // six-Pokémon party encoded to 422 characters. Exercise the real bundle.
    const formsByLength = [...forms.values()].sort((a, b) => b.id.length - a.id.length);
    const movesByLength = [...moves.values()].sort((a, b) => b.id.length - a.id.length);
    const party = syntheticParty(1);
    party.bossFormId = formsByLength[0]!.id;
    party.slots = party.slots.map((slot, index) => ({
      ...slot,
      formId: formsByLength[index]!.id,
      fastMove: movesByLength[index]!.id,
      chargedMove: movesByLength[index + 1]!.id,
    }));
    const encoded = encodeParty(party);
    expect(encoded.overLimit).toBe(false);
    expect(encoded.length).toBeLessThan(MAX_SHARE_LENGTH);
  });

  it('fails gracefully on corrupt input', () => {
    for (const bad of ['', 'PT1.', 'PT1.not-base64!!', 'PT1.a', 'hello world', `${SHARE_PREFIX}AAAA`]) {
      const decoded = decodeShareCode(bad);
      expect(decoded.ok).toBe(false);
      if (!decoded.ok) expect(typeof decoded.error).toBe('string');
    }
  });

  it('rejects a payload with an unknown version or an impossible IV', () => {
    expect(validatePayload({ v: 2 }).ok).toBe(false);
    const party = syntheticParty(3);
    const decoded = decodeShareCode(encodeParty(party).code);
    if (!decoded.ok) throw new Error('expected valid');
    const broken = { ...decoded.payload, s: [[decoded.payload.s[0]![0], 80, 'A', 'B', 'zzz']] };
    expect(validatePayload(broken).ok).toBe(false);
  });
});
