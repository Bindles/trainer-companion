import React, { useEffect, useState } from 'react';
import { Linking, Platform, Pressable, StyleSheet, Switch, View } from 'react-native';
import {
  PRO_FEATURE_INFO,
  PRODUCT_IDS,
  WEATHER_LABEL,
  presetDefinition,
  PRESETS,
  type Weather,
} from '@pt/engine';
import { useApp } from '../store';
import { useAuth } from '../auth/AuthProvider';
import { accountHandle, providerLabel } from '../auth/helpers';
import { AccountAvatar, AuroraField } from '../components/account';
import { AiBadge } from '../components/auto-iv';
import { SearchAction } from '../components/search-action';
import { useNav } from '../navigation';
import {
  Button,
  Callout,
  Card,
  Chip,
  Divider,
  Input,
  Metric,
  Screen,
  SectionTitle,
  Segmented,
  Text,
} from '../components/ui';
import { colors, spacing } from '../theme';
import { formatDate, freshness } from '../format';
import { confirmAction } from '../platform/confirm';
import { copyText } from '../platform/clipboard';
import { shareText } from '../platform/share';
import { downloadText } from '../platform/download';
import { stopAutoCapture } from '../native/autoCapture';
import { clearFailures, exportFailures, failureSummary, listFailures, type OcrFailureRecord } from '../ocr/failures';
import { ProfileTab } from './more/profile';
import { CustomizeTab } from './more/customize';
import { useEventChecklists } from '../use-event-checklists';

const WEATHERS = Object.keys(WEATHER_LABEL) as Weather[];
type MoreSection = 'profile' | 'customize' | 'settings';

