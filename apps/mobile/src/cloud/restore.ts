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
  keepMetricsOptIn?: boolean,
): Promise<PortableSnapshot> {
  return repo.replacePortable((current) => {
    const snapshot = backupToPortableSnapshot(data, current);
    if (keepMetricsOptIn === undefined) return snapshot;
    // The backup always carries false. Keep the choice this device already
    // made instead of letting a restore turn counting on or off by surprise.
    return {
      ...snapshot,
      settings: { ...snapshot.settings, metricsOptIn: keepMetricsOptIn },
    };
  });
}
