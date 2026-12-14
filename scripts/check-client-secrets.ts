/**
 * Fail a build when a server-side secret reached the shipped client.
 *
 * The scan covers the built web bundle (`apps/mobile/dist`), the native source
 * that ships in the app, and the shared app source. It looks for secret *values*
 * and for service-role JWT claims. A bare `service_role` word is not reported:
 * the relay guard in `src/chat/relay-config.ts` uses that word to reject a bad
 * key, and reporting it would make the gate noisy without catching a leak.
 *
 * Run from the repository root after a web build:
 *   bun scripts/check-client-secrets.ts
 * CI runs the same file through tsx.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { extname, join, relative, resolve } from 'node:path';

const ROOT = resolve(process.cwd());
const MAX_FILE_BYTES = 5 * 1024 * 1024;

const TEXT_EXTENSIONS = new Set([
  '.js',
  '.jsx',
  '.mjs',
  '.cjs',
  '.ts',
  '.tsx',
  '.json',
  '.html',
  '.css',
  '.map',
  '.txt',
  '.kt',
  '.java',
  '.swift',
  '.m',
  '.mm',
  '.h',
  '.plist',
  '.gradle',
  '.properties',
  '.xml',
]);

const SKIP_DIRECTORIES = new Set([
  'node_modules',
  '.git',
  'build',
  '.gradle',
  'Pods',
  'DerivedData',
  'coverage',
]);

/**
 * `service_role` is matched as a decoded JWT claim or an environment
 * assignment, not as a free-floating word. `SUPABASE_SERVICE` is matched only
 * when it carries a value. Public keys (`sb_publishable_…`, legacy `anon` JWTs)
 * do not match.
 */
const PATTERNS: Array<{ label: string; regex: RegExp }> = [
  { label: 'Supabase secret key', regex: /\bsb_secret_[A-Za-z0-9._-]{8,}/g },
  {
    label: 'Supabase service-role env value',
    regex: /\bSUPABASE_SERVICE[A-Z0-9_]*\s*[:=]\s*["']?[A-Za-z0-9._-]{12,}/g,
  },
  { label: 'Stripe live key', regex: /\bsk_live_[A-Za-z0-9]{8,}/g },
  { label: 'GitHub personal access token', regex: /\bghp_[A-Za-z0-9]{20,}/g },
  {
    label: 'Private key block',
    regex: /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/g,
  },
];

const JWT = /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g;

interface Hit {
  file: string;
  line: number;
  column: number;
  label: string;
}

interface ScanRoot {
  path: string;
  /** `dist` also carries the OCR language packs and WASM; only scan text. */
  textOnly: boolean;
  required: boolean;
}

const ROOTS: ScanRoot[] = [
  { path: 'apps/mobile/dist', textOnly: true, required: true },
  { path: 'apps/mobile/android', textOnly: false, required: false },
  { path: 'apps/mobile/ios', textOnly: false, required: false },
  { path: 'apps/mobile/plugins', textOnly: false, required: false },
  { path: 'apps/mobile/src', textOnly: false, required: false },
  { path: 'modules/vision-ocr', textOnly: false, required: false },
];

function relativePath(file: string): string {
  return relative(ROOT, file).replace(/\\/g, '/');
}

function isSkippedDirectory(name: string): boolean {
  return SKIP_DIRECTORIES.has(name);
}

function isSkippedPath(file: string): boolean {
  const path = relativePath(file);
  if (path.includes('/test/') || path.includes('/__tests__/')) return true;
  if (/\.(test|spec)\.[^.]+$/.test(path)) return true;
  // Documentation and test fixtures do not ship in the client.
  if (/\.(md|markdown)$/i.test(path)) return true;
  // The OCR language packs and WASM are not JavaScript we ship.
  if (path.startsWith('apps/mobile/dist/ocr/')) return true;
  return false;
}

function collectFiles(directory: string, textOnly: boolean, files: string[]): void {
  let entries;
  try {
    entries = readdirSync(directory, { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    const full = join(directory, entry.name);
    if (entry.isSymbolicLink()) continue;
    if (entry.isDirectory()) {
      if (isSkippedDirectory(entry.name)) continue;
      collectFiles(full, textOnly, files);
      continue;
    }
    if (!entry.isFile()) continue;
    if (isSkippedPath(full)) continue;
    if (textOnly && !TEXT_EXTENSIONS.has(extname(full).toLowerCase())) continue;
    try {
      if (statSync(full).size > MAX_FILE_BYTES) continue;
    } catch {
      continue;
    }
    files.push(full);
  }
}

function looksBinary(text: string): boolean {
  return text.includes('\u0000');
}

function decodeJwtPayload(token: string): string | null {
  const payload = token.split('.')[1];
  if (!payload) return null;
  try {
    const base64 = payload.replace(/-/g, '+').replace(/_/g, '/');
    return Buffer.from(base64, 'base64').toString('utf8');
  } catch {
    return null;
  }
}

function isServiceRoleJwt(token: string): boolean {
  const payload = decodeJwtPayload(token);
  return Boolean(payload && /"role"\s*:\s*"service_role"/.test(payload));
}

function scanFile(file: string, hits: Hit[]): void {
  let text: string;
  try {
    text = readFileSync(file, 'utf8');
  } catch {
    return;
  }
  if (looksBinary(text)) return;

  const lines = text.split(/\r?\n/);
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index] ?? '';
    for (const pattern of PATTERNS) {
      for (const match of line.matchAll(pattern.regex)) {
        hits.push({
          file: relativePath(file),
          line: index + 1,
          column: (match.index ?? 0) + 1,
          label: pattern.label,
        });
      }
    }
    for (const match of line.matchAll(JWT)) {
      if (isServiceRoleJwt(match[0])) {
        hits.push({
          file: relativePath(file),
          line: index + 1,
          column: (match.index ?? 0) + 1,
          label: 'Supabase service-role JWT',
        });
      }
    }
  }
}

const files: string[] = [];
let missingRequired = false;
for (const root of ROOTS) {
  const full = join(ROOT, root.path);
  try {
    if (!statSync(full).isDirectory()) throw new Error('not a directory');
    collectFiles(full, root.textOnly, files);
  } catch {
    if (root.required) {
      console.error(`client secret scan: missing required directory ${root.path}`);
      missingRequired = true;
    }
  }
}

if (missingRequired) {
  console.error('Build the web client first: npm --workspace @pt/mobile run web:build');
  process.exit(1);
}

const hits: Hit[] = [];
for (const file of files) scanFile(file, hits);

if (hits.length > 0) {
  for (const hit of hits) {
    console.error(`secret-pattern ${hit.file}:${hit.line}:${hit.column} ${hit.label}`);
  }
  console.error(`client secret scan: ${hits.length} hit(s) in ${files.length} files`);
  process.exit(1);
}

console.log(`client secret scan: clean (${files.length} files)`);
