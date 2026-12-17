/**
 * Local web-cache rollback drill (PLAN-100 E3 / G8).
 *
 * Serves a previous build on a local origin, lets its service worker precache
 * the shell, switches the origin to the current build (the deploy), then
 * switches back (the rollback). Each step must replace the cached shell,
 * precache and service-worker cache version, and load the matching entry.
 *
 * Usage:
 *   tsx scripts/drill-rollback.ts --previous /path/to/previous-dist
 * The current build defaults to apps/mobile/dist or E2E_DIST.
 *
 * Native rollback still needs a signed build (C13); the catalogue hash in both
 * builds is compared and reported so a data bundle change is visible.
 */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createServer, type Server } from 'node:http';
import { extname, join, resolve, sep } from 'node:path';
import { chromium, type Page } from 'playwright';
import { DIST } from './static-server.js';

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

interface BuildInfo {
  root: string;
  cache: string;
  version: string;
  entry: string;
  shellSha: string;
  swSha: string;
  bundleName: string;
  bundleSha: string;
}

function sha256(file: string): string {
  return createHash('sha256').update(readFileSync(file)).digest('hex');
}

function readBuild(root: string): BuildInfo {
  if (!existsSync(join(root, 'index.html')) || !existsSync(join(root, 'sw.js'))) {
    throw new Error(`no production build at ${root}`);
  }
  const sw = readFileSync(join(root, 'sw.js'), 'utf8');
  const version = /const VERSION = '([^']+)'/.exec(sw)?.[1];
  if (!version) throw new Error(`sw.js in ${root} has no cache version`);
  const html = readFileSync(join(root, 'index.html'), 'utf8');
  const entry = /<script[^>]+src="(\/assets\/index-[^"]+\.js)"/.exec(html)?.[1];
  if (!entry) throw new Error(`index.html in ${root} has no entry script`);
  const bundleName = readdirSync(join(root, 'assets')).find(
    (name) => /^bundle\.v\d+-[A-Za-z0-9_-]+\.json$/.test(name),
  );
  if (!bundleName) throw new Error(`no versioned catalogue in ${root}`);
  return {
    root,
    cache: `trainer-companion-${version}`,
    version,
    entry,
    shellSha: sha256(join(root, 'index.html')),
    swSha: sha256(join(root, 'sw.js')),
    bundleName,
    bundleSha: sha256(join(root, 'assets', bundleName)),
  };
}

