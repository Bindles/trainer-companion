import { describe, expect, it } from 'vitest';
import { SCREEN_PROFILES, type ScanProfileSet } from '@pt/scanner';
import type { KvStore } from '../src/platform/kv';
import {
  clearProfiles,
  isSecureProfileUrl,
  loadProfiles,
  refreshProfiles,
  saveProfiles,
} from '../src/ocr/profiles';

function memoryKv(): KvStore {
  const values = new Map<string, string>();
  return {
    async read(key) {
      return values.get(key) ?? null;
    },
    async write(key, value) {
      values.set(key, value);
    },
    async remove(key) {
      values.delete(key);
    },
  };
}

function profileSet(publishedAt: number): ScanProfileSet {
  return { schemaVersion: 1, publishedAt, profiles: [...SCREEN_PROFILES] };
}

function response(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

describe('OCR profile overrides', () => {
  it('only accepts HTTPS sources', () => {
    expect(isSecureProfileUrl('https://profiles.example/ocr.json')).toBe(true);
    expect(isSecureProfileUrl('http://profiles.example/ocr.json')).toBe(false);
    expect(isSecureProfileUrl('not a url')).toBe(false);
  });

  it('validates and caches a profile set, then falls back to the bundle when corrupt', async () => {
    const store = memoryKv();
    await saveProfiles(profileSet(1_000), store);
    expect(await loadProfiles(store)).toHaveLength(SCREEN_PROFILES.length);
    await store.write('ocr-profiles.v1', '{broken');
    expect(await loadProfiles(store)).toEqual(SCREEN_PROFILES);
    await clearProfiles(store);
    expect(await loadProfiles(store)).toEqual(SCREEN_PROFILES);
  });

  it('fetches, validates and stores an update', async () => {
    const store = memoryKv();
    const result = await refreshProfiles(
      'https://profiles.example/ocr.json',
      store,
      (async () => response(profileSet(2_000))) as typeof fetch,
    );
    expect(result.updated).toBe(true);
    expect(result.count).toBe(SCREEN_PROFILES.length);
    expect(await loadProfiles(store)).toHaveLength(SCREEN_PROFILES.length);
  });

  it('rejects a downgrade, an insecure URL and a malformed payload', async () => {
    const store = memoryKv();
    await saveProfiles(profileSet(2_000), store);
    const downgrade = await refreshProfiles(
      'https://profiles.example/ocr.json',
      store,
      (async () => response(profileSet(1_000))) as typeof fetch,
    );
    expect(downgrade.updated).toBe(false);
    expect(downgrade.reason).toContain('newer');

    const insecure = await refreshProfiles('http://profiles.example/ocr.json', store);
    expect(insecure.updated).toBe(false);
    expect(insecure.reason).toContain('HTTPS');

    const malformed = await refreshProfiles(
      'https://profiles.example/ocr.json',
      store,
      (async () => response({ schemaVersion: 99 })) as typeof fetch,
    );
    expect(malformed.updated).toBe(false);
  });

  it('is a no-op when no endpoint is configured', async () => {
    const result = await refreshProfiles('', memoryKv());
    expect(result.updated).toBe(false);
    expect(result.reason).toContain('No OCR profile URL');
  });
});
