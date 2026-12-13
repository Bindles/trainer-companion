import { useEffect, useMemo, useState } from 'react';
import { Linking, Platform, Pressable, View } from 'react-native';
import type { TypeName } from '@pt/engine';
import {
  deletionRequestMailto,
  deletionSteps,
  localExportFileName,
  type AccountLifecycleStepId,
} from '../../account-lifecycle';
import { useAuth } from '../../auth/AuthProvider';
import { accountHandle, providerLabel } from '../../auth/helpers';
import { AccountAvatar, AuroraField, ProviderMark } from '../../components/account';
import { Button, Callout, Card, Divider, Screen, SectionTitle, Text } from '../../components/ui';
import { formatDate, formatNumber } from '../../format';
import { useNav } from '../../navigation';
import { confirmAction } from '../../platform/confirm';
import { copyText } from '../../platform/clipboard';
import { downloadText } from '../../platform/download';
import { shareText } from '../../platform/share';
import { useApp } from '../../store';
import { colors, spacing, typeColors, typeName } from '../../theme';
import { DEMO_PROFILE } from './demo';
import {
  AccountRow,
  DashboardMetric,
  LifecycleStep,
  MiniStat,
  QuickAction,
  StatusPill,
  authErrorCopy,
} from './parts';
import { CloudBackupCard } from './cloud';
import { styles } from './styles';

