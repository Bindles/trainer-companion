/**
 * Accessibility gate for the production web build.
 *
 * The app is a React Native Web tree; a browser is the only place the real
 * accessibility tree, target sizes and tab semantics exist. This check serves
 * `apps/mobile/dist` like a static host, seeds a returning trainer, and audits
 * the six tab roots, the public blog, the Pro screen, the read-only party page,
 * the first-run dialog (three steps), Quick Find (initial and no results), the
 * Scan modal (auto, pick, confirm, saved), the party invite modal (valid and
 * invalid code), the Box rename form (all scope, selected scope, Apply),
 * Pro box history states (Box and Pokémon detail, expanded, undo, single,
 * hidden, empty), Today alert-rule states (list, picker, add, remove, empty),
 * boss lobby advanced states, raid top-counters states, Hunt Board row states,
 * event reminder,
 * catch-check weather and customize switches, party-share states, and the
 * v1.1 parity states (catch feed, DM room, raid group card/form, Box mark and
 * compare view, Pokémon catch panel, Dex evolution tree) at 320 and 420 px, in
 * English and Japanese.
 *
 * Hard failures (exit 1):
 *   - `<html lang>` matches the selected language;
 *   - every interactive control has a non-empty accessible name;
 *   - no control is named only by a symbol;
 *   - every tablist has exactly one tab with aria-selected="true";
 *   - every dialog has a name and aria-modal="true";
 *   - controls meet the WCAG 2.2 AA 24x24 target size;
 *   - disclosure toggles expose the matching aria-expanded state, and the undo
 *     notice is a polite live region with a named dismiss control;
 *   - key modals keep focus inside, wrap Tab in both directions, close on
 *     Escape or their close action, restore the URL, and import shared parties.
 *
 * The roadmap's 44 px target is reported as a warning, not a failure. AA is 24,
 * and several chips are deliberately smaller than 44.
 *
 * Run: `bun scripts/e2e-a11y.ts`. In CI: `npm run e2e:a11y`.
 */
import { createServer, type Server } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { extname, join, resolve, sep } from 'node:path';
import { gzipSync } from 'node:zlib';
import { chromium, type Browser, type Locator, type Page } from 'playwright';
import { APP_STATE_KEY } from './web-storage.js';

const DIST = resolve(process.env.E2E_DIST ?? 'apps/mobile/dist');

/** Use a real bundle event so a catalogue refresh does not leave a stale id. */
function firstBundleEventId(): string {
  const bundle = JSON.parse(readFileSync(resolve('apps/mobile/assets/bundle.v1.json'), 'utf8')) as {
    events?: Array<{ id?: unknown }>;
  };
  const id = bundle.events?.find((event) => typeof event.id === 'string' && event.id.length > 0)?.id;
  if (typeof id !== 'string') throw new Error('bundle has no event for the event reminder audit');
  return id;
}

const EVENT_ID = firstBundleEventId();
const VIEWPORTS = [
  { name: '320', width: 320, height: 720 },
  { name: '420', width: 420, height: 900 },
];
const LANGUAGES = ['en', 'ja'] as const;
type RouteCase = { path: string; label: string; ready?: string };
const ROUTES: RouteCase[] = [
  { path: '/today', label: 'Today' },
  { path: '/box', label: 'Box' },
  { path: '/raids', label: 'Raids' },
  { path: '/battle', label: 'Battle' },
  { path: '/chat', label: 'Chat' },
  { path: '/more', label: 'More' },
  { path: '/pro', label: 'Pro' },
  { path: '/blog', label: 'Blog', ready: 'article h1' },
];

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.wasm': 'application/wasm',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

type Violation = {
  kind: 'lang' | 'name' | 'symbol' | 'target' | 'tablist' | 'dialog' | 'page';
  element: string;
  detail: string;
  page: string;
};

type Warning = {
  element: string;
  detail: string;
  page: string;
};

const violations: Violation[] = [];
const warnings: Warning[] = [];

