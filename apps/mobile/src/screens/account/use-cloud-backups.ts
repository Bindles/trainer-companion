import { useCallback, useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { useAuth } from '../../auth/AuthProvider';
import {
  CLOUD_BACKUP_VERSION,
  backupPlatform,
  cloudBackupAccess,
  decodeCloudBackup,
  encodeCloudBackup,
  type CloudBackupAccess,
} from '../../cloud/backup';
import {
  deleteAllCloudBackups,
  deleteCloudBackup,
  downloadCloudBackup,
  listCloudBackups,
  pruneCloudBackups,
  uploadCloudBackup,
  type CloudBackupMeta,
} from '../../cloud/client';
import { confirmAction } from '../../platform/confirm';
import { useApp } from '../../store';

export type CloudBackupBusy = 'backup' | 'restore' | 'delete' | null;

export interface CloudBackups {
  access: CloudBackupAccess;
  preview: boolean;
  backups: CloudBackupMeta[];
  loading: boolean;
  busy: CloudBackupBusy;
  error: string | null;
  backupNow: () => Promise<void>;
  restore: (backup: CloudBackupMeta) => Promise<void>;
  remove: (backup: CloudBackupMeta) => Promise<void>;
  removeAll: () => Promise<void>;
}

function messageFor(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}

/**
 * All network and confirmation work for the account backup card. Keeping it out
 * of the screen makes the three access states (not configured, signed out,
 * ready) small enough to read and leaves the component purely presentational.
 */
export function useCloudBackups(): CloudBackups {
  const {
    tr,
    box,
    parties,
    settings,
    bundle,
    restoreCloudBackup,
    showNotice,
  } = useApp();
  const { cloudConfigured, profile, preview, client, ensureClient } = useAuth();
  const [backups, setBackups] = useState<CloudBackupMeta[]>([]);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState<CloudBackupBusy>(null);
  const [error, setError] = useState<string | null>(null);

  const access = cloudBackupAccess({
    configured: cloudConfigured,
    signedIn: Boolean(profile),
  });
  const profileId = profile?.id ?? null;

  // A restored session loads the client before this screen mounts. A fresh
  // sign-in also does. This covers a warm reload where the session probe and
  // the account panel race each other.
  useEffect(() => {
    if (access === 'ready' && !client) void ensureClient().catch(() => undefined);
  }, [access, client, ensureClient]);

  const load = useCallback(async () => {
    if (access !== 'ready' || !client) return;
    setLoading(true);
    setError(null);
    try {
      setBackups(await listCloudBackups(client));
    } catch (loadError) {
      setError(
        messageFor(
          loadError,
          tr('The cloud backup list could not be loaded.', 'クラウドバックアップ一覧を読み込めませんでした。'),
        ),
      );
    } finally {
      setLoading(false);
    }
  }, [access, client, tr]);

  useEffect(() => {
    // A profile change is an account boundary. Never leave the previous
    // account's metadata visible while the new list is loading or if it fails.
    setBackups([]);
    setError(null);
    void load();
  }, [load, profileId]);

  const backupNow = useCallback(async () => {
    if (!client || access !== 'ready') return;
    setBusy('backup');
    setError(null);
    try {
      const encoded = encodeCloudBackup({
        box,
        parties,
        settings,
        platform: backupPlatform(Platform.OS),
        catalogVersion: bundle.meta.version,
      });
      await uploadCloudBackup(client, {
        payload: encoded.payload,
        payloadBytes: encoded.payloadBytes,
        summary: encoded.summary,
        schemaVersion: CLOUD_BACKUP_VERSION,
        catalogVersion: bundle.meta.version,
        platform: backupPlatform(Platform.OS),
      });
      // A successful upload is not turned into a failure if pruning fails; the
      // database trigger enforces the five-row cap independently.
      await pruneCloudBackups(client);
      await load();
      showNotice(
        tr('Cloud backup saved to your account.', 'クラウドバックアップをアカウントに保存しました。'),
        'success',
      );
    } catch (backupError) {
      setError(
        messageFor(
          backupError,
          tr('The cloud backup could not be saved.', 'クラウドバックアップを保存できませんでした。'),
        ),
      );
    } finally {
      setBusy(null);
    }
  }, [access, box, bundle.meta.version, client, load, parties, settings, showNotice, tr]);

  const restore = useCallback(
    async (backup: CloudBackupMeta) => {
      if (!client) return;
      setBusy('restore');
      setError(null);
      try {
        const payload = await downloadCloudBackup(client, backup.id);
        const envelope = decodeCloudBackup(payload);
        const summary = {
          box: envelope.data.box.length,
          parties: envelope.data.parties.length,
        };
        const ok = await confirmAction(
          tr('Restore this cloud backup?', 'このクラウドバックアップを復元？'),
          tr(
            `${summary.box} Pokémon and ${summary.parties} saved parties will replace the local box and parties. Trainer settings are restored too. Scans, chat and Pro status stay on this device.`,
            `ポケモン${summary.box}匹と保存パーティ${summary.parties}件で、端末のボックスとパーティを置き換えます。トレーナー設定も復元されます。スキャン・チャット・Pro状態は端末に残ります。`,
          ),
          tr('Restore backup', 'バックアップを復元'),
        );
        if (!ok) return;
        await restoreCloudBackup(envelope.data);
      } catch (restoreError) {
        setError(
          messageFor(
            restoreError,
            tr('The cloud backup could not be restored.', 'クラウドバックアップを復元できませんでした。'),
          ),
        );
      } finally {
        setBusy(null);
      }
    },
    [client, restoreCloudBackup, tr],
  );

  const remove = useCallback(
    async (backup: CloudBackupMeta) => {
      if (!client) return;
      const ok = await confirmAction(
        tr('Delete this cloud backup?', 'このクラウドバックアップを削除？'),
        tr(
          'The snapshot is removed from your account. The local box and parties are not touched.',
          'アカウントからスナップショットを削除します。端末のボックスとパーティは変更されません。',
        ),
        tr('Delete backup', 'バックアップを削除'),
      );
      if (!ok) return;
      setBusy('delete');
      setError(null);
      try {
        await deleteCloudBackup(client, backup.id);
        await load();
        showNotice(tr('Cloud backup deleted.', 'クラウドバックアップを削除しました。'), 'success');
      } catch (deleteError) {
        setError(
          messageFor(
            deleteError,
            tr('The cloud backup could not be deleted.', 'クラウドバックアップを削除できませんでした。'),
          ),
        );
      } finally {
        setBusy(null);
      }
    },
    [client, load, showNotice, tr],
  );

  const removeAll = useCallback(async () => {
    if (!client || !profileId) return;
    const ok = await confirmAction(
      tr('Delete every cloud backup?', 'すべてのクラウドバックアップを削除？'),
      tr(
        'All snapshots on this account are removed. The local box, parties and Pro status stay on this device.',
        'このアカウントのすべてのスナップショットを削除します。端末のボックス・パーティ・Pro状態は残ります。',
      ),
      tr('Delete all backups', 'すべてのバックアップを削除'),
    );
    if (!ok) return;
    setBusy('delete');
    setError(null);
    try {
      await deleteAllCloudBackups(client, profileId);
      await load();
      showNotice(tr('All cloud backups deleted.', 'すべてのクラウドバックアップを削除しました。'), 'success');
    } catch (deleteError) {
      setError(
        messageFor(
          deleteError,
          tr('The cloud backups could not be deleted.', 'クラウドバックアップを削除できませんでした。'),
        ),
      );
    } finally {
      setBusy(null);
    }
  }, [client, load, profileId, showNotice, tr]);

  return {
    access,
    preview,
    backups,
    loading,
    busy,
    error,
    backupNow,
    restore,
    remove,
    removeAll,
  };
}
