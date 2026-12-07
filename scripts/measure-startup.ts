/**
 * The startup budget, measured in a real browser rather than estimated.
 *
 * Runs the production web build twice against the same fixed profile — 1.6 Mbps
 * down, 150 ms RTT, 4× CPU, HTTP cache disabled — so the numbers are
 * comparable between runs and machines:
 *
 *   cold    first paint from an empty cache, service worker blocked
 *   repeat  second visit after the service worker has precached the build
 *
 * The repeat visit is the point: it must download no app JS at all. If the
 * precache is lost or a chunk stops being listed in `sw.js`, this fails.
 *
 * `npm run perf:budget` runs it after `web:build`. CI installs the browser with
 * `npx playwright install --with-deps chromium`; locally, install it once with
 * `npx playwright install chromium`, or the check reports that it was skipped.
 */
import { createServer, type Server } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { extname, join, resolve, sep } from 'node:path';
import { gzipSync } from 'node:zlib';
import { chromium, type Browser, type BrowserContext, type CDPSession, type Page } from 'playwright';
import { PERFORMANCE_BUDGETS } from './performance-budgets.js';

const DIST = resolve('apps/mobile/dist');
const KIB = 1024;
const APP_STATE_KEY = 'trainer-companion:v1';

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

/** Serve the build the way a static host does: gzip, no caching, SPA fallback. */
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
    // Serve the precompressed catalogue the way a CDN does: the build ships
    // `bundle.v1-<hash>.json.br`, and brotli-capable clients get it as the
    // encoding of the JSON URL.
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
  if (address === null || typeof address === 'string') throw new Error('could not bind the measurement server');
  return { server, origin: `http://127.0.0.1:${address.port}` };
}

interface StartupRun {
  /** First contentful paint, from the navigation's paint entries. */
  fcpMs: number;
  /** JS the browser pulled over the network (gzip bytes incl. headers), minus the OCR runtime and sw.js. */
  jsBytes: number;
  /** The catalogue payload on the wire: brotli when the host negotiates it. */
  catalogueBytes: number;
  totalBytes: number;
}

async function measure(page: Page, cdp: CDPSession, origin: string, reload: boolean): Promise<StartupRun> {
  const urls = new Map<string, string>();
  let jsBytes = 0;
  let catalogueBytes = 0;
  let totalBytes = 0;

  const onResponse = (event: { requestId: string; response: { url: string } }) => {
    urls.set(event.requestId, event.response.url);
  };
  const onFinished = (event: { requestId: string; encodedDataLength: number }) => {
    const path = urls.has(event.requestId) ? new URL(urls.get(event.requestId)!).pathname : '';
    // The update check for sw.js happens on every navigation and is not startup.
    if (path === '/sw.js') return;
    totalBytes += event.encodedDataLength;
    if (path.endsWith('.js') && !path.startsWith('/ocr/')) jsBytes += event.encodedDataLength;
    if (path.startsWith('/assets/bundle.v1') && path.endsWith('.json')) catalogueBytes += event.encodedDataLength;
  };
  cdp.on('Network.responseReceived', onResponse);
  cdp.on('Network.loadingFinished', onFinished);
  try {
    if (reload) await page.reload({ waitUntil: 'load' });
    else await page.goto(origin, { waitUntil: 'load' });
    // The tab bar only mounts once the shell is ready, so it is the first usable screen.
    await page.waitForSelector('[role="tab"]', { timeout: 60_000 });
    // Snapshot here: the shell warms the other tab chunk once it goes idle, and
    // that fetch is deliberately not startup work.
    const atFirstScreen = { jsBytes, catalogueBytes, totalBytes };
    await page.waitForTimeout(250);
    const fcpMs = await page.evaluate(() => {
      const paint = performance.getEntriesByName('first-contentful-paint')[0];
      return paint ? paint.startTime : performance.now();
    });
    return { fcpMs, ...atFirstScreen };
  } finally {
    cdp.off('Network.responseReceived', onResponse);
    cdp.off('Network.loadingFinished', onFinished);
  }
}

async function preparePage(context: BrowserContext): Promise<{ page: Page; cdp: CDPSession }> {
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await cdp.send('Network.emulateNetworkConditions', {
    offline: false,
    latency: 150,
    downloadThroughput: (1.6 * 1024 * 1024) / 8,
    uploadThroughput: (750 * 1024) / 8,
  });
  return { page, cdp };
}

/** Start on the shell, not the first-run onboarding sheet. */
async function seedOnboarding(context: BrowserContext): Promise<void> {
  await context.addInitScript((key) => {
    try {
      window.localStorage.setItem(
        key,
        JSON.stringify({ settings: { onboardingDone: true, disclaimerAccepted: true } }),
      );
    } catch {
      // about:blank and opaque origins cannot store anything; the app origin can.
    }
  }, APP_STATE_KEY);
}

