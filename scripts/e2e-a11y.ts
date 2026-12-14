/**
 * Accessibility gate for the production web build.
 *
 * The app is a React Native Web tree; a browser is the only place the real
 * accessibility tree, target sizes and tab semantics exist. This check serves
 * `apps/mobile/dist` like a static host, seeds a returning trainer, and audits
 * the six tab roots, the public blog, and the first-run and Quick Find dialogs
 * at 320 and 420 px, in English and Japanese.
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

function seed(language: 'en' | 'ja', onboardingDone: boolean) {
  return {
    box: [],
    parties: [],
    scans: [],
    seeded: true,
    settings: {
      language,
      onboardingDone,
      disclaimerAccepted: onboardingDone,
      profile: {
        localId: 'a11y-local',
        displayName: 'A11y Check',
      },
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
): Promise<{ page: Page; close: () => Promise<void> }> {
  const context = await browser.newContext({
    viewport,
    locale: language === 'ja' ? 'ja-JP' : 'en-US',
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
    { key: APP_STATE_KEY, state: seed(language, onboardingDone) },
  );
  const page = await context.newPage();
  await serveBlogImages(page);
  return { page, close: () => context.close() };
}

async function main(): Promise<void> {
  const { server, origin } = await startStaticServer();
  let browser: Browser | null = null;
  try {
    browser = await chromium.launch();

    for (const viewport of VIEWPORTS) {
      for (const language of LANGUAGES) {
        const { page, close } = await openAs(browser, viewport, language, true);
        const consoleProblems: string[] = [];
        page.on('pageerror', (error) => consoleProblems.push(`page error: ${error.message}`));
        page.on('console', (message) => {
          if (message.type() === 'error') consoleProblems.push(`console error: ${message.text()}`);
        });

        for (const route of ROUTES) {
          await page.goto(origin + route.path, { waitUntil: 'domcontentloaded' });
          await waitForShell(page);
          if (route.ready) {
            await page.locator(route.ready).first().waitFor({ timeout: 30_000 });
          }
          const stray = await page.locator('[role="dialog"]').count();
          if (stray > 0) {
            consoleProblems.push(`dialog stayed open on ${route.path} with onboardingDone`);
          }
          await auditPage(page, `${language} / ${viewport.name} / ${route.label}`);
        }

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
  console.log(`\nPASS accessibility gate: 6 tab roots + Blog + Quick Find + First run, EN/JA, 320/420 px.`);
  if (warnings.length) console.log(`     ${warnings.length} 44 px warning(s); no WCAG AA failure.`);
}

void main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
