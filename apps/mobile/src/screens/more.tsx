import React, { useEffect, useState } from 'react';
import { AppState, Linking, Platform, Pressable, StyleSheet, View } from 'react-native';
import {
  PRO_FEATURE_INFO,
  PRODUCT_IDS,
  isLiveProFeature,
  WEATHER_LABEL,
  presetDefinition,
  PRESETS,
  type Weather,
} from '@pt/engine';
import { useApp } from '../store';
import { useAuth } from '../auth/AuthProvider';
import { useRelay } from '../chat/RelayProvider';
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
  Metric,
  Screen,
  SectionTitle,
  Segmented,
  SwitchControl,
  Text,
  Input,
} from '../components/ui';
import { colors, spacing } from '../theme';
import { formatDate, freshness } from '../format';
import { confirmAction } from '../platform/confirm';
import { copyText } from '../platform/clipboard';
import { shareText } from '../platform/share';
import { downloadText } from '../platform/download';
import { stopAutoCapture } from '../native/autoCapture';
import { cancelReminder, notificationsAvailable, scheduleDailyReminder } from '../platform/notifications';
import { openNotificationSettings } from '../platform/app-settings';
import { isQuietHour } from '../settings';
import { clearMetrics, readMetrics, setMetricsOptIn, type MetricsState } from '../metrics';
import { buildSupportExport, supportFileName } from '../support-export';
import { APP_VERSION, BUILD_LABEL, BUILD_NOTES } from '../version';
import { clearFailures, exportFailures, failureSummary, listFailures, type OcrFailureRecord } from '../ocr/failures';
import { ProfileTab } from './more/profile';
import { CustomizeTab } from './more/customize';
import { useEventChecklists } from '../use-event-checklists';

const WEATHERS = Object.keys(WEATHER_LABEL) as Weather[];
type MoreSection = 'profile' | 'customize' | 'settings';

const REMINDER_DENIED = {
  en: 'Notification permission was denied, so the reminder stays off.',
  ja: '通知の許可がないため、リマインダーはオフのままです。',
} as const;

