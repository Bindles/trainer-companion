/**
 * A small, local support file.
 *
 * Every field is built explicitly from the input. The builder never spreads an
 * input object, so a caller cannot add a trainer name, code, box row, note,
 * chat message or install id to the file by accident. Counts and text are
 * clamped; a malformed value becomes a safe default.
 */
export const SUPPORT_EXPORT_FORMAT = 'trainer-companion-support';
export const SUPPORT_EXPORT_PRIVACY =
  'No trainer name, trainer code, box or scan data, nicknames, notes, chat text, room codes, account ids, install id, relay URL or tokens.';

export type SupportLanguage = 'en' | 'ja';

export type SupportMetricKey = 'app_open' | 'scan_saved' | 'party_saved' | 'export_json';

export const SUPPORT_METRIC_KEYS: readonly SupportMetricKey[] = [
  'app_open',
  'scan_saved',
  'party_saved',
  'export_json',
];

export interface SupportExportInput {
  app: {
    version: string;
    buildLabel: string;
    platform: string;
    language: string;
  };
  catalogue: {
    version: string;
    builtAt: number;
    sampleRotation: boolean;
    counts: { forms: number; moves: number; bosses: number; events: number; cups: number };
  };
  local: {
    storageBytes: number | null;
    counts: {
      box: number;
      parties: number;
      scans: number;
      chatRooms: number;
      chatMessages: number;
    };
  };
  ocr: { profiles: number; failures: number; failuresWithCrop: number };
  settings: {
    notifications: { dailyReset: boolean; quietHours: [number, number] };
    autoScan: { enabled: boolean; notifications: boolean; autoSave: boolean };
    metricsOptIn: boolean;
    weatherSource: 'manual' | 'device';
  };
  metrics: {
    enabled: boolean;
    counters: Record<SupportMetricKey, number>;
  } | null;
}

export interface SupportExport {
  format: typeof SUPPORT_EXPORT_FORMAT;
  exportedAt: number;
  privacy: string;
  app: { version: string; buildLabel: string; platform: string; language: SupportLanguage };
  catalogue: {
    version: string;
    builtAt: number;
    sampleRotation: boolean;
    counts: { forms: number; moves: number; bosses: number; events: number; cups: number };
  };
  local: {
    storageBytes: number | null;
    counts: {
      box: number;
      parties: number;
      scans: number;
      chatRooms: number;
      chatMessages: number;
    };
  };
  ocr: { profiles: number; failures: number; failuresWithCrop: number };
  settings: {
    notifications: { dailyReset: boolean; quietHours: [number, number] };
    autoScan: { enabled: boolean; notifications: boolean; autoSave: boolean };
    metricsOptIn: boolean;
    weatherSource: 'manual' | 'device';
  };
  metrics: { enabled: boolean; counters: Record<SupportMetricKey, number> } | null;
}

/** A support file never needs a large value; this keeps a corrupt count harmless. */
const MAX_COUNT = 1_000_000;

function text(value: unknown, max = 80): string {
  if (typeof value !== 'string') return 'unknown';
  const clean = value.trim().slice(0, max);
  return clean || 'unknown';
}

function count(value: unknown): number {
  const number = Math.floor(Number(value));
  if (!Number.isFinite(number) || number <= 0) return 0;
  return Math.min(number, MAX_COUNT);
}

function time(value: unknown): number {
  const number = Math.floor(Number(value));
  return Number.isFinite(number) && number > 0 ? number : 0;
}

function hour(value: unknown): number {
  const number = Math.round(Number(value));
  return Number.isFinite(number) && number >= 0 && number <= 23 ? number : 0;
}

function bytes(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  return count(value);
}

function language(value: unknown): SupportLanguage {
  return value === 'ja' ? 'ja' : 'en';
}

function counters(value: unknown): Record<SupportMetricKey, number> {
  const record = value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
  return {
    app_open: count(record.app_open),
    scan_saved: count(record.scan_saved),
    party_saved: count(record.party_saved),
    export_json: count(record.export_json),
  };
}

/**
 * Build the file. `now` is explicit so a test can fix the date; everything else
 * comes from the input and is rebuilt field by field.
 */
export function buildSupportExport(input: SupportExportInput, now: number = Date.now()): SupportExport {
  const app = input?.app;
  const catalogue = input?.catalogue;
  const local = input?.local;
  const ocr = input?.ocr;
  const settings = input?.settings;
  const metrics = input?.metrics;

  return {
    format: SUPPORT_EXPORT_FORMAT,
    exportedAt: time(now),
    privacy: SUPPORT_EXPORT_PRIVACY,
    app: {
      version: text(app?.version, 40),
      buildLabel: text(app?.buildLabel, 40),
      platform: text(app?.platform, 20),
      language: language(app?.language),
    },
    catalogue: {
      version: text(catalogue?.version, 80),
      builtAt: time(catalogue?.builtAt),
      sampleRotation: catalogue?.sampleRotation === true,
      counts: {
        forms: count(catalogue?.counts?.forms),
        moves: count(catalogue?.counts?.moves),
        bosses: count(catalogue?.counts?.bosses),
        events: count(catalogue?.counts?.events),
        cups: count(catalogue?.counts?.cups),
      },
    },
    local: {
      storageBytes: bytes(local?.storageBytes),
      counts: {
        box: count(local?.counts?.box),
        parties: count(local?.counts?.parties),
        scans: count(local?.counts?.scans),
        chatRooms: count(local?.counts?.chatRooms),
        chatMessages: count(local?.counts?.chatMessages),
      },
    },
    ocr: {
      profiles: count(ocr?.profiles),
      failures: count(ocr?.failures),
      failuresWithCrop: count(ocr?.failuresWithCrop),
    },
    settings: {
      notifications: {
        dailyReset: settings?.notifications?.dailyReset === true,
        quietHours: [
          hour(settings?.notifications?.quietHours?.[0]),
          hour(settings?.notifications?.quietHours?.[1]),
        ],
      },
      autoScan: {
        enabled: settings?.autoScan?.enabled === true,
        notifications: settings?.autoScan?.notifications === true,
        autoSave: settings?.autoScan?.autoSave === true,
      },
      metricsOptIn: settings?.metricsOptIn === true,
      weatherSource: settings?.weatherSource === 'device' ? 'device' : 'manual',
    },
    metrics: metrics
      ? {
          enabled: metrics.enabled === true,
          counters: counters(metrics.counters),
        }
      : null,
  };
}

/** The same dated name the other exports use, so files are easy to sort. */
export function supportFileName(now: Date = new Date()): string {
  const date = Number.isNaN(now.getTime()) ? new Date() : now;
  return `trainer-companion-support-${date.toISOString().slice(0, 10)}.json`;
}
