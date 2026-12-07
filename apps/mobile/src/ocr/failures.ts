import type { ScanResult } from '@pt/scanner';
import type { KvStore } from '../platform/kv';

const KEY = 'ocr-failures.v1';
export const MAX_FAILURES = 20;
/** A header crop is a few hundred KB at most; anything larger is truncated out. */
export const MAX_CROP_CHARS = 160_000;

export interface FailureToken {
  text: string;
  confidence: number;
  box: { x: number; y: number; w: number; h: number };
}

export interface OcrFailureRecord {
  id: string;
  createdAt: number;
  platform: string;
  status: ScanResult['status'];
  error?: string;
  message: string;
  profileId: string | null;
  cp: number | null;
  formId: string | null;
  confidence: ScanResult['confidence'];
  tokens?: FailureToken[];
  /** A header crop, never the full screen. */
  crop?: string;
  cropOmitted?: boolean;
  image?: { width: number; height: number };
}

function newId(now: number): string {
  return `ocr-${now.toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

/** Overlong crops are dropped rather than blowing the local storage quota. */
export function trimFailure(record: OcrFailureRecord): OcrFailureRecord {
  const next: OcrFailureRecord = {
    ...record,
    id: record.id || newId(record.createdAt || Date.now()),
    createdAt: record.createdAt || Date.now(),
    tokens: record.tokens?.slice(0, 24),
  };
  if (next.crop && next.crop.length > MAX_CROP_CHARS) {
    delete next.crop;
    next.cropOmitted = true;
  }
  return next;
}

export function appendFailure(
  existing: readonly OcrFailureRecord[],
  record: OcrFailureRecord,
  max = MAX_FAILURES,
): OcrFailureRecord[] {
  return [trimFailure(record), ...existing].slice(0, Math.max(1, max));
}

async function backend(store?: KvStore): Promise<KvStore> {
  return store ?? (await import('../platform/kv')).kv;
}

export async function listFailures(store?: KvStore): Promise<OcrFailureRecord[]> {
  const kv = await backend(store);
  const raw = await kv.read(KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((entry): entry is OcrFailureRecord => {
      if (!entry || typeof entry !== 'object') return false;
      const value = entry as Partial<OcrFailureRecord>;
      return typeof value.id === 'string' && typeof value.message === 'string';
    });
  } catch {
    return [];
  }
}

export async function recordFailure(
  record: Omit<OcrFailureRecord, 'id' | 'createdAt'> & { id?: string; createdAt?: number },
  store?: KvStore,
): Promise<void> {
  const kv = await backend(store);
  const existing = await listFailures(store);
  const next = appendFailure(existing, {
    ...record,
    id: record.id ?? newId(Date.now()),
    createdAt: record.createdAt ?? Date.now(),
  });
  await kv.write(KEY, JSON.stringify(next));
}

export async function clearFailures(store?: KvStore): Promise<void> {
  const kv = await backend(store);
  await kv.remove(KEY);
}

export async function exportFailures(store?: KvStore): Promise<string> {
  const failures = await listFailures(store);
  return JSON.stringify(
    {
      format: 'trainer-companion-ocr-failures',
      version: 1,
      exportedAt: Date.now(),
      count: failures.length,
      failures,
    },
    null,
    2,
  );
}

export function failureSummary(failures: readonly OcrFailureRecord[]): {
  count: number;
  withCrop: number;
  oldest: number | null;
} {
  return {
    count: failures.length,
    withCrop: failures.filter((failure) => Boolean(failure.crop)).length,
    oldest: failures.length === 0 ? null : Math.min(...failures.map((failure) => failure.createdAt)),
  };
}
