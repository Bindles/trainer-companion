/**
 * Post-deploy smoke test for the production web build.
 *
 * The deployed app is a static SPA behind a Worker that also answers
 * `/api/health` and `/api/me`. A build can pass every local test and still be
 * broken in one of the ways this checks:
 *
 *   landing     `/` serves the portfolio landing page, not the app shell
 *   routes      an extensionless client route returns the SPA shell, not a 307
 *               to `/` and not a host 404
 *   assets      a hashed JS script named by index.html is really served, and an
 *               unknown asset is a real 404 instead of the SPA fallback
 *   worker      health answers JSON, signed-out same-origin `/api/me` is 401,
 *               and a foreign origin is 403
 *   service     /sw.js is present (the offline shell depends on it)
 *
 * Redirects are requested with `redirect: 'manual'` on purpose: following a
 * 307 would turn a broken deep link into a healthy-looking 200 at `/`.
 *
 * Run it with `npm run smoke:prod` (or `--json` for machine output). It uses
 * the global fetch; there is no new dependency and it does not write anything.
 */

export const PRODUCTION_URL = 'https://trainer-companion-wjxl2c.freebuff.site';

/** Every app route in the smoke list; the deployment must answer each with the SPA shell. */
export const SMOKE_ROUTES = [
  '/today',
  '/demo',
  '/box',
  '/raids',
  '/battle',
  '/chat',
  '/more',
  '/friends',
  '/meetups',
  '/relay',
  '/raid-hub',
  '/join/ABC123',
  '/scan',
  '/tools',
  '/tools/events',
  '/dex/25',
  '/account',
  '/auth/callback',
  '/move',
] as const;

export interface SmokeCheck {
  name: string;
  ok: boolean;
  detail: string;
  ms: number;
}

export interface SmokeResult {
  ok: boolean;
  checks: SmokeCheck[];
}

export interface SmokeOptions {
  fetchImpl?: typeof fetch;
  /** Per-request timeout. The production gate uses ten seconds. */
  timeoutMs?: number;
}

const HTML_MARKER = 'id="root"';
const LANDING_MARKER = 'data-site="trainer-companion"';
const FOREIGN_ORIGIN = 'https://smoke.invalid';
const MISSING_ASSET = '/assets/nope-000.js';

function passed(name: string, detail: string, ms: number): SmokeCheck {
  return { name, ok: true, detail, ms };
}

function failed(name: string, detail: string, ms: number): SmokeCheck {
  return { name, ok: false, detail, ms };
}

/**
 * Accept only an http(s) origin. The smoke test talks to one deployment, so a
 * path or query in the argument is dropped rather than silently prefixed to
 * every route.
 */
export function normalizeBaseUrl(raw: string): string | null {
  try {
    const url = new URL(raw.trim());
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    return url.origin;
  } catch {
    return null;
  }
}

interface RequestResult {
  response: Response | null;
  error: string | null;
  ms: number;
}

async function request(
  fetchImpl: typeof fetch,
  url: string,
  init: RequestInit,
  timeoutMs: number,
): Promise<RequestResult> {
  const started = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetchImpl(url, { ...init, signal: controller.signal });
    return { response, error: null, ms: Date.now() - started };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return {
      response: null,
      error: message.trim().slice(0, 160) || 'request failed',
      ms: Date.now() - started,
    };
  } finally {
    clearTimeout(timer);
  }
}

function contentType(response: Response): string {
  return (response.headers.get('content-type') ?? '').toLowerCase();
}

/** The first hashed module script named by the shell. */
export function firstScriptAsset(html: string): string | null {
  const match = /<script[^>]*\bsrc="([^"]+\.js)"/i.exec(html);
  return match?.[1]?.trim() || null;
}

interface RouteResult {
  check: SmokeCheck;
  body: string | null;
}

async function fetchLanding(
  fetchImpl: typeof fetch,
  origin: string,
  timeoutMs: number,
): Promise<SmokeCheck> {
  const name = 'route / (landing)';
  const result = await request(
    fetchImpl,
    `${origin}/`,
    { redirect: 'manual', headers: { Accept: 'text/html' } },
    timeoutMs,
  );
  if (!result.response) {
    return failed(name, `network error: ${result.error}`, result.ms);
  }
  const response = result.response;
  if (response.status !== 200) {
    const location = response.headers.get('location');
    return failed(name, `${response.status}${location ? ` → ${location}` : ''}`, result.ms);
  }
  const type = contentType(response);
  if (!type.includes('text/html')) {
    return failed(name, `200 ${type || 'without a content type'}`, result.ms);
  }
  let body: string;
  try {
    body = await response.text();
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return failed(name, `200 text/html · body read failed: ${message}`, result.ms);
  }
  if (!body.includes(LANDING_MARKER)) {
    return failed(name, '200 text/html · no landing marker', result.ms);
  }
  return passed(name, '200 text/html · landing marker present', result.ms);
}

