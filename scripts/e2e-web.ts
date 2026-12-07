/**
 * Fresh-install browser checks against the production web build.
 *
 * Each check opens a brand-new browser context with empty storage, so it starts
 * where a real first install does: the first-run onboarding sheet, nothing
 * saved. The five checks cover the paths a release most easily breaks without
 * a unit test seeing it:
 *
 *   onboarding   first run opens and its action reaches Today
 *   quick-find   the field searches and a result navigates
 *   tabs         switching tabs writes each tab's own URL and keeps it
 *   invite       an invalid `/party/:code` link lands on Today, not a dead URL
 *   width        no horizontal scroll on any tab root at 320 px
 *
 * `npm run e2e` serves `apps/mobile/dist` the way a static host does (SPA
 * fallback, precompressed catalogue) and drives Chromium. CI installs the
 * browser with `npx playwright install --with-deps chromium`; locally, install
 * it once with `npx playwright install chromium`.
 */
import { createServer, type Server } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { extname, join, resolve, sep } from 'node:path';
import { gzipSync } from 'node:zlib';
import { chromium, type Browser, type BrowserContext, type Page } from 'playwright';

const DIST = resolve(process.env.E2E_DIST ?? 'apps/mobile/dist');
const APP_STATE_KEY = 'trainer-companion:v1';
/** A phone-width viewport: the narrowest layout the app supports. */
const NARROW = { width: 320, height: 720 };
const TAB_ROOTS = ['/', '/box', '/raids', '/battle', '/chat', '/more'];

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

/** Serve the build like a static host: no cache, gzip, brotli, SPA fallback. */
async function startStaticServer(): Promise<{ server: Server; origin: string }> {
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
    const acceptEncoding = request.headers['accept-encoding'] ?? '';
    const brotliPath = `${file}.br`;
    if (extname(file) === '.json' && acceptEncoding.includes('br') && existsSync(brotliPath)) {
      response.setHeader('Content-Encoding', 'br');
      response.setHeader('Vary', 'Accept-Encoding');
      response.end(readFileSync(brotliPath));
    } else if (acceptEncoding.includes('gzip')) {
      response.setHeader('Content-Encoding', 'gzip');
      response.end(gzipSync(body, { level: 9 }));
    } else {
      response.end(body);
    }
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  const address = server.address();
  if (address === null || typeof address === 'string') throw new Error('could not bind the E2E server');
  return { server, origin: `http://127.0.0.1:${address.port}` };
}

class CheckError extends Error {}

function check(condition: unknown, message: string): asserts condition {
  if (!condition) throw new CheckError(message);
}

/** A fresh install: empty storage, the first-run sheet was never dismissed. */
function attachConsole(page: Page, problems: string[]): void {
  page.on('pageerror', (error) => problems.push(`page error: ${error.message}`));
  page.on('console', (message) => {
    if (message.type() === 'error') problems.push(`console error: ${message.text()}`);
  });
}

/**
 * Wait until the page stops changing. A lazy screen keeps mutating the DOM
 * after load, so a fixed delay can measure the Suspense fallback and pass
 * trivially. This waits for 150 ms without a mutation; only a browser has
 * MutationObserver, and this runs in the layout check.
 */
async function waitForQuietDom(page: Page): Promise<void> {
  await page.waitForFunction(
    () =>
      new Promise<boolean>((done) => {
        let timer = 0;
        const settle = () => {
          window.clearTimeout(timer);
          timer = window.setTimeout(() => {
            observer.disconnect();
            done(true);
          }, 150);
        };
        const observer = new MutationObserver(settle);
        observer.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true });
        settle();
      }),
    undefined,
    { timeout: 15_000 },
  );
}

/**
 * Wait for the first-run sheet a fresh install opens. The tab bar is hidden
 * while a modal is up, so the sheet itself is the shell-up signal here.
 */
async function waitForFreshInstall(page: Page): Promise<void> {
  await page.getByRole('dialog', { name: 'First run' }).waitFor({ timeout: 60_000 });
}

async function bypassOnboarding(page: Page): Promise<void> {
  await page.getByRole('button', { name: /Not now/ }).click();
  await page.getByRole('dialog', { name: 'First run' }).waitFor({ state: 'detached' });
}

