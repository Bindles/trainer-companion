/** The user-facing release identity shown in Settings → About. */
export const APP_VERSION = '1.1.1';
export const BUILD_LABEL = 'December 2026';

export interface BuildNote {
  en: string;
  ja: string;
}

/**
 * Short, checkable release notes. Keep this list to work that is in the build.
 */
export const BUILD_NOTES: BuildNote[] = [
  {
    en: 'The Pro screen lists only the five features that work in this build; the four later-phase promises were removed.',
    ja: 'Pro画面には、このビルドで実際に使える5つの機能だけを表示します。今後の予定だった4項目は削除しました。',
  },
  {
    en: 'Retry on the storage recovery screen keeps the loading screen up until your saved data finishes loading.',
    ja: 'ストレージ復旧画面の再試行では、保存データの読み込みが終わるまで読み込み画面を表示します。',
  },
];
