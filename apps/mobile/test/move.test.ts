import { describe, expect, it } from 'vitest';
import { isImportTooLarge, MAX_MOVE_CHARS, moveFileName, summarizeMoveFile } from '../src/move';

const EXPORTED_AT = Date.UTC(2026, 11, 9, 10, 30);

function exportFile(overrides: Record<string, unknown> = {}): string {
  return JSON.stringify({
    format: 'trainer-companion-export',
    version: 1,
    exportedAt: EXPORTED_AT,
    box: [{ id: 'a' }, { id: 'b' }],
    parties: [{ id: 'party:one' }],
    scans: [{ id: 'scan:one' }, { id: 'scan:two' }, { id: 'scan:three' }],
    chat: { rooms: [], messages: [{ id: 'message:one' }] },
    ...overrides,
  });
}

describe('summarizeMoveFile', () => {
  it('reads the counts a move screen needs', () => {
    const result = summarizeMoveFile(exportFile());
    expect(result).toEqual({
      ok: true,
      exportedAt: EXPORTED_AT,
      boxCount: 2,
      partyCount: 1,
      scanCount: 3,
      chatMessages: 1,
      hasChat: true,
    });
  });

  it('does not require optional scans, chat or an export time', () => {
    const result = summarizeMoveFile(
      JSON.stringify({
        format: 'trainer-companion-export',
        box: [],
        parties: [],
      }),
    );
    expect(result).toEqual({
      ok: true,
      exportedAt: null,
      boxCount: 0,
      partyCount: 0,
      scanCount: 0,
      chatMessages: 0,
      hasChat: false,
    });
  });

  it('rejects an oversized paste before parsing it', () => {
    expect(isImportTooLarge('x'.repeat(MAX_MOVE_CHARS + 1))).toBe(true);
    expect(isImportTooLarge('x'.repeat(MAX_MOVE_CHARS))).toBe(false);
    const result = summarizeMoveFile('x'.repeat(MAX_MOVE_CHARS + 1));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.code).toBe('too-large');
  });

  it('rejects an empty paste', () => {
    const result = summarizeMoveFile('   ');
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.code).toBe('empty');
  });

  it('rejects malformed JSON', () => {
    const result = summarizeMoveFile('{ "format": "trainer-companion-export", ');
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe('invalid-json');
      expect(result.error).toMatch(/valid JSON/);
    }
  });

  it('rejects a recovery diagnostics file', () => {
    const result = summarizeMoveFile(
      JSON.stringify({ format: 'trainer-companion-recovery', generatedAt: EXPORTED_AT }),
    );
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.code).toBe('recovery');
  });

  it('rejects another app or an unlabelled JSON file', () => {
    const other = summarizeMoveFile(JSON.stringify({ format: 'some-other-backup', box: [], parties: [] }));
    expect(other.ok).toBe(false);
    if (!other.ok) expect(other.code).toBe('not-export');

    const unlabelled = summarizeMoveFile(JSON.stringify({ box: [], parties: [] }));
    expect(unlabelled.ok).toBe(false);
    if (!unlabelled.ok) expect(unlabelled.code).toBe('not-export');

    const array = summarizeMoveFile('[]');
    expect(array.ok).toBe(false);
    if (!array.ok) expect(array.code).toBe('not-export');
  });

  it('rejects an export without the two replaceable lists', () => {
    const missingParties = summarizeMoveFile(
      JSON.stringify({ format: 'trainer-companion-export', box: [] }),
    );
    expect(missingParties.ok).toBe(false);
    if (!missingParties.ok) expect(missingParties.code).toBe('missing-arrays');

    const missingBox = summarizeMoveFile(
      JSON.stringify({ format: 'trainer-companion-export', parties: [] }),
    );
    expect(missingBox.ok).toBe(false);
    if (!missingBox.ok) expect(missingBox.code).toBe('missing-arrays');
  });
});

describe('moveFileName', () => {
  it('uses the export date so two files are easy to tell apart', () => {
    expect(moveFileName(new Date('2026-12-09T23:30:00Z'))).toBe(
      'trainer-companion-move-2026-12-09.json',
    );
    expect(moveFileName(new Date('2026-01-02T00:00:00Z'))).toBe(
      'trainer-companion-move-2026-01-02.json',
    );
  });
});