async function fetchRoute(
  fetchImpl: typeof fetch,
  origin: string,
  path: string,
  timeoutMs: number,
): Promise<RouteResult> {
  const name = `route ${path}`;
  const result = await request(
    fetchImpl,
    `${origin}${path}`,
    { redirect: 'manual', headers: { Accept: 'text/html' } },
    timeoutMs,
  );
  if (!result.response) {
    return { check: failed(name, `network error: ${result.error}`, result.ms), body: null };
  }
  const response = result.response;
  if (response.status !== 200) {
    const location = response.headers.get('location');
    return {
      check: failed(name, `${response.status}${location ? ` → ${location}` : ''}`, result.ms),
      body: null,
    };
  }
  const type = contentType(response);
  if (!type.includes('text/html')) {
    return { check: failed(name, `200 ${type || 'without a content type'}`, result.ms), body: null };
  }
  let body: string;
  try {
    body = await response.text();
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { check: failed(name, `200 text/html · body read failed: ${message}`, result.ms), body: null };
  }
  if (!body.includes(HTML_MARKER)) {
    return { check: failed(name, '200 text/html · no id="root" shell', result.ms), body };
  }
  return { check: passed(name, '200 text/html · root present', result.ms), body };
}

async function checkHealth(
  fetchImpl: typeof fetch,
  origin: string,
  timeoutMs: number,
): Promise<SmokeCheck> {
  const name = 'api health';
  const result = await request(fetchImpl, `${origin}/api/health`, {}, timeoutMs);
  if (!result.response) return failed(name, `network error: ${result.error}`, result.ms);
  const response = result.response;
  if (response.status !== 200) return failed(name, String(response.status), result.ms);
  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    return failed(name, '200 · invalid JSON', result.ms);
  }
  const record = payload && typeof payload === 'object' ? (payload as Record<string, unknown>) : null;
  if (!record || record.ok !== true || record.app !== 'trainer-companion') {
    return failed(
      name,
      `200 JSON · ok=${String(record?.ok)} app=${String(record?.app)}`,
      result.ms,
    );
  }
  return passed(name, '200 JSON · trainer-companion', result.ms);
}

async function checkAsset(
  fetchImpl: typeof fetch,
  origin: string,
  asset: string | null,
  timeoutMs: number,
): Promise<SmokeCheck> {
  const name = 'hashed script asset';
  if (!asset) return failed(name, 'index.html names no .js script', 0);
  const result = await request(
    fetchImpl,
    new URL(asset, `${origin}/`).href,
    { redirect: 'manual' },
    timeoutMs,
  );
  if (!result.response) return failed(name, `network error: ${result.error}`, result.ms);
  const response = result.response;
  if (response.status !== 200) {
    return failed(name, `${asset} → ${response.status}`, result.ms);
  }
  const type = contentType(response);
  if (!type.includes('javascript') && !type.includes('ecmascript')) {
    return failed(name, `${asset} → 200 ${type || 'without a content type'}`, result.ms);
  }
  return passed(name, `${asset} → 200 ${type}`, result.ms);
}

async function checkServiceWorker(
  fetchImpl: typeof fetch,
  origin: string,
  timeoutMs: number,
): Promise<SmokeCheck> {
  const name = 'service worker';
  const result = await request(fetchImpl, `${origin}/sw.js`, { redirect: 'manual' }, timeoutMs);
  if (!result.response) return failed(name, `network error: ${result.error}`, result.ms);
  const response = result.response;
  if (response.status !== 200) return failed(name, `sw.js → ${response.status}`, result.ms);
  return passed(name, 'sw.js → 200', result.ms);
}

async function checkSessionGate(
  fetchImpl: typeof fetch,
  origin: string,
  foreign: boolean,
  timeoutMs: number,
): Promise<SmokeCheck> {
  const name = foreign ? 'api me foreign-origin' : 'api me same-origin';
  const expected = foreign ? 403 : 401;
  const result = await request(
    fetchImpl,
    `${origin}/api/me`,
    {
      redirect: 'manual',
      headers: {
        Origin: foreign ? FOREIGN_ORIGIN : origin,
        'Sec-Fetch-Site': foreign ? 'cross-site' : 'same-origin',
      },
    },
    timeoutMs,
  );
  if (!result.response) return failed(name, `network error: ${result.error}`, result.ms);
  const status = result.response.status;
  if (status !== expected) return failed(name, `${status} (expected ${expected})`, result.ms);
  return passed(name, String(status), result.ms);
}

