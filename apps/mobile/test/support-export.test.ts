import { describe, expect, it } from 'vitest';
import {
  buildSupportExport,
  supportFileName,
  SUPPORT_EXPORT_FORMAT,
  SUPPORT_METRIC_KEYS,
  type SupportExportInput,
} from '../src/support-export';

const fixedNow = Date.parse('2026-12-14T22:30:00Z');

function input(): SupportExportInput {
  return {
    app: { version: '1.0.2', buildLabel: 'December 2026', platform: 'web', language: 'en' },
    catalogue: {
      version: 'bundle.v1',
      builtAt: Date.parse('2026-12-13T10:00:00Z'),
      sampleRotation: true,
      counts: { forms: 1623, moves: 301, bosses: 33, events: 6, cups: 5 },
    },
    local: {
      storageBytes: 4096,
      counts: { box: 10, parties: 2, scans: 4, chatRooms: 1, chatMessages: 7 },
    },
    ocr: { profiles: 3, failures: 2, failuresWithCrop: 1 },
    settings: {
      notifications: { dailyReset: true, quietHours: [23, 7] },
      autoScan: { enabled: true, notifications: false, autoSave: true },
      metricsOptIn: true,
      weatherSource: 'manual',
    },
    metrics: {
      enabled: true,
      counters: { app_open: 8, scan_saved: 5, party_saved: 2, export_json: 1 },
    },
  };
}

describe('support export', () => {
  it('builds a stable, count-only file', () => {
    const out = buildSupportExport(input(), fixedNow);
    expect(out).toEqual({
      format: SUPPORT_EXPORT_FORMAT,
      exportedAt: fixedNow,
      privacy: expect.stringContaining('No trainer name, trainer code'),
      app: { version: '1.0.2', buildLabel: 'December 2026', platform: 'web', language: 'en' },
      catalogue: {
        version: 'bundle.v1',
        builtAt: Date.parse('2026-12-13T10:00:00Z'),
        sampleRotation: true,
        counts: { forms: 1623, moves: 301, bosses: 33, events: 6, cups: 5 },
      },
      local: {
        storageBytes: 4096,
        counts: { box: 10, parties: 2, scans: 4, chatRooms: 1, chatMessages: 7 },
      },
      ocr: { profiles: 3, failures: 2, failuresWithCrop: 1 },
      settings: {
        notifications: { dailyReset: true, quietHours: [23, 7] },
        autoScan: { enabled: true, notifications: false, autoSave: true },
        metricsOptIn: true,
        weatherSource: 'manual',
      },
      metrics: {
        enabled: true,
        counters: { app_open: 8, scan_saved: 5, party_saved: 2, export_json: 1 },
      },
    });
  });

  it('cannot leak personal fields that are not part of the contract', () => {
    const dangerous = {
      ...input(),
      profile: { displayName: 'CANARY_NAME', trainerCode: '123412341234', handle: 'CANARY_HANDLE' },
      box: [{ nickname: 'CANARY_BOX' }],
      notes: 'CANARY_NOTE',
      chat: { messages: [{ body: 'CANARY_CHAT' }], roomCode: 'CANARY_ROOM' },
      installId: 'CANARY_INSTALL',
      metrics: {
        enabled: true,
        counters: { app_open: 1, scan_saved: 0, party_saved: 0, export_json: 0 },
        installId: 'CANARY_METRIC_INSTALL',
      },
    } as unknown as SupportExportInput;

    const json = JSON.stringify(buildSupportExport(dangerous, fixedNow));
    expect(json).not.toContain('CANARY');
    expect(json).not.toContain('123412341234');
    expect(json).not.toContain('CANARY_INSTALL');
    expect(json).not.toContain('CANARY_METRIC_INSTALL');
  });

  it('clamps counts and hours, and never returns a non-finite number', () => {
    const dirty = input();
    dirty.local.counts.box = Number.NaN;
    dirty.local.counts.parties = -4;
    dirty.local.counts.scans = 2.9;
    dirty.local.counts.chatRooms = Number.POSITIVE_INFINITY;
    dirty.local.counts.chatMessages = 1e12;
    dirty.local.storageBytes = -10;
    dirty.catalogue.counts.forms = Number.NaN;
    dirty.ocr.failures = -1;
    dirty.settings.notifications.quietHours = [99, -3];

    const out = buildSupportExport(dirty, fixedNow);
    expect(out.local.counts).toEqual({
      box: 0,
      parties: 0,
      scans: 2,
      chatRooms: 0,
      chatMessages: 1_000_000,
    });
    expect(out.local.storageBytes).toBe(0);
    expect(out.catalogue.counts.forms).toBe(0);
    expect(out.ocr.failures).toBe(0);
    expect(out.settings.notifications.quietHours).toEqual([0, 0]);
    for (const value of [
      out.local.counts.box,
      out.local.counts.chatMessages,
      out.catalogue.counts.forms,
      out.settings.notifications.quietHours[0],
    ]) {
      expect(Number.isFinite(value)).toBe(true);
    }
  });

  it('keeps a missing storage size and missing metrics as null', () => {
    const out = buildSupportExport({ ...input(), local: { ...input().local, storageBytes: null }, metrics: null }, fixedNow);
    expect(out.local.storageBytes).toBeNull();
    expect(out.metrics).toBeNull();
  });

  it('reports only the four known metric counters', () => {
    const out = buildSupportExport(
      {
        ...input(),
        metrics: {
          enabled: false,
          counters: { app_open: 1, scan_saved: 2, party_saved: 3, export_json: 4, secret: 99 },
        },
      } as unknown as SupportExportInput,
      fixedNow,
    );
    expect(out.metrics).toEqual({
      enabled: false,
      counters: { app_open: 1, scan_saved: 2, party_saved: 3, export_json: 4 },
    });
    expect(Object.keys(out.metrics!.counters).sort()).toEqual([...SUPPORT_METRIC_KEYS].sort());
  });

  it('uses a dated, sortable file name', () => {
    expect(supportFileName(new Date('2026-12-14T22:30:00Z'))).toBe(
      'trainer-companion-support-2026-12-14.json',
    );
  });
});
