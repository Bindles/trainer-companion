/** The user-facing release identity shown in Settings → About. */
export const APP_VERSION = '1.1.0';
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
    en: 'Dex entries show the evolution family tree, max CP at L40/L50 and raid catch CP ranges; owned Pokémon preview the CP of each evolution branch.',
    ja: '図鑑に進化系統図・L40/L50の最大CP・レイド捕獲CP範囲を表示し、所持ポケモンでは各進化先のCPをプレビューできます。',
  },
  {
    en: 'Shadow Pokémon pages preview purification: +2 IVs, a higher level, new CP, Return replacing Frustration and 10% cheaper power-ups.',
    ja: 'シャドウポケモンの画面ではリトレーン後の個体値+2・レベル上昇・新しいCP・「やつあたり」から「おんがえし」への置き換え・強化コスト10%減を表示します。',
  },
  {
    en: 'Evolution steps label quest conditions, buddy distance and gender ratio, including Zygarde Cells.',
    ja: '進化条件にはクエスト条件・相棒距離・性別比率を表示し、ジガルデ・セルにも対応しています。',
  },
  {
    en: 'Catch Check accepts an optional HP and level to narrow a CP to exact IV spreads.',
    ja: '捕獲チェックでHPとレベルを任意入力すると、CPから個体値を絞り込めます。',
  },
  {
    en: 'Raid Hub lights a 15-minute raid flare with a countdown and a flare chat room.',
    ja: 'レイドハブでは15分間のレイドフレアを点灯でき、カウントダウンと専用チャットルームを表示します。',
  },
  {
    en: 'Meetups adds local-first raid groups; Trainer Network adds DM rooms and a local catch feed with SVG share cards.',
    ja: 'ミートアップに端末内のレイドグループを、トレーナーネットワークにDMルームと共有カード付きのローカル捕獲フィードを追加しました。',
  },
  {
    en: 'Box adds five favourite colour marks and a Compare 2 view for two selected Pokémon.',
    ja: 'ボックスに5色のお気に入りマークと、選んだ2匹を並べて比べる比較画面を追加しました。',
  },
  {
    en: 'Pro trainers keep a local box history with undo, custom alert rules on Today and a read-only party share link.',
    ja: 'Proではボックス履歴と元に戻す機能、今日の画面の監視ルール、読み取り専用のパーティ共有リンクを使えます。',
  },
  {
    en: 'Share a trainer, meetup or catch card, a calendar file, or move your data to a new phone.',
    ja: 'トレーナーカード・ミートアップカード・捕獲カード・カレンダーファイルを共有し、新しい端末へデータを移せます。',
  },
  {
    en: 'Offline startup and repeat visits stay fast; the catalogue ships with the app.',
    ja: 'オフライン起動と再訪問は高速です。カタログはアプリに同梱されています。',
  },
];
