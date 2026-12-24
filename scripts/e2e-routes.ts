/**
 * Route reload matrix for the browser harness.
 *
 * Every destination `parsePath` advertises is opened in a fresh browser
 * context, checked for an app error, reloaded, and checked again. This is the
 * route truth a static host depends on: a shared link or a refresh must land on
 * the same tab and screen, not on Today with a dead address bar.
 *
 * `/scan` owns a modal path; `/party/:code` owns an invite path that is
 * canonicalised to `/` when the code is invalid. In-session routes (Pokémon
 * detail, triage, a specific IV Lab) have no URL by design and are covered by
 * the parser tests instead.
 *
 * Run from the repository root:
 *   bun scripts/e2e-routes.ts
 *   tsx scripts/e2e-routes.ts          (CI)
 *
 * The script starts its own Vite dev server on a free port and always stops it.
 */
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, type Browser, type BrowserContext, type Page } from 'playwright';
import { encodeParty, type PartyResult } from '@pt/engine';
import { parsePath, type ParsedPath } from '../apps/mobile/src/navigation/paths';
import { APP_STATE_KEY, readWebState, type StoredWebState } from './web-storage';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const MOBILE = resolve(ROOT, 'apps/mobile');
const VITE_BIN = resolve(ROOT, 'node_modules/vite/bin/vite.js');
const BUNDLE_FILE = resolve(ROOT, 'packages/data/out/bundle.v1.json');

const TAB_LABEL = {
  today: 'Today',
  box: 'Box',
  raids: 'Raids',
  battle: 'Battle',
  chat: 'Chat',
  more: 'More',
} as const;

type TabKey = keyof typeof TAB_LABEL;

interface BundleShape {
  forms: Array<{
    id: string;
    released: boolean;
    fastMoves: string[];
    chargedMoves: string[];
  }>;
  bosses: Array<{ id: string; formId: string }>;
  events: Array<{ id: string }>;
}

function readBundle(): BundleShape {
  return JSON.parse(readFileSync(BUNDLE_FILE, 'utf8')) as BundleShape;
}

function validShareCode(bundle: BundleShape): string {
  const boss = bundle.bosses[0];
  const slotForm = bundle.forms.find((form) => form.released && form.fastMoves.length > 0 && form.chargedMoves.length > 0);
  if (!boss || !slotForm) throw new Error('the catalogue has no boss or released form for the share-code fixture');
  const result = {
    bossFormId: boss.formId,
    config: {
      preset: 'party_of_3',
      lobby: {
        players: 1,
        remote: false,
        friendship: 'none',
        partySize: 1,
        partyPower: false,
        megaFormId: null,
        megaLevel: 0,
        weather: 'none',
        dodge: 'none',
        remotePenalty: 0.9,
      },
      mode: 'max_dps',
      filters: { allowShadow: false, requireOwnedMoves: false, keepOneEach: false },
    },
    slots: [
      {
        formId: slotForm.id,
        levelX2: 80,
        fastMove: slotForm.fastMoves[0]!,
        chargedMove: slotForm.chargedMoves[0]!,
        ivs: { atk: 15, def: 15, sta: 15 },
      },
    ],
  } as unknown as PartyResult;
  return encodeParty(result).code;
}

interface RouteCase {
  path: string;
  kind: 'root' | 'route' | 'scan' | 'party';
  /** The canonical path after startup. Defaults to the input path. */
  expectedPath?: string;
  /** Expected tab after the screen settles. */
  tab?: TabKey;
  /** Expected tab straight from parsePath when a screen redirects (join does). */
  parseTab?: TabKey;
  /** Body text that must be visible before and after a reload. */
  mustShow?: string;
  why?: string;
}

