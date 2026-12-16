/**
 * Accessibility gate for the production web build.
 *
 * The app is a React Native Web tree; a browser is the only place the real
 * accessibility tree, target sizes and tab semantics exist. This check serves
 * `apps/mobile/dist` like a static host, seeds a returning trainer, and audits
 * the six tab roots, the public blog, the Pro screen, the read-only party page,
 * the first-run and Quick Find dialogs, and the Pro box history, alert-rule and
 * party-share states at 320 and 420 px, in English and Japanese.
 *
 * Hard failures (exit 1):
 *   - `<html lang>` matches the selected language;
 *   - every interactive control has a non-empty accessible name;
 *   - no control is named only by a symbol;
 *   - every tablist has exactly one tab with aria-selected="true";
 *   - every dialog has a name and aria-modal="true";
 *   - controls meet the WCAG 2.2 AA 24x24 target size.
 *
 * The roadmap's 44 px target is reported as a warning, not a failure. AA is 24,
 * and several chips are deliberately smaller than 44.
 *
 * Run: `bun scripts/e2e-a11y.ts`. In CI: `npm run e2e:a11y`.
 */
import { createServer, type Server } from 'node:http';
import { existsSync, statSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { extname, join, resolve, sep } from 'node:path';
import { gzipSync } from 'node:zlib';
import { chromium, type Browser, type Page } from 'playwright';
import { APP_STATE_KEY } from './web-storage.js';

const DIST = resolve(process.env.E2E_DIST ?? 'apps/mobile/dist');
const VIEWPORTS = [
  { name: '320', width: 320, height: 720 },
  { name: '420', width: 420, height: 900 },
];
const LANGUAGES = ['en', 'ja'] as const;
type RouteCase = { path: string; label: string; ready?: string };
const ROUTES: RouteCase[] = [
  { path: '/', label: 'Today' },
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
    showHistory: /^show history \(4\)$/i,
    hideHistory: /^hide history$/i,
    addRule: /^add rule$/i,
    hidePicker: /^hide rule picker$/i,
    watchWeather: /^watch a weather boost$/i,
    shareParty: /^share$/i,
    sharePageLink: /^share page link$/i,
    partyPageLink: /^party page link$/i,
    partyCode: /^party code$/i,
    freeShareNote: /^static party page links are pro\./i,
    whatProAdds: /^what pro adds$/i,
    sharedParty: /^shared party$/i,
  },
  ja: {
    showHistory: /^履歴を見る（4件）$/,
    hideHistory: /^履歴を閉じる$/,
    addRule: /^ルールを追加$/,
    hidePicker: /^ルール選択を閉じる$/,
    watchWeather: /^天候ブーストを監視$/,
    shareParty: /^共有$/,
    sharePageLink: /^ページリンクを共有$/,
    partyPageLink: /^パーティページリンク$/,
    partyCode: /^パーティコード$/,
    freeShareNote: /^静的パーティページのリンクはPro機能です。/,
    whatProAdds: /^Proで追加されるもの$/,
    sharedParty: /^共有パーティ$/,
  },
} as const;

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

function seed(language: 'en' | 'ja', onboardingDone: boolean, pro = false) {
  const proState = pro ? proSeedState() : null;
  return {
    box: proState?.box ?? [],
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
      },
      ...(proState
        ? {
            weather: 'rainy',
            gettingStartedDismissed: true,
            boxHistory: proState.boxHistory,
            alertRules: proState.alertRules,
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
    { key: APP_STATE_KEY, state: seed(language, onboardingDone, pro) },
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

/** Audit the new Pro cards on the built app. */
async function auditPartyStates(
  page: Page,
  origin: string,
  viewportName: string,
  language: 'en' | 'ja',
): Promise<void> {
  const copy = COPY[language];
  const label = (state: string) => `${language} / ${viewportName} / ${state}`;

  await page.goto(origin + '/box', { waitUntil: 'domcontentloaded' });
  await waitForShell(page);
  const showHistory = page.getByRole('button', { name: copy.showHistory });
  await showHistory.waitFor({ timeout: 15_000 });
  await auditPage(page, label('Box history'));
  await showHistory.click();
  const hideHistory = page.getByRole('button', { name: copy.hideHistory });
  await hideHistory.waitFor({ timeout: 10_000 });
  await page.getByText('IV 14/14/13 → 15/14/13', { exact: true }).waitFor({ timeout: 10_000 });
  await auditPage(page, label('Box history expanded'));
  await hideHistory.click();
  await showHistory.waitFor({ timeout: 10_000 });

  await page.goto(origin + '/', { waitUntil: 'domcontentloaded' });
  await waitForShell(page);
  const addRule = page.getByRole('button', { name: copy.addRule });
  await addRule.waitFor({ timeout: 15_000 });
  await auditPage(page, label('Alert rules'));
  await addRule.click();
  await page.getByText(copy.watchWeather).waitFor({ timeout: 10_000 });
  await auditPage(page, label('Alert rules picker'));
  await page.getByRole('button', { name: copy.hidePicker }).click();
  await addRule.waitFor({ timeout: 10_000 });

  await page.goto(origin + '/boss/mewtwo__normal__t5', { waitUntil: 'domcontentloaded' });
  await waitForShell(page);
  const sharePageLink = page.getByRole('button', { name: copy.sharePageLink });
  await sharePageLink.waitFor({ timeout: 15_000 });
  await sharePageLink.click();
  await page.getByText(copy.partyPageLink).waitFor({ timeout: 15_000 });
  await auditPage(page, label('Party share page link'));

  const partyPageUrl = (await page.getByText(/\/party\/PT1\./).first().textContent())?.trim();
  if (!partyPageUrl) throw new Error('party page link text is missing');
  await page.goto(partyPageUrl, { waitUntil: 'domcontentloaded' });
  await waitForShell(page);
  await page.getByText(copy.sharedParty).waitFor({ timeout: 15_000 });
  await auditPage(page, label('Party page'));

  await page.goto(origin + '/pro', { waitUntil: 'domcontentloaded' });
  await waitForShell(page);
  await page.getByText(copy.whatProAdds).waitFor({ timeout: 15_000 });
  await auditPage(page, label('Pro screen'));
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

        // Quick Find, opened by the real shortcut.
        await page.goto(origin, { waitUntil: 'domcontentloaded' });
        await waitForShell(page);
        await page.keyboard.press(process.platform === 'darwin' ? 'Meta+K' : 'Control+K');
        await page.locator('[role="dialog"]').first().waitFor({ timeout: 10_000 });
        await auditPage(page, `${language} / ${viewport.name} / Quick Find`);
        await page.keyboard.press('Escape');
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
          await auditPartyStates(page, origin, viewport.name, language);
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

    // First-run is a separate fresh install per viewport and language.
    for (const viewport of VIEWPORTS) {
      for (const language of LANGUAGES) {
        const { page, close } = await openAs(browser, viewport, language, false);
        await page.goto(origin, { waitUntil: 'domcontentloaded' });
        await page.locator('[role="dialog"]').first().waitFor({ timeout: 60_000 });
        await auditPage(page, `${language} / ${viewport.name} / First run`);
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
    `\nPASS accessibility gate: 6 tab roots + Blog + Pro + party page + Quick Find + First run + free/Pro party share + Pro box history (collapsed/expanded) + Pro alert rules (list/picker), EN/JA, 320/420 px.`,
  );
  if (warnings.length) console.log(`     ${warnings.length} 44 px warning(s); no WCAG AA failure.`);
}

void main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
