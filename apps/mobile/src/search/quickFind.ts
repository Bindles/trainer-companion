import type { Form, GameEvent, RaidBoss, TypeName } from '@pt/engine';

/**
 * Quick Find is the app-wide "type once, go anywhere" surface.
 *
 * The index is deliberately plain data: pages and actions are declared here,
 * while species, raid bosses and events come from the bundled catalogue. The
 * ranking is a pure function so it can be tested without React, a device or a
 * network, and so the same query gives the same order on web and native.
 */

export type QuickFindKind = 'action' | 'page' | 'pokemon' | 'boss' | 'event';

export interface QuickFindItem {
  /** Stable id. Pages/actions use `page:*` / `action:*`; data rows use `form:*`, `boss:*`, `event:*`. */
  id: string;
  kind: QuickFindKind;
  label: string;
  detail: string;
  /** Extra words that should match without being drawn: aliases, dex number, types. */
  keywords: string;
  /** Tie-breaker inside one kind; lower first. */
  order: number;
  /** Pokédex number for a species result. */
  dex?: number;
  /** Precomputed lowercase label, so typing does not re-normalize the index. */
  labelKey?: string;
  /** Precomputed searchable text (label + detail + keywords). */
  haystack?: string;
}

type Language = 'en' | 'ja';

interface PageDefinition {
  id: string;
  kind: 'page' | 'action';
  en: string;
  ja: string;
  detailEn: string;
  detailJa: string;
  keywords: string;
  order: number;
}

/**
 * The fixed half of the index. Keep this list short enough to scan: it is the
 * empty-query state, not a second settings screen.
 */