function routeCases(bundle: BundleShape): RouteCase[] {
  const boss = bundle.bosses[0];
  const event = bundle.events[0];
  if (!boss || !event) throw new Error('the catalogue has no boss or event for the route matrix');
  return [
    // `/` is the public landing page in production. The app entry is `/today`;
    // `/demo` is the portfolio demo alias that skips first-run onboarding.
    { path: '/today', kind: 'root', tab: 'today' },
    { path: '/demo', kind: 'root', tab: 'today' },
    { path: '/box', kind: 'root', tab: 'box' },
    { path: '/raids', kind: 'root', tab: 'raids' },
    { path: '/battle', kind: 'root', tab: 'battle' },
    { path: '/chat', kind: 'root', tab: 'chat' },
    { path: '/more', kind: 'root', tab: 'more' },
    { path: '/types', kind: 'route', tab: 'battle' },
    { path: '/scans', kind: 'route', tab: 'box' },
    { path: '/dex', kind: 'route', tab: 'box' },
    { path: '/dex/25', kind: 'route', tab: 'box' },
    { path: '/data', kind: 'route', tab: 'more' },
    { path: '/pro', kind: 'route', tab: 'more' },
    { path: '/tools', kind: 'route', tab: 'more' },
    { path: '/tools/catch', kind: 'route', tab: 'more' },
    { path: '/tools/hunts', kind: 'route', tab: 'more' },
    { path: '/tools/trade', kind: 'route', tab: 'more' },
    { path: '/tools/search', kind: 'route', tab: 'more' },
    { path: '/tools/events', kind: 'route', tab: 'more' },
    { path: '/friends', kind: 'route', tab: 'more' },
    { path: '/meetups', kind: 'route', tab: 'more' },
    { path: '/relay', kind: 'route', tab: 'more' },
    { path: '/move', kind: 'route', tab: 'more' },
    { path: '/blog', kind: 'route', tab: 'more', mustShow: 'The save path', why: 'rendered post' },
    { path: '/raid-hub', kind: 'route', tab: 'raids' },
    { path: '/account', kind: 'route', tab: 'more' },
    { path: '/auth/callback', kind: 'route', tab: 'more' },
    { path: `/boss/${encodeURIComponent(boss.id)}`, kind: 'route', tab: 'raids' },
    { path: `/event/${encodeURIComponent(event.id)}`, kind: 'route', tab: 'today' },
    // A join link opens the room and writes a reloadable `/chat/:code` address,
    // so a refresh returns to the same room instead of the room list.
    { path: `/join/${encodeURIComponent('ABC 123')}`, kind: 'route', expectedPath: '/chat/ABC123', tab: 'chat', parseTab: 'raids' },
    { path: '/chat/ABC123', kind: 'route', tab: 'chat', why: 'room link' },
    { path: '/scan', kind: 'scan' },
    { path: `/party/${encodeURIComponent(validShareCode(bundle))}`, kind: 'party' },
  ];
}

function invalidCases(): RouteCase[] {
  return [
    // The app deliberately rewrites an invalid invite to Today.
    { path: '/party/not-a-real-code', kind: 'root', tab: 'today', expectedPath: '/today', why: 'invalid invite' },
    // These parse to Today but keep the original address. That is the current
    // parser contract; the matrix records it rather than hiding it.
    { path: '/join/', kind: 'root', tab: 'today', why: 'empty join code' },
    { path: '/dex/not-a-number', kind: 'root', tab: 'today', why: 'malformed dex id' },
    { path: '/nope', kind: 'root', tab: 'today', why: 'unknown path' },
  ];
}

function normalise(pathname: string): string {
  return pathname.replace(/\/+$/, '') || '/';
}

function sleep(ms: number): Promise<void> {
  return new Promise((done) => setTimeout(done, ms));
}

async function freePort(): Promise<number> {
  const server = createServer();
  await new Promise<void>((done, fail) => {
    server.once('error', fail);
    server.listen(0, '127.0.0.1', done);
  });
  const address = server.address();
  const port = typeof address === 'object' && address ? address.port : 0;
  await new Promise<void>((done) => server.close(() => done()));
  if (!port) throw new Error('could not find a free port for Vite');
  return port;
}

function startVite(port: number): { child: ChildProcess; output: () => string } {
  let log = '';
  const child = spawn(
    process.execPath,
    [VITE_BIN, '--host', '127.0.0.1', '--port', String(port), '--strictPort'],
    {
      cwd: MOBILE,
      env: { ...process.env, BROWSER: 'none', CI: '1' },
      stdio: ['ignore', 'pipe', 'pipe'],
      detached: process.platform !== 'win32',
    },
  );
  child.stdout?.on('data', (chunk: Buffer) => {
    log += chunk.toString();
  });
  child.stderr?.on('data', (chunk: Buffer) => {
    log += chunk.toString();
  });
  return { child, output: () => log };
}

async function waitForVite(origin: string, child: ChildProcess, output: () => string): Promise<void> {
  for (let attempt = 0; attempt < 160; attempt += 1) {
    if (child.exitCode !== null) {
      throw new Error(`Vite exited with ${child.exitCode}:\n${output().slice(-2000)}`);
    }
    try {
      const response = await fetch(origin, { redirect: 'manual' });
      if (response.ok || response.status === 304) return;
    } catch {
      // Not listening yet.
    }
    await sleep(250);
  }
  throw new Error(`Vite did not answer at ${origin}:\n${output().slice(-2000)}`);
}

function stopVite(child: ChildProcess): void {
  if (child.exitCode !== null || !child.pid) return;
  if (process.platform === 'win32') {
    spawnSync('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
  } else {
    try {
      process.kill(-child.pid, 'SIGTERM');
    } catch {
      try {
        child.kill('SIGTERM');
      } catch {
        // The process is already gone.
      }
    }
  }
}

const SNAPSHOT = {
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
    profile: { displayName: 'Route Matrix' },
  },
};

