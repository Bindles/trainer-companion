import { describe, expect, it } from 'vitest';
import {
  SESSION_CHUNK_BYTES,
  chunkSessionValue,
  utf8ByteLength,
} from '../src/auth/session-storage';

describe('secure session chunking', () => {
  it('round-trips an ASCII session through multiple chunks', () => {
    const session = JSON.stringify({ access_token: 'a'.repeat(4200), refresh_token: 'refresh' });
    const chunks = chunkSessionValue(session);

    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks.join('')).toBe(session);
    expect(chunks.every((chunk) => utf8ByteLength(chunk) <= SESSION_CHUNK_BYTES)).toBe(true);
  });

  it('splits multibyte text by bytes without breaking characters', () => {
    const value = 'トレーナー'.repeat(500);
    const chunks = chunkSessionValue(value, 100);

    expect(chunks.join('')).toBe(value);
    expect(chunks.every((chunk) => utf8ByteLength(chunk) <= 100)).toBe(true);
    expect(chunks.every((chunk) => !chunk.includes('\uFFFD'))).toBe(true);
  });

  it('returns no chunks for an empty value', () => {
    expect(chunkSessionValue('')).toEqual([]);
  });
});
