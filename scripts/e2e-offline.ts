/**
 * Offline and error-state gate for the production web build.
 *
 * The app promises that the core loop works offline. This check serves
 * `apps/mobile/dist` like a static host, loads the app once so the service
 * worker precaches the shell, the screen chunks and the catalogue, then takes
 * the browser offline and reloads six core destinations. Each one must open the
 * real screen, not the loading fallback, a blank page or the error boundary.
 *
 * A second, fresh context aborts the catalogue download. The app must show a
 * visible failure message instead of staying blank. If it hangs without a
 * message this gate fails; it never hides that gap.
 *
 * Run from the repository root:
 *   bun scripts/e2e-offline.ts
 *   tsx scripts/e2e-offline.ts          (CI)
 */
import { createServer, type Server } from 'node:http';
import { existsSync, statSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { extname, join, resolve, sep } from 'node:path';
import { chromium, type Browser, type Page } from 'playwright';
import { APP_STATE_KEY } from './web-storage';

const DIST = resolve(process.env.E2E_DIST ?? 'apps/mobile/dist');
const ORIGIN_TIMEOUT = 60_000;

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

const SEED = {
  box: [],
  parties: [],
  scans: [],
  seeded: true,
  entitlement: { plan: 'none', expiresAt: null, source: 'none' },
  settings: {
    language: 'en',
    onboardingDone: true,
    disclaimerAccepted: true,
    metricsOptIn: false,
    profile: { localId: 'offline-local', displayName: 'Offline Check' },
  },
  chat: { rooms: [], messages: [] },
};

interface RouteCase {
  path: string;
  /** The tab that must stay selected after an offline reload. */
  tab: string;
  /** Text that proves the real screen rendered, not only the tab bar. */
  marker: string;
}

const ROUTES: RouteCase[] = [
  { path: '/today', tab: 'Today', marker: 'NEXT 3 HOURS' },
  { path: '/box', tab: 'Box', marker: 'Your box is empty' },
  { path: '/dex', tab: 'Box', marker: 'Dex' },
  { path: '/scans', tab: 'Box', marker: 'Scan history' },
  { path: '/raid-hub', tab: 'Raids', marker: 'Raid Hub' },
  { path: '/chat', tab: 'Chat', marker: 'Raid teams, trades and live rooms' },
];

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
    try {
      const body = await readFile(file);
      response.setHeader('Content-Type', MIME[extname(file)] ?? 'application/octet-stream');
      // The service worker installs with cache:'reload', so a short cache
      // lifetime is enough for this local server and keeps reloads honest.
      response.setHeader('Cache-Control', 'no-cache');
      response.end(body);
    } catch (error) {
      response.statusCode = 500;
      response.end(error instanceof Error ? error.message : 'read failed');
    }
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('could not bind the offline server');
  return { server, origin: `http://127.0.0.1:${address.port}` };
}

async function waitForShell(page: Page, label: string, timeout = ORIGIN_TIMEOUT): Promise<void> {
  try {
    await page.waitForFunction(
      () => document.documentElement.dataset.appReady === '1',
      undefined,
      { timeout },
    );
  } catch {
    const text = await page.locator('body').innerText().catch(() => '');
    throw new Error(`${label}: the app did not become ready; body: ${text.slice(0, 200) || '(blank)'}`);
  }
  try {
    await page.waitForFunction(
      () => {
        const text = document.body.innerText;
        return !text.includes('Loading…') && !text.includes('読み込み中…');
      },
      undefined,
      { timeout: 15_000 },
    );
  } catch {
    throw new Error(`${label}: the screen stayed on the loading fallback`);
  }
  await page.waitForTimeout(100);
}

async function selectedTab(page: Page): Promise<string> {
  const tabs = page.locator('[role="tab"][aria-selected="true"]');
  const count = await tabs.count();
  if (count !== 1) throw new Error(`expected one selected tab, found ${count}`);
  return (await tabs.first().getAttribute('aria-label')) ?? '';
}

