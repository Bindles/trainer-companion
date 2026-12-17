import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BackHandler, Platform, Pressable, ScrollView, TextInput, View } from 'react-native';
import {
  configFromShare,
  cpAtLevel,
  decodeShareCode,
  formatLevel,
  slotFromShare,
  solveLevels,
  type Form,
  type PartyConfig,
  type PartySlot,
} from '@pt/engine';
import { syntheticBar, scanScreenshot, type ScanResult } from '@pt/scanner';
import { useApp } from '../store';
import { useNav } from '../navigation';
import {
  Button,
  Callout,
  Card,
  Chip,
  Divider,
  Input,
  ProgressBar,
  Text,
  TypePill,
} from '../components/ui';
import { colors, spacing } from '../theme';
import { AiBadge } from '../components/auto-iv';
import { newId } from '../ids';
import { loadImageSource, pickScreenshots, readImageFiles, type PickedImage } from '../platform/image';
import { recognizeScreenshot } from '../native/ocr';
import { autoScanNotification, type AutoScanNotification } from '../auto/autoScan';
import { importScreenshots, MAX_IMPORT_IMAGES } from '../auto/importScreenshots';
import { scanOcrResult } from '../auto/ocrScan';
import { canSaveReview, resolveLayoutAmbiguity, scanReviewDefaults } from '../auto/scanReview';
import { captureScanFailure } from '../ocr/captureFailure';
import { AutoScanPanel } from './auto';
import { IvStepper } from './modals-iv';
import {
  firstOpenStep,
  gettingStartedSteps,
  gettingStartedTarget,
  trainerPersonalised,
  type GettingStartedStepId,
  type GettingStartedTarget,
} from '../onboarding/gettingStarted';
import { openGettingStartedTarget } from '../onboarding/openTarget';
import { useWebDialog } from '../components/use-web-dialog';

const STEP_ICON: Record<GettingStartedStepId, string> = { scan: '◎', party: '◈', trainer: '◉' };

/**
 * First run as three real destinations, not a tour. Each step opens the same
 * deep link the Today checklist uses, the last action is an explicit
 * "Explore on my own", and "Not now" leaves from any step for Today — a Skip
 * that goes somewhere instead of a dead button.
 */
