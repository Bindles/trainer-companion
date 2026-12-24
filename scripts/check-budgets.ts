/**
 * Fails when the shipped payload grows past its budget.
 *
 * Run after `npm --workspace @pt/mobile run web:build` and `npm test` (which
 * builds and copies the catalogue). `npm run perf:budget` runs the engine
 * benchmark and this check in the same order CI does.
 */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { gzipSync } from 'node:zlib';
import { AUTH_MARKER, hasScriptExtension } from '../apps/mobile/plugins/authChunks.js';
import { PERFORMANCE_BUDGETS } from './performance-budgets.js';

const root = process.cwd();
const KiB = 1024;

const checks: Array<{ name: string; ok: boolean; detail: string }> = [];

function check(name: string, ok: boolean, detail: string): void {
  checks.push({ name, ok, detail });
}

function gzipBytes(buffer: Buffer): number {
  return gzipSync(buffer, { level: 9 }).byteLength;
}

function formatKib(bytes: number): string {
  return `${(bytes / KiB).toFixed(1)} KiB`;
}

function scriptFiles(dir: string): string[] {
  if (!existsSync(dir)) return [];
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...scriptFiles(path));
    else if (entry.isFile() && hasScriptExtension(entry.name)) out.push(path);
  }
  return out;
}