const COPY = {
  en: {
    showHistory: /^show history \(\d+\)$/i,
    hideHistory: /^hide history$/i,
    showPokemonHistory: /^show history \(2\)$/i,
    pokemonHistory: /^pokémon history$/i,
    garchompRow: /CP 1650$/,
    dragoniteRow: /CP 3200$/,
    undo: /^undo$/i,
    undoneNotice: /^last change undone\.$/i,
    dismissNotice: /^dismiss notice$/i,
    historyEmpty: /^no changes yet\./i,
    addRule: /^add rule$/i,
    hidePicker: /^hide rule picker$/i,
    watchWeather: /^watch a weather boost$/i,
    waterRule: /^weather boost: water$/i,
    fireRule: /^weather boost: fire$/i,
    bossRule: /^boss: /i,
    weatherMatch: /^manual weather: rainy boosts water$/i,
    weatherWaiting: /^waiting: manual weather does not boost fire$/i,
    normalType: 'normal',
    normalRule: /^weather boost: normal$/i,
    removeNormalRule: /^remove weather boost: normal$/i,
    removeRule: /^remove (?:boss|weather boost):/i,
    noRules: /^no rules yet\./i,
    shareParty: /^share$/i,
    sharePageLink: /^share page link$/i,
    partyPageLink: /^party page link$/i,
    partyCode: /^party code$/i,
    freeShareNote: /^static party page links are pro\./i,
    whatProAdds: /^what pro adds$/i,
    sharedParty: /^shared party$/i,
    advanced: /^advanced options$/i,
    hideAdvanced: /^hide advanced options$/i,
    advancedNote: /^advanced values are remembered per boss only when you save the party\.$/i,
    showAllCounters: /^show all \d+$/i,
    showTopCounters: /^show top 5$/i,
    huntRow: /, #\d{3}, /,
    huntExpandedNote: /^wanted and found are manual\. the box still tracks caught forms separately\.$/i,
    eventReminder: /^remind me 10 minutes before$/i,
    weatherBoosted: /^weather boosted encounter$/i,
    customizeTab: /^customize$/i,
    showAvatars: /^show avatars$/i,
    showPresence: /^show presence$/i,
    typingIndicators: /^typing indicators$/i,
    deliveryStatus: /^delivery status line$/i,
    enterSends: /^enter sends on web$/i,
    subtleHaptics: /^subtle haptics on send$/i,
    scanTitle: /^auto iv$/i,
    importScreenshots: /^import screenshots$/i,
    trySample: /^try a sample$/i,
    saveToBox: /^save to box$/i,
    autoIvAnother: /^auto iv another$/i,
    scanDone: /^done$/i,
    decode: /^decode$/i,
    importPreset: /^import as a preset$/i,
    batchRename: /^batch rename$/i,
    select: /^select$/i,
    selectedScope: /^selected 1$/i,
    applySelected: /^apply to 1$/i,
    autoNaming: /^auto naming$/i,
    autoNameNewCaptures: /^auto-name new captures$/i,
    closeNaming: /^close naming$/i,
    searchEverything: /^search everything$/i,
    searchDex: /^search the dex$/i,
    onboardingNext: /^next$/i,
    onboardingBack: /^back$/i,
    onboardingExplore: /^explore on my own$/i,
    catchFeedTitle: /^catch feed$/i,
    dmName: 'DM · Misty',
    marked: /^marked$/i,
    all: /^all$/i,
    compare2: /^compare 2$/i,
    closeCompare: /^close compare$/i,
    shareCatchTitle: /^share this catch$/i,
    addToFeed: /^add to feed$/i,
    updateInFeed: /^update in feed$/i,
    message: /^message$/i,
    newGroup: /^new group$/i,
    closeGroupForm: /^close group form$/i,
    groupName: 'Northside Raiders',
    evolutionFamily: /^EVOLUTION FAMILY$/,
  },
  ja: {
    showHistory: /^履歴を見る（\d+件）$/,
    hideHistory: /^履歴を閉じる$/,
    showPokemonHistory: /^履歴を見る（2件）$/,
    pokemonHistory: /^ポケモン履歴$/,
    garchompRow: /CP 1650$/,
    dragoniteRow: /CP 3200$/,
    undo: /^元に戻す$/,
    undoneNotice: /^直前の変更を元に戻しました。$/,
    dismissNotice: /^通知を閉じる$/,
    historyEmpty: /^変更はまだありません。/,
    addRule: /^ルールを追加$/,
    hidePicker: /^ルール選択を閉じる$/,
    watchWeather: /^天候ブーストを監視$/,
    waterRule: /^天候ブースト: みず$/,
    fireRule: /^天候ブースト: ほのお$/,
    bossRule: /^ボス: /,
    weatherMatch: /^手動の天候「雨」はみずをブーストします$/,
    weatherWaiting: /^待機中: 手動の天候はほのおをブーストしていません$/,
    normalType: 'ノーマル',
    normalRule: /^天候ブースト: ノーマル$/,
    removeNormalRule: /^天候ブースト: ノーマルを削除$/,
    removeRule: /^(?:ボス|天候ブースト):.*を削除$/,
    noRules: /^ルールはまだありません。/,
    shareParty: /^共有$/,
    sharePageLink: /^ページリンクを共有$/,
    partyPageLink: /^パーティページリンク$/,
    partyCode: /^パーティコード$/,
    freeShareNote: /^静的パーティページのリンクはPro機能です。/,
    whatProAdds: /^Proで追加されるもの$/,
    sharedParty: /^共有パーティ$/,
    advanced: /^詳細設定を開く$/,
    hideAdvanced: /^詳細設定を閉じる$/,
    advancedNote: /^詳細設定は保存したパーティにのみ記録されます。$/,
    showAllCounters: /^全\d+件$/,
    showTopCounters: /^上位5件$/,
    huntRow: /, #\d{3}, /,
    huntExpandedNote: /^「探索中」「発見済み」は手動記録です。ボックスの捕獲状況とは別に管理されます。$/,
    eventReminder: /^10分前に通知$/,
    weatherBoosted: /^天候ブースト遭遇$/,
    customizeTab: /^カスタマイズ$/,
    showAvatars: /^アバターを表示$/,
    showPresence: /^プレゼンスを表示$/,
    typingIndicators: /^入力中を表示$/,
    deliveryStatus: /^配信ステータス行$/,
    enterSends: /^WebでEnter送信$/,
    subtleHaptics: /^送信時に軽い振動$/,
    scanTitle: /^自動IV$/,
    importScreenshots: /^スクリーンショットを取り込む$/,
    trySample: /^サンプルを試す$/,
    saveToBox: /^ボックスに保存$/,
    autoIvAnother: /^もう一度自動IV$/,
    scanDone: /^完了$/,
    decode: /^読み取る$/,
    importPreset: /^プリセットとしてインポート$/,
    batchRename: /^一括名前変更$/,
    select: /^選択$/,
    selectedScope: /^選択1匹$/,
    applySelected: /^1匹に適用$/,
    autoNaming: /^自動名前変更$/,
    autoNameNewCaptures: /^新しい捕獲を自動で名前変更$/,
    closeNaming: /^名前変更を閉じる$/,
    searchEverything: /^すべて検索$/,
    searchDex: /^図鑑を検索$/,
    onboardingNext: /^次へ$/,
    onboardingBack: /^戻る$/,
    onboardingExplore: /^自分で見て回る$/,
    catchFeedTitle: /^捕獲フィード$/,
    dmName: 'DM・Misty',
    marked: /^マーク$/,
    all: /^すべて$/,
    compare2: /^2匹を比較$/,
    closeCompare: /^比較を閉じる$/,
    shareCatchTitle: /^この捕獲を共有$/,
    addToFeed: /^フィードに追加$/,
    updateInFeed: /^フィードを更新$/,
    message: /^メッセージ$/,
    newGroup: /^新しいグループ$/,
    closeGroupForm: /^グループ入力を閉じる$/,
    groupName: 'Northside Raiders',
    evolutionFamily: /^進化系統$/,
  },
} as const;

type Copy = (typeof COPY)['en'] | (typeof COPY)['ja'];

function ownedPokemon(overrides: Record<string, unknown> = {}) {
  const now = Date.now();
  return {
    id: 'g1',
    formId: 'garchomp',
    nickname: null,
    cp: 1500,
    levelX2: 80,
    ivAtk: 15,
    ivDef: 14,
    ivSta: 13,
    fastMove: 'DRAGON_TAIL',
    chargedMove: 'OUTRAGE',
    caughtAt: now - 40 * 86_400_000,
    flags: {
      lucky: false,
      shadow: false,
      purified: false,
      bestBuddy: false,
      favourite: false,
      shiny: false,
      legendary: false,
      mythical: false,
    },
    tags: [],
    notes: null,
    scanId: null,
    thumbnailUri: null,
    createdAt: now - 30 * 86_400_000,
    updatedAt: now - 600_000,
    deletedAt: null,
    ...overrides,
  };
}

/** A Pro trainer with a populated Box, history entries and weather alert rules. */
function proSeedState() {
  const now = Date.now();
  const garchompBefore = ownedPokemon();
  const garchompPowered = ownedPokemon({ cp: 1650, levelX2: 84, updatedAt: now - 720_000 });
  const garchompEditBefore = ownedPokemon({ cp: 1650, levelX2: 84, ivAtk: 14, updatedAt: now - 660_000 });
  const garchompEdited = ownedPokemon({ cp: 1650, levelX2: 84, ivAtk: 15, updatedAt: now - 600_000 });
  const dragoniteBefore = ownedPokemon({
    id: 'd1',
    formId: 'dragonite',
    cp: 3200,
    ivAtk: 15,
    ivDef: 15,
    ivSta: 15,
    fastMove: 'DRAGON_TAIL',
    chargedMove: 'OUTRAGE',
    createdAt: now - 25 * 86_400_000,
    updatedAt: now - 480_000,
  });
  const dragoniteAfter = { ...dragoniteBefore, nickname: 'Nite', updatedAt: now - 420_000 };
  const snorlax = ownedPokemon({
    id: 's1',
    formId: 'snorlax',
    cp: 2100,
    ivAtk: 12,
    ivDef: 15,
    ivSta: 14,
    fastMove: 'LICK',
    chargedMove: 'BODY_SLAM',
    createdAt: now - 20 * 86_400_000,
    updatedAt: now - 300_000,
  });
  return {
    box: [garchompEdited, dragoniteAfter],
    entitlement: { plan: 'founder', expiresAt: null, source: 'promo' },
    boxHistory: [
      { id: 'a11y-transfer', at: now - 300_000, kind: 'transfer', items: [{ pokemonId: 's1', before: snorlax, after: null }] },
      { id: 'a11y-rename', at: now - 420_000, kind: 'rename', items: [{ pokemonId: 'd1', before: dragoniteBefore, after: dragoniteAfter }] },
      { id: 'a11y-edit', at: now - 600_000, kind: 'edit', items: [{ pokemonId: 'g1', before: garchompEditBefore, after: garchompEdited }] },
      { id: 'a11y-power', at: now - 720_000, kind: 'power_up', items: [{ pokemonId: 'g1', before: garchompBefore, after: garchompPowered }] },
    ],
    alertRules: [
      { id: 'a11y-water', kind: 'weather', type: 'water', createdAt: now - 1_000 },
      { id: 'a11y-fire', kind: 'weather', type: 'fire', createdAt: now - 2_000 },
      { id: 'a11y-boss', kind: 'boss', formId: 'mewtwo', createdAt: now - 3_000 },
    ],
  };
}