const PAGES: readonly PageDefinition[] = [
  {
    id: 'action:scan',
    kind: 'action',
    en: 'Scan with Auto IV',
    ja: '自動IVでスキャン',
    detailEn: 'Read the appraisal on this device',
    detailJa: 'アセスメントを端末内で読み取る',
    keywords: 'scan scanner auto iv appraisal camera screenshot スキャン 自動 個体値',
    order: 0,
  },
  {
    id: 'page:today',
    kind: 'page',
    en: 'Today',
    ja: '今日',
    detailEn: 'Raids and events in the next three hours',
    detailJa: '今後3時間のレイドとイベント',
    keywords: 'home raids events 今日 ホーム',
    order: 1,
  },
  {
    id: 'page:box',
    kind: 'page',
    en: 'Box',
    ja: 'ボックス',
    detailEn: 'Your collection',
    detailJa: 'コレクション',
    keywords: 'collection pokemon box ボックス 所持',
    order: 2,
  },
  {
    id: 'page:dex',
    kind: 'page',
    en: 'Dex',
    ja: '図鑑',
    detailEn: 'Every species and what you have caught',
    detailJa: '全種と捕獲状況',
    keywords: 'pokedex species catalogue 図鑑 ポケモン図鑑',
    order: 3,
  },
  {
    id: 'page:raids',
    kind: 'page',
    en: 'Raids',
    ja: 'レイド',
    detailEn: 'Boss list and party builder',
    detailJa: 'ボス一覧とパーティ作成',
    keywords: 'raid boss counter party レイド ボス 対策',
    order: 4,
  },
  {
    id: 'page:raid-hub',
    kind: 'page',
    en: 'Raid Hub',
    ja: 'レイドハブ',
    detailEn: 'Host or join a lobby',
    detailJa: 'ロビーを主催・参加',
    keywords: 'host join lobby code invite レイド 参加 招待',
    order: 5,
  },
  {
    id: 'page:battle',
    kind: 'page',
    en: 'Battle',
    ja: 'バトル',
    detailEn: 'PvP planner, IV Lab and power-up plan',
    detailJa: 'PvPプランナー・IVラボ・強化計画',
    keywords: 'pvp cup iv rank league optimiser バトル 対戦 個体値',
    order: 6,
  },
  {
    id: 'page:chat',
    kind: 'page',
    en: 'Chat',
    ja: 'チャット',
    detailEn: 'Local-first raid rooms and trades',
    detailJa: 'ローカル優先のレイドルームと交換',
    keywords: 'chat room message trade チャット ルーム 交換',
    order: 7,
  },
  {
    id: 'page:more',
    kind: 'page',
    en: 'More',
    ja: 'その他',
    detailEn: 'Profile, customize and settings',
    detailJa: 'プロフィール・カスタマイズ・設定',
    keywords: 'settings profile trainer card dashboard customize preferences 設定 プロフィール トレーナーカード',
    order: 8,
  },
  {
    id: 'page:scans',
    kind: 'page',
    en: 'Scan history',
    ja: 'スキャン履歴',
    detailEn: 'Every read kept on this device',
    detailJa: '端末内に残った読み取り履歴',
    keywords: 'scans history ocr スキャン 履歴',
    order: 9,
  },
  {
    id: 'page:types',
    kind: 'page',
    en: 'Type Lab',
    ja: 'タイプラボ',
    detailEn: 'Effectiveness for all 18 types',
    detailJa: '18タイプの相性',
    keywords: 'type chart effectiveness weakness タイプ 相性 弱点',
    order: 10,
  },
  {
    id: 'page:data',
    kind: 'page',
    en: 'Data and storage',
    ja: 'データとストレージ',
    detailEn: 'Catalogue freshness, export and import',
    detailJa: 'カタログ鮮度・書き出し・読み込み',
    keywords: 'export import backup storage catalogue データ 書き出し バックアップ',
    order: 11,
  },
  {
    id: 'page:account',
    kind: 'page',
    en: 'Account and sync',
    ja: 'アカウントと同期',
    detailEn: 'Optional sign-in, dashboard and manual backup',
    detailJa: '任意のサインイン・ダッシュボード・手動バックアップ',
    keywords: 'account sign in sync cloud backup trainer card dashboard アカウント サインイン 同期 トレーナーカード',
    order: 12,
  },
  {
    id: 'page:pro',
    kind: 'page',
    en: 'Pro',
    ja: 'Pro',
    detailEn: 'What Pro adds, and what stays free',
    detailJa: 'Proで追加されるもの、無料のままのもの',
    keywords: 'pro plan subscription pricing 有料 サブスク',
    order: 13,
  },
  {
    id: 'page:tools',
    kind: 'page',
    en: 'Field Kit',
    ja: 'フィールドキット',
    detailEn: 'Catch check, hunt board, event checklists, trade shelf and search builder',
    detailJa: '捕獲チェック・ハントボード・イベントチェックリスト・交換シェルフ・検索ビルダー',
    keywords: 'tools field kit catch check hunt wishlist event checklist trade search strings ツール 捕獲 ハント イベント 交換 検索',
    order: 14,
  },
  {
    id: 'page:catch-check',
    kind: 'page',
    en: 'Catch Check',
    ja: '捕獲チェック',
    detailEn: 'CP to possible IVs before you throw',
    detailJa: '投げる前にCPから個体値の候補を確認',
    keywords: 'catch cp iv hundo pre catch 捕獲 CP 個体値 100%',
    order: 15,
  },
  {
    id: 'page:hunt-board',
    kind: 'page',
    en: 'Hunt Board',
    ja: 'ハントボード',
    detailEn: 'Shiny, hundo, lucky, XXL and XXS wishlist',
    detailJa: '色違い・100%・キラ・XXL・XXSのウィッシュリスト',
    keywords: 'shiny hunt wishlist collector lucky xxl xxs 色違い ハント 収集',
    order: 16,
  },
  {
    id: 'page:trade-shelf',
    kind: 'page',
    en: 'Trade Shelf',
    ja: '交換シェルフ',
    detailEn: 'Plan a local offer from spare copies',
    detailJa: '余剰から端末内の交換メモを作成',
    keywords: 'trade spare offer lf ft 交換 余剰 トレード',
    order: 17,
  },
  {
    id: 'page:search-builder',
    kind: 'page',
    en: 'Search Builder',
    ja: '検索ビルダー',
    detailEn: 'Copy a filter for the game search box',
    detailJa: 'ゲーム本体の検索欄に貼る文字列を作成',
    keywords: 'search string filter cp age shiny 4* 検索 文字列 フィルター',
    order: 18,
  },
  {
    id: 'page:event-checklists',
    kind: 'page',
    en: 'Event Checklists',
    ja: 'イベントチェックリスト',
    detailEn: 'Local per-event tasks from Today and your hunts',
    detailJa: '今日とハントから作るイベント別の端末内タスク',
    keywords: 'event checklist tasks progress today イベント チェックリスト タスク 進捗',
    order: 19,
  },
  {
    id: 'page:friends',
    kind: 'page',
    en: 'Trainer Network',
    ja: 'トレーナーネットワーク',
    detailEn: 'Trainer card, raid circle and saved codes',
    detailJa: 'トレーナーカード・レイド仲間・保存コード',
    keywords: 'friends trainer code raid circle card 仲間 トレーナーコード フレンド',
    order: 20,
  },
  {
    id: 'page:meetups',
    kind: 'page',
    en: 'Meetups',
    ja: 'ミートアップ',
    detailEn: 'Plan local play, RSVP and invite the circle',
    detailJa: '地域の集まりを計画・参加表明・招待',
    keywords: 'meetup community event rsvp plan invite ミートアップ コミュニティ 参加',
    order: 21,
  },
];