const checks: Array<{
  name: string;
  /** Needs a layout engine; only Chromium has one here. */
  needsLayout?: boolean;
  run: (page: Page, origin: string) => Promise<void>;
}> = [
  {
    name: 'Fresh install opens onboarding and its action reaches the destination',
    async run(page, origin) {
      await page.goto(origin, { waitUntil: 'domcontentloaded' });
      await waitForFreshInstall(page);
      const count = await page.evaluate(
        (key) => JSON.parse(localStorage.getItem(key) ?? '{}')?.settings?.onboardingDone,
        APP_STATE_KEY,
      );
      check(count !== true, 'onboardingDone was already true on a fresh install');
      // The seeded sample box marks step 1 done, so a fresh install starts on
      // the party step; its primary action must navigate somewhere real. With
      // no boss in the cached day the party step points at the boss list.
      await page
        .getByRole('button', { name: /Open the party builder|Open the boss list|Open Auto IV|Open trainer card/ })
        .first()
        .click();
      // The destination opens on the next tick, after the sheet closes: a
      // navigation changes the URL, while the scan step opens Auto IV as a
      // sheet and keeps it. A dead target does neither.
      await page.waitForFunction(
        () =>
          location.pathname !== '/' ||
          Boolean(document.querySelector('[role="dialog"]:not([aria-label="First run"])')),
        undefined,
        { timeout: 10_000 },
      );
      check(
        !(await page.locator('[role="dialog"][aria-label="First run"]').count()),
        'onboarding stayed open after its action',
      );
      const destinationSheet = await page.locator('[role="dialog"]:not([aria-label="First run"])').count();
      check(
        new URL(page.url()).pathname !== '/' || destinationSheet > 0,
        'the onboarding action neither navigated nor opened its destination',
      );
      // A route that throws still updates the URL; the error screen is not a
      // destination.
      check(
        !(await page.getByText('Something went wrong', { exact: true }).count()),
        'the onboarding action landed on the error screen',
      );
    },
  },
  {
    name: 'Quick Find searches and opens a result',
    async run(page, origin) {
      await page.goto(origin, { waitUntil: 'domcontentloaded' });
      await waitForFreshInstall(page);
      await bypassOnboarding(page);
      await page.getByRole('button', { name: 'Search everything' }).first().click();
      const dialog = page.getByRole('dialog', { name: 'Quick Find' });
      await dialog.waitFor({ timeout: 10_000 });
      const field = dialog.getByLabel('Search everything');
      const before = await dialog.getByRole('button').count();
      await field.fill('settings');
      await page.waitForTimeout(300);
      const after = await dialog.getByRole('button').count();
      check(after < before, `Quick Find did not narrow its list for “settings” (${before} → ${after})`);
      check(
        (await dialog.getByRole('button', { name: /settings/i }).count()) > 0,
        'Quick Find showed no results for “settings”',
      );
      await field.fill('zzzznotathing');
      await page.waitForTimeout(300);
      await page.getByText('No matches', { exact: true }).waitFor({ timeout: 5_000 });
      await field.fill('pikachu');
      await page.waitForTimeout(300);
      const first = dialog.getByRole('button', { name: /Pikachu/i }).first();
      check(await first.count() > 0, 'no Pikachu result for “pikachu”');
      await first.click();
      await dialog.waitFor({ state: 'detached' });
      check(new URL(page.url()).pathname !== '/', 'a Quick Find result did not navigate');
    },
  },
  {
    name: 'Tab switching writes each tab URL and preserves a tab’s route',
    async run(page, origin) {
      await page.goto(origin, { waitUntil: 'domcontentloaded' });
      await waitForFreshInstall(page);
      await bypassOnboarding(page);
      const steps: Array<[string | RegExp, string]> = [
        ['Raids', '/raids'],
        ['Box', '/box'],
        // The tab label carries its unread count while there are unread items.
        [/^Chat/, '/chat'],
        ['More', '/more'],
        ['Today', '/'],
      ];
      for (const [label, path] of steps) {
        await page.getByRole('tab', { name: label }).click();
        await page.waitForFunction((expected) => location.pathname === expected, path, { timeout: 5_000 });
      }
      // Open a route inside Box, move away and come back: the tab must keep it.
      await page.goto(origin + '/dex', { waitUntil: 'domcontentloaded' });
      await page.waitForSelector('[role="tab"]', { timeout: 60_000 });
      await page.getByRole('tab', { name: 'Raids', exact: true }).click();
      await page.waitForFunction(() => location.pathname === '/raids', undefined, { timeout: 5_000 });
      await page.getByRole('tab', { name: 'Box', exact: true }).click();
      await page.waitForFunction(() => location.pathname === '/dex', undefined, { timeout: 5_000 });
      // Tapping the active tab is the way back to its root.
      await page.getByRole('tab', { name: 'Box', exact: true }).click();
      await page.waitForFunction(() => location.pathname === '/box', undefined, { timeout: 5_000 });
      // A reload rebuilds the same route from the URL.
      await page.reload({ waitUntil: 'domcontentloaded' });
      await page.waitForSelector('[role="tab"]', { timeout: 60_000 });
      check(new URL(page.url()).pathname === '/box', 'reload lost the Box tab URL');
      check(
        (await page.getByRole('tab', { name: 'Box', exact: true }).getAttribute('aria-selected')) === 'true',
        'reload did not restore the Box tab as selected',
      );
    },
  },
  {
    name: 'An invalid invite falls back to Today instead of a dead URL',
    async run(page, origin) {
      await page.goto(origin + '/party/not-a-real-code', { waitUntil: 'domcontentloaded' });
      // The shell must come up and the bad code must be rewritten to Today.
      await waitForFreshInstall(page);
      await page.waitForFunction(() => location.pathname === '/', undefined, { timeout: 5_000 });
      check(new URL(page.url()).pathname === '/', 'an invalid invite left the address bar on /party/…');
      check(
        !(await page.getByText('Shared party', { exact: true }).count()),
        'an invalid invite opened the inbound party sheet',
      );
    },
  },
  {
    name: 'No tab root scrolls horizontally at 320 px',
    needsLayout: true,
    async run(page, origin) {
      for (const path of TAB_ROOTS) {
        await page.goto(origin + path, { waitUntil: 'domcontentloaded' });
        // A fresh context opens the first-run sheet, and the tab bar is hidden
        // while it is up; later roots in the same context have no sheet.
        await page.waitForFunction(
          () =>
            Boolean(document.querySelector('[role="tab"]')) ||
            Boolean(document.querySelector('[role="dialog"][aria-label="First run"]')),
          undefined,
          { timeout: 60_000 },
        );
        if (await page.locator('[role="dialog"][aria-label="First run"]').count()) await bypassOnboarding(page);
        await page.waitForSelector('[role="tab"]', { timeout: 15_000 });
        // The tab bar sits outside Suspense and paints before the lazy route, so
        // its presence is not readiness: the fallback leaving means the screen
        // itself has rendered. Only then is a quiet DOM a real measurement.
        await page.getByText('Loading…', { exact: true }).waitFor({ state: 'detached' });
        await waitForQuietDom(page);
        const widths = await page.evaluate(() => ({
          scroll: document.documentElement.scrollWidth,
          client: document.documentElement.clientWidth,
        }));
        check(
          widths.scroll <= widths.client,
          `${path} scrolls horizontally at 320 px (${widths.scroll}px wide in a ${widths.client}px viewport)`,
        );
      }
    },
  },
];