function paritySeedState() {
  const now = Date.now();
  const garchomp = ownedPokemon({ cp: 1650, levelX2: 84 });
  const dragonite = ownedPokemon({
    id: 'd1',
    formId: 'dragonite',
    cp: 3200,
    ivAtk: 15,
    ivDef: 15,
    ivSta: 15,
    fastMove: 'DRAGON_TAIL',
    chargedMove: 'OUTRAGE',
    createdAt: now - 25 * 86_400_000,
    updatedAt: now - 480_000,
  });
  return {
    box: [garchomp, dragonite],
    favouriteMarks: { g1: 'red' },
    social: {
      friends: [
        {
          id: 'friend:111122223333',
          name: 'Misty',
          trainerCode: '111122223333',
          team: 'mystic',
          note: 'Raid hour regular',
          addedAt: now - 30_000,
          lastRoomId: null,
          favorite: false,
        },
      ],
    },
    groups: [
      {
        id: 'group:a11y',
        name: 'Northside Raiders',
        homeBase: 'City Park, north gate',
        note: 'Wednesdays',
        memberCodes: ['111122223333'],
        roomId: null,
        roomCode: null,
        createdAt: now - 30_000,
        updatedAt: now - 30_000,
      },
    ],
    catchPosts: [
      {
        id: 'catchpost:d1',
        pokemonId: 'd1',
        formId: 'dragonite',
        nickname: null,
        cp: 3200,
        levelX2: 80,
        ivAtk: 15,
        ivDef: 15,
        ivSta: 15,
        shiny: false,
        shadow: false,
        purified: false,
        lucky: false,
        fastMove: 'DRAGON_TAIL',
        chargedMove: 'OUTRAGE',
        trainerName: 'A11y Check',
        createdAt: now - 20_000,
      },
    ],
  };
}

function seed(language: 'en' | 'ja', onboardingDone: boolean, pro = false, parity = false) {
  const proState = pro ? proSeedState() : null;
  const parityState = parity ? paritySeedState() : null;
  return {
    box: proState?.box ?? parityState?.box ?? [],
    parties: [],
    scans: [],
    seeded: true,
    ...(proState ? { entitlement: proState.entitlement } : {}),
    settings: {
      language,
      onboardingDone,
      disclaimerAccepted: onboardingDone,
      profile: {
        localId: 'a11y-local',
        displayName: 'A11y Check',
        ...(parityState ? { trainerCode: '123456789012' } : {}),
      },
      ...(proState
        ? {
            weather: 'rainy',
            gettingStartedDismissed: true,
            boxHistory: proState.boxHistory,
            alertRules: proState.alertRules,
          }
        : {}),
      ...(parityState
        ? {
            gettingStartedDismissed: true,
            favouriteMarks: parityState.favouriteMarks,
            social: parityState.social,
            groups: parityState.groups,
            catchPosts: parityState.catchPosts,
          }
        : {}),
    },
    chat: { rooms: [], messages: [] },
  };
}

async function startStaticServer(): Promise<{ server: Server; origin: string }> {
  if (!existsSync(join(DIST, 'index.html'))) {
    throw new Error(`no production build at ${DIST}; run npm --workspace @pt/mobile run web:build`);
  }
  const server = createServer(async (request, response) => {
    const pathname = decodeURIComponent(new URL(request.url ?? '/', 'http://localhost').pathname);
    const candidate = resolve(join(DIST, pathname));
    const file =
      candidate.startsWith(DIST + sep) && existsSync(candidate) && statSync(candidate).isFile()
        ? candidate
        : join(DIST, 'index.html');
    const body = await readFile(file);
    response.setHeader('Content-Type', MIME[extname(file)] ?? 'application/octet-stream');
    response.setHeader('Cache-Control', 'no-store');
    const encoding = request.headers['accept-encoding'] ?? '';
    if (encoding.includes('gzip')) {
      response.setHeader('Content-Encoding', 'gzip');
      response.end(gzipSync(body, { level: 9 }));
    } else {
      response.end(body);
    }
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('could not bind the a11y server');
  return { server, origin: `http://127.0.0.1:${address.port}` };
}

/**
 * The post screenshots load from raw.githubusercontent.com. Serve them from
 * the repository copy so this gate stays offline and a GitHub outage cannot
 * fail an accessibility check. A wrong path still logs a console error.
 */
async function serveBlogImages(page: Page): Promise<void> {
  await page.route('https://raw.githubusercontent.com/**', async (route) => {
    const url = new URL(route.request().url());
    const relative = url.pathname.split('/main/')[1] ?? '';
    const root = resolve('.') + sep;
    const file = resolve(relative);
    if (relative && file.startsWith(root) && existsSync(file)) {
      await route.fulfill({ status: 200, contentType: 'image/png', body: await readFile(file) });
    } else {
      await route.fulfill({ status: 404, body: '' });
    }
  });
}

async function waitForShell(page: Page): Promise<void> {
  await page.waitForFunction(
    () => document.documentElement.dataset.appReady === '1',
    undefined,
    { timeout: 60_000 },
  );
  // A lazy tab chunk can commit after the shell marker; wait for a stable DOM.
  await page.waitForTimeout(250);
}

async function auditPage(page: Page, label: string): Promise<void> {
  const report = await page.evaluate(() => {
    type Hard = { kind: 'name' | 'symbol' | 'target' | 'tablist' | 'dialog'; element: string; detail: string };
    type Soft = { element: string; detail: string };
    const hard: Hard[] = [];
    const soft: Soft[] = [];

    const nameOf = (element: Element): string => {
      const aria = element.getAttribute('aria-label')?.trim();
      if (aria) return aria;
      const labelledBy = element.getAttribute('aria-labelledby');
      if (labelledBy) {
        const text = labelledBy
          .split(/\s+/)
          .map((id) => document.getElementById(id)?.textContent ?? '')
          .join(' ')
          .trim();
        if (text) return text;
      }
      const alt = element.getAttribute('alt')?.trim();
      if (alt) return alt;
      const title = element.getAttribute('title')?.trim();
      if (title) return title;
      const tag = element.tagName.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select') {
        const id = element.getAttribute('id');
        if (id) {
          const explicit = document.querySelector(`label[for="${CSS.escape(id)}"]`);
          if (explicit?.textContent?.trim()) return explicit.textContent.trim();
        }
        const wrapping = element.closest('label');
        if (wrapping?.textContent?.trim()) return wrapping.textContent.trim();
        const placeholder = element.getAttribute('placeholder')?.trim();
        if (placeholder) return placeholder;
      }
      return (element.textContent ?? '').replace(/\s+/g, ' ').trim();
    };

    const describe = (element: Element): string => {
      const tag = element.tagName.toLowerCase();
      const role = element.getAttribute('role');
      const label = element.getAttribute('aria-label');
      const text = (element.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 60);
      return `${tag}${role ? `[role=${role}]` : ''}${label ? `[aria-label="${label.slice(0, 40)}"]` : ''}${text ? ` "${text}"` : ''}`;
    };

    const seen = new Set<Element>();
    const controls = Array.from(
      document.querySelectorAll<HTMLElement>(
        'button, a[href], input:not([type="hidden"]), select, textarea, [role="button"], [role="tab"], [role="switch"], [role="checkbox"], [role="link"]',
      ),
    ).filter((element) => {
      if (seen.has(element)) return false;
      seen.add(element);
      if (element.closest('[aria-hidden="true"], [inert]')) return false;
      return element.getClientRects().length > 0;
    });

    for (const element of controls) {
      const name = nameOf(element);
      const described =
        element.getAttribute('aria-label')?.trim() ||
        element.getAttribute('aria-labelledby') ||
        element.getAttribute('title');
      if (!name) {
        hard.push({ kind: 'name', element: describe(element), detail: 'no accessible name' });
        continue;
      }
      // A control whose only name is a glyph needs an explicit label. Any
      // letter or number (Latin, kana, kanji) is a real name.
      if (!described && !/[\p{L}\p{N}]/u.test(name)) {
        hard.push({ kind: 'symbol', element: describe(element), detail: `symbol-only name "${name}"` });
      }
      const rect = element.getBoundingClientRect();
      const inlineLink =
        element.matches('a[href]') && getComputedStyle(element).display === 'inline';
      if (!inlineLink && (rect.width < 23.9 || rect.height < 23.9)) {
        hard.push({
          kind: 'target',
          element: describe(element),
          detail: `${Math.round(rect.width)}x${Math.round(rect.height)} px (WCAG 2.2 AA needs 24x24)`,
        });
      } else if (!inlineLink && (rect.width < 43.9 || rect.height < 43.9)) {
        soft.push({ element: describe(element), detail: `${Math.round(rect.width)}x${Math.round(rect.height)} px` });
      }
    }

    for (const dialog of Array.from(document.querySelectorAll('[role="dialog"]'))) {
      const name = nameOf(dialog);
      if (!name) hard.push({ kind: 'dialog', element: describe(dialog), detail: 'dialog has no accessible name' });
      if (dialog.getAttribute('aria-modal') !== 'true') {
        hard.push({ kind: 'dialog', element: describe(dialog), detail: 'missing aria-modal="true"' });
      }
    }

    for (const list of Array.from(document.querySelectorAll('[role="tablist"]'))) {
      const tabs = Array.from(list.querySelectorAll('[role="tab"]'));
      const selected = tabs.filter((tab) => tab.getAttribute('aria-selected') === 'true');
      if (tabs.length > 0 && selected.length !== 1) {
        hard.push({ kind: 'tablist', element: describe(list), detail: `${selected.length} selected of ${tabs.length}` });
      }
    }

    return { lang: document.documentElement.lang, hard, soft };
  });

  const expectedLang = label.startsWith('ja') ? 'ja' : 'en';
  if (report.lang !== expectedLang) {
    violations.push({
      kind: 'lang',
      element: 'html',
      detail: `lang="${report.lang}", expected "${expectedLang}"`,
      page: label,
    });
  }
  for (const entry of report.hard) violations.push({ ...entry, page: label });
  for (const entry of report.soft) warnings.push({ ...entry, page: label });
}

async function openAs(
  browser: Browser,
  viewport: { width: number; height: number },
  language: 'en' | 'ja',
  onboardingDone: boolean,
  pro = false,
  parity = false,
): Promise<{ page: Page; close: () => Promise<void> }> {
  const context = await browser.newContext({
    viewport,
    locale: language === 'ja' ? 'ja-JP' : 'en-US',
    permissions: ['clipboard-read', 'clipboard-write'],
  });
  // tsx adds this esbuild helper to serialized callbacks; the page needs it.
  await context.addInitScript('globalThis.__name = globalThis.__name || ((fn) => fn);');
  await context.addInitScript(
    ({ key, state }) => {
      try {
        localStorage.setItem(key, JSON.stringify(state));
      } catch {
        // A failed seed shows up as an onboarding dialog on a later page.
      }
    },
    { key: APP_STATE_KEY, state: seed(language, onboardingDone, pro, parity) },
  );
  const page = await context.newPage();
  await serveBlogImages(page);
  return { page, close: () => context.close() };
}

function collectConsoleProblems(page: Page): string[] {
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(`page error: ${error.message}`));
  page.on('console', (message) => {
    if (message.type() === 'error') problems.push(`console error: ${message.text()}`);
  });
  return problems;
}

