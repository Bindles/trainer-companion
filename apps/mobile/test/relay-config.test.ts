import { describe, expect, it } from 'vitest';
import { chooseRelayDefault, inspectRelayKey, validateRelayEndpoint } from '../src/chat/relay-config';

const ANON_JWT =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJyb2xlIjoiYW5vbiIsImlzcyI6InN1cGFiYXNlIn0.signature';
const SERVICE_JWT = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJyb2xlIjoic2VydmljZV9yb2xlIn0.signature';

describe('default relay choice', () => {
  const community = { url: 'https://community.supabase.co', key: 'sb_publishable_community' };
  const build = { url: 'https://build.supabase.co', key: 'sb_publishable_build' };

  it('prefers the shared community relay over the auth build project', () => {
    expect(chooseRelayDefault(community, build)).toEqual({
      endpoint: community,
      source: 'community',
    });
  });

  it('uses the build project only when there is no community relay', () => {
    expect(chooseRelayDefault(null, build)).toEqual({ endpoint: build, source: 'build' });
    expect(chooseRelayDefault(null, null)).toBeNull();
  });
});

describe('relay endpoint validation', () => {
  it('accepts a publishable key and normalizes the trailing slash', () => {
    const result = validateRelayEndpoint('https://abcdefgh.supabase.co/', 'sb_publishable_abc123');
    expect(result).toMatchObject({
      ok: true,
      project: 'abcdefgh.supabase.co',
      keyKind: 'publishable',
      endpoint: { url: 'https://abcdefgh.supabase.co', key: 'sb_publishable_abc123' },
    });
  });

  it('accepts a legacy anon JWT', () => {
    const result = validateRelayEndpoint('https://abcdefgh.supabase.co', ANON_JWT);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.keyKind).toBe('anon');
  });

  it('accepts loopback HTTP for a local Supabase stack', () => {
    const result = validateRelayEndpoint('http://127.0.0.1:54321', 'sb_publishable_local');
    expect(result.ok).toBe(true);
  });

  it('refuses plain HTTP to a remote host', () => {
    const result = validateRelayEndpoint('http://example.com', 'sb_publishable_abc');
    expect(result).toMatchObject({ ok: false, field: 'url' });
    if (!result.ok) expect(result.error).toContain('https://');
  });

  it('refuses a project URL with a REST path', () => {
    const result = validateRelayEndpoint('https://abcdefgh.supabase.co/rest/v1', 'sb_publishable_abc');
    expect(result).toMatchObject({ ok: false, field: 'url' });
    if (!result.ok) expect(result.error).toContain('without a path');
  });

  it('refuses a service-role JWT before it can be saved', () => {
    const result = validateRelayEndpoint('https://abcdefgh.supabase.co', SERVICE_JWT);
    expect(result).toMatchObject({ ok: false, field: 'key' });
    if (!result.ok) expect(result.error).toContain('service-role');
    expect(inspectRelayKey(SERVICE_JWT).kind).toBe('secret');
  });

  it('refuses a new-style secret key', () => {
    const result = validateRelayEndpoint('https://abcdefgh.supabase.co', 'sb_secret_abc123');
    expect(result).toMatchObject({ ok: false, field: 'key' });
    expect(inspectRelayKey('sb_secret_abc123').kind).toBe('secret');
  });

  it('refuses a JWT that is not an anon key', () => {
    const result = validateRelayEndpoint(
      'https://abcdefgh.supabase.co',
      'eyJhbGciOiJIUzI1NiJ9.eyJyb2xlIjoiYXV0aGVudGljYXRlZCJ9.signature',
    );
    expect(result).toMatchObject({ ok: false, field: 'key' });
  });

  it('asks for the missing field instead of a generic error', () => {
    expect(validateRelayEndpoint('', 'sb_publishable_abc')).toMatchObject({ ok: false, field: 'url' });
    expect(validateRelayEndpoint('https://abcdefgh.supabase.co', '')).toMatchObject({
      ok: false,
      field: 'key',
    });
  });
});
