import { describe, expect, it, vi } from 'vitest';
import { decodeShareCode, encodeParty, type PartyResult } from '@pt/engine';
import { parsePath } from '../src/navigation/paths';
import { partyShareUrl, PUBLIC_PARTY_ORIGIN } from '../src/party-share';

function validParty(): PartyResult {
  return {
    bossFormId: 'garchomp',
    config: {
      preset: 'party_of_3',
      lobby: {
        players: 1,
        remote: false,
        friendship: 'none',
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
    slots: [
      {
        pokemonId: 'mon-1',
        formId: 'garchomp',
        levelX2: 80,
        fastMove: 'DRAGON_TAIL',
        chargedMove: 'OUTRAGE',
        dps: 0,
        tdo: 0,
        damageShare: 0,
        ivs: { atk: 15, def: 15, sta: 15 },
        cp: 0,
        powerUpDust: 0,
        powerUpCandy: 0,
        powerUpXl: 0,
        reasons: [],
      },
    ],
  } as unknown as PartyResult;
}

describe('static party share links', () => {
  it('uses the public site origin when no web origin is available', () => {
    expect(partyShareUrl('ABC123')).toBe(`${PUBLIC_PARTY_ORIGIN}/party/ABC123`);
  });

  it('uses the current web origin when one is present', () => {
    vi.stubGlobal('window', { location: { origin: 'https://preview.example.test' } });
    try {
      expect(partyShareUrl('ABC123')).toBe('https://preview.example.test/party/ABC123');
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('falls back when the browser reports a null origin', () => {
    vi.stubGlobal('window', { location: { origin: 'null' } });
    try {
      expect(partyShareUrl('ABC123')).toBe(`${PUBLIC_PARTY_ORIGIN}/party/ABC123`);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('normalises trailing slashes and encodes the code in the path', () => {
    const code = 'a/b?c#d e+f';
    const url = partyShareUrl(code, 'https://example.test///');
    expect(url).toBe('https://example.test/party/a%2Fb%3Fc%23d%20e%2Bf');
    const parsed = parsePath(new URL(url).pathname, (name) => `${name}:key`);
    expect(parsed.inviteCode).toBe(code);
  });

  it('round-trips a real party code through the read-only page route', () => {
    const code = encodeParty(validParty()).code;
    const url = partyShareUrl(code, 'https://trainer-companion-wjxl2c.freebuff.site/');
    expect(url).toBe(`${PUBLIC_PARTY_ORIGIN}/party/${encodeURIComponent(code)}`);
    const parsed = parsePath(new URL(url).pathname, (name) => `${name}:key`);
    expect(parsed.inviteCode).toBe(code);
    expect(decodeShareCode(parsed.inviteCode ?? '').ok).toBe(true);
  });
});