const distDir = join(root, 'apps', 'mobile', 'dist');
const ocrPrefix = join(distDir, 'ocr') + sep;
const scripts = scriptFiles(distDir).filter((path) => !path.startsWith(ocrPrefix));
if (scripts.length === 0) {
  check(
    'Web build exists',
    false,
    `no app JS in ${relative(root, distDir)}; run npm --workspace @pt/mobile run web:build first`,
  );
} else {
  const sizes = scripts.map((path) => ({ path, gzip: gzipBytes(readFileSync(path)) }));
  const total = sizes.reduce((sum, asset) => sum + asset.gzip, 0);
  const largest = sizes.reduce((max, asset) => (asset.gzip > max.gzip ? asset : max));
  const web = PERFORMANCE_BUDGETS.web;
  check(
    'Web JS total gzip',
    total <= web.totalJsGzipKib * KiB,
    `${formatKib(total)} / ${web.totalJsGzipKib} KiB across ${scripts.length} chunk${scripts.length === 1 ? '' : 's'}`,
  );
  check(
    'Largest web JS chunk',
    largest.gzip <= web.largestJsGzipKib * KiB,
    `${formatKib(largest.gzip)} (${relative(root, largest.path)}) / ${web.largestJsGzipKib} KiB`,
  );

  // Optional auth must not creep back into the first request. The entry HTML
  // names the scripts the browser loads before the shell renders; none of them
  // may contain GoTrue/Supabase. The lazy auth chunk is reported separately so
  // the saving is visible, not just hidden inside a larger total.
  const htmlPath = join(distDir, 'index.html');
  const entryUrls = existsSync(htmlPath)
    ? [...readFileSync(htmlPath, 'utf8').matchAll(/<script[^>]+src="([^"]+)"/g)].map(
        (match) => match[1]!,
      )
    : [];
  const entryScripts = entryUrls
    .map((url) => join(distDir, url.replace(/^\//, '')))
    .filter((path) => existsSync(path));
  const entryHasSupabase = entryScripts.some((path) =>
    /gotrue|supabase-js|supabase\.gotrue/.test(readFileSync(path, 'utf8')),
  );
  const authChunks = scripts.filter((path) => AUTH_MARKER.test(readFileSync(path, 'utf8')));
  check(
    'Optional auth stays off the startup entry',
    entryScripts.length > 0 && !entryHasSupabase && authChunks.length > 0,
    entryHasSupabase
      ? 'the entry script still contains Supabase/GoTrue'
      : authChunks.length === 0
        ? 'no lazy auth chunk found'
        : `${authChunks.map((path) => formatKib(gzipBytes(readFileSync(path)))).join(', ')} in lazy auth only`,
  );

  // Repeat visits are only cheap if the service worker already holds every
  // script the app can ask for: a missing entry means a network round trip on
  // the first screen that touches it. `measure-startup.ts` proves the same
  // thing live, but this check also runs where no browser is installed.
  const swPath = join(distDir, 'sw.js');
  if (!existsSync(swPath)) {
    check('Service worker precache', false, 'missing dist/sw.js; run npm --workspace @pt/mobile run web:build');
  } else {
    const sw = readFileSync(swPath, 'utf8');
    // The worker cannot precache itself, and the browser fetches it separately.
    const authUrls = new Set(
      authChunks.map((path) => `/${relative(distDir, path).split(sep).join('/')}`),
    );
    const appScripts = scripts
      .filter((path) => path !== swPath)
      .map((path) => `/${relative(distDir, path).split(sep).join('/')}`)
      .filter((url) => !authUrls.has(url));
    // The brotli twin is a host-side variant, never fetched by the app, so the
    // worker only precaches the JSON URL.
    const payloadUrls = cataloguePayloads()
      .filter((name) => name.endsWith('.json'))
      .map((name) => `/assets/${name}`);
    const required = ['/shell/index.html', ...appScripts, ...payloadUrls];
    const missing = required.filter((url) => !sw.includes(`"${url}"`));
    check(
      'Service worker precaches the shell, app JS and catalogue',
      missing.length === 0,
      missing.length === 0
        ? `${required.length} files, repeat visits need neither app JS nor the catalogue from the network`
        : `not precached: ${missing.join(', ')}`,
    );
    const precacheMatch = /const PRECACHE = (\[[\s\S]*?\]);/.exec(sw);
    const precache = precacheMatch ? (JSON.parse(precacheMatch[1]!) as string[]) : [];
    const authCacheMatch = /const AUTH_CHUNKS = (\[[\s\S]*?\]);/.exec(sw);
    const authCache = authCacheMatch ? (JSON.parse(authCacheMatch[1]!) as string[]) : [];
    const leaked = [...authUrls].filter((url) => precache.includes(url));
    const notCachedOnDemand = [...authUrls].filter((url) => !authCache.includes(url));
    check(
      'Optional auth excluded from the precache',
      leaked.length === 0 && notCachedOnDemand.length === 0,
      leaked.length > 0
        ? `precached optional auth: ${leaked.join(', ')}`
        : notCachedOnDemand.length > 0
          ? `auth chunk is not marked cache-on-demand: ${notCachedOnDemand.join(', ')}`
          : 'sign-in/chat chunks download only when requested, then cache on demand',
    );
  }

  // The catalogue is a separate payload now, so it needs its own shipped-size
  // check: the entry chunk must not quietly take it back.
  const payloads = cataloguePayloads();
  const brotli = payloads.find((name) => name.endsWith('.br'));
  const plain = payloads.find((name) => name.endsWith('.json'));
  check(
    'Catalogue payload shipped',
    Boolean(brotli && plain),
    brotli && plain
      ? `dist/assets/${plain} and dist/assets/${brotli}`
      : 'missing dist/assets/bundle.v1-*.{json,br}; run npm --workspace @pt/mobile run web:build',
  );
  if (brotli) {
    const bytes = statSync(join(distDir, 'assets', brotli)).size;
    check(
      'Catalogue brotli payload',
      bytes <= PERFORMANCE_BUDGETS.catalogue.brotliKib * KiB,
      `${formatKib(bytes)} (brotli) / ${PERFORMANCE_BUDGETS.catalogue.brotliKib} KiB`,
    );
  }
}

/** The hashed catalogue assets Vite emitted for the web build. */
function cataloguePayloads(): string[] {
  const assets = join(distDir, 'assets');
  if (!existsSync(assets)) return [];
  return readdirSync(assets).filter((name) => /^bundle\.v1.*\.(json|br)$/.test(name));
}

const sourceBundlePath = join(root, 'packages', 'data', 'out', 'bundle.v1.json');
const shippedBundlePath = join(root, 'apps', 'mobile', 'assets', 'bundle.v1.json');
if (!existsSync(sourceBundlePath)) {
  check(
    'Catalogue build exists',
    false,
    `missing ${relative(root, sourceBundlePath)}; run npm run build:bundle first`,
  );
} else if (!existsSync(shippedBundlePath)) {
  check(
    'Shipped catalogue exists',
    false,
    `missing ${relative(root, shippedBundlePath)}; run npm run build:bundle first`,
  );
} else {
  const source = readFileSync(sourceBundlePath);
  const shipped = readFileSync(shippedBundlePath);
  const matches = source.equals(shipped);
  check(
    'Catalogue copy matches build',
    matches,
    matches
      ? relative(root, shippedBundlePath)
      : `${relative(root, shippedBundlePath)} differs from ${relative(root, sourceBundlePath)}; run npm run build:bundle`,
  );
  const gzip = gzipBytes(shipped);
  check(
    'Catalogue gzip',
    gzip <= PERFORMANCE_BUDGETS.catalogue.gzipKib * KiB,
    `${formatKib(gzip)} / ${PERFORMANCE_BUDGETS.catalogue.gzipKib} KiB`,
  );
}

console.log('\nTrainer Companion — performance budgets\n');
for (const row of checks) console.log(`${row.ok ? 'PASS' : 'FAIL'}  ${row.name} — ${row.detail}`);
const failures = checks.filter((row) => !row.ok);
console.log(`\n${checks.length - failures.length}/${checks.length} checks passed.`);

if (failures.length > 0) {
  console.error('\nFailures:');
  for (const failure of failures) console.error(`- ${failure.name}: ${failure.detail}`);
  process.exit(1);
}