export function OnboardingModal() {
  const { tr, language, setSetting, settings, box, parties, today } = useApp();
  const nav = useNav();
  const steps = gettingStartedSteps({
    boxCount: box.length,
    partyCount: parties.length,
    trainerNamed: trainerPersonalised(settings.profile),
  });
  // Start on the first thing actually left to do: a seeded sample box should
  // not open on "Scan your first Pokémon" with a done tick beside it.
  const [step, setStep] = useState(() => {
    const open = firstOpenStep(steps);
    return open ? steps.findIndex((item) => item.id === open.id) : 0;
  });
  const topBossId = today.bosses[0]?.boss.id ?? null;
  const index = Math.min(step, steps.length - 1);
  const current = steps[index]!;
  const last = index === steps.length - 1;
  const target = gettingStartedTarget(current.id, { topBossId });

  const action =
    current.id === 'scan'
      ? tr('Open Auto IV', '自動IVを開く')
      : current.id === 'party'
        ? topBossId
          ? tr('Open the party builder', 'パーティ編成を開く')
          : tr('Open the boss list', 'ボス一覧を開く')
        : tr('Open trainer card', 'トレーナーカードを開く');

  const finish = (destination: GettingStartedTarget | null) => {
    setSetting('onboardingDone', true);
    setSetting('disclaimerAccepted', true);
    nav.closeModal();
    if (destination) setTimeout(() => openGettingStartedTarget(nav, destination), 50);
  };
  // The key and back handlers are mounted once; refs keep them on the current
  // step and the current finish closure without re-registering listeners.
  const stepRef = useRef(step);
  stepRef.current = step;
  const finishRef = useRef(finish);
  finishRef.current = finish;

  // Full-screen dialog: focus is trapped inside, Escape and Not now both finish
  // to Today, and closing restores the trainer's previous focus.
  const dialog = useWebDialog({
    label: tr('First run', '初回設定'),
    onDismiss: () => finishRef.current(null),
  });

  // Android back steps backwards; at the first step it finishes to Today
  // instead of leaving the trainer trapped or closing the app.
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (stepRef.current > 0) setStep((current) => Math.max(0, current - 1));
      else finishRef.current(null);
      return true;
    });
    return () => sub.remove();
  }, []);

  return (
    <View ref={dialog.ref} {...(dialog.props as object)} style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={{ paddingHorizontal: spacing.xl, paddingTop: spacing.xl, gap: spacing.sm }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <Text variant="caption" color={colors.muted}>TRAINER COMPANION</Text>
          <View style={{ flex: 1 }} />
          <Text variant="caption" color={colors.faint} style={{ textTransform: 'none' }}>
            {index + 1} / {steps.length}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={tr('Not now, go to Today', '後で。今日へ')}
            onPress={() => finish(null)}
            hitSlop={6}
            style={{ minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' }}
          >
            <Text variant="small" color={colors.muted}>
              {tr('Not now', '後で')}
            </Text>
          </Pressable>
        </View>
        <View style={{ flexDirection: 'row', gap: 6 }}>
          {steps.map((item, position) => (
            <View
              key={item.id}
              style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: position <= index ? colors.accent : colors.border }}
            />
          ))}
        </View>
      </View>

      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: spacing.xl, gap: spacing.lg, justifyContent: 'center' }}>
        <View style={{ width: 84, height: 84, borderRadius: 42, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
          <Text variant="display" color={colors.accent}>{STEP_ICON[current.id]}</Text>
        </View>
        <View style={{ gap: 4 }}>
          <Text variant="caption" color={colors.accent}>
            {tr('STEP', 'ステップ')} {index + 1}
            {current.done ? ` · ${tr('DONE', '完了')}` : ''}
          </Text>
          <Text variant="display">{language === 'ja' ? current.labelJa : current.labelEn}</Text>
        </View>
        <Text variant="body" color={colors.muted}>
          {language === 'ja' ? current.bodyJa : current.bodyEn}
        </Text>
        {current.done ? (
          <Callout tone="success">
            {tr('Already done on this device. Open it to change anything.', 'この端末では完了済みです。開いて変更できます。')}
          </Callout>
        ) : null}
        <Callout tone="info">
          {tr(
            'No login, no game-server access, no screenshot upload. It never transfers a Pokémon for you.',
            'ログイン不要・ゲームサーバー接続なし・スクリーンショット送信なし。ポケモンを自動で送ることもありません。',
          )}
        </Callout>
      </ScrollView>

      <View style={{ paddingHorizontal: spacing.xl, paddingBottom: spacing.xl, paddingTop: spacing.md, gap: spacing.md, borderTopWidth: 1, borderTopColor: colors.border }}>
        <Button label={action} onPress={() => finish(target)} />
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          {index > 0 ? (
            <Button label={tr('Back', '戻る')} onPress={() => setStep(index - 1)} variant="ghost" style={{ flex: 1 }} />
          ) : null}
          {last ? (
            <Button
              label={tr('Explore on my own', '自分で見て回る')}
              onPress={() => finish(null)}
              variant="secondary"
              style={{ flex: 2 }}
            />
          ) : (
            <Button
              label={tr('Next', '次へ')}
              onPress={() => setStep(index + 1)}
              variant="secondary"
              style={{ flex: 2 }}
            />
          )}
        </View>
        <Text variant="caption" color={colors.faint} align="center" style={{ textTransform: 'none' }}>
          {tr('Unofficial fan tool. No official artwork. Not affiliated with Nintendo, The Pokémon Company, or Niantic.', '非公式ファンツール。公式アートなし。Nintendo・株式会社ポケモン・Nianticとは無関係です。')}
        </Text>
      </View>
    </View>
  );
}