async function checkMissingAsset(
  fetchImpl: typeof fetch,
  origin: string,
  timeoutMs: number,
): Promise<SmokeCheck> {
  const name = 'unknown asset is a real 404';
  const result = await request(fetchImpl, `${origin}${MISSING_ASSET}`, { redirect: 'manual' }, timeoutMs);
  if (!result.response) return failed(name, `network error: ${result.error}`, result.ms);
  const response = result.response;
  if (response.status !== 404) {
    return failed(name, `${MISSING_ASSET} → ${response.status} (expected 404)`, result.ms);
  }
  const type = contentType(response);
  if (type.includes('text/html')) {
    return failed(name, `${MISSING_ASSET} → 404 text/html · SPA fallback served for an asset`, result.ms);
  }
  return passed(name, `${MISSING_ASSET} → 404`, result.ms);
}

/**
 * Run every production check. It never throws for a network or HTTP failure:
 * each becomes a failed check, so one bad route does not hide the rest.
 */
export async function checkProduction(
  baseUrl: string,
  options: SmokeOptions = {},
): Promise<SmokeResult> {
  const origin = normalizeBaseUrl(baseUrl);
  if (!origin) {
    return {
      ok: false,
      checks: [failed('base URL', `invalid http(s) URL: ${baseUrl}`, 0)],
    };
  }

  const fetchImpl = options.fetchImpl ?? fetch;
  const timeoutMs = options.timeoutMs ?? 10_000;
  const checks: SmokeCheck[] = [];

  // `/` is the portfolio landing page. The app shell at `/today` supplies the
  // hashed script asset that proves the built app was deployed too.
  checks.push(await fetchLanding(fetchImpl, origin, timeoutMs));
  const shell = await fetchRoute(fetchImpl, origin, SMOKE_ROUTES[0], timeoutMs);
  checks.push(shell.check);
  const asset = shell.body ? firstScriptAsset(shell.body) : null;

  const rest = await Promise.all([
    ...SMOKE_ROUTES.slice(1).map((path) => fetchRoute(fetchImpl, origin, path, timeoutMs)),
    checkHealth(fetchImpl, origin, timeoutMs),
    checkAsset(fetchImpl, origin, asset, timeoutMs),
    checkServiceWorker(fetchImpl, origin, timeoutMs),
    checkSessionGate(fetchImpl, origin, false, timeoutMs),
    checkSessionGate(fetchImpl, origin, true, timeoutMs),
    checkMissingAsset(fetchImpl, origin, timeoutMs),
  ]);
  for (const result of rest) {
    checks.push('check' in result ? result.check : result);
  }

  return { ok: checks.every((check) => check.ok), checks };
}

interface CliOptions {
  baseUrl: string;
  json: boolean;
}

function parseArgs(args: string[]): CliOptions {
  const json = args.includes('--json');
  const unknown = args.filter((arg) => arg.startsWith('--') && arg !== '--json');
  if (unknown.length > 0) {
    throw new Error(`unknown option: ${unknown.join(', ')}`);
  }
  const positional = args.filter((arg) => !arg.startsWith('--'));
  if (positional.length > 1) {
    throw new Error(`expected one base URL, got: ${positional.join(', ')}`);
  }
  return {
    baseUrl: positional[0] ?? process.env.SMOKE_BASE_URL ?? PRODUCTION_URL,
    json,
  };
}

async function main(): Promise<void> {
  const options = parseArgs(process.argv.slice(2));
  const result = await checkProduction(options.baseUrl);

  if (options.json) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    console.log('\nTrainer Companion production smoke');
    console.log(`Base: ${normalizeBaseUrl(options.baseUrl) ?? options.baseUrl}\n`);
    for (const check of result.checks) {
      const verdict = check.ok ? 'PASS' : 'FAIL';
      console.log(`${verdict}  ${check.name} — ${check.detail} (${check.ms} ms)`);
    }
    const failures = result.checks.filter((check) => !check.ok);
    console.log(
      `\n${result.checks.length - failures.length}/${result.checks.length} checks passed.`,
    );
    if (failures.length > 0) {
      console.error('\nFailures:');
      for (const failure of failures) console.error(`- ${failure.name}: ${failure.detail}`);
    }
  }

  process.exitCode = result.ok ? 0 : 1;
  // Drain stdout before exiting so a piped run cannot lose the last lines.
  await new Promise<void>((resolve) => process.stdout.write('', () => resolve()));
  process.exit(process.exitCode);
}

// Only the CLI runs here; importing the module from a test must have no effect.
const entry = process.argv[1]?.replace(/\\/g, '/') ?? '';
const invokedDirectly =
  entry.endsWith('/scripts/smoke-production.ts') || entry.endsWith('/scripts/smoke-production.js');

if (invokedDirectly) {
  void main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
}