export function SettingsScreen() {
  const { settings, setSetting, setLanguage, tr, language, pro, bundle, entitlement, showNotice } = useApp();
  const { profile } = useAuth();
  const { push, openModal, openAccount, selectTab } = useNav();
  const { summary: checklistSummary } = useEventChecklists();
  const [section, setSection] = useState<MoreSection>('profile');
  const notifications = settings.notifications;

  const patchNotifications = (patch: Partial<typeof notifications>) =>
    setSetting('notifications', { ...notifications, ...patch });

  return (
    <Screen
      title={tr('More', 'その他')}
      subtitle={tr('Trainer card, chat look and app settings', 'トレーナーカード・チャット外観・設定')}
      right={<SearchAction />}
    >
      <Segmented
        options={[
          { value: 'profile', label: tr('Profile', 'プロフィール') },
          { value: 'customize', label: tr('Customize', 'カスタマイズ') },
          { value: 'settings', label: tr('Settings', '設定') },
        ]}
        value={section}
        onChange={(value) => setSection(value as MoreSection)}
      />

      {section === 'profile' ? <ProfileTab /> : null}
      {section === 'customize' ? <CustomizeTab /> : null}
      {section === 'settings' ? (
        <>
      <Card
        onPress={openAccount}
        accessibilityLabel={tr('Account and dashboard', 'アカウントとダッシュボード')}
        style={styles.accountHero}
      >
        <AuroraField muted />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
          <AccountAvatar profile={profile} size={40} dark />
          <View style={{ flex: 1, gap: 1 }}>
            <Text variant="caption" color={colors.neonSoft} style={{ textTransform: 'none', letterSpacing: 0.8, fontSize: 10 }}>
              {profile ? tr('ACCOUNT CONNECTED', 'アカウント連携済み') : tr('OPTIONAL ACCOUNT', '任意のアカウント')}
            </Text>
            <Text variant="heading" color={colors.nightText} numberOfLines={1}>
              {profile?.name ?? tr('Your trainer, one tap away', 'ワンタップでトレーナーを連携')}
            </Text>
            <Text variant="small" color={colors.nightMuted} numberOfLines={1}>
              {profile
                ? `${providerLabel(profile.provider)} · ${profile.email ?? accountHandle(profile)}`
                : tr('Google one tap · Apple or GitHub · optional dashboard', 'Googleワンタップ・Apple・GitHub · 任意のダッシュボード')}
            </Text>
          </View>
          <Text variant="heading" color={colors.nightMuted}>
            ›
          </Text>
        </View>
      </Card>

      <SectionTitle
        action={<Text variant="caption" color={colors.accent}>{tr('NEW', '新規')}</Text>}
      >
        {tr('Field Kit', 'フィールドキット')}
      </SectionTitle>
      <Card>
        <RowLink
          label={tr('All Field Kit tools', 'フィールドキット全ツール')}
          value={tr('5 tools', '5ツール')}
          onPress={() => push({ name: 'tools', key: `tools:${Date.now()}` })}
        />
        <RowLink
          label={tr('Catch Check', '捕獲チェック')}
          value={tr('CP → IVs', 'CP → 個体値')}
          onPress={() => push({ name: 'catchCheck', key: `catchCheck:${Date.now()}` })}
        />
        <RowLink
          label={tr('Hunt Board', 'ハントボード')}
          value={tr('wishlist', 'ウィッシュリスト')}
          onPress={() => push({ name: 'huntBoard', key: `huntBoard:${Date.now()}` })}
        />
        <RowLink
          label={tr('Event Checklists', 'イベントチェックリスト')}
          value={`${checklistSummary.done}/${checklistSummary.items} ${tr('done', '完了')}`}
          onPress={() => push({ name: 'eventChecklists', key: `eventChecklists:${Date.now()}` })}
        />
        <RowLink
          label={tr('Trade Shelf', '交換シェルフ')}
          value={tr('local offer', '端末内メモ')}
          onPress={() => push({ name: 'tradeShelf', key: `tradeShelf:${Date.now()}` })}
        />
        <RowLink
          label={tr('Search Builder', '検索ビルダー')}
          value={tr('game strings', 'ゲーム検索')}
          onPress={() => push({ name: 'searchBuilder', key: `searchBuilder:${Date.now()}` })}
        />
      </Card>

      <SectionTitle>{tr('Language', '言語')}</SectionTitle>
      <Segmented
        options={[
          { value: 'en', label: 'English' },
          { value: 'ja', label: '日本語' },
        ]}
        value={settings.language}
        onChange={(value) => setLanguage(value as 'en' | 'ja')}
      />

      <SectionTitle>{tr('Units', '単位')}</SectionTitle>
      <Segmented
        options={[
          { value: 'metric', label: tr('Metric', 'メートル法') },
          { value: 'imperial', label: tr('Imperial', 'ヤード・ポンド法') },
        ]}
        value={settings.units}
        onChange={(value) => setSetting('units', value)}
      />

      <SectionTitle>{tr('Weather', '天候')}</SectionTitle>
      <Card>
        <Segmented
          options={[
            { value: 'manual', label: tr('Manual', '手動') },
            { value: 'device', label: tr('Device', '端末') },
          ]}
          value={settings.weatherSource}
          onChange={(value) => {
            setSetting('weatherSource', value);
            if (value === 'device') {
              showNotice(tr('Device weather needs a configured provider; using the last manual weather.', '端末の天候にはプロバイダ設定が必要です。最後の手動天候を使用します。'), 'warning');
            }
          }}
        />
        {settings.weatherSource === 'device' ? (
          <Callout tone="warning">{tr('This build has no weather provider configured, so the manual value below is used. The setting is ready for a provider without changing the party maths.', 'このビルドには天候プロバイダが未設定のため、下の手動値を使用します。設定はプロバイダ追加に備えています。')}</Callout>
        ) : null}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {WEATHERS.map((weather) => (
            <Chip key={weather} label={WEATHER_LABEL[weather][language]} selected={settings.weather === weather} onPress={() => setSetting('weather', weather)} />
          ))}
        </View>
        <Text variant="caption" color={colors.faint} style={{ textTransform: 'none' }}>
          {tr('Weather is a manual input in v1. The party verdict labels it as an assumption, never as a live observation.', 'v1では天候は手動入力です。パーティ判定では前提として表示し、ライブ観測とは表示しません。')}
        </Text>
      </Card>

      <SectionTitle>{tr('Default party preset', '既定のパーティプリセット')}</SectionTitle>
      <Card>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {PRESETS.map((preset) => (
            <Chip
              key={preset.id}
              label={language === 'ja' ? preset.labelJa : preset.labelEn}
              selected={settings.defaultPreset === preset.id}
              onPress={() => setSetting('defaultPreset', preset.id)}
            />
          ))}
        </View>
        <Text variant="small" color={colors.muted}>{language === 'ja' ? presetDefinition(settings.defaultPreset).descriptionJa : presetDefinition(settings.defaultPreset).descriptionEn}</Text>
      </Card>

      <SectionTitle
        action={
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <AiBadge />
            <Text variant="caption" color={colors.accent}>
              {settings.autoScan.enabled ? tr('ON', 'オン') : tr('OFF', 'オフ')}
            </Text>
          </View>
        }
      >
        {tr('Auto IV · AI scan', '自動IV · AIスキャン')}
      </SectionTitle>
      <Card>
        <SwitchRow
          label={tr('Automatic IV reading', '個体値の自動読み取り')}
          value={settings.autoScan.enabled}
          onChange={(value) => {
            setSetting('autoScan', { ...settings.autoScan, enabled: value });
            if (!value) void stopAutoCapture();
          }}
        />
        <SwitchRow
          label={tr('Show result banners', '結果をバナー通知')}
          value={settings.autoScan.notifications}
          onChange={(value) => setSetting('autoScan', { ...settings.autoScan, notifications: value })}
        />
        <SwitchRow
          label={tr('Auto-save confident reads', '高信頼の結果を自動保存')}
          value={settings.autoScan.autoSave}
          onChange={(value) => setSetting('autoScan', { ...settings.autoScan, autoSave: value })}
        />
        <SwitchRow
          label={tr('Detect Japanese/English automatically', '日本語・英語を自動判定')}
          value={settings.ocr.autoLanguage}
          onChange={(value) => setSetting('ocr', { ...settings.ocr, autoLanguage: value })}
        />
        <SwitchRow
          label={tr('Keep failed reads for calibration', '読み取り失敗を校正用に保存')}
          value={settings.ocr.saveFailures}
          onChange={(value) => setSetting('ocr', { ...settings.ocr, saveFailures: value })}
        />
        <Text variant="small" color={colors.muted}>
          {tr(
            'Auto IV reads the appraisal screen on-device. Confident CP, species and IVs save to your Box; ambiguous reads always wait for review. Nothing is uploaded.',
            '自動IVはアセスメント画面を端末内で読み取ります。高信頼のCP・種族・個体値はボックスに保存し、曖昧な結果は必ず確認を待ちます。アップロードはしません。',
          )}
        </Text>
        <Button
          label={settings.autoScan.enabled ? tr('Open Auto IV', '自動IVを開く') : tr('Set up Auto IV', '自動IVを設定')}
          onPress={() => openModal({ name: 'scan', key: `scan:auto:${Date.now()}` })}
          variant="secondary"
        />
        <Text variant="caption" color={colors.faint} style={{ textTransform: 'none' }}>
          {tr(
            'Failed reads can be kept locally as a header crop plus OCR tokens. Nothing is uploaded; export or delete them in Data and storage.',
            '失敗した読み取りはヘッダー画像とOCRトークンとして端末内に保存できます。アップロードはせず、「データとストレージ」で書き出し・削除できます。',
          )}
        </Text>
      </Card>

      <SectionTitle>{tr('Auto naming', '自動名前変更')}</SectionTitle>
      <Card>
        <SwitchRow
          label={tr('Name new captures automatically', '新しい捕獲を自動で名前変更')}
          value={settings.naming.auto}
          onChange={(value) => setSetting('naming', { ...settings.naming, auto: value })}
        />
        <Text variant="small" color={colors.muted}>
          {tr('Format', '形式')}: <Text variant="mono" color={colors.ink}>{settings.naming.format}</Text>
        </Text>
        <Text variant="small" color={colors.muted}>
          {tr(
            'Best PvP league and rank are inferred. Change the format, preview every name, and rename the whole Box in one action.',
            'PvPリーグと順位は自動判定します。形式を変えてプレビューし、ボックス全体を一括で名前変更できます。',
          )}
        </Text>
        <Button label={tr('Batch rename in Box', 'ボックスで一括名前変更')} onPress={() => selectTab('box')} variant="secondary" />
      </Card>

      <SectionTitle>{tr('Notifications', '通知')}</SectionTitle>
      <Card>
        <SwitchRow label={tr('Raid rotation starting', 'レイドローテーション開始')} value={notifications.rotation} onChange={(v) => patchNotifications({ rotation: v })} />
        <SwitchRow label={tr('Egg hatching nearby', '近くのタマゴ孵化')} value={notifications.hatch} onChange={(v) => patchNotifications({ hatch: v })} />
        <SwitchRow label={tr('Daily reset', 'デイリーリセット')} value={notifications.dailyReset} onChange={(v) => patchNotifications({ dailyReset: v })} />
        <Divider />
        <Text variant="caption" color={colors.muted}>{tr('QUIET HOURS', '通知しない時間')}</Text>
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          <HourStepper label={tr('From', '開始')} value={notifications.quietHours[0]} onChange={(v) => patchNotifications({ quietHours: [v, notifications.quietHours[1]] })} />
          <HourStepper label={tr('To', '終了')} value={notifications.quietHours[1]} onChange={(v) => patchNotifications({ quietHours: [notifications.quietHours[0], v] })} />
        </View>
        <Text variant="caption" color={colors.faint} style={{ textTransform: 'none' }}>
          {tr('Preferences are saved on device. Scheduling is phase 2: this build does not schedule any notification, and it sends no marketing or re-engagement push.', '設定は端末に保存されます。通知のスケジュールはフェーズ2で、このビルドでは通知を予約せず、マーケティングや再訪促しも送りません。')}
        </Text>
      </Card>

      <SectionTitle>{tr('Privacy', 'プライバシー')}</SectionTitle>
      <Card>
        <SwitchRow label={tr('Analytics opt-out', 'アナリティクスを拒否')} value={settings.analyticsOptOut} onChange={(v) => setSetting('analyticsOptOut', v)} />
        <Text variant="caption" color={colors.faint} style={{ textTransform: 'none' }}>
          {tr('Off by default. If enabled, only anonymous crash counts are sent; screenshots and box contents are never included.', '既定でオフ。有効でも匿名のクラッシュ数のみで、スクリーンショットやボックス内容は含みません。')}
        </Text>
      </Card>

      <SectionTitle>{tr('App', 'アプリ')}</SectionTitle>
      <Card>
        <RowLink label={tr('Raid Hub', 'レイドハブ')} value={tr('host · join', 'ホスト・参加')} onPress={() => push({ name: 'raidHub', key: `raidHub:${Date.now()}` })} />
        <RowLink label={tr('Scan history', 'スキャン履歴')} value="" onPress={() => push({ name: 'scans', key: `scans:${Date.now()}` })} />
        <RowLink label={tr('Type Lab', 'タイプラボ')} value={tr('18 types', '18タイプ')} onPress={() => push({ name: 'types', key: `types:${Date.now()}` })} />
        <RowLink label={tr('Data and storage', 'データとストレージ')} value={bundle.meta.version} onPress={() => push({ name: 'data', key: `data:${Date.now()}` })} />
        <RowLink label="Pro" value={pro ? tr('Active', '有効') : tr('Free', '無料')} onPress={() => push({ name: 'pro', key: `pro:${Date.now()}` })} />
        <RowLink label={tr('Replay onboarding', 'オンボーディングを再表示')} value="" onPress={() => openModal({ name: 'onboarding', key: `onboarding:${Date.now()}` })} />
      </Card>

      <Card style={{ backgroundColor: colors.surfaceAlt }}>
        <Text variant="caption" color={colors.muted}>{tr('DISCLAIMER', '免責事項')}</Text>
        <Text variant="small" color={colors.ink}>
          {tr('Trainer Companion is an unofficial fan-made tool. It is not affiliated with, endorsed by, or sponsored by Nintendo, The Pokémon Company, or Niantic. No official artwork is used. Pokémon and Pokémon character names are trademarks of their respective owners.', 'Trainer Companionは非公式のファンメイドツールです。Nintendo・株式会社ポケモン・Nianticとは提携・承認・スポンサー関係にありません。公式アートは使用していません。ポケモンおよびポケモンキャラクター名は各権利者の商標です。')}
        </Text>
        <Text variant="small" color={colors.muted}>{tr('Support', 'サポート')}: support@trainercompanion.app</Text>
        <Text variant="small" color={colors.muted}>{tr('Data sources', 'データ提供')}: PvPoke, PokeMiners, PokeAPI. See Data and storage for freshness.</Text>
        <Text variant="small" color={colors.muted}>{tr('Entitlement', '購入状態')}: {entitlement.plan}{entitlement.expiresAt ? ` · ${formatDate(entitlement.expiresAt, language)}` : ''}</Text>
      </Card>
        </>
      ) : null}
    </Screen>
  );
}

