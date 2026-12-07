import type { PortableSnapshot, Repository } from '../db/types';
import { backupToPortableSnapshot, type CloudBackupData } from './backup';

/**
 * The single restore path used by the store and the integration suite. It
 * replaces only the portable tables through the repository's atomic write API;
 * scans, chat, entitlement and other local tables are not touched.
 */
export function restorePortableCloudBackup(
  repo: Repository,
  data: CloudBackupData,
): Promise<PortableSnapshot> {
  return repo.replacePortable((current) => backupToPortableSnapshot(data, current));
}