export function SettingsScreen() {
  const { settings, setSetting, setLanguage, tr, language, pro, bundle, entitlement, showNotice } = useApp();
  const { profile } = useAuth();
  const relay = useRelay();
  const { push, openModal, openAccount, selectTab } = useNav();
  const { summary: checklistSummary } = useEventChecklists();
  const [section, setSection] = useState<MoreSection>('profile');
  const notifications = settings.notifications;
  const nativeReminders = Platform.OS !== 'web';
  const [metrics, setMetrics] = useState<MetricsState | null>(null);
  const [metricsBusy, setMetricsBusy] = useState(false);
  const [permissionBlocked, setPermissionBlocked] = useState(false);

  useEffect(() => {
    void readMetrics().then(setMetrics);
  }, []);

  const patchNotifications = (patch: Partial<typeof notifications>) =>
    setSetting('notifications', { ...notifications, ...patch });

  // A daily reset is a real calendar event, so it can be scheduled offline.
  const applyDailyReset = async (quietHours: [number, number]): Promise<boolean> => {
    // Cancel first: when permission was revoked, the adapter returns before it
    // would replace the old copy.
    await cancelReminder('daily-reset');
    if (isQuietHour(0, quietHours)) return false;
    return scheduleDailyReminder(
      'daily-reset',
      0,
      tr('Daily reset', 'デイリートリセット'),
      tr('Daily tasks and streaks reset at local midnight.', 'デイリータスクと連続記録が現地時間0時にリセットされます。'),
    );
  };

  const changeDailyReset = async (enabled: boolean) => {
    if (!enabled) {
      patchNotifications({ dailyReset: false });
      await cancelReminder('daily-reset');
      return;
    }
    if (isQuietHour(0, notifications.quietHours)) {
      showNotice(
        tr('Quiet hours cover 00:00, so the daily reset reminder stays off. Change the quiet hours first.', '通知しない時間が0時を含むため、デイリートリセット通知はオフのままです。先に通知しない時間を変更してください。'),
        'warning',
      );
      return;
    }
    const scheduled = await applyDailyReset(notifications.quietHours);
    if (!scheduled) {
      patchNotifications({ dailyReset: false });
      // A granted permission can still fail to schedule. Only claim a denial
      // when the OS says the permission is actually missing.
      if (await notificationsAvailable()) {
        setPermissionBlocked(false);
        showNotice(
          tr('The reminder could not be scheduled. Try again.', 'リマインダーを予約できませんでした。もう一度お試しください。'),
          'warning',
        );
        return;
      }
      setPermissionBlocked(true);
      showNotice(tr(REMINDER_DENIED.en, REMINDER_DENIED.ja), 'warning');
      return;
    }
    patchNotifications({ dailyReset: true });
    setPermissionBlocked(false);
    showNotice(tr('Daily reset reminder scheduled for local midnight.', 'デイリートリセット通知を現地時間0時に予約しました。'), 'success');
  };

  const changeQuietHour = (index: 0 | 1, value: number) => {
    const quietHours: [number, number] =
      index === 0
        ? [value, notifications.quietHours[1]]
        : [notifications.quietHours[0], value];
    // A quiet window that covers midnight turns the reminder off instead of
    // leaving a switch on for a notification that cannot fire.
    const dailyReset = notifications.dailyReset && !isQuietHour(0, quietHours);
    patchNotifications({ quietHours, dailyReset });
    if (notifications.dailyReset && !dailyReset) {
      void cancelReminder('daily-reset');
      showNotice(
        tr('Quiet hours now cover 00:00, so the daily reset reminder was turned off.', '通知しない時間が0時を含むため、デイリートリセット通知をオフにしました。'),
        'warning',
      );
    }
  };

  const changeMetrics = async (enabled: boolean) => {
    setSetting('metricsOptIn', enabled);
    setMetricsBusy(true);
    try {
      await setMetricsOptIn(enabled);
      setMetrics(await readMetrics());
    } finally {
      setMetricsBusy(false);
    }
  };

  const exportUsageCounts = async () => {
    const payload = JSON.stringify(
      { format: 'trainer-companion-usage-counts', exportedAt: Date.now(), metrics },
      null,
      2,
    );
    const filename = `trainer-companion-usage-counts-${new Date().toISOString().slice(0, 10)}.json`;
    if (Platform.OS === 'web' && downloadText(filename, payload, 'application/json')) {
      showNotice(tr('Usage counts downloaded.', '利用回数を書き出しました。'), 'success');
      return;
    }
    const copied = await copyText(payload);
    if (!copied) await shareText(payload);
    showNotice(
      copied ? tr('Usage counts copied to the clipboard.', '利用回数をクリップボードにコピーしました。') : tr('Usage counts exported.', '利用回数を書き出しました。'),
      'success',
    );
  };

  const clearUsageCounts = async () => {
    const ok = await confirmAction(
      tr('Clear usage counts?', '利用回数を削除？'),
      tr('The four counters return to zero. The install id and your choice stay on this device.', '4つのカウンターを0に戻します。インストールIDと選択は端末内に残ります。'),
      tr('Clear counts', '回数を削除'),
    );
    if (!ok) return;
    await clearMetrics();
    setMetrics(await readMetrics());
    showNotice(tr('Usage counts cleared.', '利用回数を削除しました。'), 'success');
  };

  // A saved switch must point at a real reminder after a reinstall. Re-arm it
  // once when Settings opens; if permission was revoked, turn the switch off.
  useEffect(() => {
    if (!nativeReminders || !notifications.dailyReset) return;
    let active = true;
    void applyDailyReset(notifications.quietHours).then((scheduled) => {
      if (!active || scheduled) return;
      patchNotifications({ dailyReset: false });
      // Quiet hours have their own callout, so only a denied permission shows the
      // Settings path here.
      if (isQuietHour(0, notifications.quietHours)) return;
      void notificationsAvailable().then((granted) => {
        if (active && !granted) setPermissionBlocked(true);
      });
    });
    return () => {
      active = false;
    };
    // The saved values at mount are the ones to re-arm.
  }, []);

  // Granting in OS settings does not reload the app. Re-check on return so the
  // warning does not outlive the denial.
  useEffect(() => {
    if (!nativeReminders || !permissionBlocked) return;
    let active = true;
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active') return;
      void notificationsAvailable().then((granted) => {
        if (active && granted) setPermissionBlocked(false);
      });
    });
    return () => {
      active = false;
      subscription.remove();
    };
  }, [nativeReminders, permissionBlocked]);

  const openSettingsPage = async () => {
    if (await openNotificationSettings()) return;
    showNotice(
      tr(
        'Open the system settings for Trainer Companion, then open Notifications.',
        '端末の設定でTrainer Companionを開き、通知を選んでください。',
      ),
      'info',
    );
  };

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
        {nativeReminders ? (
          <>
            <SwitchRow
              label={tr('Daily reset reminder', 'デイリートリセット通知')}
              value={notifications.dailyReset}
              onChange={(v) => void changeDailyReset(v)}
              accessibilityHint={tr('Repeats at local midnight. Quiet hours can keep it off.', '現地時間0時に繰り返します。通知しない時間が含む場合はオフになります。')}
            />
            {permissionBlocked ? (
              <>
                <Callout tone="warning">{tr(REMINDER_DENIED.en, REMINDER_DENIED.ja)}</Callout>
                <Button
                  label={tr('Open notification settings', '通知設定を開く')}
                  onPress={() => void openSettingsPage()}
                  variant="secondary"
                />
              </>
            ) : null}
          </>
        ) : (
          <Text variant="small" color={colors.muted}>
            {tr('Daily reset reminders are available in the iOS and Android app. This web preview cannot schedule local notifications.', 'デイリートリセット通知はiOS・Androidアプリで利用できます。このWebプレビューはローカル通知を予約できません。')}
          </Text>
        )}
        <Text variant="caption" color={colors.faint} style={{ textTransform: 'none' }}>
          {bundle.meta.sampleRotation
            ? tr('Meetups schedule a 30-minute reminder from each plan. Event reminders are unavailable while this build uses sample dates. Those reminders are set on their own screens and are not controlled by this switch.', 'ミートアップは各予定から30分前の通知を予約します。このビルドはサンプル日付を使うため、イベント通知は利用できません。これらは各画面で設定し、このスイッチでは制御しません。')
            : tr('Meetups schedule a 30-minute reminder from each plan. Event pages schedule a 10-minute reminder when the event has a current live start time. Those reminders are set on their own screens and are not controlled by this switch.', 'ミートアップは各予定から30分前、イベントページは現在のライブ開始時刻があるイベントで10分前の通知を予約します。これらは各画面で設定し、このスイッチでは制御しません。')}
        </Text>
        {nativeReminders ? (
          <>
            <Divider />
            <Text variant="caption" color={colors.muted}>{tr('QUIET HOURS', '通知しない時間')}</Text>
            <View style={{ flexDirection: 'row', gap: spacing.sm }}>
              <HourStepper
                label={tr('From', '開始')}
                value={notifications.quietHours[0]}
                onChange={(v) => changeQuietHour(0, v)}
                accessibilityLabel={tr('Quiet hours start', '通知しない時間の開始')}
              />
              <HourStepper
                label={tr('To', '終了')}
                value={notifications.quietHours[1]}
                onChange={(v) => changeQuietHour(1, v)}
                accessibilityLabel={tr('Quiet hours end', '通知しない時間の終了')}
              />
            </View>
            {isQuietHour(0, notifications.quietHours) ? (
              <Callout tone="warning">
                {tr('Quiet hours cover 00:00, so the daily reset reminder cannot be scheduled until you change this window.', '通知しない時間が0時を含むため、この時間を変更するまでデイリートリセット通知は予約できません。')}
              </Callout>
            ) : null}
            <Text variant="caption" color={colors.faint} style={{ textTransform: 'none' }}>
              {tr('Quiet hours apply to the daily reset reminder only. They do not silence meetup or event reminders.', '通知しない時間はデイリートリセット通知だけに適用されます。ミートアップやイベントの通知は止めません。')}
            </Text>
          </>
        ) : null}
      </Card>

      <SectionTitle>{tr('Privacy and usage counts', 'プライバシーと利用回数')}</SectionTitle>
      <Card>
        <SwitchRow
          label={tr('Keep anonymous usage counts on this device', '匿名の利用回数をこの端末に保存')}
          value={settings.metricsOptIn}
          onChange={(v) => void changeMetrics(v)}
          disabled={metricsBusy}
          accessibilityHint={tr('Off by default. Counts stay on this device; nothing is uploaded.', '既定でオフ。回数は端末内に残り、アップロードしません。')}
        />
        <Text variant="caption" color={colors.faint} style={{ textTransform: 'none' }}>
          {tr('Off by default. When on, the app stores four integer counters, a random install id and two timestamps on this device. There is no analytics endpoint in this build and nothing is uploaded. Turning it off stops counting. Screenshots, box contents, names and room codes are never stored.', '既定でオフ。オンの場合、4つの整数カウンター・ランダムなインストールID・2つの日時を端末内に保存します。このビルドに分析の送信先はなく、アップロードもしません。オフにすると集計を停止します。スクリーンショット・ボックス内容・名前・ルームコードは保存しません。')}
        </Text>
        {metrics ? (
          <>
            <View style={{ flexDirection: 'row', gap: spacing.md }}>
              <Metric label={tr('App opens', 'アプリ起動')} value={String(metrics.counters.app_open)} />
              <Metric label={tr('Scans saved', 'スキャン保存')} value={String(metrics.counters.scan_saved)} />
            </View>
            <View style={{ flexDirection: 'row', gap: spacing.md }}>
              <Metric label={tr('Parties saved', 'パーティ保存')} value={String(metrics.counters.party_saved)} />
              <Metric label={tr('Exports', '書き出し')} value={String(metrics.counters.export_json)} />
            </View>
            <Text variant="caption" color={colors.faint} style={{ textTransform: 'none' }}>
              {tr('Install id', 'インストールID')}: <Text variant="mono" color={colors.muted}>{metrics.installId}</Text>
            </Text>
          </>
        ) : (
          <Text variant="small" color={colors.muted}>{tr('No counts stored.', '保存された回数はありません。')}</Text>
        )}
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          <Button
            label={tr('Export counts', '回数を書き出し')}
            onPress={() => void exportUsageCounts()}
            disabled={!metrics || metricsBusy}
            variant="secondary"
            style={{ flex: 1 }}
          />
          <Button
            label={tr('Clear counts', '回数を削除')}
            onPress={() => void clearUsageCounts()}
            disabled={!metrics || metricsBusy}
            variant="ghost"
            style={{ flex: 1 }}
          />
        </View>
      </Card>

      <SectionTitle>{tr('App', 'アプリ')}</SectionTitle>
      <Card>
        <RowLink label={tr('Raid Hub', 'レイドハブ')} value={tr('host · join', 'ホスト・参加')} onPress={() => push({ name: 'raidHub', key: `raidHub:${Date.now()}` })} />
        <RowLink
          label={tr('Cross-device relay', '端末間リレー')}
          value={relay.configured ? tr('On', 'オン') : tr('Off', 'オフ')}
          onPress={() => push({ name: 'relay', key: `relay:${Date.now()}` })}
        />
        <RowLink
          label={tr('Move to a new phone', '新しい端末へ移行')}
          value={tr('no account', 'アカウント不要')}
          onPress={() => push({ name: 'move', key: `move:${Date.now()}` })}
        />
        <RowLink label={tr('Scan history', 'スキャン履歴')} value="" onPress={() => push({ name: 'scans', key: `scans:${Date.now()}` })} />
        <RowLink label={tr('Type Lab', 'タイプラボ')} value={tr('18 types', '18タイプ')} onPress={() => push({ name: 'types', key: `types:${Date.now()}` })} />
        <RowLink label={tr('Data and storage', 'データとストレージ')} value={bundle.meta.version} onPress={() => push({ name: 'data', key: `data:${Date.now()}` })} />
        <RowLink label={tr('Blog', 'ブログ')} value={tr('build log', '開発記録')} onPress={() => push({ name: 'blog', key: `blog:${Date.now()}` })} />
        <RowLink label="Pro" value={pro ? tr('Active', '有効') : tr('Free', '無料')} onPress={() => push({ name: 'pro', key: `pro:${Date.now()}` })} />
        <RowLink label={tr('Replay onboarding', 'オンボーディングを再表示')} value="" onPress={() => openModal({ name: 'onboarding', key: `onboarding:${Date.now()}` })} />
      </Card>

      <SectionTitle>{tr('About', 'このアプリについて')}</SectionTitle>
      <Card>
        <Text variant="caption" color={colors.muted}>{tr('VERSION', 'バージョン')}</Text>
        <Text variant="heading">{APP_VERSION} · {BUILD_LABEL}</Text>
        <Text variant="caption" color={colors.muted}>{tr('WHAT’S NEW IN 1.1', '1.1の新機能')}</Text>
        {BUILD_NOTES.map((note) => (
          <Text key={note.en} variant="small" color={colors.ink}>• {language === 'ja' ? note.ja : note.en}</Text>
        ))}
        <Text variant="caption" color={colors.faint} style={{ textTransform: 'none' }}>
          {tr('Support', 'サポート')}: support@trainercompanion.app
        </Text>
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