/** Audit the free party-share card note on the built app. */
async function auditFreePartyShare(
  page: Page,
  origin: string,
  viewportName: string,
  language: 'en' | 'ja',
): Promise<void> {
  const copy = COPY[language];
  await page.goto(origin + '/boss/mewtwo__normal__t5', { waitUntil: 'domcontentloaded' });
  await waitForShell(page);
  const share = page.getByRole('button', { name: copy.shareParty });
  await share.waitFor({ timeout: 15_000 });
  await share.click();
  await page.getByText(copy.partyCode).waitFor({ timeout: 15_000 });
  await page.getByText(copy.freeShareNote).waitFor({ timeout: 10_000 });
  await auditPage(page, `${language} / ${viewportName} / Party share code`);
}

async function assertAria(
  locator: Locator,
  attribute: string,
  expected: string,
  label: string,
): Promise<void> {
  const actual = await locator.getAttribute(attribute);
  if (actual !== expected) {
    throw new Error(`${label}: expected ${attribute}="${expected}", got ${JSON.stringify(actual)}`);
  }
}

const FOCUSABLE_SELECTOR =
  'input:not([disabled]), button:not([disabled]), [href], [tabindex]:not([tabindex="-1"])';

/**
 * Check that focus starts inside a modal and that Tab / Shift+Tab wrap at both
 * ends instead of reaching the page behind it.
 */
async function auditDialogFocus(page: Page, dialog: Locator, label: string): Promise<void> {
  const hasFocus = await dialog.evaluate(
    (node) => node === document.activeElement || node.contains(document.activeElement),
  );
  if (!hasFocus) throw new Error(`${label}: focus is not inside the dialog`);
  const focusableCount = await dialog.evaluate((node, selector) => {
    const items = Array.from(node.querySelectorAll<HTMLElement>(selector)).filter(
      (element) => element.getAttribute('aria-hidden') !== 'true',
    );
    return items.length;
  }, FOCUSABLE_SELECTOR);
  if (focusableCount === 0) throw new Error(`${label}: dialog has no focusable controls`);

  await dialog.evaluate((node, selector) => {
    const items = Array.from(node.querySelectorAll<HTMLElement>(selector)).filter(
      (element) => element.getAttribute('aria-hidden') !== 'true',
    );
    items[items.length - 1]?.focus();
  }, FOCUSABLE_SELECTOR);
  await page.keyboard.press('Tab');
  const afterTab = await dialog.evaluate((node, selector) => {
    const items = Array.from(node.querySelectorAll<HTMLElement>(selector)).filter(
      (element) => element.getAttribute('aria-hidden') !== 'true',
    );
    return {
      inside: node === document.activeElement || node.contains(document.activeElement),
      wrapped: document.activeElement === items[0],
    };
  }, FOCUSABLE_SELECTOR);
  if (!afterTab.inside || !afterTab.wrapped) {
    throw new Error(`${label}: Tab from the last control did not wrap inside the dialog`);
  }

  await dialog.evaluate((node, selector) => {
    const items = Array.from(node.querySelectorAll<HTMLElement>(selector)).filter(
      (element) => element.getAttribute('aria-hidden') !== 'true',
    );
    items[0]?.focus();
  }, FOCUSABLE_SELECTOR);
  await page.keyboard.press('Shift+Tab');
  const afterShiftTab = await dialog.evaluate((node, selector) => {
    const items = Array.from(node.querySelectorAll<HTMLElement>(selector)).filter(
      (element) => element.getAttribute('aria-hidden') !== 'true',
    );
    return {
      inside: node === document.activeElement || node.contains(document.activeElement),
      wrapped: document.activeElement === items[items.length - 1],
    };
  }, FOCUSABLE_SELECTOR);
  if (!afterShiftTab.inside || !afterShiftTab.wrapped) {
    throw new Error(`${label}: Shift+Tab from the first control did not wrap inside the dialog`);
  }
}

/**
 * Check every switch on the current page: the count, each accessible name and
 * the 24 px web target. Then run the general page audit for the other controls.
 */