const TYPE_LABELS: Record<Language, Record<TypeName, string>> = {
  en: {
    normal: 'Normal', fire: 'Fire', water: 'Water', electric: 'Electric',
    grass: 'Grass', ice: 'Ice', fighting: 'Fighting', poison: 'Poison',
    ground: 'Ground', flying: 'Flying', psychic: 'Psychic', bug: 'Bug',
    rock: 'Rock', ghost: 'Ghost', dragon: 'Dragon', dark: 'Dark',
    steel: 'Steel', fairy: 'Fairy',
  },
  ja: {
    normal: 'ノーマル', fire: 'ほのお', water: 'みず', electric: 'でんき',
    grass: 'くさ', ice: 'こおり', fighting: 'かくとう', poison: 'どく',
    ground: 'じめん', flying: 'ひこう', psychic: 'エスパー', bug: 'むし',
    rock: 'いわ', ghost: 'ゴースト', dragon: 'ドラゴン', dark: 'あく',
    steel: 'はがね', fairy: 'フェアリー',
  },
};

const EVENT_KINDS: Record<Language, Record<GameEvent['kind'], string>> = {
  en: {
    event: 'Event', season: 'Season', community_day: 'Community Day',
    raid_hour: 'Raid Hour', spotlight_hour: 'Spotlight Hour',
  },
  ja: {
    event: 'イベント', season: 'シーズン', community_day: 'コミュニティ・デイ',
    raid_hour: 'レイドアワー', spotlight_hour: 'スポットライトアワー',
  },
};

const KIND_WEIGHT: Record<QuickFindKind, number> = {
  action: 60,
  page: 40,
  pokemon: 20,
  boss: 10,
  event: 10,
};

const KIND_RANK: Record<QuickFindKind, number> = {
  action: 0,
  page: 1,
  pokemon: 2,
  boss: 3,
  event: 4,
};

function typeText(form: Form, language: Language): string {
  const labels = TYPE_LABELS[language];
  return form.type2 ? `${labels[form.type1]} / ${labels[form.type2]}` : labels[form.type1];
}

/** Lowercase, strip Latin diacritics and a leading `#`; leave kana intact. */
export function normalizeQuickFindQuery(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/^#+\s*/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export interface QuickFindInput {
  forms: readonly Form[];
  bosses: readonly RaidBoss[];
  events: readonly GameEvent[];
  language: Language;
}

/**
 * The normalized index is pure for one catalogue and language. Keep the last
 * one so closing and reopening Quick Find does not rebuild 1,600 rows.
 */
let indexCache: {
  forms: QuickFindInput['forms'];
  bosses: QuickFindInput['bosses'];
  events: QuickFindInput['events'];
  language: Language;
  items: QuickFindItem[];
} | null = null;

/**
 * Build the searchable rows. One row per released form (so "alolan raichu"
 * works), but results are de-duplicated by dex before they are drawn, so
 * "raichu" does not fill the list with costumes.
 */
