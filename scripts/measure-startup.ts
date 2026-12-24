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
 * Pass a deployed origin to measure it instead of the local build, for example
 * `bun scripts/measure-startup.ts https://trainer-companion-wjxl2c.freebuff.site`.
 * The decoded precache footprint check needs the local files and is skipped for
 * a remote origin.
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
import { APP_STATE_KEY, readWebStateLength } from './web-storage.js';

const DIST = resolve('apps/mobile/dist');
const KIB = 1024;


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
  /** React shell marked itself usable after the catalogue and repository loaded. */
  appReadyMs: number;
  /** JS the browser pulled over the network (gzip bytes incl. headers), minus the OCR runtime and sw.js. */
  jsBytes: number;
  /** The catalogue payload on the wire: brotli when the host negotiates it. */
  catalogueBytes: number;
  totalBytes: number;
}

function medianOf(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)]!;
}

function medianRun(runs: StartupRun[]): StartupRun {
  return {
    fcpMs: medianOf(runs.map((run) => run.fcpMs)),
    appReadyMs: medianOf(runs.map((run) => run.appReadyMs)),
    jsBytes: medianOf(runs.map((run) => run.jsBytes)),
    catalogueBytes: medianOf(runs.map((run) => run.catalogueBytes)),
    totalBytes: medianOf(runs.map((run) => run.totalBytes)),
  };
}

function spread(values: number[], digits = 0): string {
  const low = Math.min(...values);
  const high = Math.max(...values);
  return `${low.toFixed(digits)}–${high.toFixed(digits)}`;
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
    else await page.goto(`${origin}/today`, { waitUntil: 'load' });
    // The static boot shell paints before React. Wait for the app to mark itself
    // usable after the catalogue and repository have loaded.
    try {
      await page.waitForFunction(
        () => document.documentElement.dataset.appReady === '1',
        undefined,
        { timeout: 60_000 },
      );
    } catch (error) {
      const diagnosis = await page.evaluate(() => ({
        url: location.href,
        ready: document.documentElement.dataset.appReady ?? null,
        text: document.body.innerText.slice(0, 300),
        marks: performance.getEntriesByType('mark').map((entry) => entry.name),
        scripts: [...document.scripts].map((script) => script.src || 'inline'),
      }));
      console.error('  startup timeout state:', JSON.stringify(diagnosis));
      throw error;
    }
    // Snapshot here: the shell warms the other tab chunk once it goes idle, and
    // that fetch is deliberately not startup work.
    const atFirstScreen = { jsBytes, catalogueBytes, totalBytes };
    await page.waitForTimeout(250);
    const { fcpMs, appReadyMs, marks } = await page.evaluate(() => {
      const paint = performance.getEntriesByName('first-contentful-paint')[0];
      // Measure when the app marked itself usable, not when this snapshot ran
      // 250 ms later: the wait exists to let idle warming start, not to inflate
      // the number the user actually feels.
      const ready = performance.getEntriesByName('tc:app-ready')[0];
      return {
        fcpMs: paint ? paint.startTime : performance.now(),
        appReadyMs: ready ? ready.startTime : performance.now(),
        marks: performance
          .getEntriesByType('mark')
          .filter((entry) => entry.name.startsWith('tc:'))
          .map((entry) => `${entry.name}=${Math.round(entry.startTime)}`),
      };
    });
    console.log(`  marks ${marks.join(' ')}`);
    return { fcpMs, appReadyMs, ...atFirstScreen };
  } finally {
    cdp.off('Network.responseReceived', onResponse);
    cdp.off('Network.loadingFinished', onFinished);
  }
}