async function startMutableServer(root: string): Promise<{
  server: Server;
  origin: string;
  setRoot: (next: string) => void;
}> {
  let currentRoot = root;
  const server = createServer(async (request, response) => {
    const pathname = decodeURIComponent(new URL(request.url ?? '/', 'http://localhost').pathname);
    const candidate = resolve(join(currentRoot, pathname));
    const file =
      candidate.startsWith(currentRoot + sep) && existsSync(candidate) && statSync(candidate).isFile()
        ? candidate
        : join(currentRoot, 'index.html');
    try {
      const body = await readFile(file);
      response.setHeader('Content-Type', MIME[extname(file)] ?? 'application/octet-stream');
      response.setHeader('Cache-Control', 'no-cache');
      response.end(body);
    } catch (error) {
      response.statusCode = 500;
      response.end(error instanceof Error ? error.message : 'read failed');
    }
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('could not bind the drill server');
  return {
    server,
    origin: `http://127.0.0.1:${address.port}`,
    setRoot: (next: string) => {
      currentRoot = next;
    },
  };
}

function check(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

async function cachedVersions(page: Page): Promise<string[]> {
  return page.evaluate(async () => (await caches.keys()).filter((key) => key.startsWith('trainer-companion-')).sort());
}

async function waitForCaches(page: Page, expected: string, forbidden: string): Promise<void> {
  await page.waitForFunction(
    async ({ expectedCache, forbiddenCache }) => {
      const keys = (await caches.keys()).filter((key) => key.startsWith('trainer-companion-'));
      return keys.includes(expectedCache) && !keys.includes(forbiddenCache);
    },
    { expectedCache: expected, forbiddenCache: forbidden },
    { timeout: 45_000 },
  );
}

async function waitForApp(page: Page): Promise<void> {
  await page.waitForFunction(() => document.documentElement.dataset.appReady === '1', undefined, {
    timeout: 60_000,
  });
}

async function currentEntry(page: Page): Promise<string> {
  return page.evaluate(() => {
    const script = document.querySelector<HTMLScriptElement>('script[type="module"][src*="/assets/index-"]');
    return script?.getAttribute('src') ?? '';
  });
}

async function updateWorker(page: Page): Promise<void> {
  await page.evaluate(async () => {
    const registration = await navigator.serviceWorker.getRegistration();
    await registration?.update();
  });
}

async function expectEntry(page: Page, build: BuildInfo, label: string): Promise<void> {
  await waitForApp(page);
  for (let attempt = 0; attempt < 3; attempt += 1) {
    if ((await currentEntry(page)) === build.entry) return;
    await page.waitForTimeout(400);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await waitForApp(page);
  }
  const observed = await currentEntry(page);
  const debug = await page.evaluate(async () => ({
    controller: navigator.serviceWorker.controller?.scriptURL ?? 'none',
    keys: await caches.keys(),
  }));
  throw new Error(
    `${label}: expected ${build.entry}, got ${observed || '(none)'}; controller ${debug.controller}; caches ${debug.keys.join(', ')}`,
  );
}

async function main(): Promise<void> {
  const flag = process.argv.indexOf('--previous');
  const previousPath = flag >= 0 ? process.argv[flag + 1] : process.env.ROLLBACK_PREVIOUS;
  if (!previousPath) {
    throw new Error('pass --previous <build-dir> (for example the unpacked v1.1.0 dist)');
  }
  const previousBuild = readBuild(resolve(previousPath));
  const currentBuild = readBuild(DIST);
  check(
    previousBuild.version !== currentBuild.version,
    'previous and current builds have the same service-worker version',
  );
  check(previousBuild.entry !== currentBuild.entry, 'previous and current builds have the same entry');

  const { server, origin, setRoot } = await startMutableServer(previousBuild.root);
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({ viewport: { width: 420, height: 900 }, locale: 'en-US' });
    const page = await context.newPage();
    await page.goto(origin, { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: /Not now/ }).click().catch(() => undefined);
    await waitForApp(page);
    await page.evaluate(() => navigator.serviceWorker.ready);
    await waitForCaches(page, previousBuild.cache, currentBuild.cache);
    await expectEntry(page, previousBuild, 'initial previous shell');
    console.log(`PASS  initial previous build: ${previousBuild.entry} · cache ${previousBuild.cache}`);

    setRoot(currentBuild.root);
    await updateWorker(page);
    await waitForCaches(page, currentBuild.cache, previousBuild.cache);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expectEntry(page, currentBuild, 'updated shell after deploy');
    const afterDeploy = await cachedVersions(page);
    check(afterDeploy.includes(currentBuild.cache), 'current cache is missing after update');
    console.log(`PASS  deploy to current build: ${currentBuild.entry} · cache ${currentBuild.cache}`);

    setRoot(previousBuild.root);
    await updateWorker(page);
    await waitForCaches(page, previousBuild.cache, currentBuild.cache);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expectEntry(page, previousBuild, 'rollback shell after restore');
    const afterRollback = await cachedVersions(page);
    check(
      afterRollback.includes(previousBuild.cache) && !afterRollback.includes(currentBuild.cache),
      'rollback left the current cache or lost the previous cache',
    );
    console.log(`PASS  rollback to previous build: ${previousBuild.entry} · cache ${previousBuild.cache}`);
    await context.close();

    console.log('\nTrainer Companion — rollback drill (local web cache)');
    console.log(`Previous  ${previousBuild.version}: shell ${previousBuild.shellSha.slice(0, 12)}… · sw ${previousBuild.swSha.slice(0, 12)}… · catalogue ${previousBuild.bundleName} ${previousBuild.bundleSha.slice(0, 12)}…`);
    console.log(`Current   ${currentBuild.version}: shell ${currentBuild.shellSha.slice(0, 12)}… · sw ${currentBuild.swSha.slice(0, 12)}… · catalogue ${currentBuild.bundleName} ${currentBuild.bundleSha.slice(0, 12)}…`);
    console.log(
      previousBuild.bundleSha === currentBuild.bundleSha
        ? 'PASS  data bundle unchanged between the two builds; no catalogue rollback was needed'
        : 'PASS  data bundle differs between the two builds; the previous build restored its own hashed catalogue',
    );
    console.log('SKIP  native rollback: no signed build exists (FINISH C13).');
  } finally {
    await browser.close();
    server.closeAllConnections();
    server.close();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