function normalise(pathname: string): string {
  return pathname.replace(/\/+$/, '') || '/';
}

async function waitForServiceWorker(page: Page): Promise<void> {
  if (!(await page.evaluate(() => 'serviceWorker' in navigator))) {
    throw new Error('this browser has no service worker support');
  }
  await page.waitForFunction(
    async () => {
      await navigator.serviceWorker.ready;
      return true;
    },
    undefined,
    { timeout: 45_000 },
  );
  if (!(await page.evaluate(() => Boolean(navigator.serviceWorker.controller)))) {
    // A page loaded before the worker activated is not controlled yet. One
    // online reload puts it under the worker; the offline check comes after.
    await page.reload({ waitUntil: 'domcontentloaded' });
    await waitForShell(page, 'service worker reload');
  }
  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller), undefined, {
    timeout: 30_000,
  });
}

async function seedContext(page: Page): Promise<void> {
  await page.addInitScript(
    ({ key, state }) => {
      try {
        localStorage.setItem(key, JSON.stringify(state));
      } catch {
        // The assertions below report a shell that never starts.
      }
    },
    { key: APP_STATE_KEY, state: SEED },
  );
}

/** Network noise that is expected once the browser is offline. */
function isOfflineConsole(message: string): boolean {
  return (
    /net::ERR_/.test(message) ||
    /Failed to load resource/.test(message) ||
    /WebSocket connection to .* failed/.test(message) ||
    /ResizeObserver loop/.test(message)
  );
}

async function checkOfflineRoute(page: Page, origin: string, route: RouteCase): Promise<void> {
  await page.goto(origin + route.path, { waitUntil: 'domcontentloaded', timeout: 30_000 });
  await waitForShell(page, route.path, 30_000);

  const current = normalise(new URL(page.url()).pathname);
  if (current !== normalise(route.path)) {
    throw new Error(`${route.path}: offline reload landed on ${current}`);
  }
  const tab = await selectedTab(page);
  if (!tab.startsWith(route.tab)) {
    throw new Error(`${route.path}: expected the ${route.tab} tab, found “${tab}”`);
  }
  const body = await page.locator('body').innerText();
  if (body.trim().length < 80) {
    throw new Error(`${route.path}: the offline screen is blank (${body.trim().length} chars)`);
  }
  if (body.includes('Something went wrong')) {
    throw new Error(`${route.path}: the app error boundary is visible`);
  }
  if (!body.includes(route.marker)) {
    throw new Error(`${route.path}: the screen did not show “${route.marker}”`);
  }
}

