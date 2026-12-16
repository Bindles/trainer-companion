/**
 * Exactly nine Pro rows. Everything else in the app is free, including the
 * party builder. This list is the contract the M6 entitlement test enforces.
 */
export const PRO_FEATURES = [
  'cloud_backup_sync',
  'box_history',
  'powerup_optimiser',
  'hosted_party_pages',
  'friends_trade_matching',
  'custom_alert_rules',
  'cup_team_builder',
  'widgets_live_activity',
  'early_access',
] as const;

export type ProFeature = (typeof PRO_FEATURES)[number];

/** Rows that work in this build. The Pro screen labels every other row phase 2. */
export const LIVE_PRO_FEATURES = [
  'box_history',
  'hosted_party_pages',
  'custom_alert_rules',
  'powerup_optimiser',
  'cup_team_builder',
] as const satisfies readonly ProFeature[];

export function isLiveProFeature(id: ProFeature): boolean {
  return (LIVE_PRO_FEATURES as readonly ProFeature[]).includes(id);
}

export interface ProFeatureInfo {
  id: ProFeature;
  labelEn: string;
  labelJa: string;
  descriptionEn: string;
  descriptionJa: string;
}

export const PRO_FEATURE_INFO: readonly ProFeatureInfo[] = [
  {
    id: 'cloud_backup_sync',
    labelEn: 'Automatic cloud sync',
    labelJa: '自動クラウド同期',
    descriptionEn: 'Hands-off sync across devices. Manual backup and restore are free with a signed-in account.',
    descriptionJa: '端末間の自動同期。手動のバックアップと復元はサインインで無料です。',
  },
  {
    id: 'box_history',
    labelEn: 'Box history and undo',
    labelJa: 'ボックス履歴と元に戻す',
    descriptionEn: 'IV log and power-up history, so a bad transfer is recoverable.',
    descriptionJa: '個体値ログと強化履歴。誤って送ったポケモンも復元。',
  },
  {
    id: 'powerup_optimiser',
    labelEn: 'Power-up optimiser',
    labelJa: '強化オプティマイザー',
    descriptionEn: 'A budget-constrained plan across the whole box.',
    descriptionJa: 'ほしのすな予算に合わせたボックス全体の強化計画。',
  },
  {
    id: 'hosted_party_pages',
    labelEn: 'Party share pages',
    labelJa: 'パーティ共有ページ',
    descriptionEn: 'A read-only link a friend can open in a browser without the app. It carries only the party code.',
    descriptionJa: 'アプリなしでブラウザから読める読み取り専用リンク。パーティコードのみを含みます。',
  },
  {
    id: 'friends_trade_matching',
    labelEn: 'Friends and trade matching',
    labelJa: 'フレンドと交換マッチング',
    descriptionEn: 'See what a friend is missing and what you can spare. Phase 2.',
    descriptionJa: 'フレンドの不足と自分の余剰を照合。フェーズ2。',
  },
  {
    id: 'custom_alert_rules',
    labelEn: 'Custom alert rules',
    labelJa: 'カスタム監視ルール',
    descriptionEn: 'Unlimited local rules for a boss or a weather-boosted type, shown on Today.',
    descriptionJa: 'ボスや天候ブーストのタイプを無制限に監視し、今日の画面に表示。',
  },
  {
    id: 'cup_team_builder',
    labelEn: 'Cup team builder',
    labelJa: 'カップチームビルダー',
    descriptionEn: 'Pick three and see coverage against the meta top 20.',
    descriptionJa: '3匹を選び、環境上位20匹への対応を確認。',
  },
  {
    id: 'widgets_live_activity',
    labelEn: 'Home-screen widget and Live Activity',
    labelJa: 'ウィジェットとライブアクティビティ',
    descriptionEn: 'The next raid and your party, on the home screen.',
    descriptionJa: '次のレイドとパーティをホーム画面に。',
  },
  {
    id: 'early_access',
    labelEn: 'Early-access builds and roadmap votes',
    labelJa: '早期アクセスとロードマップ投票',
    descriptionEn: 'TestFlight builds first, and a vote that counts.',
    descriptionJa: 'TestFlightを先行配信。ロードマップ投票に参加。',
  },
];

export type PlanId = 'none' | 'trial' | 'monthly' | 'annual' | 'founder';

export interface EntitlementState {
  plan: PlanId;
  /** Epoch ms, or null for lifetime. */
  expiresAt: number | null;
  source: 'app_store' | 'play_store' | 'promo' | 'none';
}

export const FREE_ENTITLEMENTS: EntitlementState = { plan: 'none', expiresAt: null, source: 'none' };

export function isPro(state: EntitlementState, now: number): boolean {
  if (state.plan === 'none') return false;
  if (state.expiresAt === null) return true;
  return state.expiresAt > now;
}

export function canUse(feature: ProFeature, state: EntitlementState, now: number): boolean {
  return isPro(state, now);
}

export function proFeature(id: string): ProFeatureInfo | undefined {
  return PRO_FEATURE_INFO.find((f) => f.id === id);
}

/** Product ids are the only place the store price is encoded; prices come from RevenueCat. */
export const PRODUCT_IDS = {
  monthly: 'com.trainercompanion.pro.monthly',
  annual: 'com.trainercompanion.pro.annual',
  founder: 'com.trainercompanion.pro.founder',
} as const;
