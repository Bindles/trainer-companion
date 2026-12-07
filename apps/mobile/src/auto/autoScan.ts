import { ivPercent } from '@pt/engine';
import type { ScanResult } from '@pt/scanner';

export type AutoScanPlatform = 'ios' | 'android' | 'web';
export type AutoScanLanguage = 'en' | 'ja';

export interface AutoScanSettings {
  /** Auto IV is the default scan entry point, not an opt-in extra. */
  enabled: boolean;
  /** Show the result as a local notification banner while the game stays open. */
  notifications: boolean;
  /** Save high-confidence reads straight to the Box. Ambiguous reads always wait for review. */
  autoSave: boolean;
  /** Set once the platform permission/setup has been explained and accepted. */
  consent: boolean;
}

export const DEFAULT_AUTO_SCAN_SETTINGS: AutoScanSettings = {
  enabled: true,
  notifications: true,
  autoSave: true,
  consent: false,
};

export interface AutoScanGuide {
  headline: string;
  body: string;
  setup: string;
  caveat: string;
  action: string;
}

/**
 * Platform-specific copy. The important product promise is identical on both
 * platforms: no screenshot is taken or stored, and the result can arrive as a
 * banner while the game remains in front.
 */
export function autoScanGuide(platform: AutoScanPlatform, language: AutoScanLanguage): AutoScanGuide {
  if (language === 'ja') {
    if (platform === 'android') {
      return {
        headline: '画面を自動で読み取る',
        body: 'ポケモンGOでアセスメント画面を開くだけで、変更されたフレームを端末内で自動的に読み取ります。スクリーンショットは保存しません。',
        setup: 'Androidは画面収録の許可が1回必要です。許可後は停止するまで自動で読み取り続けます。',
        caveat: '新しいアセスメントごとに通知バナーが届きます。ゲームを切り替える必要はありません。',
        action: '自動スキャンを開始',
      };
    }
    if (platform === 'ios') {
      return {
        headline: '画面収録からIVを読み取る',
        body: 'iOSの画面収録（ブロードキャスト）を開始し、アセスメント画面を開くと、変更のあったフレームだけを端末内で読み取ります。',
        setup: '初回はコントロールセンターの画面収録から「Trainer Companion」を選びます。読み取り結果は通知バナーに表示されます。',
        caveat: '画面収録中はiOSの赤いインジケーターが出ます。映像は保存も送信もされません。',
        action: '画面収録を開始',
      };
    }
    return {
      headline: '画面を自動で読み取る',
      body: 'ゲーム画面を共有すると、アセスメントが映っている間だけ変更フレームを端末内OCRで読み取ります。CP・種族・IVバーが揃った高信頼の結果は自動で保存されます。',
      setup: '「開始」を押して、ポケモンGOが映っている画面またはウィンドウを選択します。許可は1回だけです。',
      caveat: '映像とOCR結果はこのブラウザ内だけで処理されます。画面共有はタブを閉じるか停止で終了します。',
      action: '画面読み取りを開始',
    };
  }

  if (platform === 'android') {
    return {
      headline: 'Read the screen automatically',
      body: 'Switch to Pokémon GO and open the appraisal. Trainer Companion reads changed frames automatically, on-device. No screenshot is saved.',
      setup: 'Android asks for screen capture once. After that it keeps watching until you stop it.',
      caveat: 'A banner arrives for each new appraisal, so the game stays in front.',
      action: 'Start auto IV',
    };
  }
  if (platform === 'ios') {
    return {
      headline: 'Read IVs from screen recording',
      body: 'Start the iOS screen broadcast, open the appraisal screen, and Trainer Companion reads only changed frames on-device.',
      setup: 'Choose Trainer Companion in the Control Center screen-recording picker the first time. Results appear in a notification banner.',
      caveat: 'iOS shows the red recording indicator while the broadcast runs. Frames are never saved or uploaded.',
      action: 'Start screen broadcast',
    };
  }
  return {
    headline: 'Read the screen automatically',
    body: 'Share the game window once and Trainer Companion OCRs changed frames while the appraisal is visible. Confident CP, species and IV reads save straight to your Box.',
    setup: 'Press Start and choose the screen or window showing Pokémon GO. Permission is asked once per session.',
    caveat: 'Frames and OCR tokens stay in this browser. Stop sharing or close the tab to end capture.',
    action: 'Start screen reader',
  };
}

export interface AutoScanNotification {
  id: string;
  title: string;
  body: string;
  data: Record<string, string>;
}

function levelLabel(result: ScanResult): string {
  return result.level === null ? '—' : `L${result.level.toFixed(1)}`;
}

/**
 * The notification is deliberately a review prompt, not a silent save. It can
 * show the full result without opening the app, but tapping it opens the same
 * confirm screen used by the screenshot path.
 */
