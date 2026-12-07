import { describe, expect, it } from 'vitest';
import { resolveAuthConfig, resolveAuthKey } from '../src/auth/config';

describe('lazy auth configuration', () => {
  it('accepts an https project and derives the same storage key as Supabase', () => {
    const config = resolveAuthConfig('https://abcdefgh.supabase.co', 'publishable-key');
    expect(config).toMatchObject({
      configured: true,
      error: null,
      storageKey: 'sb-abcdefgh-auth-token',
    });
  });

  it('keeps the default key stable for loopback development', () => {
    expect(
      resolveAuthConfig('http://127.0.0.1:54321', 'anon-key').storageKey,
    ).toBe('sb-127-auth-token');
    expect(resolveAuthConfig('http://localhost:54321', 'anon-key').storageKey).toBe(
      'sb-localhost-auth-token',
    );
  });

  it('rejects plaintext remote projects and malformed URLs', () => {
    expect(resolveAuthConfig('http://example.com', 'key')).toMatchObject({
      configured: false,
      error: expect.stringContaining('https://'),
    });
    expect(resolveAuthConfig('not-a-url', 'key')).toMatchObject({
      configured: false,
      error: expect.stringContaining('valid URL'),
    });
  });

  it('falls back to an anon key when the publishable value is empty', () => {
    expect(resolveAuthKey('', 'anon-key')).toBe('anon-key');
    expect(resolveAuthKey(undefined, 'anon-key')).toBe('anon-key');
    expect(resolveAuthKey('publishable-key', 'anon-key')).toBe('publishable-key');
  });

  it('stays unconfigured when either value is missing', () => {
    expect(resolveAuthConfig('', 'key')).toMatchObject({ configured: false, error: null });
    expect(resolveAuthConfig('https://abc.supabase.co', '')).toMatchObject({
      configured: false,
      error: null,
    });
  });
});
