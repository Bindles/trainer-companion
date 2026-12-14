import { describe, expect, it } from 'vitest';
import { isImportTooLarge, MAX_MOVE_CHARS, summarizeMoveFile, type MoveErrorCode } from '../src/move';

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

const KNOWN_CODES: readonly MoveErrorCode[] = [
  'empty',
  'too-large',
  'invalid-json',
  'recovery',
  'not-export',
  'missing-arrays',
];

function randomExport(rng: () => number): string {
  return JSON.stringify({
    format: 'trainer-companion-export',
    version: 1,
    exportedAt: rng() < 0.5 ? Date.UTC(2026, 11, 9) : 'yesterday',
    box: Array.from({ length: Math.floor(rng() * 20) }, (_, index) => ({ id: `b${index}` })),
    parties: Array.from({ length: Math.floor(rng() * 10) }, (_, index) => ({ id: `p${index}` })),
    scans: rng() < 0.5 ? Array.from({ length: Math.floor(rng() * 5) }, (_, index) => ({ id: `s${index}` })) : 'not-an-array',
    chat: rng() < 0.5 ? { messages: Array.from({ length: Math.floor(rng() * 5) }, (_, index) => ({ id: `m${index}` })) } : { rooms: [] },
  });
}

describe('move file fuzzing', () => {
  it('never throws on JSON-shaped noise and returns a typed result', () => {
    const rng = mulberry32(0xc0ffee);
    const alphabet = '{}[]":,0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ \n\tあ漢🙂\\/.-_';
    const inputs: string[] = [
      '',
      '   ',
      'null',
      '[]',
      '{}',
      '"trainer-companion-export"',
      '{"format":"trainer-companion-export"}',
      '{"format":"trainer-companion-export","box":[],"parties":[]}',
      '{"format":"trainer-companion-recovery","box":[],"parties":[]}',
      '{"format":"trainer-companion-export","box":"x","parties":[]}',
      '{"format":"trainer-companion-export","box":[],"parties":{},"scans":[],"chat":[]}',
      'x'.repeat(4096),
    ];

    for (let i = 0; i < 1_500; i++) {
      const length = Math.floor(rng() * 320);
      let text = '';
      for (let c = 0; c < length; c++) text += alphabet[Math.floor(rng() * alphabet.length)]!;
      inputs.push(text);
    }

    for (const input of inputs) {
      let outcome: ReturnType<typeof summarizeMoveFile> | undefined;
      expect(() => {
        outcome = summarizeMoveFile(input);
      }, JSON.stringify(input.slice(0, 32))).not.toThrow();
      const result = outcome!;
      if (result.ok) {
        expect(result.boxCount).toBeGreaterThanOrEqual(0);
        expect(result.partyCount).toBeGreaterThanOrEqual(0);
        expect(result.scanCount).toBeGreaterThanOrEqual(0);
        expect(result.chatMessages).toBeGreaterThanOrEqual(0);
        expect(result.exportedAt === null || Number.isFinite(result.exportedAt)).toBe(true);
      } else {
        expect(KNOWN_CODES).toContain(result.code);
        expect(result.error.length).toBeGreaterThan(0);
      }
    }
  });

  it('summarizes valid exports with varied counts and no optional fields', () => {
    const rng = mulberry32(0xbeef);
    for (let i = 0; i < 200; i++) {
      const result = summarizeMoveFile(randomExport(rng));
      expect(result.ok).toBe(true);
      if (!result.ok) continue;
      expect(result.exportedAt === null || Number.isFinite(result.exportedAt)).toBe(true);
      expect(result.hasChat).toBe(result.chatMessages > 0);
    }

    const minimal = summarizeMoveFile(
      JSON.stringify({ format: 'trainer-companion-export', box: [], parties: [] }),
    );
    expect(minimal).toEqual({
      ok: true,
      exportedAt: null,
      boxCount: 0,
      partyCount: 0,
      scanCount: 0,
      chatMessages: 0,
      hasChat: false,
    });
  });

  it('rejects an oversized paste before parsing', () => {
    const big = 'x'.repeat(MAX_MOVE_CHARS + 1);
    expect(isImportTooLarge(big)).toBe(true);
    let outcome: ReturnType<typeof summarizeMoveFile> | undefined;
    expect(() => {
      outcome = summarizeMoveFile(big);
    }).not.toThrow();
    const result = outcome!;
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.code).toBe('too-large');
  });

  it('rejects each malformed top-level shape with the right code', () => {
    const cases: Array<[string, string, MoveErrorCode]> = [
      ['empty', '', 'empty'],
      ['invalid json', '{', 'invalid-json'],
      ['array', '[]', 'not-export'],
      ['null', 'null', 'not-export'],
      ['number', '7', 'not-export'],
      ['other format', '{"format":"else","box":[],"parties":[]}', 'not-export'],
      ['recovery', '{"format":"trainer-companion-recovery"}', 'recovery'],
      ['missing parties', '{"format":"trainer-companion-export","box":[]}', 'missing-arrays'],
      ['missing box', '{"format":"trainer-companion-export","parties":[]}', 'missing-arrays'],
    ];
    for (const [name, input, code] of cases) {
      const result = summarizeMoveFile(input);
      expect(result.ok, name).toBe(false);
      if (!result.ok) expect(result.code, name).toBe(code);
    }

    const badScans = summarizeMoveFile(
      JSON.stringify({
        format: 'trainer-companion-export',
        box: [],
        parties: [],
        scans: 7,
        chat: { messages: 'x' },
      }),
    );
    expect(badScans.ok).toBe(true);
    if (badScans.ok) {
      expect(badScans.scanCount).toBe(0);
      expect(badScans.chatMessages).toBe(0);
      expect(badScans.hasChat).toBe(false);
    }
  });
});