async function auditSwitches(page: Page, names: RegExp[], pageLabel: string): Promise<void> {
  const switches = page.getByRole('switch');
  await switches.first().waitFor({ timeout: 15_000 });
  const count = await switches.count();
  if (count !== names.length) {
    throw new Error(`${pageLabel}: expected ${names.length} switch(es), found ${count}`);
  }
  for (const name of names) {
    const control = page.getByRole('switch', { name });
    if ((await control.count()) !== 1) {
      throw new Error(`${pageLabel}: expected one switch named ${name}`);
    }
    const box = await control.boundingBox();
    if (!box || box.width < 23.9 || box.height < 23.9) {
      const size = box ? `${Math.round(box.width)}x${Math.round(box.height)} px` : 'no layout box';
      throw new Error(`${pageLabel}: switch ${name} is ${size}; WCAG 2.2 AA needs 24x24`);
    }
  }
  await auditPage(page, pageLabel);
}

async function auditSwitchSurfaces(
  page: Page,
  origin: string,
  viewportName: string,
  language: 'en' | 'ja',
): Promise<void> {
  const copy = COPY[language];
  const label = (state: string) => `${language} / ${viewportName} / ${state}`;

  await page.goto(origin + '/event/' + encodeURIComponent(EVENT_ID), { waitUntil: 'domcontentloaded' });
  await waitForShell(page);
  await auditSwitches(page, [copy.eventReminder], label('Event reminder switch'));

  await page.goto(origin + '/tools/catch', { waitUntil: 'domcontentloaded' });
  await waitForShell(page);
  await auditSwitches(page, [copy.weatherBoosted], label('Catch check switch'));

  await page.goto(origin + '/more', { waitUntil: 'domcontentloaded' });
  await waitForShell(page);
  const customizeTab = page.getByRole('button', { name: copy.customizeTab });
  await customizeTab.waitFor({ timeout: 15_000 });
  await customizeTab.click();
  await auditSwitches(
    page,
    [
      copy.showAvatars,
      copy.showPresence,
      copy.typingIndicators,
      copy.deliveryStatus,
      copy.enterSends,
      copy.subtleHaptics,
    ],
    label('Customize switches'),
  );
}

async function auditScanModal(
  page: Page,
  origin: string,
  viewportName: string,
  language: 'en' | 'ja',
): Promise<void> {
  const copy = COPY[language];
  const label = (state: string) => `${language} / ${viewportName} / ${state}`;
  await page.goto(origin + '/scan', { waitUntil: 'domcontentloaded' });
  await waitForShell(page);
  const dialog = page.getByRole('dialog', { name: copy.scanTitle });
  await dialog.waitFor({ timeout: 15_000 });
  await assertAria(dialog, 'aria-modal', 'true', label('Scan modal'));
  await auditDialogFocus(page, dialog, label('Scan modal'));
  await auditPage(page, label('Scan modal auto'));

  const importScreenshots = page.getByRole('button', { name: copy.importScreenshots });
  await importScreenshots.waitFor({ timeout: 10_000 });
  await importScreenshots.click();
  const trySample = page.getByRole('button', { name: copy.trySample });
  await trySample.waitFor({ timeout: 10_000 });
  await auditPage(page, label('Scan modal pick'));

  await trySample.click();
  const saveToBox = page.getByRole('button', { name: copy.saveToBox });
  await saveToBox.waitFor({ timeout: 15_000 });
  await auditPage(page, label('Scan modal confirm'));
  await saveToBox.click();
  const another = page.getByRole('button', { name: copy.autoIvAnother });
  await another.waitFor({ timeout: 15_000 });
  await auditPage(page, label('Scan modal saved'));

  await page.getByRole('button', { name: copy.scanDone }).click();
  await dialog.waitFor({ state: 'detached', timeout: 10_000 });
  await page.waitForURL((url) => url.pathname === '/today', { timeout: 10_000 });

  await page.goto(origin + '/scan', { waitUntil: 'domcontentloaded' });
  await waitForShell(page);
  await dialog.waitFor({ timeout: 15_000 });
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'detached', timeout: 10_000 });
  await page.waitForURL((url) => url.pathname === '/today', { timeout: 10_000 });
}

async function auditBoxRenameForm(
  page: Page,
  origin: string,
  viewportName: string,
  language: 'en' | 'ja',
): Promise<void> {
  const copy = COPY[language];
  const label = (state: string) => `${language} / ${viewportName} / ${state}`;
  await page.goto(origin + '/box', { waitUntil: 'domcontentloaded' });
  await waitForShell(page);
  const batchRename = page.getByRole('button', { name: copy.batchRename });
  await batchRename.waitFor({ timeout: 15_000 });
  await batchRename.click();
  const heading = page.getByText(copy.autoNaming, { exact: true });
  await heading.waitFor({ timeout: 10_000 });
  await auditSwitches(page, [copy.autoNameNewCaptures], label('Box rename form'));

  await page.getByRole('button', { name: copy.closeNaming }).click();
  await heading.waitFor({ state: 'detached', timeout: 10_000 });

  await page.getByRole('button', { name: copy.select }).click();
  await page.getByRole('button', { name: copy.dragoniteRow }).click();
  await batchRename.click();
  await heading.waitFor({ timeout: 10_000 });
  await page.getByRole('button', { name: copy.selectedScope }).waitFor({ timeout: 10_000 });
  const applySelected = page.getByRole('button', { name: copy.applySelected });
  await applySelected.waitFor({ timeout: 10_000 });
  await auditSwitches(page, [copy.autoNameNewCaptures], label('Box rename form selected scope'));
  await applySelected.click();
  await heading.waitFor({ state: 'detached', timeout: 10_000 });
}