export function autoScanNotification(
  result: ScanResult | null,
  language: AutoScanLanguage = 'en',
  now = Date.now(),
): AutoScanNotification | null {
  if (!result) return null;
  const id = `auto-iv:${now.toString(36)}`;
  if (result.status === 'rejected' || !result.formId || !result.ivs || result.cp === null) {
    const title = language === 'ja' ? '自動IVを読み取れませんでした' : 'Auto IV could not read that screen';
    const body =
      language === 'ja'
        ? 'アセスメント画面を開いたまま、少し待ってください。自動IVは次のフレームを読み取り続けます。'
        : 'Keep the appraisal screen open for a moment; Auto IV keeps reading the next frame.';
    return {
      id,
      title,
      body,
      data: { kind: 'auto-iv', result: JSON.stringify(result) },
    };
  }

  const name = language === 'ja' ? result.nameJa ?? result.nameEn ?? result.formId : result.nameEn ?? result.formId;
  const pct = ivPercent(result.ivs);
  const ivs = `${result.ivs.atk}/${result.ivs.def}/${result.ivs.sta}`;
  const title = `${name} ${pct}% · ${ivs}`;
  const body =
    language === 'ja'
      ? `CP ${result.cp} · ${levelLabel(result)} · 端末内で読み取り`
      : `CP ${result.cp} · ${levelLabel(result)} · read on-device`;
  return {
    id,
    title,
    body,
    data: { kind: 'auto-iv', result: JSON.stringify(result) },
  };
}

export function autoScanDedupeKey(result: ScanResult): string {
  if (result.status === 'rejected') {
    return `rejected:${result.error ?? 'unknown'}:${result.message}`;
  }
  return [
    result.formId ?? 'unknown',
    result.cp ?? 0,
    result.ivs?.atk ?? -1,
    result.ivs?.def ?? -1,
    result.ivs?.sta ?? -1,
    result.levelX2 ?? 0,
  ].join(':');
}

/** Avoids showing the same banner repeatedly when a frame has not changed. */
export function shouldShowAutoScanNotification(
  previousKey: string | null,
  previousAt: number | null,
  result: ScanResult,
  now = Date.now(),
  cooldownMs = 8_000,
): boolean {
  const key = autoScanDedupeKey(result);
  if (key !== previousKey) return true;
  return previousAt === null || now - previousAt >= cooldownMs;
}

/**
 * Parse a result that crossed a native boundary. This keeps a corrupted native
 * payload from being rendered as a real Pokémon; the app never guesses on a
 * malformed auto result.
 */
export function parseAutoScanResult(raw: string | null | undefined): ScanResult | null {
  if (!raw) return null;
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!value || typeof value !== 'object') return null;
  const candidate = value as Partial<ScanResult>;
  if (candidate.status !== 'ok' && candidate.status !== 'repair' && candidate.status !== 'rejected') return null;
  if (candidate.formId !== null && typeof candidate.formId !== 'string') return null;
  if (candidate.cp !== null && typeof candidate.cp !== 'number') return null;
  if (candidate.ivs !== null && candidate.ivs !== undefined) {
    const ivs = candidate.ivs as { atk?: unknown; def?: unknown; sta?: unknown };
    for (const key of ['atk', 'def', 'sta'] as const) {
      const iv = ivs[key];
      if (!Number.isInteger(iv) || (iv as number) < 0 || (iv as number) > 15) return null;
    }
  }
  // A clean read must still carry IVs. A repair may deliberately have none
  // (missing bars, or two layouts that disagreed) and is sent to review.
  if (candidate.status === 'ok' && !candidate.ivs) return null;
  if (candidate.status !== 'rejected' && (!candidate.formId || candidate.cp === null)) {
    return null;
  }
  return {
    status: candidate.status,
    error: candidate.error,
    message: typeof candidate.message === 'string' ? candidate.message : '',
    profileId: typeof candidate.profileId === 'string' ? candidate.profileId : null,
    profileVersion: typeof candidate.profileVersion === 'number' ? candidate.profileVersion : null,
    formId: candidate.formId,
    nameEn: typeof candidate.nameEn === 'string' ? candidate.nameEn : null,
    nameJa: typeof candidate.nameJa === 'string' ? candidate.nameJa : null,
    cp: candidate.cp,
    levelX2: typeof candidate.levelX2 === 'number' ? candidate.levelX2 : null,
    level: typeof candidate.level === 'number' ? candidate.level : null,
    ivs: candidate.ivs ?? null,
    bestBuddy: candidate.bestBuddy === true,
    bars: candidate.bars ?? { atk: null, def: null, sta: null },
    confidence: candidate.confidence ?? { cp: 0, species: 0, iv: 0, overall: 0 },
    candidates: Array.isArray(candidate.candidates) ? candidate.candidates : [],
    savable: candidate.savable === true,
  };
}