function precacheSize(): number {
  const sw = readFileSync(join(DIST, 'sw.js'), 'utf8');
  const list = /const PRECACHE = (\[[\s\S]*?\]);/.exec(sw)?.[1];
  if (!list) throw new Error('dist/sw.js has no precache list; run web:build');
  return (JSON.parse(list) as string[]).length;
}

async function waitForPrecache(page: Page, expected: number): Promise<void> {
  await page.evaluate(async (count) => {
    if (!('serviceWorker' in navigator)) throw new Error('service workers are unavailable');
    await navigator.serviceWorker.ready;
    const deadline = Date.now() + 30_000;
    while (Date.now() < deadline) {
      const names = await caches.keys();
      if (names.length > 0) {
        const cache = await caches.open(names[0]!);
        if ((await cache.keys()).length >= count) return;
      }
      await new Promise((done) => setTimeout(done, 100));
    }
    throw new Error('the service worker did not finish precaching');
  }, expected);
}

function formatKib(bytes: number): string {
  return `${(bytes / KIB).toFixed(1)} KiB`;
}

async function main(): Promise<void> {
  if (!existsSync(join(DIST, 'sw.js'))) {
    console.error('Startup budget needs a web build: run npm --workspace @pt/mobile run web:build first.');
    process.exit(1);
  }

  let browser: Browser;
  try {
    browser = await chromium.launch();
  } catch (error) {
    const message = error instanceof Error ? error.message.split('\n')[0]! : String(error);
    if (!process.env.CI) {
      console.log(`\nStartup budget skipped — no Chromium for Playwright: ${message}`);
      console.log('Install it once with `npx playwright install chromium` to measure locally.');
      return;
    }
    throw error;
  }

  const { server, origin } = await startStaticServer();
  const budgets = PERFORMANCE_BUDGETS.startup;
  try {
    let cold: StartupRun;
    {
      const context = await browser.newContext({ serviceWorkers: 'block' });
      await seedOnboarding(context);
      const { page, cdp } = await preparePage(context);
      cold = await measure(page, cdp, origin, false);
      await context.close();
    }

    let repeat: StartupRun;
    {
      const context = await browser.newContext();
      await seedOnboarding(context);
      const { page, cdp } = await preparePage(context);
      await measure(page, cdp, origin, false); // first visit installs the precache
      await waitForPrecache(page, precacheSize());
      repeat = await measure(page, cdp, origin, true);
      await context.close();
    }

    const checks = [
      {
        name: 'Cold first paint',
        ok: cold.fcpMs <= budgets.coldFcpMs,
        detail: `${cold.fcpMs.toFixed(0)} ms / ${budgets.coldFcpMs} ms`,
      },
      {
        name: 'Cold startup app JS',
        ok: cold.jsBytes <= budgets.coldJsTransferKib * KIB,
        detail: `${formatKib(cold.jsBytes)} / ${budgets.coldJsTransferKib} KiB (${formatKib(cold.totalBytes)} total)`,
      },
      {
        name: 'Cold startup transfer',
        ok: cold.totalBytes <= budgets.coldTransferKib * KIB,
        detail: `${formatKib(cold.totalBytes)} / ${budgets.coldTransferKib} KiB including the catalogue payload`,
      },
      {
        name: 'Catalogue payload on the wire',
        ok:
          cold.catalogueBytes > 0 &&
          cold.catalogueBytes <= PERFORMANCE_BUDGETS.catalogue.brotliKib * KIB,
        detail: `${formatKib(cold.catalogueBytes)} brotli / ${PERFORMANCE_BUDGETS.catalogue.brotliKib} KiB`,
      },
      {
        name: 'Repeat visit app JS',
        ok: repeat.jsBytes <= budgets.repeatJsTransferKib * KIB,
        detail: `${formatKib(repeat.jsBytes)} / ${budgets.repeatJsTransferKib} KiB (${formatKib(repeat.totalBytes)} total)`,
      },
      {
        name: 'Repeat first paint',
        ok: repeat.fcpMs <= budgets.repeatFcpMs,
        detail: `${repeat.fcpMs.toFixed(0)} ms / ${budgets.repeatFcpMs} ms — cold ${cold.fcpMs.toFixed(0)} ms`,
      },
    ];

    console.log('\nTrainer Companion — startup budgets (1.6 Mbps, 150 ms RTT, 4× CPU)\n');
    for (const check of checks) console.log(`${check.ok ? 'PASS' : 'FAIL'}  ${check.name} — ${check.detail}`);
    const failures = checks.filter((check) => !check.ok);
    console.log(`\n${checks.length - failures.length}/${checks.length} startup checks passed.`);
    if (failures.length > 0) {
      console.error('\nFailures:');
      for (const failure of failures) console.error(`- ${failure.name}: ${failure.detail}`);
      process.exitCode = 1;
    }
  } finally {
    await browser.close();
    server.close();
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