async function auditBoxHistoryStates(
  page: Page,
  origin: string,
  label: (state: string) => string,
  copy: Copy,
): Promise<void> {
  const openBox = async () => {
    await page.goto(origin + '/box', { waitUntil: 'domcontentloaded' });
    await waitForShell(page);
  };
  const showHistory = page.getByRole('button', { name: copy.showHistory });
  const hideHistory = page.getByRole('button', { name: copy.hideHistory });
  const showPokemonHistory = page.getByRole('button', { name: copy.showPokemonHistory });
  const undo = page.getByRole('button', { name: copy.undo, exact: true });
  const notice = page.getByRole('status').filter({ hasText: copy.undoneNotice });
  const dismissNotice = page.getByRole('button', { name: copy.dismissNotice });

  await openBox();
  await page.getByText('4/100', { exact: true }).waitFor({ timeout: 15_000 });
  await showHistory.waitFor({ timeout: 15_000 });
  await assertAria(showHistory, 'aria-expanded', 'false', label('Box history'));
  await auditPage(page, label('Box history'));
  await showHistory.click();
  await hideHistory.waitFor({ timeout: 10_000 });
  await assertAria(hideHistory, 'aria-expanded', 'true', label('Box history expanded'));
  await page.getByText('IV 14/14/13 → 15/14/13', { exact: true }).waitFor({ timeout: 10_000 });
  await auditPage(page, label('Box history expanded'));
  await hideHistory.click();
  await showHistory.waitFor({ timeout: 10_000 });
  await assertAria(showHistory, 'aria-expanded', 'false', label('Box history collapsed'));

  // A Pokémon screen shows only that Pokémon's history. Garchomp has two
  // changes, but Undo stays hidden because the newest change is a transfer.
  await page.getByRole('button', { name: copy.garchompRow }).click();
  await page.getByText(copy.pokemonHistory).waitFor({ timeout: 15_000 });
  await showPokemonHistory.waitFor({ timeout: 15_000 });
  await undo.waitFor({ state: 'detached', timeout: 10_000 });
  await assertAria(showPokemonHistory, 'aria-expanded', 'false', label('Pokémon box history'));
  await auditPage(page, label('Pokémon box history'));
  await showPokemonHistory.click();
  await hideHistory.waitFor({ timeout: 10_000 });
  await assertAria(hideHistory, 'aria-expanded', 'true', label('Pokémon box history expanded'));
  await page.getByText('L40 → L42 · CP 1500 → 1650', { exact: true }).waitFor({ timeout: 10_000 });
  await auditPage(page, label('Pokémon box history expanded'));

  // Dragonite has one change, so its screen has no disclosure toggle and no
  // Undo while another change is newer.
  await openBox();
  await page.getByText('4/100', { exact: true }).waitFor({ timeout: 15_000 });
  await page.getByRole('button', { name: copy.dragoniteRow }).click();
  await page.getByText(copy.pokemonHistory).waitFor({ timeout: 15_000 });
  await showHistory.waitFor({ state: 'detached', timeout: 10_000 });
  await showPokemonHistory.waitFor({ state: 'detached', timeout: 10_000 });
  await undo.waitFor({ state: 'detached', timeout: 10_000 });
  await auditPage(page, label('Pokémon box history single entry'));

  // Undo the transfer on Box. Dragonite's rename becomes the newest change,
  // so its screen now offers Undo, then hides history once undone.
  await openBox();
  await page.getByText('4/100', { exact: true }).waitFor({ timeout: 15_000 });
  await showHistory.click();
  await hideHistory.waitFor({ timeout: 10_000 });
  await undo.click();
  await page.getByText('3/100', { exact: true }).waitFor({ timeout: 10_000 });
  await notice.waitFor({ timeout: 10_000 });
  await assertAria(notice, 'aria-live', 'polite', label('Box history after undo'));
  await auditPage(page, label('Box history after undo'));
  await dismissNotice.click();
  await notice.waitFor({ state: 'detached', timeout: 10_000 });

  await page.getByRole('button', { name: copy.dragoniteRow }).click();
  await page.getByText(copy.pokemonHistory).waitFor({ timeout: 15_000 });
  await undo.waitFor({ timeout: 10_000 });
  await showHistory.waitFor({ state: 'detached', timeout: 10_000 });
  await showPokemonHistory.waitFor({ state: 'detached', timeout: 10_000 });
  await auditPage(page, label('Pokémon box history newest undo'));
  await undo.click();
  await notice.waitFor({ timeout: 10_000 });
  await page.getByText(copy.pokemonHistory).waitFor({ state: 'detached', timeout: 10_000 });
  await auditPage(page, label('Pokémon box history hidden after undo'));
  await dismissNotice.click();
  await notice.waitFor({ state: 'detached', timeout: 10_000 });

  // Undo the edit and power-up on Box to cover the single-entry and empty card.
  await openBox();
  await page.getByText('2/100', { exact: true }).waitFor({ timeout: 15_000 });
  await showHistory.waitFor({ timeout: 15_000 });
  await assertAria(showHistory, 'aria-expanded', 'false', label('Box history two entries'));
  await showHistory.click();
  await hideHistory.waitFor({ timeout: 10_000 });
  await undo.click();
  await page.getByText('1/100', { exact: true }).waitFor({ timeout: 10_000 });
  await showHistory.waitFor({ state: 'detached', timeout: 10_000 });
  await hideHistory.waitFor({ state: 'detached', timeout: 10_000 });
  await auditPage(page, label('Box history single entry'));
  await undo.click();
  await page.getByText('0/100', { exact: true }).waitFor({ timeout: 10_000 });
  await page.getByText(copy.historyEmpty).waitFor({ timeout: 10_000 });
  await undo.waitFor({ state: 'detached', timeout: 10_000 });
  await auditPage(page, label('Box history empty'));
}

async function auditAlertRuleStates(
  page: Page,
  origin: string,
  label: (state: string) => string,
  copy: Copy,
): Promise<void> {
  const addRule = page.getByRole('button', { name: copy.addRule });
  const hidePicker = page.getByRole('button', { name: copy.hidePicker });
  const removeNormal = page.getByRole('button', { name: copy.removeNormalRule });
  const removeRule = page.getByRole('button', { name: copy.removeRule });

  await page.goto(origin + '/today', { waitUntil: 'domcontentloaded' });
  await waitForShell(page);
  await addRule.waitFor({ timeout: 15_000 });
  await page.getByText(copy.waterRule).waitFor({ timeout: 10_000 });
  await page.getByText(copy.fireRule).waitFor({ timeout: 10_000 });
  await page.getByText(copy.bossRule).waitFor({ timeout: 10_000 });
  await page.getByText(copy.weatherMatch).waitFor({ timeout: 10_000 });
  await page.getByText(copy.weatherWaiting).waitFor({ timeout: 10_000 });
  await assertAria(addRule, 'aria-expanded', 'false', label('Alert rules'));
  await auditPage(page, label('Alert rules'));
  await addRule.click();
  await hidePicker.waitFor({ timeout: 10_000 });
  await assertAria(hidePicker, 'aria-expanded', 'true', label('Alert rules picker'));
  await page.getByText(copy.watchWeather).waitFor({ timeout: 10_000 });
  await auditPage(page, label('Alert rules picker'));
  await page.getByRole('button', { name: copy.normalType, exact: true }).click();
  await page.getByText(copy.normalRule).waitFor({ timeout: 10_000 });
  await auditPage(page, label('Alert rules picker after add'));
  await hidePicker.click();
  await addRule.waitFor({ timeout: 10_000 });
  await assertAria(addRule, 'aria-expanded', 'false', label('Alert rules after add'));
  await auditPage(page, label('Alert rules after add'));

  await removeNormal.click();
  await page.getByText(copy.normalRule).waitFor({ state: 'detached', timeout: 10_000 });
  await removeNormal.waitFor({ state: 'detached', timeout: 10_000 });
  await auditPage(page, label('Alert rules after remove'));

  // Remove the three seeded rules to reach the empty state and its picker.
  await removeRule.first().click();
  await removeRule.nth(2).waitFor({ state: 'detached', timeout: 10_000 });
  await removeRule.first().click();
  await removeRule.nth(1).waitFor({ state: 'detached', timeout: 10_000 });
  await removeRule.first().click();
  await page.getByText(copy.noRules).waitFor({ timeout: 10_000 });
  await removeRule.waitFor({ state: 'detached', timeout: 10_000 });
  await addRule.waitFor({ timeout: 10_000 });
  await assertAria(addRule, 'aria-expanded', 'false', label('Alert rules empty'));
  await auditPage(page, label('Alert rules empty'));
  await addRule.click();
  await hidePicker.waitFor({ timeout: 10_000 });
  await assertAria(hidePicker, 'aria-expanded', 'true', label('Alert rules picker empty'));
  await page.getByText(copy.watchWeather).waitFor({ timeout: 10_000 });
  await auditPage(page, label('Alert rules picker empty'));
  await hidePicker.click();
  await addRule.waitFor({ timeout: 10_000 });
  await assertAria(addRule, 'aria-expanded', 'false', label('Alert rules picker closed'));
}

/** Audit the new Pro cards and their interactive states on the built app. */
async function auditHuntBoardStates(
  page: Page,
  origin: string,
  viewportName: string,
  language: 'en' | 'ja',
): Promise<void> {
  const copy = COPY[language];
  const label = (state: string) => `${language} / ${viewportName} / ${state}`;
  await page.goto(origin + '/tools/hunts', { waitUntil: 'domcontentloaded' });
  await waitForShell(page);
  const row = page.getByRole('button', { name: copy.huntRow }).first();
  await row.waitFor({ timeout: 15_000 });
  await assertAria(row, 'aria-expanded', 'false', label('Hunt board row'));
  await auditPage(page, label('Hunt board'));
  await row.click();
  await page.getByText(copy.huntExpandedNote).waitFor({ timeout: 10_000 });
  await assertAria(row, 'aria-expanded', 'true', label('Hunt board row expanded'));
  await auditPage(page, label('Hunt board row expanded'));
  await row.click();
  await page.getByText(copy.huntExpandedNote).waitFor({ state: 'detached', timeout: 10_000 });
  await assertAria(row, 'aria-expanded', 'false', label('Hunt board row collapsed'));
}