function SwitchRow({
  label,
  value,
  onChange,
  disabled,
  accessibilityHint,
}: {
  label: string;
  value: boolean;
  onChange: (value: boolean) => void;
  disabled?: boolean;
  accessibilityHint?: string;
}) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 44 }}>
      <Text variant="small" style={{ flex: 1 }}>{label}</Text>
      <SwitchControl
        value={value}
        onValueChange={onChange}
        disabled={disabled}
        accessibilityLabel={label}
        accessibilityHint={accessibilityHint}
        accessibilityState={{ checked: value, disabled: Boolean(disabled) }}
        trackColor={{ true: colors.accent, false: colors.border }}
        thumbColor="#FFFFFF"
      />
    </View>
  );
}

function HourStepper({
  label,
  value,
  onChange,
  accessibilityLabel,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  accessibilityLabel: string;
}) {
  return (
    <View style={{ flex: 1, gap: 4 }}>
      <Text variant="caption" color={colors.muted}>{label}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: colors.border, borderRadius: 10 }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${accessibilityLabel} ${label} −`}
          onPress={() => onChange((value + 23) % 24)}
          hitSlop={4}
          style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}
        >
          <Text variant="heading" color={colors.accent}>−</Text>
        </Pressable>
        <Text variant="mono" style={{ flex: 1, textAlign: 'center' }}>{String(value).padStart(2, '0')}:00</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${accessibilityLabel} ${label} +`}
          onPress={() => onChange((value + 1) % 24)}
          hitSlop={4}
          style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}
        >
          <Text variant="heading" color={colors.accent}>+</Text>
        </Pressable>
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
  const relay = useRelay();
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
    settings,
    box,
    parties,
    scans,
    chat,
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

  const exportSupportFile = async () => {
    setBusy(true);
    try {
      const metrics = await readMetrics();
      const now = new Date();
      const payload = JSON.stringify(
        buildSupportExport(
          {
            app: {
              version: APP_VERSION,
              buildLabel: BUILD_LABEL,
              platform: Platform.OS,
              language,
            },
            catalogue: {
              version: bundle.meta.version,
              builtAt: bundle.meta.builtAt,
              sampleRotation: bundle.meta.sampleRotation === true,
              counts: {
                forms: catalogCounts?.forms ?? bundle.forms.length,
                moves: catalogCounts?.moves ?? bundle.moves.length,
                bosses: catalogCounts?.bosses ?? bundle.bosses.length,
                events: catalogCounts?.events ?? bundle.events.length,
                cups: catalogCounts?.cups ?? bundle.cups.length,
              },
            },
            local: {
              storageBytes,
              counts: {
                box: box.length,
                parties: parties.length,
                scans: scans.length,
                chatRooms: chat.rooms.length,
                chatMessages: chat.messages.length,
              },
            },
            ocr: {
              profiles: profiles.length,
              failures: failures.length,
              failuresWithCrop: failureSummary(failures).withCrop,
            },
            settings: {
              notifications: {
                dailyReset: settings.notifications.dailyReset,
                quietHours: settings.notifications.quietHours,
              },
              autoScan: {
                enabled: settings.autoScan.enabled,
                notifications: settings.autoScan.notifications,
                autoSave: settings.autoScan.autoSave,
              },
              metricsOptIn: settings.metricsOptIn,
              weatherSource: settings.weatherSource,
            },
            metrics: metrics ? { enabled: metrics.enabled, counters: metrics.counters } : null,
          },
          now.getTime(),
        ),
        null,
        2,
      );
      const filename = supportFileName(now);
      if (Platform.OS === 'web' && downloadText(filename, payload, 'application/json')) {
        showNotice(tr('Support file downloaded.', 'サポートファイルを書き出しました。'), 'success');
      } else {
        await copyText(payload);
        await shareText(payload);
        showNotice(tr('Support file copied to the clipboard.', 'サポートファイルをクリップボードにコピーしました。'), 'success');
      }
    } catch (error) {
      showNotice(
        error instanceof Error ? error.message : tr('Could not build the support file.', 'サポートファイルを作成できませんでした。'),
        'danger',
      );
    } finally {
      setBusy(false);
    }
  };

  const removeAll = async () => {
    const ok = await confirmAction(
      tr('Delete all local data?', 'ローカルデータをすべて削除？'),
      tr('Your box, saved parties, scan history, chat, trainer circle, meetups, blocked list, usage counts and settings will be removed. The catalogue stays. Export a backup first if you need one.', 'ボックス・保存パーティ・スキャン履歴・チャット・レイド仲間・ミートアップ・ブロック一覧・利用回数・設定を削除します。カタログは残ります。必要なら先にバックアップしてください。'),
      tr('Delete everything', 'すべて削除'),
    );
    if (ok) {
      await deleteAllUserData();
      await relay.clear();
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

      <SectionTitle>{tr('Support file', 'サポートファイル')}</SectionTitle>
      <Card>
        <Text variant="caption" color={colors.muted}>{tr('SAFE DIAGNOSTICS', '安全な診断情報')}</Text>
        <Text variant="small" color={colors.muted}>
          {tr(
            'A small JSON file with the app version, catalogue, platform, counts and settings flags. It has no box contents, nicknames, notes, trainer name or code, chat text or room codes.',
            'アプリのバージョン・カタログ・プラットフォーム・件数・設定フラグだけを含む小さなJSONファイルです。ボックスの中身・ニックネーム・メモ・トレーナー名やコード・チャット本文・ルームコードは含みません。',
          )}
        </Text>
        <Button
          label={tr('Export support file', 'サポートファイルを書き出す')}
          onPress={() => void exportSupportFile()}
          loading={busy}
          variant="secondary"
        />
        <Text variant="caption" color={colors.faint} style={{ textTransform: 'none' }}>
          {tr('Attach it to support@trainercompanion.app. It stays on this device until you send it.', 'support@trainercompanion.app に添付してください。送るまで端末内に残ります。')}
        </Text>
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
        <Text variant="small" color={colors.muted}>{tr('Removes the box, parties, scans, chat, trainer circle, meetups, blocked list, usage counts and settings from this device. Settings return to their defaults. The catalogue stays, so the app still works offline.', 'ボックス・パーティ・スキャン・チャット・レイド仲間・ミートアップ・ブロック一覧・利用回数・設定を端末から削除します。設定は初期値に戻ります。カタログは残るため、アプリはオフラインで動作します。')}</Text>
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
        {tr('Rows marked live work in this build. Rows marked phase 2 are planned for a later phase.', '「実装済み」と表示された行はこのビルドで利用できます。「フェーズ2」と表示された行は今後のフェーズで予定しています。')}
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
                {isLiveProFeature(feature.id) ? (
                  <Text variant="caption" color={colors.accent} style={{ textTransform: 'none' }}>· {tr('live', '実装済み')}</Text>
                ) : (
                  <Text variant="caption" color={colors.warn} style={{ textTransform: 'none' }}>· {tr('phase 2', 'フェーズ2')}</Text>
                )}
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