interface Captured {
  pageErrors: string[];
  consoleErrors: string[];
}

function capture(page: Page): Captured {
  const pageErrors: string[] = [];
  const consoleErrors: string[] = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });
  return { pageErrors, consoleErrors };
}

/** Vite dev noise that is not an app failure. */
function isExpectedConsole(message: string): boolean {
  return (
    /Failed to load resource: the server responded with a status of 404/.test(message) ||
    /WebSocket connection to .* failed/.test(message) ||
    /net::ERR_/.test(message) ||
    /ResizeObserver loop/.test(message)
  );
}

async function waitForShell(page: Page, path: string): Promise<void> {
  await page.waitForFunction(
    () => document.documentElement.dataset.appReady === '1',
    undefined,
    { timeout: 60_000 },
  );
  // Lazy screens resolve after the shell marker. A screen stuck on the
  // Suspense fallback is a route failure, not a pass.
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
    throw new Error(`${path}: the screen stayed on the loading fallback`);
  }
  await page.waitForTimeout(100);
}

async function assertNoAppError(page: Page, path: string): Promise<void> {
  const count = await page.getByText('Something went wrong', { exact: true }).count();
  if (count > 0) throw new Error(`${path}: the app error boundary is visible`);
}

async function selectedTab(page: Page): Promise<string> {
  const tabs = page.locator('[role="tab"][aria-selected="true"]');
  const count = await tabs.count();
  if (count !== 1) throw new Error(`expected one selected tab, found ${count}`);
  return (await tabs.first().getAttribute('aria-label')) ?? '';
}

async function checkPath(page: Page, testCase: RouteCase): Promise<void> {
  const expected = testCase.expectedPath ?? testCase.path;
  const expectedNorm = normalise(expected);
  // The join flow opens the room asynchronously and then writes /chat. Give a
  // deliberate redirect a moment before treating the old address as a failure.
  try {
    await page.waitForFunction(
      (want) => (location.pathname.replace(/\/+$/, '') || '/') === want,
      expectedNorm,
      { timeout: 10_000 },
    );
  } catch {
    // The comparison below reports the exact address that was left behind.
  }
  const current = normalise(new URL(page.url()).pathname);
  if (current !== expectedNorm) {
    throw new Error(`expected path ${expected}, found ${current}`);
  }
  await assertNoAppError(page, testCase.path);
  if (testCase.path === '/demo' && (await page.getByRole('dialog').count()) > 0) {
    throw new Error('the first-run onboarding dialog opened on the demo entry');
  }
  if (testCase.kind === 'scan') {
    const dialog = page.getByRole('dialog', { name: 'Auto IV' });
    if ((await dialog.count()) !== 1) throw new Error('the Auto IV dialog is not open');
    if ((await page.locator('[role="tab"]').count()) !== 0) throw new Error('the tab bar is visible under the scan dialog');
    return;
  }
  if (testCase.kind === 'party') {
    if ((await page.getByText('Shared party', { exact: true }).count()) === 0) {
      throw new Error('the shared-party sheet is not open');
    }
    if ((await page.locator('[role="tab"]').count()) !== 0) throw new Error('the tab bar is visible under the shared-party sheet');
    return;
  }
  if (!testCase.tab) throw new Error('a non-modal route has no expected tab');
  const label = await selectedTab(page);
  if (!label.startsWith(TAB_LABEL[testCase.tab])) {
    throw new Error(`expected the ${TAB_LABEL[testCase.tab]} tab, found “${label}”`);
  }
  if (testCase.mustShow) {
    const body = await page.locator('body').innerText();
    if (!body.includes(testCase.mustShow)) {
      throw new Error(`the page does not show “${testCase.mustShow}”`);
    }
  }
  if (testCase.path.startsWith('/chat/')) {
    const code = testCase.path.split('/').pop() ?? '';
    try {
      await page.waitForFunction(
        (want) => document.body.innerText.includes(`Room ${want}`),
        code,
        { timeout: 10_000 },
      );
    } catch {
      throw new Error(`the room ${code} did not open after reload`);
    }
  }
}

interface DemoState extends StoredWebState {
  parties?: unknown[];
  scans?: unknown[];
}