async function main(): Promise<void> {
  const { server, origin } = await startStaticServer();
  let browser: Browser | null = null;
  const failures: string[] = [];
  let passed = 0;

  try {
    browser = await chromium.launch({ headless: true });

    // 1-2. Online first load, service worker ready, then six offline reloads.
    const context = await browser.newContext({ viewport: { width: 420, height: 900 }, locale: 'en-US' });
    const page = await context.newPage();
    const pageErrors: string[] = [];
    const consoleErrors: string[] = [];
    page.on('pageerror', (error) => pageErrors.push(error.message));
    page.on('console', (message) => {
      if (message.type() === 'error' && !isOfflineConsole(message.text())) {
        consoleErrors.push(message.text());
      }
    });
    try {
      await seedContext(page);
      await page.goto(origin + '/today', { waitUntil: 'domcontentloaded' });
      await waitForShell(page, 'online first load');
      await waitForServiceWorker(page);
      const precached = await page.evaluate(async () => {
        let total = 0;
        for (const key of await caches.keys()) total += (await (await caches.open(key)).keys()).length;
        return total;
      });
      if (precached < 10) throw new Error(`the service worker cached only ${precached} files`);
      console.log(`  PASS service worker installed, active and controlling the page (${precached} cached files)`);

      await context.setOffline(true);
      if ((await page.evaluate(() => navigator.onLine)) !== false) {
        throw new Error('browser offline mode did not switch navigator.onLine off; offline checks are not meaningful');
      }
      for (const route of ROUTES) {
        try {
          await checkOfflineRoute(page, origin, route);
          passed += 1;
          console.log(`  PASS offline ${route.path} (${route.tab})`);
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error);
          failures.push(message);
          console.log(`  FAIL offline ${message}`);
        }
      }
      if (pageErrors.length > 0) {
        failures.push(`page error during offline checks: ${pageErrors.join(' | ')}`);
        console.log(`  FAIL page error: ${pageErrors.join(' | ')}`);
      }
      if (consoleErrors.length > 0) {
        failures.push(`console error during offline checks: ${consoleErrors.join(' | ')}`);
        console.log(`  FAIL console error: ${consoleErrors.join(' | ')}`);
      }
    } finally {
      await context.close();
    }

    // 3. A fresh context with the catalogue download aborted must show a
    // visible failure, not a blank page or an endless splash.
    const errorContext = await browser.newContext({ viewport: { width: 420, height: 900 }, locale: 'en-US' });
    const errorPage = await errorContext.newPage();
    const errorPageErrors: string[] = [];
    errorPage.on('pageerror', (error) => errorPageErrors.push(error.message));
    try {
      await seedContext(errorPage);
      await errorPage.route('**/assets/bundle*.json*', (route) => route.abort('failed'));
      await errorPage.goto(origin + '/today', { waitUntil: 'domcontentloaded' });
      let message = '';
      try {
        await errorPage.waitForFunction(
          () => /catalogue could not be downloaded|catalogue download failed|catalogue \d+|could not load/i.test(document.body.innerText),
          undefined,
          { timeout: 20_000 },
        );
        message = (await errorPage.locator('body').innerText()).replace(/\s+/g, ' ').trim();
      } catch {
        const text = (await errorPage.locator('body').innerText().catch(() => '')).replace(/\s+/g, ' ').trim();
        throw new Error(`catalogue failure showed no visible message; body: ${text.slice(0, 200) || '(blank)'}`);
      }
      if (await errorPage.evaluate(() => document.documentElement.dataset.appReady === '1')) {
        throw new Error('the app became ready even though the catalogue download was aborted');
      }
      if (message.length < 10) {
        throw new Error('the catalogue failure message is empty');
      }
      if (/failed to fetch/i.test(message)) {
        throw new Error('the catalogue failure still shows the raw browser error text');
      }
      if (errorPageErrors.length > 0) {
        throw new Error(`page error during catalogue failure: ${errorPageErrors.join(' | ')}`);
      }
      passed += 1;
      console.log(`  PASS catalogue error state: “${message.slice(0, 140)}”`);
      const retry = errorPage.getByRole('button', { name: /try again|retry|再試行/i }).first();
      try {
        await retry.waitFor({ timeout: 5_000 });
      } catch {
        throw new Error('the catalogue failure has no visible retry control');
      }
      await errorPage.unroute('**/assets/bundle*.json*');
      await retry.click();
      await errorPage.waitForFunction(
        () => document.documentElement.dataset.appReady === '1',
        undefined,
        { timeout: 30_000 },
      );
      passed += 1;
      console.log('  PASS catalogue retry recovers the app');
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      failures.push(message);
      console.log(`  FAIL catalogue error state: ${message}`);
    } finally {
      await errorContext.close();
    }
  } finally {
    await browser?.close();
    await new Promise<void>((done) => server.close(() => done()));
  }

  if (failures.length > 0) {
    console.error(`\n${failures.length} offline/error check(s) failed:`);
    for (const failure of failures) console.error(`- ${failure}`);
    process.exitCode = 1;
    return;
  }
  console.log(`\nAll ${passed} offline/error checks passed (6 core routes offline + catalogue failure state + retry recovery).`);
}

void main().catch((error) => {
  console.error(error instanceof Error ? error.stack ?? error.message : String(error));
  process.exitCode = 1;
});
