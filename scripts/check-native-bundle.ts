/**
 * Native bundle-size gate.
 *
 * Native ships one Hermes bytecode bundle (and the JS it was compiled from).
 * Both are measured from real `expo export` output rather than estimated from
 * source, so a new dependency cannot hide behind Metro's module graph.
 *
 * Run after `npm ci`; no Android SDK or simulator is needed.
 */
import { existsSync, mkdtempSync, readdirSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { spawnSync } from 'node:child_process';
import { nativeBundleChecks } from './native-bundle-budget.js';
import { PERFORMANCE_BUDGETS } from './performance-budgets.js';

const root = process.cwd();
const mobileDir = join(root, 'apps', 'mobile');
const checks: Array<{ name: string; ok: boolean; detail: string }> = [];

function check(name: string, ok: boolean, detail: string): void {
  checks.push({ name, ok, detail });
}

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(path));
    else if (entry.isFile()) out.push(path);
  }
  return out;
}

function exportBundle(
  platform: 'android' | 'ios',
  kind: 'hbc' | 'js',
): { bytes: number; file: string } {
  const outputDir = join(workDir, `${platform}-${kind}`);
  // Prefer the installed Expo CLI entry point through this runtime. The bin
  // shim differs by platform (and Windows has no expo.exe), so calling the JS
  // entry directly works from Node, Bun and CI alike.
  const localCli = join(root, 'node_modules', 'expo', 'bin', 'cli');
  const useLocal = existsSync(localCli);
  const command = useLocal ? process.execPath : process.platform === 'win32' ? 'npx.cmd' : 'npx';
  const result = spawnSync(
    command,
    [
      ...(useLocal ? [localCli] : ['--no-install', 'expo']),
      'export',
      '--platform',
      platform,
      '--output-dir',
      outputDir,
      ...(kind === 'js' ? ['--no-bytecode'] : []),
    ],
    {
      cwd: mobileDir,
      env: { ...process.env, CI: process.env.CI ?? '1', EXPO_NO_TELEMETRY: '1' },
      encoding: 'utf8',
      maxBuffer: 16 * 1024 * 1024,
    },
  );
  if (result.error || result.status !== 0) {
    const output = `${result.stdout ?? ''}\n${result.stderr ?? ''}`.trim();
    throw new Error(
      `expo export (${platform} ${kind}) failed${typeof result.status === 'number' ? ` with exit ${result.status}` : ''}: ${output.slice(-2_000)}`,
    );
  }

  const extension = kind === 'hbc' ? '.hbc' : '.js';
  const files = walk(outputDir).filter((file) => file.endsWith(extension));
  if (files.length !== 1) {
    throw new Error(
      `expected one ${extension} bundle in ${relative(root, outputDir)}, found ${files.length}`,
    );
  }
  const file = files[0]!;
  return { bytes: statSync(file).size, file };
}

let workDir = '';
try {
  workDir = mkdtempSync(join(tmpdir(), 'trainer-companion-native-'));

  for (const [platform, label] of [
    ['android', 'Android'],
    ['ios', 'iOS'],
  ] as const) {
    let hbc: { bytes: number; file: string } | null = null;
    let js: { bytes: number; file: string } | null = null;

    try {
      hbc = exportBundle(platform, 'hbc');
    } catch (error) {
      check(`${label} HBC bundle exports`, false, String(error));
    }
    try {
      js = exportBundle(platform, 'js');
    } catch (error) {
      check(`${label} JS bundle exports`, false, String(error));
    }

    const [hbcCheck, jsCheck] = nativeBundleChecks(
      hbc?.bytes ?? 0,
      js?.bytes ?? 0,
      PERFORMANCE_BUDGETS.native,
      label,
    );
    if (hbc && hbcCheck) checks.push(hbcCheck);
    if (js && jsCheck) checks.push(jsCheck);
  }
} catch (error) {
  check('Native bundle export', false, String(error));
} finally {
  if (workDir) rmSync(workDir, { recursive: true, force: true });
}

console.log('\nTrainer Companion — native bundle budgets\n');
for (const row of checks) console.log(`${row.ok ? 'PASS' : 'FAIL'}  ${row.name} — ${row.detail}`);
const failures = checks.filter((row) => !row.ok);
console.log(`\n${checks.length - failures.length}/${checks.length} checks passed.`);

if (failures.length > 0) {
  console.error('\nFailures:');
  for (const failure of failures) console.error(`- ${failure.name}: ${failure.detail}`);
  process.exit(1);
}
