import type { ChatMessage } from './chat/types';
import { kv } from './platform/kv';
import { APP_VERSION } from './version';

/**
 * Device-local moderation for the public relay rooms.
 *
 * There is no moderation server. A block hides content on this device; it
 * cannot remove the other trainer from the relay or stop them reading it. A
 * report is a local receipt plus text the trainer can copy and send to support.
 * Nothing in this module makes a network call.
 */
export const MODERATION_STORAGE_KEY = 'moderation-v1';
export const SUPPORT_EMAIL = 'support@trainercompanion.app';
export const REPORT_APP_VERSION = APP_VERSION;
export const MAX_BLOCKED_CODES = 100;
export const MAX_BLOCKED_HANDLES = 100;
export const MAX_REPORTS = 20;
export const MAX_REPORT_EXCERPT = 200;

/** The default local handle is shared by every unnamed trainer, so it is not a safe block key. */
const SHARED_DEFAULT_HANDLE = 'local.trainer';

export type ReportKind = 'chat' | 'lobby';

export interface ReportRecord {
  id: string;
  createdAt: number;
  kind: ReportKind;
  roomName: string;
  roomCode: string;
  authorName: string;
  authorHandle: string;
  trainerCode: string;
  excerpt: string;
  detail: string;
}

export interface ModerationState {
  /** Twelve-digit trainer codes hidden on this device. */
  blockedCodes: string[];
  /** Lower-case handles hidden on this device. */
  blockedHandles: string[];
  /** Local report receipts; nothing is sent by the app. */
  reports: ReportRecord[];
}

export interface ReportInput {
  kind: ReportKind;
  roomName?: string;
  roomCode?: string;
  authorName?: string;
  authorHandle?: string;
  trainerCode?: string;
  excerpt?: string;
  detail?: string;
}

export function emptyModeration(): ModerationState {
  return { blockedCodes: [], blockedHandles: [], reports: [] };
}

export function normalizeHandle(value: unknown): string {
  if (typeof value !== 'string') return '';
  return value.trim().replace(/^@+/, '').trim().toLowerCase().replace(/\s+/g, '').slice(0, 24);
}

export function normalizeCode(value: unknown): string {
  if (typeof value !== 'string') return '';
  return value.replace(/\D/g, '').slice(0, 12);
}

function cleanText(value: unknown, max: number): string {
  if (typeof value !== 'string') return '';
  return value.replace(/\s+/g, ' ').trim().slice(0, max);
}

function uniqueStrings(value: unknown, normalize: (entry: unknown) => string, max: number): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const output: string[] = [];
  for (const entry of value) {
    const normalized = normalize(entry);
    if (!normalized || seen.has(normalized)) continue;
    seen.add(normalized);
    output.push(normalized);
    if (output.length >= max) break;
  }
  return output;
}

function sanitizeReport(value: unknown): ReportRecord | null {
  if (!value || typeof value !== 'object') return null;
  const record = value as Record<string, unknown>;
  const id = cleanText(record.id, 80);
  const kind = record.kind === 'chat' || record.kind === 'lobby' ? record.kind : null;
  const createdAt = Number(record.createdAt);
  if (!id || !kind || !Number.isFinite(createdAt) || createdAt <= 0) return null;
  return {
    id,
    createdAt,
    kind,
    roomName: cleanText(record.roomName, 42),
    roomCode: cleanText(record.roomCode, 12).toUpperCase(),
    authorName: cleanText(record.authorName, 28),
    authorHandle: normalizeHandle(record.authorHandle),
    trainerCode: normalizeCode(record.trainerCode),
    excerpt: cleanText(record.excerpt, MAX_REPORT_EXCERPT),
    detail: cleanText(record.detail, 160),
  };
}

/** Stored data is untrusted after an import or an old build. */
export function sanitizeModeration(value: unknown): ModerationState {
  const source = value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
  const seenReports = new Set<string>();
  const reports = Array.isArray(source.reports)
    ? source.reports
        .flatMap((entry) => {
          const report = sanitizeReport(entry);
          return report ? [report] : [];
        })
        .filter((report) => {
          if (seenReports.has(report.id)) return false;
          seenReports.add(report.id);
          return true;
        })
        .slice(0, MAX_REPORTS)
    : [];
  return {
    blockedCodes: uniqueStrings(source.blockedCodes, normalizeCode, MAX_BLOCKED_CODES).filter(
      (code) => code.length === 12,
    ),
    blockedHandles: uniqueStrings(source.blockedHandles, normalizeHandle, MAX_BLOCKED_HANDLES).filter(
      (handle) => handle.length > 0 && handle !== SHARED_DEFAULT_HANDLE,
    ),
    reports,
  };
}

export function isCodeBlocked(state: ModerationState, value: unknown): boolean {
  const code = normalizeCode(value);
  return code.length === 12 && state.blockedCodes.includes(code);
}

export function isHandleBlocked(state: ModerationState, value: unknown): boolean {
  const handle = normalizeHandle(value);
  return handle.length > 0 && handle !== SHARED_DEFAULT_HANDLE && state.blockedHandles.includes(handle);
}

