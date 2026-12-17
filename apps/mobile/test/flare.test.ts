import { describe, expect, it } from 'vitest';
import {
  backupToPortableSnapshot,
  decodeCloudBackup,
  encodeCloudBackup,
  portableCloudSettings,
} from '../src/cloud/backup';
import type { PortableSnapshot } from '../src/db/types';
import {
  FLARE_DURATION_MS,
  createFlare,
  flareClock,
  flareIsLive,
  flareRemainingSeconds,
  sanitizeFlare,
} from '../src/flare';
import { defaultSettings, mergeSettings } from '../src/settings';

const NOW = 1_800_000_000_000;

function activeFlare() {
  return createFlare({
    bossId: 'mewtwo',
    bossName: 'Mewtwo',
    formId: 'mewtwo',
    roomCode: 'abc123',
    now: NOW,
  });
}

function settingsWithFlare() {
  return { ...defaultSettings(), flare: activeFlare() };
}

describe('raid flare model', () => {
  it('creates a 15-minute flare with a normalized room code', () => {
    const flare = activeFlare();
    expect(flare.roomCode).toBe('ABC123');
    expect(flare.expiresAt).toBe(NOW + FLARE_DURATION_MS);
    expect(flare.bossName).toBe('Mewtwo');
    expect(flareIsLive(flare, NOW)).toBe(true);
    expect(flareIsLive(flare, NOW + FLARE_DURATION_MS - 1)).toBe(true);
    expect(flareIsLive(flare, NOW + FLARE_DURATION_MS)).toBe(false);
    expect(flareRemainingSeconds(flare, NOW + 1_500)).toBe(899);
    expect(flareRemainingSeconds(flare, NOW + FLARE_DURATION_MS + 5_000)).toBe(0);
    expect(flareClock(899)).toBe('14:59');
    expect(flareClock(7)).toBe('0:07');
    expect(flareClock(-2)).toBe('0:00');
  });

  it('rejects a malformed room code or timestamp', () => {
    expect(sanitizeFlare(null)).toBeNull();
    expect(sanitizeFlare({})).toBeNull();
    expect(sanitizeFlare({ ...activeFlare(), roomCode: 'AB' })).toBeNull();
    expect(sanitizeFlare({ ...activeFlare(), roomCode: 'ABC12!' })).toBeNull();
    expect(sanitizeFlare({ ...activeFlare(), litAt: 0 })).toBeNull();
    expect(sanitizeFlare({ ...activeFlare(), litAt: 'soon' })).toBeNull();
    expect(() => createFlare({ ...{
      bossId: 'mewtwo',
      bossName: 'Mewtwo',
      formId: 'mewtwo',
      roomCode: 'bad',
      now: NOW,
    } })).toThrow('A flare needs a 6-character room code.');
  });

  it('never lets an imported flare last longer than 15 minutes', () => {
    const long = sanitizeFlare({ ...activeFlare(), expiresAt: NOW + 9_000_000 });
    expect(long?.expiresAt).toBe(NOW + FLARE_DURATION_MS);
    const fallbackId = sanitizeFlare({ ...activeFlare(), id: '' });
    expect(fallbackId?.id).toBe(`flare:${NOW}`);
  });

  it('sanitizes the flare through settings merge and keeps a valid one', () => {
    expect(mergeSettings(defaultSettings()).flare).toBeNull();
    expect(mergeSettings(settingsWithFlare()).flare).toEqual(activeFlare());
    expect(mergeSettings({ ...defaultSettings(), flare: { ...activeFlare(), roomCode: 'bad' } as never }).flare).toBeNull();
  });
});

describe('raid flare backup rules', () => {
  it('keeps the flare out of cloud backups and clears it on restore', () => {
    const settings = settingsWithFlare();
    expect(portableCloudSettings(settings).flare).toBeNull();

    const encoded = encodeCloudBackup({
      box: [],
      parties: [],
      settings,
      platform: 'web',
      catalogVersion: 'bundle.v1',
      createdAt: NOW,
    });
    expect(encoded.envelope.data.settings.flare).toBeNull();

    const current: PortableSnapshot = { box: [], parties: [], settings };
    const restored = backupToPortableSnapshot(decodeCloudBackup(encoded.payload).data, current);
    expect(restored.settings.flare).toBeNull();
  });
});
