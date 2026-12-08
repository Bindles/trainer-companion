import type { Persisted } from './storage';
import type { RepositorySnapshot } from './types';

/**
 * Build a download that the existing Data and storage import can read when a
 * snapshot was recoverable. If the database and every fallback are unreadable,
 * the file still carries the failure context instead of pretending to be a
 * backup. Only the repository snapshot is included; auth keys are never read.
 */
export function buildRecoveryText(
  snapshot: Persisted | RepositorySnapshot | null,
  error: string | null,
  rawSnapshot: string | null = null,
): string {
  const exportedAt = Date.now();
  // A snapshot without both collections cannot round-trip through importJson;
  // labeling it as an export would let an empty recovery file erase data.
  const importable = snapshot !== null && Array.isArray(snapshot.box) && Array.isArray(snapshot.parties);
  const body = importable
    ? {
        format: 'trainer-companion-export',
        version: 1,
        exportedAt,
        ...snapshot,
        recovery: {
          error,
          hasSnapshot: true,
          generatedBy: 'trainer-companion-recovery',
        },
      }
    : {
        format: 'trainer-companion-recovery',
        version: 1,
        exportedAt,
        box: [],
        parties: [],
        scans: [],
        recovery: {
          error,
          hasSnapshot: false,
          rawSnapshot,
          generatedBy: 'trainer-companion-recovery',
        },
      };
  return JSON.stringify(body, null, 2);
}