export function Dashboard() {
  const {
    tr,
    language,
    box,
    scans,
    parties,
    forms,
    bestRankFor,
    storageBytes,
    refreshStorage,
    exportJson,
    showNotice,
  } = useApp();
  const { back, push, openScan, selectTab } = useNav();
  const { configured, profile, signOut, exitPreview, error, clearError, method } = useAuth();
  const person = profile ?? DEMO_PROFILE;
  const isPreview = !profile;
  const [busy, setBusy] = useState(false);
  const [exporting, setExporting] = useState(false);
  const errorCopy = error ? authErrorCopy(error.code, tr, method) : null;

  const lifecycle = useMemo(() => {
    const copy = {} as Record<AccountLifecycleStepId, { label: string; detail: string }>;
    for (const step of deletionSteps()) {
      copy[step.id] =
        language === 'ja'
          ? { label: step.labelJa, detail: step.detailJa }
          : { label: step.labelEn, detail: step.detailEn };
    }
    return copy;
  }, [language]);

  useEffect(() => {
    void refreshStorage();
  }, [refreshStorage]);

  const stats = useMemo(() => {
    let topPvp = 0;
    let shiny = 0;
    let lucky = 0;
    let shadow = 0;
    const types = new Map<TypeName, number>();
    for (const mon of box) {
      const rank = bestRankFor(mon);
      if (rank && rank.rank <= 100) topPvp += 1;
      if (mon.flags.shiny) shiny += 1;
      if (mon.flags.lucky) lucky += 1;
      if (mon.flags.shadow) shadow += 1;
      const form = forms.get(mon.formId);
      if (form) types.set(form.type1, (types.get(form.type1) ?? 0) + 1);
    }
    const typeList = [...types.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6);
    const maxType = typeList[0]?.[1] ?? 1;
    return { topPvp, shiny, lucky, shadow, typeList, maxType };
  }, [bestRankFor, box, forms]);

  const recentScans = scans.slice(0, 3);
  const recentParties = parties.slice(0, 3);

  const doSignOut = async (scope: 'local' | 'global' = 'local') => {
    const everywhere = scope === 'global';
    const ok = await confirmAction(
      everywhere
        ? tr('Sign out on every device?', 'すべての端末からサインアウト？')
        : tr('Sign out of Trainer Companion?', 'Trainer Companionからサインアウト？'),
      everywhere
        ? tr(
            'Every device signed in to this account is signed out. Your local box, scans, parties and Pro status stay on this device.',
            'このアカウントでサインインしているすべての端末からサインアウトします。ローカルのボックス・スキャン・パーティ・Pro状態は端末に残ります。',
          )
        : tr(
            'Your local box, scans and parties stay on this device. You can sign back in at any time.',
            'ローカルのボックス・スキャン・パーティは端末に残ります。いつでも再サインインできます。',
          ),
      everywhere ? tr('Sign out everywhere', 'すべてサインアウト') : tr('Sign out', 'サインアウト'),
    );
    if (!ok) return;
    setBusy(true);
    const signedOut = await signOut(scope);
    setBusy(false);
    if (signedOut) {
      showNotice(
        everywhere
          ? tr('Signed out on every device. Local data is unchanged.', 'すべての端末からサインアウトしました。ローカルデータは変わりません。')
          : tr('Signed out. Your local data is unchanged.', 'サインアウトしました。ローカルデータは変わりません。'),
        'success',
      );
    } else {
      showNotice(
        everywhere
          ? tr('Could not end every session. Check your connection and try again.', 'すべてのセッションを終了できませんでした。接続を確認してもう一度お試しください。')
          : tr('Could not sign out. Check your connection and try again.', 'サインアウトできませんでした。接続を確認してもう一度お試しください。'),
        'warning',
      );
    }
  };

  const exportCopy = async () => {
    setExporting(true);
    try {
      const payload = await exportJson();
      const filename = localExportFileName(new Date());
      if (Platform.OS === 'web' && downloadText(filename, payload)) {
        showNotice(
          tr(
            'Export downloaded. Keep the file somewhere safe.',
            'エクスポートをダウンロードしました。安全な場所に保管してください。',
          ),
          'success',
        );
      } else {
        // Same fallback as Data and storage: copy for the clipboard, then open
        // the system share sheet so the file can leave the app either way.
        const copied = await copyText(payload);
        const shared = await shareText(payload);
        showNotice(
          copied
            ? tr(
                'Export copied to the clipboard. Keep it somewhere safe.',
                'エクスポートをクリップボードにコピーしました。安全な場所に保管してください。',
              )
            : shared
              ? tr('Export opened in the share sheet. Keep it somewhere safe.', 'エクスポートを共有シートで開きました。安全な場所に保管してください。')
              : tr('Export could not open the share sheet. Use Export JSON in Data and storage.', 'エクスポートの共有シートを開けませんでした。データとストレージの「JSON書き出し」を使ってください。'),
          copied ? 'success' : shared ? 'info' : 'warning',
        );
      }
    } catch (error) {
      showNotice(error instanceof Error ? error.message : tr('Export failed.', 'エクスポート失敗'), 'danger');
    } finally {
      setExporting(false);
    }
  };

  const requestDeletion = async () => {
    try {
      await Linking.openURL(deletionRequestMailto(profile));
    } catch {
      showNotice(
        tr('Email support@trainercompanion.app to remove your account.', 'アカウント削除は support@trainercompanion.app へ。'),
        'info',
      );
    }
  };

  return (
    <Screen
      title={tr('Dashboard', 'ダッシュボード')}
      subtitle={isPreview ? tr('Preview · local data', 'プレビュー · ローカルデータ') : tr('Signed in', 'サインイン済み')}
      onBack={back}
      right={<AccountAvatar profile={person} size={30} />}
    >
      {isPreview ? (
        <Card style={styles.previewBanner}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
            <View style={styles.previewPulse} />
            <Text variant="caption" color={colors.violet} style={{ flex: 1 }}>
              {tr('PREVIEW MODE', 'プレビューモード')}
            </Text>
            {configured ? (
              <Pressable accessibilityRole="button" onPress={exitPreview} hitSlop={12}>
                <Text variant="caption" color={colors.violet} style={{ textTransform: 'none' }}>
                  {tr('Connect account', 'アカウント接続')} ›
                </Text>
              </Pressable>
            ) : null}
          </View>
          <Text variant="small" color={colors.ink}>
            {tr(
              'Sample identity. Every number below is computed from this device’s real local collection.',
              'サンプル身元です。下の数値はすべて、この端末の実際のローカルコレクションから計算しています。',
            )}
          </Text>
        </Card>
      ) : null}

      {error && errorCopy ? (
        <Callout tone="danger" title={errorCopy.title}>
          <Text variant="small" color={colors.danger}>
            {errorCopy.body}
          </Text>
          <Pressable accessibilityRole="button" onPress={clearError} hitSlop={12} style={{ marginTop: 6 }}>
            <Text variant="caption" color={colors.danger} style={{ textTransform: 'none' }}>
              {tr('Dismiss', '閉じる')}
            </Text>
          </Pressable>
        </Callout>
      ) : null}

      <View style={styles.dashHero}>
        <AuroraField muted />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <Text variant="caption" color={colors.neonSoft} style={{ letterSpacing: 1.2 }}>
            {tr('TRAINER PROFILE', 'トレーナープロフィール')}
          </Text>
          <View style={{ flex: 1 }} />
          <View style={styles.providerPill}>
            <ProviderMark provider={isPreview ? 'preview' : person.provider} size={18} dark />
            <Text variant="caption" color={colors.nightMuted} style={{ textTransform: 'none', fontSize: 10 }}>
              {isPreview ? tr('Preview', 'プレビュー') : providerLabel(person.provider)}
            </Text>
          </View>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginTop: spacing.md }}>
          <AccountAvatar profile={person} size={58} dark />
          <View style={{ flex: 1 }}>
            <Text variant="title" color={colors.nightText} numberOfLines={1}>
              {person.name}
            </Text>
            <Text variant="small" color={colors.nightMuted}>
              {accountHandle(person)}
            </Text>
          </View>
        </View>
        <View style={styles.heroDivider} />
        <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
          <StatusPill label={isPreview ? tr('PREVIEW', 'プレビュー') : tr('ACCOUNT LINKED', 'アカウント連携')} tone="neon" />
          <StatusPill label={tr('LOCAL DATA', 'ローカルデータ')} tone="neon" />
          <StatusPill label={tr('AUTO SYNC OFF', '自動同期オフ')} tone="amber" />
        </View>
      </View>

      <SectionTitle>{tr('At a glance', '概要')}</SectionTitle>
      <View style={styles.metricGrid}>
        <DashboardMetric label={tr('In the box', 'ボックス')} value={formatNumber(box.length)} note={tr('local collection', 'ローカルコレクション')} />
        <DashboardMetric label={tr('Top 100', 'トップ100')} value={formatNumber(stats.topPvp)} note={tr('across three leagues', '3リーグ合計')} accent={colors.info} />
        <DashboardMetric label={tr('Shiny', '色違い')} value={formatNumber(stats.shiny)} note={`${formatNumber(stats.lucky)} ${tr('lucky', 'ラッキー')}`} accent={colors.gold} />
        <DashboardMetric label={tr('Saved parties', '保存パーティ')} value={formatNumber(parties.length)} note={tr('ready for raids', 'レイド用')} accent={colors.violet} />
        <DashboardMetric label={tr('Scans kept', 'スキャン履歴')} value={formatNumber(scans.length)} note={tr('last 500 on device', '端末内の直近500件')} />
        <DashboardMetric
          label={tr('Local data', 'ローカルデータ')}
          value={storageBytes === null ? '—' : `${Math.max(1, Math.round(storageBytes / 1024))} KB`}
          note={tr('exports stay available', '書き出しは常に可能')}
        />
      </View>

      <SectionTitle
        action={
          <Pressable accessibilityRole="button" onPress={() => selectTab('box')}>
            <Text variant="caption" color={colors.accent}>
              {tr('OPEN BOX', 'ボックスへ')}
            </Text>
          </Pressable>
        }
      >
        {tr('Collection pulse', 'コレクションの傾向')}
      </SectionTitle>
      <Card>
        {stats.typeList.length === 0 ? (
                      <Text variant="small" color={colors.muted}>
              {tr('Run Auto IV on a Pokémon to start building your collection pulse.', 'ポケモンに自動IVを実行するとコレクションの傾向が表示されます。')}
            </Text>
        ) : (
          stats.typeList.map(([type, count]) => (
            <View key={type} style={styles.typeRow}>
              <Text variant="small" style={{ width: 70, color: typeColors[type] }} numberOfLines={1}>
                {typeName(language, type)}
              </Text>
              <View style={styles.typeTrack}>
                <View
                  style={[
                    styles.typeFill,
                    { width: `${Math.max(4, (count / stats.maxType) * 100)}%`, backgroundColor: typeColors[type] },
                  ]}
                />
              </View>
              <Text variant="mono" color={colors.muted} style={{ width: 26, textAlign: 'right' }}>
                {count}
              </Text>
            </View>
          ))
        )}
        <Divider />
        <View style={{ flexDirection: 'row', gap: spacing.md }}>
          <MiniStat label={tr('Shadow', 'シャドウ')} value={stats.shadow} />
          <MiniStat label={tr('Lucky', 'ラッキー')} value={stats.lucky} />
          <MiniStat label={tr('Shiny', '色違い')} value={stats.shiny} />
        </View>
      </Card>

      <SectionTitle
        action={
          <Pressable accessibilityRole="button" onPress={() => openScan()}>
            <Text variant="caption" color={colors.accent}>
              {tr('AUTO IV', '自動IV')}
            </Text>
          </Pressable>
        }
      >
        {tr('Recent activity', '最近のアクティビティ')}
      </SectionTitle>
      <Card>
        {recentScans.length === 0 ? (
          <View style={{ gap: spacing.sm }}>
            <Text variant="small" color={colors.muted}>
              {tr('No scans yet. Your first Auto IV read will appear here with its PvP verdict.', 'スキャンはまだありません。最初の自動IV AI読み取りがPvP判定とともにここに表示されます。')}
            </Text>
            <Button label={tr('Start Auto IV', '自動IVを開始')} onPress={openScan} variant="secondary" />
          </View>
        ) : (
          recentScans.map((scan, index) => {
            const form = scan.result.formId ? forms.get(scan.result.formId) : null;
            const tone = scan.status === 'ok' ? colors.accent : scan.status === 'repair' ? colors.warn : colors.danger;
            return (
              <View key={scan.id}>
                {index > 0 ? <Divider style={{ marginVertical: spacing.sm }} /> : null}
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                  <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: tone }} />
                  <View style={{ flex: 1 }}>
                    <Text variant="body" numberOfLines={1}>
                      {form ? (language === 'ja' ? form.nameJa : form.nameEn) : tr('Screenshot scan', 'スクリーンショット')}
                    </Text>
                    <Text variant="caption" color={colors.muted} style={{ textTransform: 'none' }}>
                      {formatDate(scan.createdAt, language)} ·{' '}
                      {scan.status === 'ok' ? tr('saved', '保存済み') : scan.status === 'repair' ? tr('needs review', '要確認') : tr('not saved', '未保存')}
                    </Text>
                  </View>
                  <Text variant="caption" color={tone} style={{ textTransform: 'none' }}>
                    {scan.platform}
                  </Text>
                </View>
              </View>
            );
          })
        )}
      </Card>

      <SectionTitle
        action={
          <Pressable accessibilityRole="button" onPress={() => push({ name: 'parties', key: `parties:${Date.now()}` })}>
            <Text variant="caption" color={colors.accent}>
              {tr('ALL', 'すべて')}
            </Text>
          </Pressable>
        }
      >
        {tr('Saved parties', '保存パーティ')}
      </SectionTitle>
      <Card>
        {recentParties.length === 0 ? (
          <Text variant="small" color={colors.muted}>
            {tr('No saved parties. Build one from any raid boss when you are ready.', '保存パーティはありません。レイドボスからいつでも作成できます。')}
          </Text>
        ) : (
          recentParties.map((party, index) => {
            const boss = party.bossFormId ? forms.get(party.bossFormId) : null;
            return (
              <View key={party.id}>
                {index > 0 ? <Divider style={{ marginVertical: spacing.sm }} /> : null}
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                  <View style={styles.partyIcon}>
                    <Text variant="small" color={colors.accent}>
                      ◈
                    </Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text variant="body" numberOfLines={1}>
                      {party.name}
                    </Text>
                    <Text variant="caption" color={colors.muted} style={{ textTransform: 'none' }}>
                      {boss ? (language === 'ja' ? boss.nameJa : boss.nameEn) : tr('Saved build', '保存ビルド')} ·{' '}
                      {formatDate(party.updatedAt, language)}
                    </Text>
                  </View>
                </View>
              </View>
            );
          })
        )}
      </Card>

      <SectionTitle>{tr('Account & sync', 'アカウントと同期')}</SectionTitle>
      <Card>
        <AccountRow label={tr('Sign-in', 'サインイン')} value={isPreview ? tr('Preview', 'プレビュー') : providerLabel(person.provider)} />
        <AccountRow label={tr('Email', 'メール')} value={person.email ?? tr('Not added', '未追加')} />
        {method === 'freebuff' ? null : (
          <AccountRow
            label={tr('Member since', '登録日')}
            value={person.createdAt ? formatDate(person.createdAt, language) : tr('Preview session', 'プレビューセッション')}
          />
        )}
        <AccountRow
          label={tr('Last sign-in', '最終サインイン')}
          value={person.lastSignInAt ? formatDate(person.lastSignInAt, language) : '—'}
        />
        <AccountRow label={tr('Data location', 'データの場所')} value={tr('This device', 'この端末')} />
        <Text variant="caption" color={colors.faint} style={{ textTransform: 'none' }}>
          {method === 'freebuff'
            ? tr(
                'Signing in links a Freebuff identity. Your collection and dashboard stay on this device; this build does not upload collection data.',
                'サインインはFreebuffの身元連携です。コレクションとダッシュボードはこの端末に残り、このビルドはコレクションをアップロードしません。',
              )
            : tr(
                'Signing in links an identity. No collection data is uploaded unless you explicitly save a cloud backup; the dashboard is computed from this device.',
                'サインインは身元の連携です。クラウドバックアップを明示的に保存しない限り、コレクションのデータはアップロードされません。ダッシュボードは端末内で計算されます。',
              )}
        </Text>
      </Card>

      {/* Freebuff is identity-only in this build; do not offer a Supabase
          backup card that can never be configured here. */}
      {method === 'freebuff' ? null : <CloudBackupCard />}

      {!isPreview ? (
        <>
          <SectionTitle>{tr('Leaving or deleting', '退会・削除')}</SectionTitle>
          <Card>
            <Text variant="small" color={colors.muted}>
              {tr(
                'An account is optional. These steps are in order, and none of them touches the catalogue. Only do what you need.',
                'アカウントは任意です。以下の手順は順番どおりで、どれもカタログには触れません。必要なものだけ行ってください。',
              )}
            </Text>

            <LifecycleStep number={1} label={lifecycle.export.label} detail={lifecycle.export.detail}>
              <Button
                label={tr('Export a copy first', 'まずコピーを書き出す')}
                onPress={() => void exportCopy()}
                loading={exporting}
                disabled={exporting}
                variant="secondary"
              />
            </LifecycleStep>
            <Divider />
            <LifecycleStep number={2} label={lifecycle.backups.label} detail={lifecycle.backups.detail}>
              <Text variant="caption" color={colors.faint} style={{ textTransform: 'none' }}>
                {method !== 'freebuff' && configured
                  ? tr('Use Delete all backups in the backup card above.', '上のバックアップカードの「すべてのバックアップを削除」を使います。')
                  : tr('No cloud backups exist in this build.', 'このビルドにはクラウドバックアップがありません。')}
              </Text>
            </LifecycleStep>
            <Divider />
            <LifecycleStep number={3} label={lifecycle.sessions.label} detail={lifecycle.sessions.detail}>
              <Button
                label={tr('Sign out', 'サインアウト')}
                onPress={() => void doSignOut()}
                loading={busy}
                variant="secondary"
              />
              {method !== 'freebuff' ? (
                <Button
                  label={tr('Sign out everywhere', 'すべての端末からサインアウト')}
                  onPress={() => void doSignOut('global')}
                  disabled={busy}
                  variant="secondary"
                />
              ) : null}
            </LifecycleStep>
            <Divider />
            <LifecycleStep number={4} label={lifecycle.identity.label} detail={lifecycle.identity.detail}>
              <Button
                label={tr('Request account deletion', 'アカウント削除を依頼')}
                onPress={() => void requestDeletion()}
                variant="secondary"
              />
              <Text variant="caption" color={colors.faint} style={{ textTransform: 'none' }} selectable>
                {tr(
                  'If email does not open, write to support@trainercompanion.app.',
                  'メールが開かない場合は support@trainercompanion.app へご連絡ください。',
                )}
              </Text>
            </LifecycleStep>
            <Divider />
            <LifecycleStep number={5} label={lifecycle.device.label} detail={lifecycle.device.detail}>
              <Button
                label={tr('Open Data and storage', 'データとストレージを開く')}
                onPress={() => push({ name: 'data', key: `data:${Date.now()}` })}
                variant="secondary"
              />
            </LifecycleStep>

            <Text variant="caption" color={colors.muted} style={{ textTransform: 'none', marginTop: spacing.sm }}>
              {tr('WHAT IS DELETED', '削除されるもの')}
            </Text>
            <AccountRow
              label={tr('Cloud backups', 'クラウドバックアップ')}
              value={
                method !== 'freebuff' && configured
                  ? tr('Now · in the backup card', '今すぐ・バックアップカード')
                  : tr('Not used', '未使用')
              }
            />
            <AccountRow
              label={tr('Account identity', 'アカウント身元')}
              value={tr('Support request', 'サポート依頼')}
            />
            <AccountRow
              label={tr('This device', 'この端末')}
              value={tr('Now · in Data and storage', '今すぐ・データとストレージ')}
            />
          </Card>
        </>
      ) : null}

      <SectionTitle>{tr('Quick actions', 'クイックアクション')}</SectionTitle>
      <View style={styles.quickGrid}>
        <QuickAction icon="◉" label={tr('Auto IV', '自動IV')} onPress={openScan} />
        <QuickAction icon="▦" label={tr('Open box', 'ボックス')} onPress={() => selectTab('box')} />
        <QuickAction icon="◈" label={tr('Saved parties', '保存パーティ')} onPress={() => push({ name: 'parties', key: `parties:${Date.now()}` })} />
        <QuickAction icon="⌁" label={tr('Export data', 'データ書き出し')} onPress={() => push({ name: 'data', key: `data:${Date.now()}` })} />
      </View>

      {isPreview ? (
        <Text variant="caption" color={colors.faint} align="center" style={{ textTransform: 'none', lineHeight: 17 }}>
          {tr(
            'This preview is local-only and clearly labelled. It never impersonates a Google or Apple session.',
            'このプレビューはローカル専用で、明確に表示されます。GoogleやAppleのセッションを装うことはありません。',
          )}
        </Text>
      ) : (
        <Text variant="caption" color={colors.faint} align="center" style={{ textTransform: 'none', lineHeight: 17 }}>
          {tr(
            'The app core never requires an account. Signing out leaves the box, parties, scans, exports and catalogue untouched.',
            'アプリの中心機能にアカウントは不要です。サインアウトしてもボックス・パーティ・スキャン・書き出し・カタログは変わりません。',
          )}
        </Text>
      )}
    </Screen>
  );
}
