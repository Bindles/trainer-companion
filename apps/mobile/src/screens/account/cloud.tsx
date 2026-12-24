import { useAuth } from '../../auth/AuthProvider';
import { Button, Callout, Card, Text } from '../../components/ui';
import { useNav } from '../../navigation';
import { useApp } from '../../store';
import { colors } from '../../theme';
import {
  CloudBackupList,
  CloudSetupCard,
  CloudSignedOutCard,
  CloudStatus,
} from './cloud-parts';
import { useCloudBackups } from './use-cloud-backups';

/**
 * Account-scoped, manually triggered backup. Every layer stays optional: the
 * app runs without Supabase values and without a session, and the card is only
 * live when both a client and a signed-in user exist. RLS, not this component,
 * is the tenancy boundary. Manual backup is deliberately not plan-gated;
 * automatic sync is not built and is not sold.
 */
export function CloudBackupCard() {
  const { tr } = useApp();
  const { exitPreview } = useAuth();
  const { push } = useNav();
  const cloud = useCloudBackups();

  if (cloud.access === 'not_configured') {
    return <CloudSetupCard onExport={() => push({ name: 'data', key: `data:${Date.now()}` })} />;
  }

  if (cloud.access === 'signed_out') {
    return (
      <CloudSignedOutCard
        preview={cloud.preview}
        onConnect={
          cloud.preview
            ? exitPreview
            : () => push({ name: 'account', key: `account:${Date.now()}` })
        }
      />
    );
  }

  const latest = cloud.backups[0];

  return (
    <Card>
      <Text variant="caption" color={colors.muted}>
        {tr('ACCOUNT BACKUP · OPTIONAL', 'アカウントバックアップ · 任意')}
      </Text>
      <Text variant="heading">{tr('Your box, on your account', 'ボックスをアカウントに')}</Text>
      <Text variant="small" color={colors.muted}>
        {tr(
          'Manual snapshots of your box, saved parties and trainer settings. Only your signed-in account can read these rows through row-level security. Scans, chat, your raid circle and the OCR failure queue are not included in the backup.',
          'ボックス・保存パーティ・トレーナー設定の手動スナップショットです。行レベルセキュリティにより、サインイン中のご本人のアカウントだけが読めます。スキャン・チャット・レイドサークル・OCR失敗キューはバックアップに含まれません。',
        )}
      </Text>

      {cloud.error ? (
        <Callout tone="danger" title={tr('Cloud backup', 'クラウドバックアップ')}>
          <Text variant="small" color={colors.danger}>
            {cloud.error}
          </Text>
        </Callout>
      ) : null}

      <CloudStatus latest={latest} loading={cloud.loading} busy={cloud.busy} />

      <Button
        label={tr('Back up now', '今すぐバックアップ')}
        onPress={() => void cloud.backupNow()}
        loading={cloud.busy === 'backup'}
        disabled={cloud.busy !== null}
      />

      <CloudBackupList
        backups={cloud.backups}
        busy={cloud.busy}
        onRestore={(backup) => void cloud.restore(backup)}
        onRemove={(backup) => void cloud.remove(backup)}
        onRemoveAll={() => void cloud.removeAll()}
      />

      <Text variant="caption" color={colors.faint} style={{ textTransform: 'none' }}>
        {tr(
          'Backups are manual. Automatic multi-device sync is not built and not sold, and signing in alone uploads no collection data.',
          'バックアップは手動です。自動の複数端末同期は未実装で、販売もしていません。サインインだけではコレクションのデータはアップロードされません。',
        )}
      </Text>
    </Card>
  );
}