/**
 * One fresh renderer per check, so no check inherits another's storage. Chromium
 * gives a real context; the browserless harness starts an empty storage area.
 */
async function freshContext(browser: Browser | null): Promise<BrowserContext> {
  if (browser === null) {
    const { createBrowserlessContext } = await import('./e2e-browserless');
    return createBrowserlessContext() as unknown as BrowserContext;
  }
  const context = await browser.newContext({ viewport: NARROW, locale: 'en-US' });
  // The service worker would serve a previous check's shell from its cache.
  await context.addInitScript(() => {
    if (!('serviceWorker' in navigator)) return;
    void navigator.serviceWorker.getRegistrations().then((list) => list.forEach((item) => void item.unregister()));
  });
  return context;
}

/** `--harness=browserless` (or `--harness browserless`) runs the checks on happy-dom. */
function rendererChoice(): 'chromium' | 'browserless' {
  const flag = process.argv.findIndex((arg) => arg === '--harness' || arg.startsWith('--harness='));
  const inline = flag >= 0 ? process.argv[flag]!.split('=')[1] : undefined;
  const value = inline ?? (flag >= 0 ? process.argv[flag + 1] : undefined);
  if (value === undefined) return 'chromium';
  if (value !== 'chromium' && value !== 'browserless') throw new Error(`unknown harness: ${value}`);
  return value;
}

