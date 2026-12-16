/** The user-facing release identity shown in Settings → About. */
export const APP_VERSION = '1.0.2';
export const BUILD_LABEL = 'December 2026';

export interface BuildNote {
  en: string;
  ja: string;
}

/**
 * Short, checkable release notes. Keep this list to work that is in the build;
 * phase-2 rows belong in Pro or the roadmap, not here.
 */
export const BUILD_NOTES: BuildNote[] = [
  {
    en: 'Pro trainers can keep a local box history and undo the newest change.',
    ja: 'Proではボックス履歴を端末に保存し、最新の変更を元に戻せます。',
  },
  {
    en: 'Pro trainers can set local alert rules on Today and share a read-only party page link from Raids.',
    ja: 'Proでは今日の画面で監視ルールを設定し、レイドから読み取り専用のパーティページリンクを共有できます。',
  },
  {
    en: 'Saving is about five times faster on web and uses about half the memory.',
    ja: 'Webでは保存が約5倍速くなり、メモリ使用量が約半分になりました。',
  },
  {
    en: 'Share a trainer card, a meetup card or a calendar file, and move your data to a new phone.',
    ja: 'トレーナーカード・ミートアップカード・カレンダーファイルを共有し、新しい端末へデータを移せます。',
  },
  {
    en: 'Optional cross-device relay: rooms, the Team Up board and meetups can meet across phones.',
    ja: '任意の端末間リレー：ルーム・Team Upボード・ミートアップを別の端末と共有できます。',
  },
  {
    en: 'Trainer Network and Meetups keep your raid circle and plans on this device.',
    ja: 'トレーナーネットワークとミートアップは、レイド仲間と予定を端末内に保存します。',
  },
  {
    en: 'Field Kit checklists turn Today’s events into short, tickable lists.',
    ja: 'フィールドキットのチェックリストは、今日のイベントを短い確認リストに変えます。',
  },
  {
    en: 'Quick Find reaches species, raids, events and every screen in one field.',
    ja: 'クイック検索は、種族・レイド・イベント・全画面へ1つの入力欄で移動できます。',
  },
  {
    en: 'If the phone blocks notifications, Settings shows a warning and a button that opens the system notification settings.',
    ja: '端末が通知をブロックしているときは、設定画面に警告と、システムの通知設定を開くボタンを表示します。',
  },
  {
    en: 'Offline startup and repeat visits stay fast; the catalogue ships with the app.',
    ja: 'オフライン起動と再訪問は高速です。カタログはアプリに同梱されています。',
  },
];