async function auditProStates(
  page: Page,
  origin: string,
  viewportName: string,
  language: 'en' | 'ja',
): Promise<void> {
  const copy = COPY[language];
  const label = (state: string) => `${language} / ${viewportName} / ${state}`;

  await auditBoxHistoryStates(page, origin, label, copy);
  await auditBoxRenameForm(page, origin, viewportName, language);
  await auditAlertRuleStates(page, origin, label, copy);

  await page.goto(origin + '/boss/mewtwo__normal__t5', { waitUntil: 'domcontentloaded' });
  await waitForShell(page);
  const advanced = page.getByRole('button', { name: copy.advanced });
  await advanced.waitFor({ timeout: 15_000 });
  await assertAria(advanced, 'aria-expanded', 'false', label('Boss lobby'));
  await auditPage(page, label('Boss lobby'));
  await advanced.click();
  const hideAdvanced = page.getByRole('button', { name: copy.hideAdvanced });
  await hideAdvanced.waitFor({ timeout: 10_000 });
  await page.getByText(copy.advancedNote).waitFor({ timeout: 10_000 });
  await assertAria(hideAdvanced, 'aria-expanded', 'true', label('Boss lobby advanced'));
  await auditPage(page, label('Boss lobby advanced'));
  await hideAdvanced.click();
  await advanced.waitFor({ timeout: 10_000 });
  await page.getByText(copy.advancedNote).waitFor({ state: 'detached', timeout: 10_000 });
  await assertAria(advanced, 'aria-expanded', 'false', label('Boss lobby collapsed'));

  const showAllCounters = page.getByRole('button', { name: copy.showAllCounters });
  await showAllCounters.waitFor({ timeout: 10_000 });
  await assertAria(showAllCounters, 'aria-expanded', 'false', label('Raid top counters'));
  const countersCard = await showAllCounters.evaluateHandle((node) => node.parentElement);
  const countersText = () =>
    countersCard.evaluate((node) => (node as HTMLElement | null)?.innerText ?? '');
  const hasRankSix = () =>
    countersCard.evaluate((node) =>
      node
        ? Array.from(node.querySelectorAll('*')).some(
            (element) => element.children.length === 0 && element.textContent === '6',
          )
        : false,
    );
  if (await hasRankSix()) {
    throw new Error(`${label('Raid top counters')}: rank 6 is visible before expanding`);
  }
  const collapsedCounters = await countersText();
  await showAllCounters.click();
  const showTopCounters = page.getByRole('button', { name: copy.showTopCounters });
  await showTopCounters.waitFor({ timeout: 10_000 });
  await assertAria(showTopCounters, 'aria-expanded', 'true', label('Raid top counters expanded'));
  const expandedCounters = await countersText();
  if (expandedCounters.length <= collapsedCounters.length || !(await hasRankSix())) {
    throw new Error(`${label('Raid top counters')}: expanding did not add counter rows`);
  }
  await auditPage(page, label('Raid top counters expanded'));
  await showTopCounters.click();
  await showAllCounters.waitFor({ timeout: 10_000 });
  await assertAria(showAllCounters, 'aria-expanded', 'false', label('Raid top counters collapsed'));
  if ((await countersText()) !== collapsedCounters || (await hasRankSix())) {
    throw new Error(`${label('Raid top counters')}: collapsing did not hide the extra rows`);
  }

  const sharePageLink = page.getByRole('button', { name: copy.sharePageLink });
  await sharePageLink.waitFor({ timeout: 15_000 });
  const shareExpanded = await sharePageLink.getAttribute('aria-expanded');
  if (shareExpanded !== null) {
    throw new Error(`${label('Raid party actions')}: non-disclosure button has aria-expanded=${JSON.stringify(shareExpanded)}`);
  }
  await sharePageLink.click();
  await page.getByText(copy.partyPageLink).waitFor({ timeout: 15_000 });
  await auditPage(page, label('Party share page link'));

  const partyPageUrl = (await page.getByText(/\/party\/PT1\./).first().textContent())?.trim();
  if (!partyPageUrl) throw new Error('party page link text is missing');
  await page.goto(partyPageUrl, { waitUntil: 'domcontentloaded' });
  await waitForShell(page);
  const partyDialog = page.getByRole('dialog', { name: copy.sharedParty });
  await partyDialog.waitFor({ timeout: 15_000 });
  await assertAria(partyDialog, 'aria-modal', 'true', label('Shared party modal'));
  await auditDialogFocus(page, partyDialog, label('Shared party modal'));
  await auditPage(page, label('Shared party modal'));

  const partyCode = page.getByRole('textbox', { name: copy.partyCode });
  const validPartyCode = await partyCode.inputValue();
  if (!validPartyCode) throw new Error('shared party code input is empty');
  await partyCode.fill('not-a-party-code');
  await page.getByRole('button', { name: copy.decode }).click();
  await page.getByRole('button', { name: copy.importPreset }).waitFor({ state: 'detached', timeout: 10_000 });
  await auditPage(page, label('Shared party modal error'));

  await page.keyboard.press('Escape');
  await partyDialog.waitFor({ state: 'detached', timeout: 10_000 });
  await page.waitForURL((url) => url.pathname === '/today', { timeout: 10_000 });

  await page.goto(partyPageUrl, { waitUntil: 'domcontentloaded' });
  await waitForShell(page);
  await partyDialog.waitFor({ timeout: 15_000 });
  await page.getByRole('button', { name: copy.importPreset }).click();
  await partyDialog.waitFor({ state: 'detached', timeout: 10_000 });
  await page.waitForURL((url) => url.pathname.startsWith('/boss/'), { timeout: 10_000 });

  await page.goto(origin + '/pro', { waitUntil: 'domcontentloaded' });
  await waitForShell(page);
  await page.getByText(copy.whatProAdds).waitFor({ timeout: 15_000 });
  await auditPage(page, label('Pro screen'));
}

async function auditParityStates(
  page: Page,
  origin: string,
  viewportName: string,
  language: 'en' | 'ja',
): Promise<void> {
  const copy = COPY[language];
  const label = (state: string) => `${language} / ${viewportName} / ${state}`;

  // Dex entry: evolution tree, CP preview and species traits.
  await page.goto(origin + '/dex/1', { waitUntil: 'domcontentloaded' });
  await waitForShell(page);
  await page.getByText(copy.evolutionFamily).first().waitFor({ timeout: 15_000 });
  await auditPage(page, label('Dex evolution tree'));

  // Trainer Network: catch feed card and Message -> DM room.
  await page.goto(origin + '/friends', { waitUntil: 'domcontentloaded' });
  await waitForShell(page);
  await page.getByText(copy.catchFeedTitle).waitFor({ timeout: 15_000 });
  await auditPage(page, label('Trainer Network catch feed'));
  await page.getByRole('button', { name: copy.message }).click();
  await page.waitForURL((url) => url.pathname.startsWith('/chat'), { timeout: 15_000 });
  await page.getByText(copy.dmName).first().waitFor({ timeout: 15_000 });
  await auditPage(page, label('DM room'));

  // Meetups: local group card and group form.
  await page.goto(origin + '/meetups', { waitUntil: 'domcontentloaded' });
  await waitForShell(page);
  await page.getByText(copy.groupName).first().waitFor({ timeout: 15_000 });
  await auditPage(page, label('Meetups raid group'));
  await page.getByRole('button', { name: copy.newGroup }).click();
  await page.getByRole('button', { name: copy.closeGroupForm }).waitFor({ timeout: 10_000 });
  await auditPage(page, label('Meetups group form'));

  // Box: favourite mark, Marked facet, Compare 2 and Pokémon catch panel.
  await page.goto(origin + '/box', { waitUntil: 'domcontentloaded' });
  await waitForShell(page);
  const markedRow = page.getByRole('button', { name: /CP 1650/ });
  await markedRow.waitFor({ timeout: 15_000 });
  await auditPage(page, label('Box with favourite mark'));
  await page.getByRole('button', { name: copy.marked }).click();
  await markedRow.waitFor({ timeout: 10_000 });
  await auditPage(page, label('Box marked facet'));
  await page.getByRole('button', { name: copy.all }).click();
  await page.getByRole('button', { name: copy.select }).click();
  await page.getByRole('button', { name: /CP 1650/ }).click();
  await page.getByRole('button', { name: /CP 3200/ }).click();
  await page.getByRole('button', { name: copy.compare2 }).click();
  await page.getByRole('button', { name: copy.closeCompare }).waitFor({ timeout: 10_000 });
  await auditPage(page, label('Box compare view'));
  await page.getByRole('button', { name: copy.closeCompare }).click();
  await page.getByRole('button', { name: copy.closeCompare }).waitFor({ state: 'detached', timeout: 10_000 });
  await page.getByRole('button', { name: /CP 1650/ }).click();
  await page.getByText(copy.shareCatchTitle).waitFor({ timeout: 15_000 });
  await auditPage(page, label('Pokémon catch panel'));
  await page.getByRole('button', { name: copy.addToFeed }).click();
  await page.getByRole('button', { name: copy.updateInFeed }).waitFor({ timeout: 10_000 });
  await auditPage(page, label('Pokémon catch panel after add'));
}