export async function runChecks(options: {
  browserless: boolean;
  log: (line: string) => void;
  /** A browser the caller already launched; it is closed at the end. */
  browser?: Browser | null;
}): Promise<{
  passed: string[];
  failed: string[];
  skipped: string[];
}> {
  const browser = options.browserless ? null : options.browser ?? await chromium.launch().catch((error: Error) => {
    throw new Error(`no Chromium for Playwright: ${error.message.split('\n')[0]}`);
  });
  // Only a browser lays out; the browserless harness cannot answer width checks.
  const hasLayout = !options.browserless;
  const { server, origin } = await startStaticServer();
  const passed: string[] = [];
  const failed: string[] = [];
  const skipped: string[] = [];
  try {
    for (const item of checks) {
      if (!hasLayout && item.needsLayout) {
        skipped.push(item.name);
        options.log(`SKIP  ${item.name} — the browserless harness has no layout engine`);
        continue;
      }
      const context = await freshContext(browser);
      const page = await context.newPage();
      const problems: string[] = [];
      attachConsole(page, problems);
      try {
        await item.run(page, origin);
        const errors = problems.filter((line) => !/Failed to load resource|net::ERR_/.test(line));
        check(errors.length === 0, errors.join('; '));
        passed.push(item.name);
        options.log(`PASS  ${item.name}`);
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        failed.push(`${item.name}: ${message}`);
        options.log(`FAIL  ${item.name} — ${message}`);
        // The rest of the run explains the failure; the stack does not.
        if (process.env.E2E_STACK && error instanceof Error) options.log(error.stack ?? message);
      } finally {
        await context.close();
      }
    }
  } finally {
    await browser?.close();
    // Keep-alive sockets from `fetch` would hold the process open.
    server.closeAllConnections();
    server.close();
  }
  return { passed, failed, skipped };
}

async function main(): Promise<void> {
  if (!existsSync(join(DIST, 'index.html'))) {
    console.error('E2E needs a web build: run npm --workspace @pt/mobile run web:build first.');
    process.exit(1);
  }

  const browserless = rendererChoice() === 'browserless';
  let browser: Browser | null = null;
  if (!browserless) {
    try {
      browser = await chromium.launch();
    } catch (error) {
      const message = error instanceof Error ? error.message.split('\n')[0]! : String(error);
      if (!process.env.CI) {
        console.log(`\nE2E skipped — no Chromium for Playwright: ${message}`);
        console.log('Install it once with `npx playwright install chromium` to run locally, or run');
        console.log('`npm run e2e:browserless` to run every check that does not need layout.');
        // A gate that ran no checks has not passed: an unattended run must not
        // read a missing browser as a green suite.
        process.exitCode = 1;
        return;
      }
      throw error;
    }
  }

  console.log(`\nTrainer Companion — fresh-install E2E at ${NARROW.width}px`);
  if (browserless) {
    console.log('Renderer: browserless (happy-dom: no layout engine, no pixels)\n');
  } else {
    console.log('Renderer: Chromium\n');
  }
  const { passed, failed, skipped } = await runChecks({ browserless, browser, log: (line) => console.log(line) });
  console.log(`\n${passed.length}/${checks.length} E2E checks passed, ${skipped.length} skipped, ${failed.length} failed.`);
  if (failed.length > 0) {
    console.error('\nFailures:');
    for (const failure of failed) console.error(`- ${failure}`);
  }
  process.exitCode = failed.length > 0 ? 1 : 0;
  // happy-dom leaves a few MessagePorts referenced after a run, so the loop
  // never empties; the verdict is final here, and stdout drains first so piped
  // output is not cut short.
  await new Promise<void>((resolve) => process.stdout.write('', () => resolve()));
  process.exit(process.exitCode);
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
