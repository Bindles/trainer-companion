/**
 * Guided phone migration, without an account.
 *
 * A move file is the normal JSON export: box, saved parties, scans, chat,
 * settings and entitlement. This module only reads enough of it to show a
 * summary before the screen replaces the local snapshot. It never writes,
 * uploads or fetches anything.
 */

export const MOVE_FILE_FORMAT = 'trainer-companion-export';
/** A 2,000-Pokémon export is well under this; the cap only stops a pasted log. */
export const MAX_MOVE_CHARS = 32 * 1024 * 1024;

/**
 * The same cap protects the import path in the store. A very large paste must
 * be rejected before JSON.parse, not after it has blocked the tab.
 */
export function isImportTooLarge(text: string): boolean {
  return text.length > MAX_MOVE_CHARS;
}

export type MoveErrorCode =
  | 'empty'
  | 'too-large'
  | 'invalid-json'
  | 'recovery'
  | 'not-export'
  | 'missing-arrays';

export interface MoveSummary {
  ok: true;
  exportedAt: number | null;
  boxCount: number;
  partyCount: number;
  scanCount: number;
  chatMessages: number;
  hasChat: boolean;
}

export interface MoveFailure {
  ok: false;
  code: MoveErrorCode;
  error: string;
}

export type MoveCheck = MoveSummary | MoveFailure;

function failure(code: MoveErrorCode, error: string): MoveFailure {
  return { ok: false, code, error };
}

/**
 * Reads a pasted move file and returns counts, or a clear reason it cannot be
 * imported. This mirrors the checks `importJson` makes, so a file that passes
 * here is not rejected a moment later by the store.
 */
export function summarizeMoveFile(text: string): MoveCheck {
  if (isImportTooLarge(text)) {
    return failure(
      'too-large',
      'That file is too large to check. Use the JSON export from the old phone.',
    );
  }
  const trimmed = text.trim();
  if (!trimmed) return failure('empty', 'Paste the move file first.');

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    return failure(
      'invalid-json',
      'That is not valid JSON. Copy the whole file, including the first and last braces.',
    );
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return failure('not-export', 'That is not a Trainer Companion move file.');
  }

  const record = parsed as Record<string, unknown>;
  if (record.format === 'trainer-companion-recovery') {
    return failure(
      'recovery',
      'That is a recovery diagnostics file, not a move file. Export a move file on the old phone.',
    );
  }
  if (record.format !== MOVE_FILE_FORMAT) {
    return failure(
      'not-export',
      'That is not a Trainer Companion move file. On the old phone, open Move to a new phone and export the file.',
    );
  }
  if (!Array.isArray(record.box) || !Array.isArray(record.parties)) {
    return failure(
      'missing-arrays',
      'That file has no Box or saved-parties list. Export it again from the old phone.',
    );
  }

  const exportedAt =
    typeof record.exportedAt === 'number' && Number.isFinite(record.exportedAt) && record.exportedAt > 0
      ? record.exportedAt
      : null;
  const chat = record.chat as { messages?: unknown } | undefined;
  const chatMessages = Array.isArray(chat?.messages) ? chat.messages.length : 0;

  return {
    ok: true,
    exportedAt,
    boxCount: record.box.length,
    partyCount: record.parties.length,
    scanCount: Array.isArray(record.scans) ? record.scans.length : 0,
    chatMessages,
    hasChat: chatMessages > 0,
  };
}

/** Matches the date on the export so two move files are easy to tell apart. */
export function moveFileName(now: Date): string {
  return `trainer-companion-move-${now.toISOString().slice(0, 10)}.json`;
}
