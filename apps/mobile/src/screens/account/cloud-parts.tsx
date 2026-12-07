import { ActivityIndicator, Pressable, View } from 'react-native';
import type { CloudBackupMeta } from '../../cloud/client';
import { Button, Card, Divider, Text } from '../../components/ui';
import { formatDate } from '../../format';
import { useApp } from '../../store';
import { colors, spacing } from '../../theme';
import type { CloudBackupBusy } from './use-cloud-backups';
import { styles } from './styles';

const CAPTION = 'ACCOUNT BACKUP · OPTIONAL';

export function CloudSetupCard({ onExport }: { onExport: () => void }) {
  const { tr } = useApp();
  return (
    <Card>
      <Text variant="caption" color={colors.muted}>
        {tr(CAPTION, 'アカウントバックアップ · 任意')}
      </Text>
      <Text variant="heading">{tr('Sign-in is not connected yet', 'サインインはまだ接続されていません')}</Text>
      <Text variant="small" color={colors.muted}>
        {tr(
          'This build has no Supabase project configured, so cloud backup is unavailable. Local JSON and CSV export remain free and work offline.',
          'このビルドにはSupabaseプロジェクトが未設定のため、クラウドバックアップは利用できません。ローカルJSON/CSV書き出しは無料でオフラインでも使えます。',
        )}
      </Text>
      <Button
        label={tr('Export locally', 'ローカルに書き出す')}
        onPress={onExport}
        variant="secondary"
      />
    </Card>
  );
}

export function CloudSignedOutCard({
  preview,
  onConnect,
}: {
  preview: boolean;
  onConnect: () => void;
}) {
  const { tr } = useApp();
  return (
    <Card>
      <Text variant="caption" color={colors.muted}>
        {tr(CAPTION, 'アカウントバックアップ · 任意')}
      </Text>
      <Text variant="heading">
        {preview ? tr('Preview mode', 'プレビューモード') : tr('Sign in to back up', 'サインインしてバックアップ')}
      </Text>
      <Text variant="small" color={colors.muted}>
        {tr(
          'The dashboard preview uses a sample identity. Connect a Google account to use your own cloud backup. The app stays fully usable without one.',
          'ダッシュボードのプレビューはサンプル身元です。Googleアカウントを接続すると、ご自身のクラウドバックアップを使えます。アカウントなしでもアプリはすべて使えます。',
        )}
      </Text>
      <Button
        label={tr('Connect account', 'アカウントを接続')}
        onPress={onConnect}
        variant="secondary"
      />
    </Card>
  );
}

export function CloudStatus({
  latest,
  loading,
  busy,
}: {
  latest: CloudBackupMeta | undefined;
  loading: boolean;
  busy: CloudBackupBusy;
}) {
  const { tr, language } = useApp();
  return (
    <View style={styles.cloudStatus}>
      <View style={{ flex: 1, gap: 2 }}>
        <Text variant="small" style={{ fontWeight: '700' }}>
          {latest
            ? tr('Latest backup', '最新のバックアップ')
            : tr('No cloud backup yet', 'クラウドバックアップはまだありません')}
        </Text>
        <Text variant="caption" color={colors.muted} style={{ textTransform: 'none' }}>
          {latest
            ? `${formatDate(latest.createdAt, language)} · ${latest.boxCount} ${tr('Pokémon', '匹')} · ${latest.partyCount} ${tr('parties', 'パーティ')}`
            : tr('Export locally any time; cloud backup is optional.', 'ローカル書き出しはいつでも可能です。クラウドは任意です。')}
        </Text>
      </View>
      {loading || busy ? <ActivityIndicator size="small" color={colors.accent} /> : null}
    </View>
  );
}

export function CloudBackupList({
  backups,
  busy,
  onRestore,
  onRemove,
  onRemoveAll,
}: {
  backups: CloudBackupMeta[];
  busy: CloudBackupBusy;
  onRestore: (backup: CloudBackupMeta) => void;
  onRemove: (backup: CloudBackupMeta) => void;
  onRemoveAll: () => void;
}) {
  const { tr, language } = useApp();
  if (backups.length === 0) return null;

  return (
    <>
      <Divider />
      {backups.map((backup, index) => (
        <View key={backup.id} style={styles.backupRow}>
          <View style={{ flex: 1, gap: 2 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Text variant="small" style={{ fontWeight: '700' }}>
                {formatDate(backup.createdAt, language)}
              </Text>
              {index === 0 ? (
                <Text variant="caption" color={colors.accent} style={{ textTransform: 'none', fontSize: 9 }}>
                  {tr('LATEST', '最新')}
                </Text>
              ) : null}
            </View>
            <Text variant="caption" color={colors.muted} style={{ textTransform: 'none' }}>
              {backup.boxCount} {tr('Pokémon', '匹')} · {backup.partyCount} {tr('parties', 'パーティ')} ·{' '}
              {Math.max(1, Math.round(backup.payloadBytes / 1024))} KB
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={tr('Restore backup', 'バックアップを復元')}
            disabled={busy !== null}
            onPress={() => onRestore(backup)}
            hitSlop={8}
          >
            <Text variant="caption" color={colors.accent}>
              {tr('RESTORE', '復元')}
            </Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={tr('Delete backup', 'バックアップを削除')}
            disabled={busy !== null}
            onPress={() => onRemove(backup)}
            hitSlop={8}
          >
            <Text variant="caption" color={colors.danger}>
              {tr('DELETE', '削除')}
            </Text>
          </Pressable>
        </View>
      ))}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={tr('Delete all backups', 'すべてのバックアップを削除')}
        disabled={busy !== null}
        onPress={onRemoveAll}
        style={{ paddingVertical: spacing.xs }}
      >
        <Text variant="caption" color={colors.muted} style={{ textTransform: 'none' }}>
          {tr('Delete all backups', 'すべてのバックアップを削除')}
        </Text>
      </Pressable>
    </>
  );
}
