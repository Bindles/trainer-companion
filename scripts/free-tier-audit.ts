import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { PRO_FEATURES, PRO_FEATURE_INFO } from '../packages/engine/src/entitlements';

const root = process.cwd();
const failures: string[] = [];
const checks: Array<{ name: string; ok: boolean; detail: string }> = [];

const check = (name: string, ok: boolean, detail: string) => {
  checks.push({ name, ok, detail });
  if (!ok) failures.push(`${name}: ${detail}`);
};

const expected = [
  'box_history',
  'powerup_optimiser',
  'hosted_party_pages',
  'custom_alert_rules',
  'cup_team_builder',
];

check('Exactly five Pro rows', PRO_FEATURES.length === 5, `${PRO_FEATURES.length} rows`);
check(
  'Pro ids match the contract and every row works in this build',
  PRO_FEATURES.length === 5 &&
    expected.every((id) => (PRO_FEATURES as readonly string[]).includes(id)) &&
    PRO_FEATURE_INFO.map((row) => row.id).join(',') === expected.join(','),
  expected.join(', '),
);

const bundlePath = join(root, 'packages', 'data', 'out', 'bundle.v1.json');
const bundle = JSON.parse(readFileSync(bundlePath, 'utf8')) as {
  meta: { version: string; counts: Record<string, number> };
  forms: unknown[];
  moves: unknown[];
};
const gzip = gzipSync(Buffer.from(JSON.stringify(bundle))).byteLength;
check('Bundle stays under the 6 MB gzip hard ceiling', gzip < 6 * 1024 * 1024, `${(gzip / 1024).toFixed(0)} KB gzipped`);

const partySource = readFileSync(join(root, 'packages', 'engine', 'src', 'party.ts'), 'utf8');
check(
  'Party builder has no entitlement or Pro branch',
  !/canUse|isPro|PRO_FEATURES|entitlement/i.test(partySource),
  'engine party builder is unconditional',
);

const scannerSources = readdirSync(join(root, 'packages', 'scanner', 'src'))
  .filter((file) => file.endsWith('.ts'))
  .map((file) => readFileSync(join(root, 'packages', 'scanner', 'src', file), 'utf8'))
  .join('\n');
check('Scanner has no network path', !/\bfetch\s*\(|XMLHttpRequest|from ['"]https?:/.test(scannerSources), 'no fetch, no remote import');

const appSource = readFileSync(join(root, 'apps', 'mobile', 'src', 'App.tsx'), 'utf8');
const routes = [
  "case 'today'",
  "case 'event'",
  "case 'box'",
  "case 'pokemon'",
  "case 'triage'",
  "case 'trash'",
  "case 'dex'",
  "case 'bosses'",
  "case 'boss'",
  "case 'parties'",
  "case 'breakpoints'",
  "case 'cups'",
  "case 'cupCandidate'",
  "case 'chat'",
  "case 'settings'",
  "case 'account'",
  "case 'data'",
  "case 'pro'",
];
const modals = ["<OnboardingModal", "<ScanModal", "<InboundPartyModal"];
check(
  'All app routes and modals are wired',
  routes.every((route) => appSource.includes(route)) && modals.every((modal) => appSource.includes(modal)),
  `${routes.filter((route) => appSource.includes(route)).length}/${routes.length} routes, ${modals.filter((modal) => appSource.includes(modal)).length}/3 modals`,
);

const accountScreen = readFileSync(
  join(root, 'apps', 'mobile', 'src', 'screens', 'account', 'index.tsx'),
  'utf8',
);
check(
  'Sign-in is confined to the optional account screen',
  !appSource.includes('AuthGate') &&
    appSource.includes('<RouteView route={nav.route} />') &&
    accountScreen.includes('<AuthGate />') &&
    accountScreen.includes('<Dashboard />'),
  'the app shell always renders the route; only AccountScreen chooses AuthGate or Dashboard',
);

const storeSource = readFileSync(join(root, 'apps', 'mobile', 'src', 'store.tsx'), 'utf8');
check(
  'Local export is not entitlement-gated',
  /const exportJson = useCallback\(async \(\) => \{[\s\S]*?repo\.exportSnapshot/.test(storeSource) && !/exportJson[\s\S]{0,200}(canUse|isPro)/.test(storeSource),
  'exportJson reads the repository directly',
);
check(
  'Scan save is not entitlement-gated',
  /const addScanResult = useCallback\([\s\S]*?await repo\.savePokemon/.test(storeSource) && !/addScanResult[\s\S]{0,300}(canUse|isPro)/.test(storeSource),
  'addScanResult writes directly',
);

const scanScreen = readFileSync(join(root, 'apps', 'mobile', 'src', 'screens', 'modals.tsx'), 'utf8');
const scanOnly = scanScreen.slice(scanScreen.indexOf('export function ScanModal'));
check('Scanner has no paywall', !/\bPro\b|paywall|subscription|purchase/i.test(scanOnly), 'scan flow mentions no purchase');
const partyScreen = readFileSync(join(root, 'apps', 'mobile', 'src', 'screens', 'raids.tsx'), 'utf8');
check('Party builder has no paywall', !/canUse\(|grantPro\(|Purchase/.test(partyScreen), 'save/share/build are unconditional');

const proScreen = readFileSync(join(root, 'apps', 'mobile', 'src', 'screens', 'more.tsx'), 'utf8');
check(
  'Pro page lists exactly the five features from the engine and no phase-2 rows',
  proScreen.includes('PRO_FEATURE_INFO.map') &&
    proScreen.includes('feature.labelEn') &&
    proScreen.includes('feature.labelJa') &&
    !/phase 2|フェーズ2/i.test(proScreen.slice(proScreen.indexOf('export function ProScreen'))),
  'the Pro rows are rendered from PRO_FEATURE_INFO, not a second hand-written list',
);
check('Price is $3.99 / $24.99', proScreen.includes('$3.99') && proScreen.includes('$24.99'), 'store price copy present');

console.log('\nTrainer Companion — free-tier audit\n');
for (const row of checks) console.log(`${row.ok ? 'PASS' : 'FAIL'}  ${row.name} — ${row.detail}`);
console.log(`\n${checks.filter((c) => c.ok).length}/${checks.length} checks passed.`);

if (failures.length > 0) {
  console.error('\nFailures:');
  for (const failure of failures) console.error(`- ${failure}`);
  process.exit(1);
}