export function buildQuickFindIndex(input: QuickFindInput): QuickFindItem[] {
  if (
    indexCache &&
    indexCache.forms === input.forms &&
    indexCache.bosses === input.bosses &&
    indexCache.events === input.events &&
    indexCache.language === input.language
  ) {
    return indexCache.items;
  }
  const language = input.language;
  const items: QuickFindItem[] = PAGES.map((page) => ({
    id: page.id,
    kind: page.kind,
    label: language === 'ja' ? page.ja : page.en,
    detail: language === 'ja' ? page.detailJa : page.detailEn,
    keywords: `${page.en} ${page.ja} ${page.keywords}`,
    order: page.order,
  }));

  for (const form of input.forms) {
    if (!form.released) continue;
    const dex = String(form.dex).padStart(3, '0');
    items.push({
      id: `form:${form.id}`,
      kind: 'pokemon',
      label: language === 'ja' ? form.nameJa : form.nameEn,
      detail: `#${dex} · ${typeText(form, language)}`,
      keywords: `#${dex} ${form.dex} ${form.nameEn} ${form.nameJa} ${form.type1} ${form.type2 ?? ''} ${form.id}`,
      order: form.dex,
      dex: form.dex,
    });
  }

  const formById = new Map(input.forms.map((form) => [form.id, form]));
  for (const boss of input.bosses) {
    const form = formById.get(boss.formId);
    if (!form) continue;
    const name = language === 'ja' ? form.nameJa : form.nameEn;
    items.push({
      id: `boss:${boss.id}`,
      kind: 'boss',
      label: language === 'ja' ? `${name} レイド` : `${name} raid`,
      detail:
        language === 'ja'
          ? `ティア${boss.tier} · CP ${boss.bossCp.toLocaleString('en-US')}`
          : `Tier ${boss.tier} · CP ${boss.bossCp.toLocaleString('en-US')}`,
      keywords: `raid boss ${form.nameEn} ${form.nameJa} tier ${boss.tier} レイド ボス`,
      order: boss.tier * 1_000 + form.dex,
      dex: form.dex,
    });
  }

  for (const event of input.events) {
    items.push({
      id: `event:${event.id}`,
      kind: 'event',
      label: language === 'ja' ? event.nameJa : event.nameEn,
      detail: EVENT_KINDS[language][event.kind],
      keywords: `event ${event.kind} ${event.nameEn} ${event.nameJa} イベント`,
      order: event.startsAt,
    });
  }

  const normalized = items.map((item) => ({
    ...item,
    labelKey: normalizeQuickFindQuery(item.label),
    haystack: normalizeQuickFindQuery(`${item.label} ${item.detail} ${item.keywords}`),
  }));
  indexCache = {
    forms: input.forms,
    bosses: input.bosses,
    events: input.events,
    language,
    items: normalized,
  };
  return normalized;
}

function scoreItem(item: QuickFindItem, query: string, tokens: string[]): number | null {
  const label = item.labelKey ?? normalizeQuickFindQuery(item.label);
  const haystack = item.haystack ?? normalizeQuickFindQuery(`${item.label} ${item.detail} ${item.keywords}`);

  // Every token must appear somewhere, or the row is noise.
  for (const token of tokens) {
    if (!haystack.includes(token)) return null;
  }

  let score = 0;
  const dexText = item.dex === undefined ? '' : String(item.dex);
  if (dexText && (query === dexText || query === dexText.padStart(3, '0'))) {
    score += 900;
  }

  if (label === query) score += 1_000;
  else if (label.startsWith(query)) score += 800 - Math.min(120, label.length);
  else if (label.split(/[\s·:()]+/).some((word) => word.startsWith(query))) score += 700;
  else if (label.includes(query)) score += 480 - Math.min(120, label.indexOf(query));
  else score += 220;

  // A full-token match on the visible label beats a match hidden in keywords.
  const labelTokens = label.split(' ');
  if (tokens.length > 1 && tokens.every((token) => labelTokens.some((word) => word.startsWith(token)))) {
    score += 120;
  }

  score += KIND_WEIGHT[item.kind];
  score += Math.max(0, 40 - label.length);
  return score;
}

/**
 * Rank rows for a query. An empty query returns only the fixed pages/actions:
 * the modal opens as a jump list, not as a wall of 1,600 species.
 */
export function searchQuickFind(
  items: readonly QuickFindItem[],
  rawQuery: string,
  limit = 30,
): QuickFindItem[] {
  const query = normalizeQuickFindQuery(rawQuery);
  if (!query) {
    return items
      .filter((item) => item.kind === 'page' || item.kind === 'action')
      .sort((a, b) => a.order - b.order)
      .slice(0, limit);
  }

  const tokens = query.split(' ').filter(Boolean);
  const scored: Array<{ item: QuickFindItem; score: number }> = [];
  for (const item of items) {
    const score = scoreItem(item, query, tokens);
    if (score !== null) scored.push({ item, score });
  }

  scored.sort(
    (a, b) =>
      b.score - a.score ||
      KIND_RANK[a.item.kind] - KIND_RANK[b.item.kind] ||
      a.item.order - b.item.order ||
      a.item.label.localeCompare(b.item.label),
  );

  const results: QuickFindItem[] = [];
  // Species collapse to one row per dex; raids collapse separately, so a boss
  // and the species it belongs to can both be offered.
  const seenPokemonDex = new Set<number>();
  const seenBossDex = new Set<number>();
  for (const { item } of scored) {
    if (item.dex !== undefined && (item.kind === 'pokemon' || item.kind === 'boss')) {
      const seen = item.kind === 'pokemon' ? seenPokemonDex : seenBossDex;
      if (seen.has(item.dex)) continue;
      seen.add(item.dex);
    }
    results.push(item);
    if (results.length >= limit) break;
  }
  return results;
}