export function blockCode(state: ModerationState, value: unknown): ModerationState {
  const code = normalizeCode(value);
  if (code.length !== 12 || state.blockedCodes.includes(code)) return state;
  return {
    ...state,
    blockedCodes: [code, ...state.blockedCodes].slice(0, MAX_BLOCKED_CODES),
  };
}

export function blockHandle(state: ModerationState, value: unknown): ModerationState {
  const handle = normalizeHandle(value);
  if (!handle || handle === SHARED_DEFAULT_HANDLE || state.blockedHandles.includes(handle)) return state;
  return {
    ...state,
    blockedHandles: [handle, ...state.blockedHandles].slice(0, MAX_BLOCKED_HANDLES),
  };
}

export function unblockAll(state: ModerationState): ModerationState {
  return { ...state, blockedCodes: [], blockedHandles: [] };
}

export function createReport(input: ReportInput, now = Date.now()): ReportRecord {
  const suffix = Math.random().toString(36).slice(2, 8);
  return {
    id: `report:${now.toString(36)}:${suffix}`,
    createdAt: now,
    kind: input.kind,
    roomName: cleanText(input.roomName, 42),
    roomCode: cleanText(input.roomCode, 12).toUpperCase(),
    authorName: cleanText(input.authorName, 28),
    authorHandle: normalizeHandle(input.authorHandle),
    trainerCode: normalizeCode(input.trainerCode),
    excerpt: cleanText(input.excerpt, MAX_REPORT_EXCERPT),
    detail: cleanText(input.detail, 160),
  };
}

export function addReport(state: ModerationState, report: ReportRecord): ModerationState {
  const clean = sanitizeReport(report);
  if (!clean) return state;
  return {
    ...state,
    reports: [clean, ...state.reports.filter((entry) => entry.id !== clean.id)].slice(0, MAX_REPORTS),
  };
}

export function clearReports(state: ModerationState): ModerationState {
  return { ...state, reports: [] };
}

/** The text the trainer copies. It says plainly that the app did not send it. */
export function reportText(report: ReportRecord): string {
  const author = [report.authorName, report.authorHandle ? `@${report.authorHandle}` : '']
    .filter(Boolean)
    .join(' ');
  return [
    'Trainer Companion report',
    `App version: ${REPORT_APP_VERSION}`,
    `Created: ${new Date(report.createdAt).toISOString()}`,
    `Where: ${report.kind === 'lobby' ? 'Team Up board' : 'Chat room'}`,
    report.roomName ? `Room: ${report.roomName}` : '',
    report.roomCode ? `Room code: ${report.roomCode}` : '',
    author ? `Author: ${author}` : '',
    report.trainerCode.length === 12 ? `Trainer code: ${report.trainerCode}` : '',
    report.excerpt ? `Excerpt: ${report.excerpt}` : '',
    report.detail ? `Detail: ${report.detail}` : '',
    '',
    `Send this report to ${SUPPORT_EMAIL}.`,
    'The app stores this on the device and does not send it automatically.',
  ]
    .filter((line) => line !== '')
    .join('\n');
}

/** A blocked handle hides that sender's messages on this device, never the sender's own copy. */
export function isMessageHidden(
  state: ModerationState,
  message: Pick<ChatMessage, 'authorId' | 'authorHandle' | 'card'>,
  viewerId: string,
): boolean {
  if (message.authorId === viewerId) return false;
  if (isHandleBlocked(state, message.authorHandle)) return true;
  if (message.card?.kind === 'raid' && isCodeBlocked(state, message.card.trainerCode ?? '')) {
    return true;
  }
  return false;
}

/**
 * A listing is blocked by trainer code when it has one. Older listings without
 * a code fall back to the host name, normalised like a handle. That fallback
 * can match another host with the same name, so the UI says so.
 */
export function isLobbyBlocked(
  state: ModerationState,
  card: { trainerCode?: string | null; hostName?: string | null },
): boolean {
  const code = normalizeCode(card.trainerCode ?? '');
  // A code is the identity when the listing has one. Falling back to the host
  // name as well would hide every host with the same display name.
  if (code.length === 12) return isCodeBlocked(state, code);
  return isHandleBlocked(state, card.hostName ?? '');
}

export function filterLobbiesByBlocked<T extends { card: { trainerCode?: string | null; hostName?: string | null } }>(
  lobbies: T[],
  state: ModerationState,
): T[] {
  return lobbies.filter((lobby) => !isLobbyBlocked(state, lobby.card));
}

export async function readModeration(): Promise<ModerationState> {
  try {
    const raw = await kv.read(MODERATION_STORAGE_KEY);
    if (!raw) return emptyModeration();
    return sanitizeModeration(JSON.parse(raw));
  } catch {
    return emptyModeration();
  }
}

/** Deletes every block and report receipt on this device. */
export async function clearModerationStore(): Promise<void> {
  try {
    await kv.remove(MODERATION_STORAGE_KEY);
  } catch {
    // A missing record is already the desired state.
  }
}

export async function writeModeration(state: ModerationState): Promise<ModerationState> {
  const clean = sanitizeModeration(state);
  try {
    await kv.write(MODERATION_STORAGE_KEY, JSON.stringify(clean));
  } catch {
    // Keep the in-memory state; a full disk must not break chat.
  }
  return clean;
}
