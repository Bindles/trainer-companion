import React, { useCallback, useEffect, useState } from 'react';
import { Platform, View } from 'react-native';
import type { ScanResult } from '@pt/scanner';
import { autoScanGuide, type AutoScanPlatform } from '../auto/autoScan';
import { automaticSample } from '../auto/demo';
import {
  autoCaptureStatus,
  captureAutoNow,
  consumeAutoCaptureResult,
  startAutoCapture,
  stopAutoCapture,
  type AutoCaptureStatus,
} from '../native/autoCapture';
import { requestNotificationPermission } from '../platform/notifications';
import { useApp } from '../store';
import { AiBadge } from '../components/auto-iv';
import { Button, Callout, Card, Chip, Divider, Text } from '../components/ui';
import { colors, spacing } from '../theme';

interface AutoScanPanelProps {
  onResult: (result: ScanResult, automatic?: boolean) => void;
  onManual: () => void;
}

function platformOf(): AutoScanPlatform {
  return Platform.OS === 'ios' ? 'ios' : Platform.OS === 'android' ? 'android' : 'web';
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export function AutoScanPanel({ onResult, onManual }: AutoScanPanelProps) {
  const { bundle, profiles, settings, setSetting, showNotice, tr, language } = useApp();
  const [status, setStatus] = useState<AutoCaptureStatus | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let mounted = true;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const refresh = async () => {
      const next = await autoCaptureStatus();
      if (!mounted) return;
      setStatus(next);
      timer = setTimeout(() => void refresh(), next.listening ? 1200 : 2500);
    };
    void refresh();
    return () => {
      mounted = false;
      if (timer) clearTimeout(timer);
    };
  }, []);

  const platform = status?.platform ?? platformOf();
  const guide = autoScanGuide(platform, language);
  const supported = status?.supported === true;
  const listening = status?.listening === true;

  const notifyIfAllowed = useCallback(async () => {
    if (platform === 'web' || !settings.autoScan.notifications) return;
    const granted = await requestNotificationPermission();
    if (!granted) {
      showNotice(
        tr(
          'Banner permission is off. Results still appear in the app, but not over the game.',
          'バナー通知がオフです。結果はアプリ内に表示されますが、ゲーム上には表示されません。',
        ),
        'warning',
      );
    }
  }, [settings.autoScan.notifications, showNotice, tr]);

  const runSample = useCallback(() => {
    const scan = automaticSample(bundle, platform === 'android' ? 'android' : 'ios');
    if (!scan) {
      showNotice(tr('The sample catalogue is unavailable.', 'サンプルカタログを利用できません。'), 'danger');
      return;
    }
    onResult(scan, true);
  }, [bundle, onResult, platform, showNotice, tr]);

  const enable = useCallback(() => {
    setSetting('autoScan', { ...settings.autoScan, enabled: true });
  }, [setSetting, settings.autoScan]);

  const start = useCallback(async () => {
    if (!settings.autoScan.enabled) {
      enable();
      showNotice(
        tr('Auto IV is on. Start the screen reader when you are ready.', '自動IVをオンにしました。準備ができたら画面読み取りを開始してください。'),
        'success',
      );
      return;
    }
    setBusy(true);
    try {
      await notifyIfAllowed();
      const next = await startAutoCapture({
        forms: bundle.forms,
        language,
        profiles,
        autoLanguage: settings.ocr.autoLanguage,
        saveFailures: settings.ocr.saveFailures,
      });
      setStatus(next);
      if (next.supported && next.listening) {
        setSetting('autoScan', { ...settings.autoScan, enabled: true, consent: true });
        showNotice(
          tr(
            'Auto IV is live. Open the appraisal and leave it visible; confident reads save by themselves.',
            '自動IVを開始しました。アセスメント画面を開いたままにしてください。高信頼の結果は自動保存されます。',
          ),
          'success',
        );
      } else {
        showNotice(next.reason ?? tr('Screen capture did not start.', '画面収録を開始できませんでした。'), 'warning');
      }
    } finally {
      setBusy(false);
    }
  }, [bundle.forms, enable, language, notifyIfAllowed, profiles, setSetting, settings.autoScan, settings.ocr, showNotice, tr]);

  const scanNow = useCallback(async () => {
    setBusy(true);
    try {
      const queued = await captureAutoNow();
      setStatus(queued);
      if (!queued.supported) {
        showNotice(queued.reason ?? tr('Start Auto IV first.', '先に自動IVを開始してください。'), 'warning');
        return;
      }
      if (platform === 'web') {
        showNotice(
          queued.detail ?? tr('Reading the current frame.', '現在のフレームを読み取り中です。'),
          'info',
        );
        return;
      }
      // Native OCR posts its own banner; this only collects the result for the
      // full review screen when someone taps Read now.
      for (let attempt = 0; attempt < 24; attempt++) {
        await wait(500);
        const result = await consumeAutoCaptureResult();
        if (result) {
          onResult(result, true);
          return;
        }
      }
      showNotice(
        tr('No appraisal was readable. Keep the appraisal screen open and try again.', 'アセスメントを読み取れませんでした。画面を開いたまま再試行してください。'),
        'warning',
      );
    } finally {
      setBusy(false);
    }
  }, [onResult, platform, showNotice, tr]);

  const stop = useCallback(async () => {
    setBusy(true);
    try {
      const next = await stopAutoCapture();
      setStatus(next);
      showNotice(tr('Screen reader stopped.', '画面読み取りを停止しました。'), 'info');
    } finally {
      setBusy(false);
    }
  }, [showNotice, tr]);

  return (
    <>
      <Card>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <View
            style={{
              width: 42,
              height: 42,
              borderRadius: 13,
              backgroundColor: colors.accentSoft,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Text variant="heading" color={colors.accent}>◉</Text>
          </View>
          <View style={{ flex: 1, gap: 1 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Text variant="caption" color={colors.accent}>{tr('AI SCAN · DEFAULT', 'AIスキャン · 既定')}</Text>
              <AiBadge />
            </View>
            <Text variant="heading">{tr('Auto IV', '自動IV')}</Text>
          </View>
          <View
            style={{
              borderRadius: 999,
              paddingHorizontal: 8,
              paddingVertical: 4,
              backgroundColor: listening ? colors.accent : colors.surfaceAlt,
            }}
          >
            <Text variant="caption" color={listening ? colors.accentInk : colors.muted} style={{ textTransform: 'none', fontSize: 9 }}>
              {status === null
                ? tr('CHECKING', '確認中')
                : listening
                  ? tr('LIVE', '読み取り中')
                  : supported
                    ? settings.autoScan.enabled
                      ? tr('READY', '準備OK')
                      : tr('OFF', 'オフ')
                    : tr('UNSUPPORTED', '非対応')}
            </Text>
          </View>
        </View>

        <Text variant="body" color={colors.muted}>{guide.body}</Text>
        {!supported ? (
          <Callout tone="warning">
            {status?.reason ?? tr('Screen capture is not available in this build. Import screenshots instead.', 'このビルドでは画面収録を利用できません。スクリーンショットを取り込んでください。')}
          </Callout>
        ) : !settings.autoScan.enabled ? (
          <Button label={tr('Turn on Auto IV', '自動IVをオンにする')} onPress={enable} />
        ) : !listening ? (
          <>
            <Button label={guide.action} onPress={() => void start()} loading={busy} />
            <Text variant="caption" color={colors.faint} style={{ textTransform: 'none' }}>{guide.setup}</Text>
          </>
        ) : (
          <>
            <View style={{ flexDirection: 'row', gap: spacing.sm }}>
              {platform !== 'ios' ? (
                <Button label={tr('Read now', '今すぐ読む')} onPress={() => void scanNow()} loading={busy} variant="secondary" style={{ flex: 1 }} />
              ) : null}
              <Button label={tr('Stop', '停止')} onPress={() => void stop()} loading={busy} variant="ghost" style={{ flex: 1 }} />
            </View>
            <Text variant="caption" color={colors.accent} style={{ textTransform: 'none' }}>
              {tr('Reading automatically — no button press needed.', '自動で読み取り中 — ボタン操作は不要です。')}
            </Text>
            <Text variant="caption" color={colors.faint} style={{ textTransform: 'none' }}>
              {platform === 'android'
                ? tr('Android shows a capture notification while it watches. Stop it there when you are done.', 'Androidは読み取り中に画面収録の通知を表示します。終了したらそこから停止してください。')
                : platform === 'ios'
                  ? tr('The red status indicator stays on while the broadcast reads frames. Nothing is recorded or uploaded.', '読み取り中は赤いインジケーターが表示されます。録画・送信はしません。')
                  : tr('Changed frames are read while the appraisal is visible. Confident reads save to the Box; ambiguous reads open review.', 'アセスメントが表示されている間、変更フレームを読み取ります。高信頼の結果はボックスに保存し、曖昧な結果は確認画面で開きます。')}
            </Text>
            {status?.detail ? (
              <Text variant="caption" color={colors.faint} style={{ textTransform: 'none' }}>{status.detail}</Text>
            ) : null}
            {platform !== 'web' ? (
              <Text variant="caption" color={colors.faint} style={{ textTransform: 'none' }}>
                {tr('Results appear as a banner over the game. Tap it to review.', '結果はゲーム上のバナーに表示されます。タップして確認できます。')}
              </Text>
            ) : null}
          </>
        )}

        {supported ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
            <Text variant="small" style={{ flex: 1 }}>{tr('Auto-save confident reads', '高信頼の結果を自動保存')}</Text>
            <Chip
              label={settings.autoScan.autoSave ? tr('ON', 'オン') : tr('OFF', 'オフ')}
              accessibilityLabel={
                settings.autoScan.autoSave
                  ? tr('Auto-save confident reads: on', '高信頼の結果を自動保存: オン')
                  : tr('Auto-save confident reads: off', '高信頼の結果を自動保存: オフ')
              }
              selected={settings.autoScan.autoSave}
              onPress={() => setSetting('autoScan', { ...settings.autoScan, autoSave: !settings.autoScan.autoSave })}
            />
          </View>
        ) : null}

        <Text variant="caption" color={colors.faint} style={{ textTransform: 'none' }}>
          {tr(
            'Only CP, species and the three IV bars are read, in memory. Nothing is uploaded. Ambiguous reads always wait for review.',
            '読み取るのはCP・種族・3本のIVバーだけです。メモリ内で処理し、アップロードはしません。曖昧な結果は必ず確認を待ちます。',
          )}
        </Text>
        {platform === 'web' ? (
          <Text variant="caption" color={colors.faint} style={{ textTransform: 'none' }}>{guide.caveat}</Text>
        ) : null}
        <Divider />
        <Button label={tr('Import screenshots', 'スクリーンショットを取り込む')} onPress={onManual} variant="secondary" />
      </Card>
    </>
  );
}