export function ScanModal() {
  const { bundle, forms, profiles, tr, language, settings, setSetting, addScanResult, showNotice, pendingAutoScan, clearPendingAutoScan } = useApp();
  const { closeModal } = useNav();
  // The scanner is the first destination from onboarding: it must take focus
  // and close on Escape like every other full-screen dialog.
  const dialog = useWebDialog({ label: tr('Auto IV', '自動IV'), onDismiss: closeModal });
  const [stage, setStage] = useState<'auto' | 'pick' | 'confirm' | 'done'>('auto');
  const [result, setResult] = useState<ScanResult | null>(null);
  const [autoNotification, setAutoNotification] = useState<AutoScanNotification | null>(null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [queue, setQueue] = useState<ScanResult[]>([]);
  const [summary, setSummary] = useState<{ total: number; saved: number; review: number; failed: number } | null>(null);
  const [draftFormId, setDraftFormId] = useState<string | null>(null);
  const [draftCp, setDraftCp] = useState('');
  const [ivAtk, setIvAtk] = useState(0);
  const [ivDef, setIvDef] = useState(0);
  const [ivSta, setIvSta] = useState(0);
  const [bestBuddy, setBestBuddy] = useState(false);
  const [layoutAmbiguous, setLayoutAmbiguous] = useState(false);
  const sampleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (sampleTimer.current) clearTimeout(sampleTimer.current);
  }, []);

  const form = draftFormId ? forms.get(draftFormId) : null;
  const draftIvs = { atk: ivAtk, def: ivDef, sta: ivSta };
  const cpValue = Number(draftCp);
  const solutions = form && Number.isFinite(cpValue) && cpValue > 0 ? solveLevels(form, draftIvs, cpValue) : [];
  const chosenLevel = solutions[0] ?? null;
  const valid = Boolean(form && solutions.length > 0);
  const saveAllowed = canSaveReview(valid, { layoutAmbiguous });

  const review = (scan: ScanResult, automatic = false) => {
    const defaults = scanReviewDefaults(scan);
    setResult(scan);
    setAutoNotification(automatic ? autoScanNotification(scan, language) : null);
    setDraftFormId(defaults.formId);
    setDraftCp(defaults.cp);
    setIvAtk(defaults.ivAtk);
    setIvDef(defaults.ivDef);
    setIvSta(defaults.ivSta);
    setBestBuddy(defaults.bestBuddy);
    setLayoutAmbiguous(defaults.layoutAmbiguous);
    setStage('confirm');
  };

  // A banner tap (or a native capture completed while the app was away) puts
  // the result on the normal review screen. Never save an auto read silently.
  useEffect(() => {
    if (!pendingAutoScan) return;
    setQueue([]);
    review(pendingAutoScan, true);
    clearPendingAutoScan();
    // review is intentionally fresh here; pendingAutoScan is the trigger.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingAutoScan, clearPendingAutoScan]);

  const runSample = () => {
    setBusy(true);
    setAutoNotification(null);
    setProgress(25);
    sampleTimer.current = setTimeout(() => {
      try {
        const candidates = ['garchomp', 'mewtwo', 'azumarill', 'togekiss', 'metagross', 'machamp'];
        const chosen = candidates.map((id) => forms.get(id)).filter((f): f is Form => Boolean(f));
        const pick = chosen[0] ?? bundle.forms.find((f) => !f.isMega)!;
        const ivs = { atk: 15, def: 14, sta: 13 };
        const levelX2 = 80;
        const cp = cpAtLevel(pick, ivs, levelX2);
        const scan = scanScreenshot(
          {
            profileId: 'ios-appraisal-v3',
            tokens: [
              { text: pick.nameEn, confidence: 0.98, box: { x: 0.1, y: 0.13, w: 0.4, h: 0.04 } },
              { text: `CP ${cp}`, confidence: 0.98, box: { x: 0.1, y: 0.21, w: 0.3, h: 0.04 } },
              { text: 'Appraise', confidence: 0.99, box: { x: 0.1, y: 0.3, w: 0.3, h: 0.04 } },
            ],
            barSamples: {
              atk: syntheticBar(ivs.atk),
              def: syntheticBar(ivs.def),
              sta: syntheticBar(ivs.sta),
            },
            image: { width: 1170, height: 2532 },
          },
          { forms: bundle.forms },
        );
        setProgress(100);
        review(scan);
      } finally {
        setBusy(false);
      }
    }, 250);
  };

  const processImages = async (picked: readonly PickedImage[]) => {
    const images = picked.slice(0, MAX_IMPORT_IMAGES);
    if (images.length === 0) {
      showNotice(tr('No image selected. Try the sample scan.', '画像が選択されていません。サンプルを試してください。'), 'info');
      return;
    }
    setBusy(true);
    setAutoNotification(null);
    setQueue([]);
    setSummary(null);
    setProgress(0);
    try {
      const platform = Platform.OS === 'web' ? 'web' : Platform.OS === 'android' ? 'android' : 'ios';
      const { summary: nextSummary, reviewable } = await importScreenshots(
        images,
        {
          platform,
          autoLanguage: settings.ocr.autoLanguage,
          saveFailures: settings.ocr.saveFailures,
          autoSave: settings.autoScan.autoSave,
        },
        {
          loadSource: loadImageSource,
          recognize: (source, image, profileId, options) =>
            recognizeScreenshot(source, image.width, image.height, profileId, language, options),
          scan: (ocr) => scanOcrResult(ocr, bundle.forms, profiles),
          save: async (scan) => Boolean(await addScanResult(scan, platform, JSON.stringify(scan))),
          captureFailure: (scan, ocr) => captureScanFailure(scan, ocr, platform),
          onProgress: (completed, total) => setProgress(Math.round((completed / total) * 100)),
        },
      );
      setSummary(nextSummary);
      if (reviewable.length > 0) {
        review(reviewable[0]!, false);
        setQueue(reviewable.slice(1));
        showNotice(
          tr(
            `${nextSummary.saved} saved automatically. ${reviewable.length} need a quick review.`,
            `${nextSummary.saved}件を自動保存しました。${reviewable.length}件は確認が必要です。`,
          ),
          reviewable.some((scan) => scan.status === 'repair') ? 'warning' : 'success',
        );
      } else {
        setStage('done');
        showNotice(
          nextSummary.failed > 0
            ? tr(
                `${nextSummary.saved} saved · ${nextSummary.failed} could not be read.`,
                `${nextSummary.saved}件保存 · ${nextSummary.failed}件は読み取れませんでした。`,
              )
            : tr(`${nextSummary.saved} saved to your box.`, `${nextSummary.saved}件をボックスに保存しました。`),
          nextSummary.failed > 0 ? 'warning' : 'success',
        );
      }
    } finally {
      setBusy(false);
    }
  };

  const processRef = useRef(processImages);
  processRef.current = processImages;

  const pickImage = async () => {
    const images = await pickScreenshots();
    await processImages(images);
  };

  // Pasting a screenshot from the clipboard is the fastest path on desktop.
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const onPaste = (event: ClipboardEvent) => {
      const files = Array.from(event.clipboardData?.files ?? []).filter((file) => file.type.startsWith('image/'));
      if (files.length === 0) return;
      event.preventDefault();
      void readImageFiles(files).then((images) => processRef.current(images));
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, []);

  const save = async () => {
    if (!form || !chosenLevel || layoutAmbiguous) return;
    const cp = cpAtLevel(form, draftIvs, chosenLevel);
    const synthetic: ScanResult = {
      status: 'ok',
      message: `${form.nameEn} · CP ${cp}`,
      profileId: result?.profileId ?? null,
      profileVersion: result?.profileVersion ?? null,
      formId: form.id,
      nameEn: form.nameEn,
      nameJa: form.nameJa,
      cp,
      levelX2: chosenLevel,
      level: chosenLevel / 2,
      ivs: draftIvs,
      bestBuddy,
      bars: result?.bars ?? { atk: null, def: null, sta: null },
      confidence: result?.confidence ?? { cp: 1, species: 1, iv: 1, overall: 1 },
      candidates: result?.candidates ?? [],
      savable: true,
    };
    const saved = await addScanResult(synthetic, Platform.OS === 'ios' ? 'ios' : Platform.OS === 'android' ? 'android' : 'web', JSON.stringify(synthetic));
    if (saved) {
      showNotice(tr('Saved to your box.', 'ボックスに保存しました。'), 'success');
      const next = queue[0] ?? null;
      if (next) {
        setQueue((rest) => rest.slice(1));
        review(next, false);
      } else {
        setStage('done');
      }
    }
  };

  const close = () => closeModal();

  return (
    <View ref={dialog.ref} {...(dialog.props as object)} style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={{ paddingHorizontal: spacing.lg, paddingTop: spacing.xl, flexDirection: 'row', alignItems: 'center' }}>
        <View style={{ flex: 1, gap: 2 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
            <Text variant="title">{tr('Auto IV', '自動IV')}</Text>
            <AiBadge />
          </View>
          <Text variant="small" color={colors.muted}>
            {tr('AI scan · on-device · nothing is uploaded.', 'AIスキャン · 端末内処理 · アップロードなし。')}
          </Text>
        </View>
        <Button label={tr('Close', '閉じる')} onPress={close} variant="ghost" />
      </View>
      <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.md }}>
        {stage === 'auto' ? (
          <AutoScanPanel onResult={review} onManual={() => setStage('pick')} />
        ) : stage === 'pick' ? (
          <>
            <Card>
              <Text variant="heading">{tr('Import screenshots', 'スクリーンショットを取り込む')}</Text>
              <Text variant="small" color={colors.muted}>{tr(`Up to ${MAX_IMPORT_IMAGES} appraisal screenshots. Confident reads save automatically; the rest open for a quick confirm.`, `アセスメントのスクリーンショットを最大${MAX_IMPORT_IMAGES}枚。高信頼の結果は自動保存し、それ以外は確認画面で開きます。`)}</Text>
              <Button label={tr('Choose screenshots', 'スクリーンショットを選択')} onPress={() => void pickImage()} loading={busy} />
              {Platform.OS === 'web' ? (
                <Text variant="caption" color={colors.faint} style={{ textTransform: 'none' }}>
                  {tr('You can also paste a screenshot with Ctrl/⌘+V. Files never leave this browser.', 'Ctrl/⌘+Vで貼り付けもできます。ファイルがブラウザ外に送信されることはありません。')}
                </Text>
              ) : null}
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                <Text variant="small" style={{ flex: 1 }}>{tr('Auto-save confident reads', '高信頼の結果を自動保存')}</Text>
                <Chip
                  label={settings.autoScan.autoSave ? tr('On', 'オン') : tr('Off', 'オフ')}
                  accessibilityLabel={
                    settings.autoScan.autoSave
                      ? tr('Auto-save confident reads: on', '高信頼の結果を自動保存: オン')
                      : tr('Auto-save confident reads: off', '高信頼の結果を自動保存: オフ')
                  }
                  selected={settings.autoScan.autoSave}
                  onPress={() => setSetting('autoScan', { ...settings.autoScan, autoSave: !settings.autoScan.autoSave })}
                />
              </View>
              {busy ? <ProgressBar percent={progress} /> : null}
              <Text variant="caption" color={colors.faint} style={{ textTransform: 'none' }}>
                {tr('Unreadable images are skipped and counted, never guessed. Nothing leaves the device.', '読み取れない画像はスキップして数えるだけで、推測はしません。端末外には出ません。')}
              </Text>
              <Divider />
              <Button label={tr('Try a sample', 'サンプルを試す')} onPress={runSample} variant="secondary" loading={busy} />
              <Button label={tr('Back to Auto IV', '自動IVに戻る')} onPress={() => setStage('auto')} variant="ghost" />
            </Card>
          </>
        ) : stage === 'confirm' && result ? (
          <>
            {autoNotification ? (
              <Card style={{ backgroundColor: colors.night, borderColor: colors.nightBorder }}>
                <Text variant="caption" color={colors.neonSoft}>{tr('RESULT BANNER · AUTO IV', '結果バナー · 自動IV')}</Text>
                <Text variant="heading" color={colors.nightText}>{autoNotification.title}</Text>
                <Text variant="small" color={colors.nightMuted}>{autoNotification.body}</Text>
                <Text variant="caption" color={colors.neonSoft} style={{ textTransform: 'none' }}>
                  {Platform.OS === 'web'
                    ? tr('Preview of the native banner. The result still opens for review.', 'ネイティブバナーのプレビューです。結果は確認画面で開きます。')
                    : tr('The same line appears over the game. Review stays mandatory.', 'ゲーム上にも同じ行が表示されます。確認は必須です。')}
                </Text>
              </Card>
            ) : null}
            <Card>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: result.status === 'ok' ? colors.accent : result.status === 'repair' ? colors.warn : colors.danger }} />
                <Text variant="caption" color={result.status === 'ok' ? colors.accent : result.status === 'repair' ? colors.warn : colors.danger}>
                  {result.status === 'ok' ? tr('READY', '準備完了') : result.status === 'repair' ? tr('CONFIRM', '確認') : tr('REJECTED', '拒否')}
                </Text>
                <View style={{ flex: 1 }} />
                <Text variant="caption" color={colors.faint}>{result.profileId ?? ''}</Text>
              </View>
              <Text variant="body">{result.message}</Text>
              {result.status === 'rejected' ? (
                <Callout tone="danger" title={tr('Not saved', '保存しません')}>
                  {result.error === 'impossible'
                    ? tr('This CP and bar combination is impossible. Re-scan rather than save a Pokémon that does not exist.', 'このCPとバーの組み合わせは成立しません。存在しないポケモンを保存せず、再スキャンしてください。')
                    : result.error === 'not_appraisal'
                      ? tr('That was the detail screen. Open the appraisal screen and scan again.', '詳細画面でした。アセスメント画面を開いて再スキャンしてください。')
                      : result.message}
                </Callout>
              ) : null}
            </Card>

            {layoutAmbiguous ? (
              <Callout tone="warning" title={tr('Two layouts disagree', '2つのレイアウトが一致しません')}>
                {tr(
                  'The iOS and Android appraisal layouts produced different IV reads. Enter the appraisal IVs exactly as the game shows them to confirm.',
                  'iOSとAndroidのアセスメント配置で異なる個体値が読み取られました。ゲームに表示されている個体値を入力して確認してください。',
                )}
              </Callout>
            ) : null}

            <Card>
              <Text variant="caption" color={colors.muted}>{tr('SPECIES', '種族')}</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                {(result.candidates.length > 0 ? result.candidates.map((c) => forms.get(c.formId)).filter((f): f is Form => Boolean(f)) : form ? [form] : []).map((option) => (
                  <Chip key={option.id} label={language === 'ja' ? option.nameJa : option.nameEn} selected={draftFormId === option.id} onPress={() => setDraftFormId(option.id)} />
                ))}
              </View>
              {form ? (
                <View style={{ flexDirection: 'row', gap: 4 }}>
                  <TypePill type={form.type1} lang={language} />
                  {form.type2 ? <TypePill type={form.type2} lang={language} /> : null}
                </View>
              ) : null}
              <Input
                label="CP"
                value={draftCp}
                onChangeText={setDraftCp}
                keyboardType="number-pad"
              />
              <View style={{ flexDirection: 'row', gap: spacing.sm }}>
                <IvStepper
                  label="ATK"
                  value={ivAtk}
                  onChange={setIvAtk}
                />
                <IvStepper
                  label="DEF"
                  value={ivDef}
                  onChange={setIvDef}
                />
                <IvStepper
                  label="STA"
                  value={ivSta}
                  onChange={setIvSta}
                />
              </View>
              {layoutAmbiguous ? (
                <Button
                  label={tr('Confirm these IVs', 'この個体値を確認')}
                  onPress={() => setLayoutAmbiguous(resolveLayoutAmbiguity(layoutAmbiguous, 'confirm'))}
                  disabled={!valid}
                  variant="secondary"
                />
              ) : null}
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                <Text variant="small" style={{ flex: 1 }}>{tr('Best Buddy (level +1)', 'ベストバディ（Lv+1）')}</Text>
                <Chip
                  label={bestBuddy ? tr('On', 'オン') : tr('Off', 'オフ')}
                  accessibilityLabel={
                    bestBuddy
                      ? tr('Best Buddy: on', 'ベストバディ: オン')
                      : tr('Best Buddy: off', 'ベストバディ: オフ')
                  }
                  selected={bestBuddy}
                  onPress={() => setBestBuddy((v) => !v)}
                />
              </View>
              <Divider />
              <Text variant="small" color={valid ? colors.accent : colors.danger}>
                {form
                  ? solutions.length === 0
                    ? tr('No legal level produces this CP with these IVs.', 'このCPと個体値になるレベルがありません。')
                    : solutions.length === 1
                      ? `L${formatLevel(chosenLevel!)} · CP ${cpAtLevel(form, draftIvs, chosenLevel!)}`
                      : `${solutions.length} ${tr('levels fit; the lowest will be used', 'レベルが適合。最小を使用')}`
                  : tr('Pick a species.', '種族を選択してください。')}
              </Text>
              <Text variant="caption" color={colors.faint} style={{ textTransform: 'none' }}>
                {tr('Every field is yours to correct. Confidence', '全項目を修正できます。信頼度')}: CP {(result.confidence.cp * 100).toFixed(0)}% · {tr('species', '種族')} {(result.confidence.species * 100).toFixed(0)}% · IV {(result.confidence.iv * 100).toFixed(0)}%
              </Text>
              <Button label={tr('Save to box', 'ボックスに保存')} onPress={save} disabled={!saveAllowed} />
              <Button label={tr('Re-scan', '再スキャン')} onPress={() => { setResult(null); setAutoNotification(null); setQueue([]); setSummary(null); setLayoutAmbiguous(false); setStage('auto'); }} variant="secondary" />
            </Card>
          </>
        ) : (
          <Card>
            <Text variant="title">{tr('Saved', '保存しました')}</Text>
            {summary ? (
              <Text variant="body" color={colors.muted}>
                {tr(
                  `${summary.saved} saved · ${summary.review} reviewed · ${summary.failed} unreadable.`,
                  `${summary.saved}件保存 · ${summary.review}件確認 · ${summary.failed}件読み取り不可。`,
                )}
              </Text>
            ) : null}
            <Text variant="body" color={colors.muted}>{tr('Your box, dex and PvP ranks are updated. Run Auto IV on another, or close to see Today.', 'ボックス・図鑑・PvP順位を更新しました。続けて自動IVを実行するか、閉じて今日を表示します。')}</Text>
            <Button label={tr('Auto IV another', 'もう一度自動IV')} onPress={() => { setResult(null); setAutoNotification(null); setQueue([]); setSummary(null); setLayoutAmbiguous(false); setStage('auto'); }} />
            <Button label={tr('Done', '完了')} onPress={close} variant="secondary" />
          </Card>
        )}
      </ScrollView>
    </View>
  );
}