async function main(): Promise<void> {
  const { server, origin } = await startStaticServer();
  let browser: Browser | null = null;
  try {
    browser = await chromium.launch();

    for (const viewport of VIEWPORTS) {
      for (const language of LANGUAGES) {
        const { page, close } = await openAs(browser, viewport, language, true);
        const consoleProblems = collectConsoleProblems(page);

        for (const route of ROUTES) {
          await page.goto(origin + route.path, { waitUntil: 'domcontentloaded' });
          await waitForShell(page);
          if (route.ready) {
            await page.locator(route.ready).first().waitFor({ timeout: 30_000 });
          }
          if (route.path === '/pro') {
            await page.getByText(COPY[language].whatProAdds).waitFor({ timeout: 15_000 });
          }
          const stray = await page.locator('[role="dialog"]').count();
          if (stray > 0) {
            consoleProblems.push(`dialog stayed open on ${route.path} with onboardingDone`);
          }
          await auditPage(page, `${language} / ${viewport.name} / ${route.label}`);
        }

        await auditFreePartyShare(page, origin, viewport.name, language);
        await auditHuntBoardStates(page, origin, viewport.name, language);
        await auditSwitchSurfaces(page, origin, viewport.name, language);
        await auditScanModal(page, origin, viewport.name, language);

        // Quick Find, opened by the real shortcut, then its no-results state.
        await page.goto(origin + '/today', { waitUntil: 'domcontentloaded' });
        await waitForShell(page);
        await page.keyboard.press(process.platform === 'darwin' ? 'Meta+K' : 'Control+K');
        const quickFindDialog = page.locator('[role="dialog"]').first();
        await quickFindDialog.waitFor({ timeout: 10_000 });
        await auditDialogFocus(page, quickFindDialog, `${language} / ${viewport.name} / Quick Find`);
        await auditPage(page, `${language} / ${viewport.name} / Quick Find`);
        await page
          .getByRole('textbox', { name: COPY[language].searchEverything })
          .fill('zzzzzzzz');
        await page.getByRole('button', { name: COPY[language].searchDex }).waitFor({ timeout: 10_000 });
        await auditPage(page, `${language} / ${viewport.name} / Quick Find no results`);
        await page.keyboard.press('Escape');
        await quickFindDialog.waitFor({ state: 'detached', timeout: 10_000 });
        await page.waitForURL((url) => url.pathname === '/today', { timeout: 10_000 });
        await close();

        if (consoleProblems.length) {
          violations.push({
            kind: 'page',
            element: 'console',
            detail: consoleProblems.join('; ').slice(0, 600),
            page: `${language} / ${viewport.name}`,
          });
        }
      }
    }

    // Pro states are a separate seeded install per viewport and language.
    for (const viewport of VIEWPORTS) {
      for (const language of LANGUAGES) {
        const { page, close } = await openAs(browser, viewport, language, true, true);
        const consoleProblems = collectConsoleProblems(page);
        try {
          await auditProStates(page, origin, viewport.name, language);
        } finally {
          await close();
        }
        if (consoleProblems.length) {
          violations.push({
            kind: 'page',
            element: 'console',
            detail: consoleProblems.join('; ').slice(0, 600),
            page: `${language} / ${viewport.name} / Pro features`,
          });
        }
      }
    }

    // v1.1 parity states are a separate seeded install per viewport and language.
    for (const viewport of VIEWPORTS) {
      for (const language of LANGUAGES) {
        const { page, close } = await openAs(browser, viewport, language, true, false, true);
        const consoleProblems = collectConsoleProblems(page);
        try {
          await auditParityStates(page, origin, viewport.name, language);
        } finally {
          await close();
        }
        if (consoleProblems.length) {
          violations.push({
            kind: 'page',
            element: 'console',
            detail: consoleProblems.join('; ').slice(0, 600),
            page: `${language} / ${viewport.name} / v1.1 parity states`,
          });
        }
      }
    }

    // First-run is a separate fresh install per viewport and language.
    for (const viewport of VIEWPORTS) {
      for (const language of LANGUAGES) {
        const { page, close } = await openAs(browser, viewport, language, false);
        const copy = COPY[language];
        const label = (state: string) => `${language} / ${viewport.name} / ${state}`;
        await page.goto(origin + '/today', { waitUntil: 'domcontentloaded' });
        await page.locator('[role="dialog"]').first().waitFor({ timeout: 60_000 });
        await auditPage(page, label('First run step 1'));
        const next = page.getByRole('button', { name: copy.onboardingNext });
        await next.waitFor({ timeout: 15_000 });
        await next.click();
        await page.getByRole('button', { name: copy.onboardingBack }).waitFor({ timeout: 10_000 });
        await auditPage(page, label('First run step 2'));
        await next.click();
        await page.getByRole('button', { name: copy.onboardingExplore }).waitFor({ timeout: 10_000 });
        await auditPage(page, label('First run step 3'));
        await close();
      }
    }
  } finally {
    await browser?.close();
    await new Promise<void>((done) => server.close(() => done()));
  }

  if (warnings.length) {
    const bySize = new Map<string, number>();
    for (const warning of warnings) bySize.set(warning.detail, (bySize.get(warning.detail) ?? 0) + 1);
    const top = [...bySize.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8);
    console.log(`\nWARN ${warnings.length} controls are below the roadmap's 44x44 target (not a WCAG AA failure).`);
    for (const [detail, count] of top) console.log(`  ${count} controls ${detail}`);
  }

  if (violations.length) {
    console.error(`\n${violations.length} accessibility failure(s):`);
    for (const violation of violations) {
      console.error(`- ${violation.page}: ${violation.kind} ${violation.element} — ${violation.detail}`);
    }
    process.exitCode = 1;
    return;
  }
  console.log(
    `\nPASS accessibility gate: 6 tab roots + Blog + Pro + free/Pro party share + Quick Find (initial/no results) + First run (steps 1-3) + Scan modal (auto/pick/confirm/saved) + party invite modal (valid/invalid code, import) + Box rename form (all/selected scope, apply) + Pro box history (Box/Pokémon, expanded, undo, single, hidden, empty) + Today alert rules (list, picker, add, remove, empty) + boss lobby advanced + raid top counters + Hunt Board row + event/catch-check/customize switches + v1.1 parity states (catch feed, DM room, raid group/form, Box mark/compare, Pokémon catch panel, Dex evolution tree), EN/JA, 320/420 px.`,
  );
  if (warnings.length) console.log(`     ${warnings.length} 44 px warning(s); no WCAG AA failure.`);
}

void main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