async function runCase(browser: Browser, origin: string, testCase: RouteCase): Promise<void> {
  const context: BrowserContext = await browser.newContext({ viewport: { width: 420, height: 900 }, locale: 'en-US' });
  // `/demo` opens with no stored state, like a first-time portfolio visitor:
  // the app must seed the sample box, skip onboarding and save the result.
  const isDemo = testCase.path === '/demo';
  if (!isDemo) {
    await context.addInitScript(
      ({ key, state }) => {
        try {
          if (sessionStorage.getItem('route-matrix-seeded') === '1') return;
          sessionStorage.setItem('route-matrix-seeded', '1');
          localStorage.setItem(key, JSON.stringify(state));
        } catch {
          // The assertion below reports a shell that never starts.
        }
      },
      { key: APP_STATE_KEY, state: SNAPSHOT },
    );
  }
  const page = await context.newPage();
  const captured = capture(page);
  try {
    await page.goto(origin + testCase.path, { waitUntil: 'domcontentloaded' });
    await waitForShell(page, testCase.path);
    await checkPath(page, testCase);
    if (isDemo) {
      let saved: DemoState | null = null;
      for (let attempt = 0; attempt < 100; attempt++) {
        saved = (await readWebState(page)) as DemoState | null;
        if (
          saved?.settings?.onboardingDone === true &&
          saved.box?.length === 24 &&
          saved.parties?.length === 2 &&
          saved.scans?.length === 3
        ) break;
        await page.waitForTimeout(100);
      }
      if (saved?.settings?.onboardingDone !== true) {
        throw new Error('the demo entry did not skip first-run onboarding');
      }
      if (saved.box?.length !== 24 || saved.parties?.length !== 2 || saved.scans?.length !== 3) {
        throw new Error('the demo entry did not seed 24 Pokémon, 2 saved parties and 3 scan records');
      }
    }
    await page.reload({ waitUntil: 'domcontentloaded' });
    await waitForShell(page, testCase.path);
    await checkPath(page, testCase);

    if (testCase.path === '/chat/ABC123') {
      await page.getByRole('button', { name: 'Back to chat rooms' }).click();
      await page.waitForFunction(() => location.pathname === '/chat', undefined, { timeout: 10_000 });
      if ((await page.getByRole('button', { name: 'Back to chat rooms' }).count()) > 0) {
        throw new Error('the room stayed open after the back button');
      }
      await page.reload({ waitUntil: 'domcontentloaded' });
      await waitForShell(page, '/chat');
      if ((await page.getByRole('button', { name: 'Back to chat rooms' }).count()) > 0) {
        throw new Error('the closed room reopened after reload');
      }
    }

    const realConsole = captured.consoleErrors.filter((message) => !isExpectedConsole(message));
    if (captured.pageErrors.length > 0) {
      throw new Error(`page error: ${captured.pageErrors.join(' | ')}`);
    }
    if (realConsole.length > 0) {
      throw new Error(`console error: ${realConsole.join(' | ')}`);
    }
  } catch (error) {
    const consoleText = captured.consoleErrors.length > 0 ? `\n  console: ${captured.consoleErrors.join(' | ')}` : '';
    throw new Error(
      `${testCase.path}${testCase.why ? ` (${testCase.why})` : ''}: ${error instanceof Error ? error.message : String(error)}${consoleText}`,
    );
  } finally {
    await context.close();
  }
}

function expectedForUnit(path: string, key: string): ParsedPath {
  return parsePath(path, key);
}

async function main(): Promise<void> {
  const bundle = readBundle();
  const cases = [...routeCases(bundle), ...invalidCases()];

  // The parser is the expected truth; catch a route the browser matrix forgot.
  for (const testCase of cases) {
    const parsed = expectedForUnit(testCase.path, (name) => `route:${name}`);
    if (testCase.kind === 'scan' && parsed.modal !== 'scan') {
      throw new Error(`${testCase.path}: parsePath does not mark the scan modal`);
    }
    if (testCase.kind === 'party' && !parsed.inviteCode) {
      throw new Error(`${testCase.path}: parsePath does not return an invite code`);
    }
    const parseTab = testCase.parseTab ?? testCase.tab;
    if (parseTab && parsed.tab !== parseTab) {
      throw new Error(`${testCase.path}: parsePath opens ${parsed.tab}, the matrix expects ${parseTab}`);
    }
  }

  const port = await freePort();
  const origin = `http://127.0.0.1:${port}`;
  const server = startVite(port);
  let browser: Browser | null = null;
  const failures: string[] = [];
  try {
    await waitForVite(origin, server.child, server.output);
    browser = await chromium.launch({ headless: true });
    console.log(`route matrix: ${cases.length} cases against ${origin}`);
    for (const testCase of cases) {
      try {
        await runCase(browser, origin, testCase);
        console.log(`  PASS ${testCase.path}${testCase.why ? ` (${testCase.why})` : ''}`);
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        failures.push(message);
        console.log(`  FAIL ${message}`);
      }
    }
  } finally {
    await browser?.close();
    stopVite(server.child);
  }

  if (failures.length > 0) {
    console.error(`\n${failures.length} route check(s) failed:`);
    for (const failure of failures) console.error(`- ${failure}`);
    process.exitCode = 1;
    return;
  }
  console.log(`\nAll ${cases.length} route checks passed (initial load and reload).`);
}

void main().catch((error) => {
  console.error(error instanceof Error ? error.stack ?? error.message : String(error));
  process.exitCode = 1;
});
