/**
 * Exactly five Pro rows. Everything else in the app is free, including the
 * party builder. Every row works in this build; there are no phase-2 promises.
 * This list is the contract the entitlement test enforces.
 */
export const PRO_FEATURES = [
  'box_history',
  'powerup_optimiser',
  'hosted_party_pages',
  'custom_alert_rules',
  'cup_team_builder',
] as const;

export type ProFeature = (typeof PRO_FEATURES)[number];

export interface ProFeatureInfo {
  id: ProFeature;
  labelEn: string;
  labelJa: string;
  descriptionEn: string;
  descriptionJa: string;
}

export const PRO_FEATURE_INFO: readonly ProFeatureInfo[] = [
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