async function preparePage(context: BrowserContext): Promise<{ page: Page; cdp: CDPSession }> {
  const page = await context.newPage();
  // A startup timeout must say why the app never marked itself ready.
  page.on('pageerror', (error) => console.error(`  page error: ${error.message}`));
  page.on('console', (message) => {
    if (message.type() === 'error') console.error(`  console error: ${message.text()}`);
  });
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

/**
 * Start on the shell, not the first-run onboarding sheet. Seed only when the
 * origin has no state yet: this runs on every navigation, and overwriting the
 * saved collection would make the repeat sample a fresh install again.
 */
async function seedOnboarding(context: BrowserContext): Promise<void> {
  await context.addInitScript((key) => {
    try {
      if (window.localStorage.getItem(key) === null) {
        // A valid snapshot needs both collection arrays; a settings-only seed
        // is rejected as corrupt and shows the recovery screen instead.
        window.localStorage.setItem(
          key,
          JSON.stringify({
            box: [],
            parties: [],
            settings: { onboardingDone: true, disclaimerAccepted: true },
          }),
        );
      }
    } catch {
      // about:blank and opaque origins cannot store anything; the app origin can.
    }
  }, APP_STATE_KEY);
}

function parsePrecache(source: string, where: string): string[] {
  const list = /const PRECACHE = (\[[\s\S]*?\]);/.exec(source)?.[1];
  if (!list) throw new Error(`${where} has no precache list`);
  return JSON.parse(list) as string[];
}

function precacheList(): string[] {
  return parsePrecache(readFileSync(join(DIST, 'sw.js'), 'utf8'), 'dist/sw.js (run web:build)');
}

function precacheSize(): number {
  return precacheList().length;
}

/** Read the precache count from the deployed service worker. */
async function livePrecacheSize(origin: string): Promise<number> {
  const response = await fetch(`${origin}/sw.js`, { cache: 'no-store' });
  if (!response.ok) throw new Error(`the deployed sw.js returned ${response.status}`);
  return parsePrecache(await response.text(), 'the deployed sw.js').length;
}

/** The optional deployed origin. A malformed value must fail, not measure locally. */
function remoteOrigin(): string | null {
  const arg = process.argv.slice(2).find((entry) => !entry.startsWith('-')) ?? null;
  if (!arg) return null;
  let url: URL;
  try {
    url = new URL(arg);
  } catch {
    throw new Error(`not a valid origin: ${arg}`);
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error(`not an http origin: ${arg}`);
  }
  if (url.pathname !== '/' || url.search || url.hash) {
    throw new Error(`pass an origin, not a path: ${arg}`);
  }
  return url.origin;
}

/** Raw bytes the first visit eventually downloads after the app is usable. */
function precacheBytes(): { files: number; bytes: number } {
  const paths = precacheList();
  let bytes = 0;
  for (const path of paths) {
    const file = join(DIST, path.replace(/^\//, ''));
    if (!existsSync(file)) throw new Error(`precache asset is missing: ${path}`);
    bytes += statSync(file).size;
  }
  return { files: paths.length, bytes };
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
  const remote = remoteOrigin();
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

  let server: Server | null = null;
  let origin: string;
  if (remote) {
    origin = remote;
    console.log(`\nMeasuring the deployed site at ${origin}`);
  } else {
    const local = await startStaticServer();
    server = local.server;
    origin = local.origin;
  }
  const budgets = PERFORMANCE_BUDGETS.startup;
  const expectedPrecache = remote ? await livePrecacheSize(origin) : precacheSize();
  try {
    // Single samples made the gate flip between runs on the same host. Take
    // three cold and three repeat samples, gate on the median, and show the
    // spread so a regression cannot hide behind a lucky sample.
    const coldRuns: StartupRun[] = [];
    for (let i = 0; i < 3; i++) {
      const context = await browser.newContext({ serviceWorkers: 'block' });
      await seedOnboarding(context);
      const { page, cdp } = await preparePage(context);
      coldRuns.push(await measure(page, cdp, origin, false));
      await context.close();
    }
    const cold = medianRun(coldRuns);

    const repeatRuns: StartupRun[] = [];
    {
      const context = await browser.newContext();
      await seedOnboarding(context);
      const { page, cdp } = await preparePage(context);
      await measure(page, cdp, origin, false); // first visit installs the precache
      await waitForPrecache(page, expectedPrecache);
      // The repeat sample must carry the collection the first visit saved, not
      // the tiny onboarding seed. A reset here would measure a fresh install.
      const stored = await readWebStateLength(page);
      console.log(`  repeat storage ${stored} chars`);
      if (stored < 100) throw new Error('repeat sample did not preserve the first visit’s saved state');
      for (let i = 0; i < 3; i++) repeatRuns.push(await measure(page, cdp, origin, true));
      await context.close();
    }
    const repeat = medianRun(repeatRuns);
    const cache = remote ? null : precacheBytes();

    const checks = [
      {
        name: 'Cold first paint',
        ok: cold.fcpMs <= budgets.coldFcpMs,
        detail: `${cold.fcpMs.toFixed(0)} ms median / ${budgets.coldFcpMs} ms (range ${spread(coldRuns.map((run) => run.fcpMs))})`,
      },
      {
        name: 'Cold app ready',
        ok: cold.appReadyMs <= budgets.coldAppReadyMs,
        detail: `${cold.appReadyMs.toFixed(0)} ms median / ${budgets.coldAppReadyMs} ms (range ${spread(coldRuns.map((run) => run.appReadyMs))})`,
      },
      {
        name: 'Cold startup app JS',
        ok: cold.jsBytes <= budgets.coldJsTransferKib * KIB,
        detail: `${formatKib(cold.jsBytes)} / ${budgets.coldJsTransferKib} KiB (${formatKib(cold.totalBytes)} total median)`,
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
        detail: `${repeat.fcpMs.toFixed(0)} ms median / ${budgets.repeatFcpMs} ms (range ${spread(repeatRuns.map((run) => run.fcpMs))})`,
      },
      {
        name: 'Repeat app ready',
        ok: repeat.appReadyMs <= budgets.repeatAppReadyMs,
        detail: `${repeat.appReadyMs.toFixed(0)} ms median / ${budgets.repeatAppReadyMs} ms (range ${spread(repeatRuns.map((run) => run.appReadyMs))}) — cold ${cold.appReadyMs.toFixed(0)} ms`,
      },
    ];
    if (cache) {
      checks.push({
        name: 'Post-ready precache footprint',
        ok: cache.bytes <= budgets.precacheKib * KIB,
        detail: `${formatKib(cache.bytes)} decoded / ${budgets.precacheKib} KiB (${cache.files} files, includes the catalogue)`,
      });
    }

    console.log('\nTrainer Companion — startup budgets (1.6 Mbps, 150 ms RTT, 4× CPU)\n');
    for (const check of checks) console.log(`${check.ok ? 'PASS' : 'FAIL'}  ${check.name} — ${check.detail}`);
    const failures = checks.filter((check) => !check.ok);
    console.log(`\n${checks.length - failures.length}/${checks.length} startup checks passed.`);
    if (cache) {
      console.log(
        `\nPost-ready service-worker precache: ${cache.files} files, ${formatKib(cache.bytes)} decoded cache footprint (not wire). Startup wire before ready: ${formatKib(cold.totalBytes)}.`,
      );
    } else {
      console.log(
        `\nPost-ready service-worker precache: ${expectedPrecache} files (the decoded footprint is checked on the local build only). Startup wire before ready: ${formatKib(cold.totalBytes)}.`,
      );
    }
    if (failures.length > 0) {
      console.error('\nFailures:');
      for (const failure of failures) console.error(`- ${failure.name}: ${failure.detail}`);
      process.exitCode = 1;
    }
  } finally {
    await browser.close();
    server?.close();
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