export function InboundPartyModal() {
  const { forms, moves, tr, language, importParty, showNotice } = useApp();
  const { modal, closeModal, openSavedParty } = useNav();
  const dialog = useWebDialog({ label: tr('Shared party', '共有パーティ'), onDismiss: closeModal });
  const initialCode = modal?.name === 'inbound' ? modal.code : '';
  const [code, setCode] = useState(initialCode);
  const [decoded, setDecoded] = useState(() => decodeShareCode(initialCode));
  const [error, setError] = useState<string | null>(null);

  const payload = decoded.ok ? decoded.payload : null;
  const sharedConfig = payload ? configFromShare(payload) : null;

  const slots = useMemo(() => {
    if (!payload) return [];
    return payload.s.map((slot) => {
      const parsed = slotFromShare(slot);
      const form = forms.get(parsed.formId);
      return {
        form,
        formId: parsed.formId,
        levelX2: parsed.levelX2,
        fast: parsed.fastMove,
        charged: parsed.chargedMove,
        ivs: parsed.ivs,
        cp: form ? cpAtLevel(form, parsed.ivs, parsed.levelX2) : 0,
      };
    });
  }, [forms, payload]);

  const decode = () => {
    const result = decodeShareCode(code);
    setDecoded(result);
    setError(result.ok ? null : result.error);
  };

  const importIt = async () => {
    if (!decoded.ok) return;
    const p = decoded.payload;
    const bossForm = forms.get(p.b);
    const config: PartyConfig = configFromShare(p);
    const partySlots: PartySlot[] = p.s.map((slot) => {
      const parsed = slotFromShare(slot);
      const { formId, levelX2, fastMove: fast, chargedMove: charged, ivs } = parsed;
      const form = forms.get(formId);
      return {
        pokemonId: `shared:${formId}:${levelX2}:${ivs.atk}/${ivs.def}/${ivs.sta}`,
        formId,
        levelX2,
        fastMove: fast,
        chargedMove: charged,
        dps: 0,
        tdo: 0,
        damageShare: 0,
        ivs,
        cp: form ? cpAtLevel(form, ivs, levelX2) : 0,
        powerUpDust: 0,
        powerUpCandy: 0,
        powerUpXl: 0,
        reasons: [tr('Shared party (snapshot)', '共有パーティ（スナップショット）')],
      };
    });
    const now = Date.now();
    const partyId = newId(now);
    await importParty({
      id: partyId,
      name: `${bossForm?.nameEn ?? p.b} shared`,
      bossFormId: p.b,
      config,
      pokemonIds: partySlots.map((slot) => slot.pokemonId),
      slots: partySlots,
      frozenAt: now,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    });
    showNotice(tr('Imported as a preset, even for Pokémon you do not own.', '持っていないポケモンでもプリセットとしてインポートしました。'), 'success');
    closeModal();
    openSavedParty(partyId, p.b);
  };

  return (
    <View ref={dialog.ref} {...(dialog.props as object)} style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={{ paddingHorizontal: spacing.lg, paddingTop: spacing.xl, flexDirection: 'row', alignItems: 'center' }}>
        <View style={{ flex: 1 }}>
          <Text variant="title">{tr('Shared party', '共有パーティ')}</Text>
          <Text variant="small" color={colors.muted}>{tr('A plan, opened without an account.', 'アカウントなしで開ける計画。')}</Text>
        </View>
        <Button label={tr('Close', '閉じる')} onPress={closeModal} variant="ghost" />
      </View>
      <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.md }}>
        <Card>
          <Input label={tr('Party code', 'パーティコード')} value={code} onChangeText={setCode} autoCapitalize="none" autoCorrect={false} />
          <Button label={tr('Decode', '読み取る')} onPress={decode} />
          {!decoded.ok ? <Callout tone="danger">{decoded.error}</Callout> : null}
        </Card>

        {decoded.ok ? (
          <>
            <Card>
              <Text variant="caption" color={colors.muted}>{tr('BOSS', 'ボス')}</Text>
              <Text variant="heading">{forms.get(decoded.payload.b)?.nameEn ?? decoded.payload.b}</Text>
              <Text variant="small" color={colors.muted}>
                {sharedConfig?.lobby.players} {tr('players', '人')} · {sharedConfig?.mode.replace('_', ' ')} · {sharedConfig?.lobby.partyPower ? 'Party Power' : 'no Party Power'}
              </Text>
              <Text variant="caption" color={colors.faint} style={{ textTransform: 'none' }}>
                {tr('Snapshot. It stays readable even if you own none of these Pokémon.', 'スナップショット。持っていないポケモンでも表示できます。')}
              </Text>
            </Card>
            {slots.map((slot, index) => (
              <Card key={`${slot.formId}-${index}`}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                  <Text variant="heading" color={colors.faint}>{index + 1}</Text>
                  <View style={{ flex: 1 }}>
                    <Text variant="small" style={{ fontWeight: '700' }}>{slot.form ? (language === 'ja' ? slot.form.nameJa : slot.form.nameEn) : slot.formId}</Text>
                    <Text variant="caption" color={colors.muted} style={{ textTransform: 'none' }}>
                      L{formatLevel(slot.levelX2)} · {moves.get(slot.fast)?.name ?? slot.fast} / {moves.get(slot.charged)?.name ?? slot.charged} · {slot.ivs.atk}/{slot.ivs.def}/{slot.ivs.sta}
                    </Text>
                  </View>
                  {slot.form ? <TypePill type={slot.form.type1} lang={language} /> : null}
                </View>
              </Card>
            ))}
            <Button label={tr('Import as a preset', 'プリセットとしてインポート')} onPress={importIt} />
            {error ? <Callout tone="warning">{error}</Callout> : null}
          </>
        ) : (
          <Callout tone="info" title={tr('How codes work', 'コードの仕組み')}>
            {tr('A party code is a compressed snapshot under 400 characters. It contains the party, the lobby config and the IVs — never a screenshot or an account.', 'パーティコードは400文字未満の圧縮スナップショットです。パーティ・ロビー設定・個体値を含み、スクリーンショットやアカウントは含みません。')}
          </Callout>
        )}
      </ScrollView>
    </View>
  );
}