function SwitchRow({ label, value, onChange }: { label: string; value: boolean; onChange: (value: boolean) => void }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 36 }}>
      <Text variant="small" style={{ flex: 1 }}>{label}</Text>
      <Switch value={value} onValueChange={onChange} trackColor={{ true: colors.accent, false: colors.border }} thumbColor="#FFFFFF" />
    </View>
  );
}

function HourStepper({ label, value, onChange }: { label: string; value: number; onChange: (value: number) => void }) {
  return (
    <View style={{ flex: 1, gap: 4 }}>
      <Text variant="caption" color={colors.muted}>{label}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: colors.border, borderRadius: 10 }}>
        <Button label="−" onPress={() => onChange((value + 23) % 24)} variant="ghost" />
        <Text variant="mono" style={{ flex: 1, textAlign: 'center' }}>{String(value).padStart(2, '0')}:00</Text>
        <Button label="+" onPress={() => onChange((value + 1) % 24)} variant="ghost" />
      </View>
    </View>
  );
}

function RowLink({ label, value, onPress }: { label: string; value: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}${value ? `, ${value}` : ''}`}
      onPress={onPress}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 44, opacity: pressed ? 0.7 : 1 })}
    >
      <Text variant="body" style={{ flex: 1 }}>{label}</Text>
      {value ? <Text variant="small" color={colors.muted}>{value}</Text> : null}
      <Text variant="heading" color={colors.faint}>›</Text>
    </Pressable>
  );
}

export function DataScreen() {
  const {
    bundle,
    catalogCounts,
    storageBytes,
    refreshStorage,
    exportJson,
    exportCsv,
    importJson,
    deleteAllUserData,
    showNotice,
    tr,
    language,
    profiles,
    refreshOcrProfiles,
  } = useApp();
  const { back, push, openAccount } = useNav();
  const [importText, setImportText] = useState('');
  const [busy, setBusy] = useState(false);
  const [failures, setFailures] = useState<OcrFailureRecord[]>([]);

  useEffect(() => {
    void refreshStorage();
    void listFailures().then(setFailures);
  }, [refreshStorage]);

  const exportAll = async (format: 'json' | 'csv') => {
    setBusy(true);
    try {
      const payload = format === 'json' ? await exportJson() : exportCsv();
      const filename = `trainer-companion-${new Date().toISOString().slice(0, 10)}.${format}`;
      if (Platform.OS === 'web' && downloadText(filename, payload, format === 'json' ? 'application/json' : 'text/csv')) {
        showNotice(tr('Download started.', 'ダウンロードを開始しました。'), 'success');
      } else {
        await copyText(payload);
        await shareText(payload);
        showNotice(tr('Export copied to the clipboard.', 'エクスポートをクリップボードにコピーしました。'), 'success');
      }
    } catch (error) {
      showNotice(error instanceof Error ? error.message : tr('Export failed.', 'エクスポート失敗'), 'danger');
    } finally {
      setBusy(false);
    }
  };

  const doImport = async () => {
    if (!importText.trim()) return;
    setBusy(true);
    try {
      await importJson(importText);
      setImportText('');
      await refreshStorage();
    } catch (error) {
      showNotice(error instanceof Error ? error.message : tr('Import failed.', 'インポート失敗'), 'danger');
    } finally {
      setBusy(false);
    }
  };

  const exportFailureQueue = async () => {
    setBusy(true);
    try {
      const payload = await exportFailures();
      const filename = `ocr-failures-${new Date().toISOString().slice(0, 10)}.json`;
      if (Platform.OS === 'web' && downloadText(filename, payload, 'application/json')) {
        showNotice(tr('Failure queue exported.', '失敗キューを書き出しました。'), 'success');
      } else {
        await copyText(payload);
        await shareText(payload);
        showNotice(tr('Failure queue copied to the clipboard.', '失敗キューをクリップボードにコピーしました。'), 'success');
      }
    } catch (error) {
      showNotice(error instanceof Error ? error.message : tr('Export failed.', 'エクスポート失敗'), 'danger');
    } finally {
      setBusy(false);
    }
  };

  const clearFailureQueue = async () => {
    const ok = await confirmAction(
      tr('Delete the failure queue?', '失敗キューを削除？'),
      tr('The local header crops and OCR tokens used for calibration will be removed. Export them first if you need them.', '校正用のヘッダー画像とOCRトークンを削除します。必要なら先に書き出してください。'),
      tr('Delete failures', '失敗を削除'),
    );
    if (!ok) return;
    await clearFailures();
    setFailures([]);
    showNotice(tr('Failure queue cleared.', '失敗キューを削除しました。'), 'success');
  };

  const refreshProfiles = async () => {
    setBusy(true);
    try {
      await refreshOcrProfiles();
    } finally {
      setBusy(false);
    }
  };

  const removeAll = async () => {
    const ok = await confirmAction(
      tr('Delete all local data?', 'ローカルデータをすべて削除？'),
      tr('Your box, saved parties, scan history, chat, trainer circle, meetups and local settings will be removed. The catalogue stays. Export a backup first if you need one.', 'ボックス・保存パーティ・スキャン履歴・チャット・レイド仲間・ミートアップ・ローカル設定を削除します。カタログは残ります。必要なら先にバックアップしてください。'),
      tr('Delete everything', 'すべて削除'),
    );
    if (ok) {
      await deleteAllUserData();
      setFailures([]);
      await refreshStorage();
    }
  };

  return (
    <Screen title={tr('Data and storage', 'データとストレージ')} onBack={back}>
      <Card>
        <Text variant="caption" color={colors.muted}>{tr('CATALOGUE', 'カタログ')}</Text>
        <Text variant="heading">{bundle.meta.version}</Text>
        <Text variant="small" color={colors.muted}>
          {tr('Built', '生成')} {formatDate(bundle.meta.builtAt, language)} · {tr('oldest source', '最古データ')} {freshness(Math.max(0, (Date.now() - bundle.meta.oldestSourceAt) / 1000), language)}
        </Text>
        <View style={{ flexDirection: 'row', gap: spacing.md }}>
          <Metric label={tr('Forms', 'フォルム')} value={String(catalogCounts?.forms ?? bundle.forms.length)} />
          <Metric label={tr('Moves', '技')} value={String(catalogCounts?.moves ?? bundle.moves.length)} />
          <Metric label={tr('Bosses', 'ボス')} value={String(catalogCounts?.bosses ?? bundle.bosses.length)} />
        </View>
        <View style={{ flexDirection: 'row', gap: spacing.md }}>
          <Metric label={tr('Events', 'イベント')} value={String(catalogCounts?.events ?? bundle.events.length)} />
          <Metric label={tr('Cups', 'カップ')} value={String(catalogCounts?.cups ?? bundle.cups.length)} />
          <Metric label={tr('Local data', 'ローカルデータ')} value={storageBytes === null ? '—' : `${(storageBytes / 1024).toFixed(0)} KB`} />
        </View>
        <Text variant="caption" color={colors.faint} style={{ textTransform: 'none' }}>
          {tr('This build ships one fixed catalogue. Remote bundle refresh is phase 2; no update endpoint is configured.', 'このビルドは固定カタログを同梱しています。遠隔更新はフェーズ2で、更新先は未設定です。')}
        </Text>
      </Card>
      {bundle.meta.sampleRotation ? (
        <Callout tone="info" title={tr('Sample rotation', 'サンプルローテーション')}>
          {tr('Boss, event and cup dates are curated sample content, not a live game feed. Forms, moves and stats come from PvPoke and PokeMiners.', 'ボス・イベント・カップの日付はサンプルです。ゲームのライブ配信ではありません。フォルム・技・種族値はPvPokeとPokeMinersのデータです。')}
        </Callout>
      ) : null}

      <SectionTitle>{tr('Sources', 'データソース')}</SectionTitle>
      {bundle.meta.sources.map((source) => (
        <Card key={source.id}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
            <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: source.status === 'ok' ? colors.accent : source.status === 'stale' ? colors.warn : colors.danger }} />
            <Text variant="small" style={{ flex: 1, fontWeight: '700' }}>{source.label}</Text>
            <Text variant="caption" color={source.status === 'ok' ? colors.accent : source.status === 'stale' ? colors.warn : colors.danger} style={{ textTransform: 'none' }}>{source.status}</Text>
          </View>
          <Text variant="caption" color={colors.muted} style={{ textTransform: 'none' }}>
            {source.recordCount} {tr('records', '件')} · {source.fetchedAt ? formatDate(source.fetchedAt, language) : tr('never fetched', '未取得')}
            {source.error ? ` · ${source.error}` : ''}
          </Text>
        </Card>
      ))}

      <SectionTitle>{tr('OCR accuracy', 'OCR精度')}</SectionTitle>
      <Card>
        <Text variant="small" color={colors.muted}>
          {tr(
            `${profiles.length} screen profiles active · ${failures.length} failed reads kept (${failureSummary(failures).withCrop} with header crops).`,
            `画面プロファイル${profiles.length}件 · 失敗読み取り${failures.length}件（ヘッダー画像付き${failureSummary(failures).withCrop}件）。`,
          )}
        </Text>
        <Text variant="caption" color={colors.faint} style={{ textTransform: 'none' }}>
          {tr(
            'Profiles update over HTTPS from the configured endpoint; a cached set keeps working offline. Failure crops are header-only and never leave the device unless you export them.',
            'プロファイルは設定されたHTTPS先から更新され、キャッシュはオフラインでも使えます。失敗画像はヘッダーのみで、書き出さない限り端末外に出ません。',
          )}
        </Text>
        <Button label={tr('Check for profile updates', 'プロファイル更新を確認')} onPress={() => void refreshProfiles()} loading={busy} variant="secondary" />
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          <Button label={tr('Export failures', '失敗を書き出し')} onPress={() => void exportFailureQueue()} disabled={failures.length === 0} variant="secondary" style={{ flex: 1 }} />
          <Button label={tr('Clear failures', '失敗を削除')} onPress={() => void clearFailureQueue()} disabled={failures.length === 0} variant="ghost" style={{ flex: 1 }} />
        </View>
      </Card>

      <SectionTitle>{tr('Your data', 'あなたのデータ')}</SectionTitle>
      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        <Button label={tr('Export JSON', 'JSON書き出し')} onPress={() => exportAll('json')} variant="secondary" style={{ flex: 1 }} loading={busy} />
        <Button label={tr('Export CSV', 'CSV書き出し')} onPress={() => exportAll('csv')} variant="secondary" style={{ flex: 1 }} loading={busy} />
      </View>
      <Card>
        <Text variant="caption" color={colors.muted}>{tr('IMPORT JSON', 'JSONインポート')}</Text>
        <Input
          value={importText}
          onChangeText={setImportText}
          placeholder={tr('Paste a Trainer Companion export here', 'Trainer Companionのエクスポートを貼り付け')}
          multiline
          numberOfLines={6}
          style={{ minHeight: 110, textAlignVertical: 'top' }}
        />
        <Button label={tr('Import', 'インポート')} onPress={doImport} disabled={!importText.trim()} loading={busy} />
        <Text variant="caption" color={colors.faint} style={{ textTransform: 'none' }}>
          {tr('Import replaces the local collection and any chat included in the file. It never touches the catalogue.', 'インポートはローカルコレクションとファイル内のチャットを置き換えます。カタログには触れません。')}
        </Text>
      </Card>

      <Card>
        <Text variant="caption" color={colors.accent}>{tr('ACCOUNT · OPTIONAL', 'アカウント · 任意')}</Text>
        <Text variant="heading">{tr('Cloud backup and automatic sync', 'クラウドバックアップと自動同期')}</Text>
        <Text variant="small" color={colors.muted}>
          {tr(
            'Manual snapshots of your box, parties and trainer settings are available with a signed-in account, restorable on a new phone. Automatic multi-device sync is a Pro phase-2 feature and is not enabled. Local export stays free and works offline.',
            'サインインすると、ボックス・パーティ・トレーナー設定の手動スナップショットを保存し、新しい端末で復元できます。自動の複数端末同期はProのフェーズ2機能で未対応です。ローカル書き出しは無料でオフラインでも使えます。',
          )}
        </Text>
        <Button label={tr('Open account & sync', 'アカウントと同期を開く')} onPress={openAccount} />
      </Card>

      <Card style={{ borderColor: colors.danger, borderWidth: 1.5 }}>
        <Text variant="heading" color={colors.danger}>{tr('Delete everything', 'すべて削除')}</Text>
        <Text variant="small" color={colors.muted}>{tr('Removes the box, parties, scans, chat, trainer circle, meetups and local settings from this device. The catalogue stays, so the app still works offline.', 'ボックス・パーティ・スキャン・チャット・レイド仲間・ミートアップ・ローカル設定を端末から削除します。カタログは残るため、アプリはオフラインで動作します。')}</Text>
        <Button label={tr('Delete all local data', 'ローカルデータをすべて削除')} onPress={removeAll} variant="danger" />
      </Card>

      <Text variant="caption" color={colors.faint} style={{ textTransform: 'none' }}>
        {tr('No account is required to use this app. An optional Google sign-in adds a linked profile, a local dashboard and manual cloud backup; a backup is uploaded only when you tap Back up now. There is no game-server connection anywhere in the code.', 'このアプリの利用にアカウントは不要です。任意のGoogleサインインでプロフィール連携・ローカルダッシュボード・手動クラウドバックアップを追加できます。バックアップは「今すぐバックアップ」を押したときだけアップロードされます。コード内にゲームサーバー接続はありません。')}
      </Text>
    </Screen>
  );
}

export function ProScreen() {
  const { pro, entitlement, tr, language, grantPro, restorePurchases, showNotice } = useApp();
  const { back } = useNav();

  const manage = async () => {
    const url = Platform.OS === 'ios' ? 'https://apps.apple.com/account/subscriptions' : 'https://play.google.com/store/account/subscriptions';
    try {
      await Linking.openURL(url);
    } catch {
      showNotice(tr('Open your store subscription settings.', 'ストアのサブスクリプション設定を開いてください。'), 'info');
    }
  };

  return (
    <Screen title="Pro" subtitle={tr('$3.99/month or $24.99/year', '月$3.99 / 年$24.99')} onBack={back}>
      <Card style={{ backgroundColor: colors.accent, borderColor: colors.accent }}>
        <Text variant="caption" color="#C9E6D7">{pro ? tr('PRO ACTIVE', 'Pro有効') : tr('FREE FOREVER', '永久無料')}</Text>
        <Text variant="title" color={colors.accentInk}>{pro ? tr('Thank you. Nothing essential changed.', 'ありがとうございます。必須機能は変わりません。') : tr('The whole daily loop is free.', '毎日の機能はすべて無料。')}</Text>
        <Text variant="small" color="#D7EEE2">
          {tr('Scanning, dex, IVs, PvP ranks, keep/trash, the full party builder and local export are free without limits. Pro adds convenience and optional extras, never accuracy.', 'スキャン・図鑑・個体値・PvP順位・整理判定・パーティビルダー・ローカル書き出しは無制限で無料です。Proは利便性と追加機能を加えますが、精度は変わりません。')}
        </Text>
        {!pro ? (
          <>
            <View style={{ flexDirection: 'row', gap: spacing.sm }}>
              <Button label={tr('Monthly $3.99', '月$3.99')} onPress={() => grantPro('monthly')} variant="secondary" style={{ flex: 1 }} />
              <Button label={tr('Annual $24.99', '年$24.99')} onPress={() => grantPro('annual')} variant="secondary" style={{ flex: 1 }} />
            </View>
            <Text variant="caption" color="#D7EEE2" style={{ textTransform: 'none' }}>
              {tr('Store billing is not configured in this build; these buttons unlock Pro locally for evaluation.', 'このビルドではストア課金が未設定です。これらのボタンは評価用にローカルでProを有効にします。')}
            </Text>
          </>
        ) : (
          <Text variant="small" color="#D7EEE2">
            {entitlement.plan} · {entitlement.expiresAt ? formatDate(entitlement.expiresAt, language) : tr('lifetime', '永久')}
          </Text>
        )}
      </Card>

      <SectionTitle>{tr('What Pro adds', 'Proで追加されるもの')}</SectionTitle>
      <Text variant="caption" color={colors.muted} style={{ textTransform: 'none' }}>
        {tr('Two rows are implemented in this build: the power-up optimiser and the cup team builder. The rest are phase-2 and are labelled as such.', 'このビルドで実装済みなのは強化オプティマイザーとカップチームビルダーの2つです。それ以外はフェーズ2として表示しています。')}
      </Text>
      {PRO_FEATURE_INFO.map((feature) => (
        <Card key={feature.id}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
            <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: pro ? colors.accentSoft : colors.surfaceAlt, alignItems: 'center', justifyContent: 'center' }}>
              <Text variant="caption" color={pro ? colors.accent : colors.muted} style={{ textTransform: 'none' }}>{pro ? '✓' : '·'}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                <Text variant="small" style={{ fontWeight: '700' }}>{language === 'ja' ? feature.labelJa : feature.labelEn}</Text>
                {!['powerup_optimiser', 'cup_team_builder'].includes(feature.id) ? (
                  <Text variant="caption" color={colors.warn} style={{ textTransform: 'none' }}>· {tr('phase 2', 'フェーズ2')}</Text>
                ) : null}
              </View>
              <Text variant="caption" color={colors.muted} style={{ textTransform: 'none' }}>{language === 'ja' ? feature.descriptionJa : feature.descriptionEn}</Text>
            </View>
          </View>
        </Card>
      ))}

      <SectionTitle>{tr('What will never be paywalled', '絶対に有料化しないもの')}</SectionTitle>
      <Card>
        {[
          tr('Unlimited scanning', '無制限スキャン'),
          tr('Dex and collection', '図鑑とコレクション'),
          tr('IVs and PvP ranks', '個体値とPvP順位'),
          tr('Keep/trash verdicts', 'キープ・整理判定'),
          tr('The full party builder with every lobby config', '全ロビー設定を含むパーティビルダー'),
          tr('Today’s events and current raid bosses', '今日のイベントと現在のレイド'),
          tr('Local JSON/CSV export', 'ローカルJSON/CSV書き出し'),
          tr('No ads during a live event', 'ライブイベント中の広告なし'),
        ].map((item) => (
          <Text key={item} variant="small">✓ {item}</Text>
        ))}
        <Text variant="caption" color={colors.faint} style={{ textTransform: 'none' }}>
          {tr('No queue priority, no paywalled accuracy, no paywalled scanning, no ads.', '優先キューなし・精度の有料化なし・スキャンの有料化なし・広告なし。')}
        </Text>
      </Card>

      <Card>
        <Text variant="caption" color={colors.muted}>{tr('PURCHASES', '購入')}</Text>
        <Button label={tr('Restore purchases', '購入を復元')} onPress={restorePurchases} variant="secondary" />
        <Button label={tr('Manage subscription', 'サブスクリプション管理')} onPress={manage} variant="secondary" />
        <Text variant="caption" color={colors.faint} style={{ textTransform: 'none' }}>
          {tr('Prices are shown from the store’s regional tier. Products', '価格はストアの地域別価格です。商品ID')}: {PRODUCT_IDS.monthly}, {PRODUCT_IDS.annual}
        </Text>
      </Card>

      <Card style={{ backgroundColor: colors.surfaceAlt }}>
        <Text variant="caption" color={colors.muted}>{tr('FOUNDER', 'ファウンダー')}</Text>
        <Text variant="small" color={colors.muted}>{tr('A $59.99 lifetime option, capped at 500, is planned but not sold in this build.', '$59.99の永久オプションを500名限定で予定していますが、このビルドでは販売していません。')}</Text>
      </Card>

      <Text variant="caption" color={colors.faint} style={{ textTransform: 'none' }}>
        {tr('Subscriptions renew automatically unless cancelled at least 24 hours before the period ends. Manage or cancel in your App Store or Google Play account.', 'サブスクリプションは期間終了の24時間前までに解約しない限り自動更新されます。App StoreまたはGoogle Playで管理・解約できます。')}
      </Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  accountHero: {
    backgroundColor: colors.night,
    borderColor: colors.nightBorder,
    overflow: 'hidden',
    marginTop: spacing.sm,
  },
});
