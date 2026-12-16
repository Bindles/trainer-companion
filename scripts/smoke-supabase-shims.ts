/**
 * Runtime smoke test for the web and native Supabase shims.
 *
 * The script asks the real Vite and Metro configs where `@supabase/storage-js`
 * and `@supabase/functions-js` resolve, then bundles the real
 * `@supabase/supabase-js` `createClient` with each answer. It executes both
 * bundles and checks the auth and relay client paths without network access or
 * a Supabase project. This catches a broken shim, a missing export or an alias
 * that drifted away from the shipping config.
 *
 * Run from the repository root:
 *   bun scripts/smoke-supabase-shims.ts
 *   tsx scripts/smoke-supabase-shims.ts   (CI)
 */
import { build, type Metafile } from 'esbuild';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import type { SupabaseClient } from '@supabase/supabase-js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const TEST_URL = 'https://example.supabase.co';
const TEST_KEY = 'sb_publishable_smoke_test';
const AUTH_STORAGE_KEY = 'sb-example-auth-token';
const CHANNEL_TOPIC = 'trainer-companion-smoke';

const SHIM_FUNCTIONS = [
  'StorageClient',
  'StorageApiError',
  'FunctionsClient',
  'FunctionsError',
  'FunctionsFetchError',
  'FunctionsHttpError',
  'FunctionsRelayError',
] as const;

const HARNESS_SOURCE = [
  "import { createClient } from '@supabase/supabase-js';",
  "import { StorageClient, StorageApiError } from '@supabase/storage-js';",
  "import { FunctionRegion, FunctionsClient, FunctionsError, FunctionsFetchError, FunctionsHttpError, FunctionsRelayError } from '@supabase/functions-js';",
  `export { createClient, FunctionRegion, ${SHIM_FUNCTIONS.join(', ')} };`,
].join('\n');

interface ShimPaths {
  storage: string;
  functions: string;
}

interface Target {
  label: string;
  format: 'esm' | 'cjs';
  platform: 'browser' | 'node';
  conditions?: string[];
  extension: '.mjs' | '.cjs';
  harnessFile: string;
  resolveShims: () => Promise<ShimPaths> | ShimPaths;
  load: (path: string) => Promise<unknown>;
}

interface SmokeClientModule {
  createClient: typeof import('@supabase/supabase-js').createClient;
  [name: string]: unknown;
}

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

/** Resolve the shim files from the actual Vite config used by the web build. */
async function resolveWebShims(): Promise<ShimPaths> {
  const configUrl = pathToFileURL(resolve(ROOT, 'apps/mobile/vite.config.ts')).href;
  const mod = (await import(/* @vite-ignore */ configUrl)) as { default?: unknown };
  assert(typeof mod.default === 'function', 'Vite config has no callable default export');
  const factory = mod.default as (env: { mode: string; command: string }) => unknown;
  const config = factory({ mode: 'production', command: 'build' }) as {
    resolve?: { alias?: Record<string, unknown> };
  };
  const alias = config.resolve?.alias ?? {};
  const storage = alias['@supabase/storage-js'];
  const functions = alias['@supabase/functions-js'];
  assert(
    typeof storage === 'string' && typeof functions === 'string',
    'Vite config does not alias @supabase/storage-js and @supabase/functions-js to shim files',
  );
  return { storage: resolve(storage), functions: resolve(functions) };
}

/** Resolve the shim files through Metro's actual resolver hook used by native. */
function resolveMetroShims(): ShimPaths {
  const metro = createRequire(import.meta.url)(resolve(ROOT, 'apps/mobile/metro.config.js')) as {
    resolver?: {
      resolveRequest?: (context: unknown, moduleName: string, platform: string) => unknown;
    };
  };
  const resolveRequest = metro.resolver?.resolveRequest;
  assert(typeof resolveRequest === 'function', 'Metro config has no resolver.resolveRequest hook');
  const fallback = () => {
    throw new Error('fell through to the real package');
  };
  const one = (name: string): string => {
    const result = resolveRequest({ resolveRequest: fallback }, name, 'ios') as
      | { type?: string; filePath?: string }
      | null
      | undefined;
    assert(
      result?.type === 'sourceFile' && typeof result.filePath === 'string',
      `Metro config did not map ${name} to a shim source file`,
    );
    return resolve(result.filePath);
  };
  return { storage: one('@supabase/storage-js'), functions: one('@supabase/functions-js') };
}

function checkBundleInputs(label: string, metafile: Metafile, shims: ShimPaths): void {
  const normalize = (path: string): string => resolve(ROOT, path).replace(/\\/g, '/');
  const inputs = Object.keys(metafile.inputs).map(normalize);
  for (const shim of [shims.storage, shims.functions]) {
    assert(inputs.includes(normalize(shim)), `${label} bundle did not load ${shim}`);
  }
  const realSdk = inputs.filter(
    (path) =>
      path.includes('/node_modules/@supabase/storage-js/') ||
      path.includes('/node_modules/@supabase/functions-js/'),
  );
  assert(realSdk.length === 0, `${label} bundle included the real Supabase SDK: ${realSdk.join(', ')}`);
}

function makeMemoryStorage() {
  const keys = new Map<string, string>();
  return {
    keys,
    storage: {
      async getItem(key: string) {
        return keys.get(key) ?? null;
      },
      async setItem(key: string, value: string) {
        keys.set(key, value);
      },
      async removeItem(key: string) {
        keys.delete(key);
      },
    },
  };
}

async function checkRuntime(label: string, rawModule: unknown): Promise<void> {
  const mod = rawModule as SmokeClientModule;
  assert(typeof mod.createClient === 'function', `${label}: the harness exported no createClient`);
  assert(
    mod.FunctionRegion !== null && typeof mod.FunctionRegion === 'object',
    `${label}: FunctionRegion is missing`,
  );
  for (const name of SHIM_FUNCTIONS) {
    assert(typeof mod[name] === 'function', `${label}: the shim did not export ${name}`);
  }
  const StorageClient = mod.StorageClient as new (...args: unknown[]) => unknown;
  const FunctionsClient = mod.FunctionsClient as new (...args: unknown[]) => unknown;
  const StorageApiError = mod.StorageApiError as new (
    message: string,
    status: number,
    statusCode: string,
  ) => Error & { status?: number; statusCode?: string };
  const FunctionsError = mod.FunctionsError as new (
    message: string,
    status: number,
    context: unknown,
  ) => Error;
  const storageError = new StorageApiError('smoke', 404, 'not_found');
  assert(storageError instanceof Error && storageError.status === 404, `${label}: StorageApiError is broken`);
  const functionsError = new FunctionsError('smoke', 500, null);
  assert(functionsError instanceof Error && functionsError.name === 'FunctionsError', `${label}: FunctionsError is broken`);

  const fetchCalls: string[] = [];
  const blockedFetch = (async (input: RequestInfo | URL) => {
    fetchCalls.push(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url);
    throw new Error('network access is disabled in this smoke test');
  }) as typeof fetch;

  const { storage, keys } = makeMemoryStorage();
  const authClient = mod.createClient(TEST_URL, TEST_KEY, {
    auth: {
      storage,
      storageKey: AUTH_STORAGE_KEY,
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false,
      flowType: 'pkce',
    },
    global: { fetch: blockedFetch },
  });
  assert(authClient.storage instanceof StorageClient, `${label}: createClient did not construct the shim StorageClient`);
  assert(
    authClient.functions instanceof FunctionsClient,
    `${label}: the functions getter did not construct the shim FunctionsClient`,
  );

  // Auth path: empty stored session, state listener and a PKCE OAuth URL.
  const session = await authClient.auth.getSession();
  assert(!session.error && session.data.session === null, `${label}: auth.getSession failed on empty storage`);
  const { data: listener } = authClient.auth.onAuthStateChange(() => undefined);
  assert(typeof listener.subscription.unsubscribe === 'function', `${label}: auth.onAuthStateChange returned no subscription`);
  listener.subscription.unsubscribe();

  const oauth = await authClient.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: 'https://example.test/auth/callback', skipBrowserRedirect: true },
  });
  const oauthUrlText = oauth.data.url;
  assert(!oauth.error && typeof oauthUrlText === 'string', `${label}: auth.signInWithOAuth failed: ${oauth.error?.message ?? 'no URL'}`);
  const oauthUrl = new URL(oauthUrlText);
  assert(oauthUrl.origin === TEST_URL && oauthUrl.pathname === '/auth/v1/authorize', `${label}: OAuth URL is wrong: ${oauthUrlText}`);
  assert(oauthUrl.searchParams.get('provider') === 'google', `${label}: OAuth URL dropped the provider`);
  assert(
    oauthUrl.searchParams.get('redirect_to') === 'https://example.test/auth/callback',
    `${label}: OAuth URL dropped redirect_to`,
  );
  assert(
    oauthUrl.searchParams.get('code_challenge_method') === 's256' &&
      Boolean(oauthUrl.searchParams.get('code_challenge')),
    `${label}: OAuth URL has no PKCE challenge`,
  );
  assert(keys.has(`${AUTH_STORAGE_KEY}-code-verifier`), `${label}: PKCE verifier was not written to auth storage`);
  authClient.auth.stopAutoRefresh();

  // Relay path: the account-less Realtime client and a broadcast channel.
  const relayClient: SupabaseClient = mod.createClient(TEST_URL, TEST_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: blockedFetch },
  });
  assert(
    relayClient.storage instanceof StorageClient && relayClient.functions instanceof FunctionsClient,
    `${label}: the relay client did not use the shims`,
  );
  const realtime = relayClient.realtime as unknown as { endpointURL: () => string };
  const socketUrl = new URL(realtime.endpointURL());
  assert(socketUrl.protocol === 'wss:' && socketUrl.hostname === 'example.supabase.co', `${label}: relay socket URL is wrong: ${socketUrl.href}`);
  assert(socketUrl.pathname === '/realtime/v1/websocket', `${label}: relay socket URL has the wrong path`);
  assert(socketUrl.searchParams.get('apikey') === TEST_KEY, `${label}: relay socket URL is missing the public key`);

  const channel = relayClient.channel(CHANNEL_TOPIC, { config: { broadcast: { self: true } } });
  assert(channel.topic === `realtime:${CHANNEL_TOPIC}`, `${label}: relay channel topic is wrong: ${channel.topic}`);
  assert(typeof channel.subscribe === 'function' && typeof channel.on === 'function', `${label}: relay channel is incomplete`);
  assert(channel.on('broadcast', { event: 'probe' }, () => undefined) === channel, `${label}: relay channel.on did not return the channel`);
  assert(relayClient.getChannels().includes(channel), `${label}: the relay channel was not registered`);
  await relayClient.removeAllChannels();
  assert(relayClient.getChannels().length === 0, `${label}: the relay channel was not removed`);
  assert(fetchCalls.length === 0, `${label}: the smoke test attempted network calls: ${fetchCalls.join(', ')}`);
}

async function main(): Promise<void> {
  const tempDir = mkdtempSync(join(tmpdir(), 'tc-supabase-shims-'));
  const failures: string[] = [];
  let passed = 0;
  const targets: Target[] = [
    {
      label: 'web ESM shims',
      format: 'esm',
      platform: 'browser',
      extension: '.mjs',
      harnessFile: 'web-harness.mjs',
      resolveShims: resolveWebShims,
      load: (path) => import(/* @vite-ignore */ pathToFileURL(path).href),
    },
    {
      label: 'native CJS shims',
      format: 'cjs',
      platform: 'node',
      conditions: ['react-native'],
      extension: '.cjs',
      harnessFile: 'native-harness.cjs',
      resolveShims: resolveMetroShims,
      load: async (path) => createRequire(import.meta.url)(path),
    },
  ];
  try {
    for (const target of targets) {
      try {
        const shims = await target.resolveShims();
        for (const [name, shim] of [
          ['storage', shims.storage],
          ['functions', shims.functions],
        ] as const) {
          assert(shim.endsWith(target.extension), `${target.label}: resolver mapped ${name} to ${shim}, not a ${target.extension} shim`);
        }
        const result = await build({
          stdin: {
            contents: HARNESS_SOURCE,
            resolveDir: ROOT,
            sourcefile: `supabase-smoke-${target.format}.js`,
            loader: 'js',
          },
          bundle: true,
          format: target.format,
          platform: target.platform,
          conditions: target.conditions,
          alias: {
            '@supabase/storage-js': shims.storage,
            '@supabase/functions-js': shims.functions,
          },
          target: 'es2022',
          write: false,
          metafile: true,
          logLevel: 'silent',
        });
        const output = result.outputFiles[0];
        assert(output, `${target.label}: esbuild produced no output`);
        const metafile = result.metafile;
        assert(metafile, `${target.label}: esbuild produced no metafile`);
        checkBundleInputs(target.label, metafile, shims);

        const harnessPath = join(tempDir, target.harnessFile);
        writeFileSync(harnessPath, output.text);
        const loaded = await target.load(harnessPath);
        await checkRuntime(target.label, loaded);
        passed += 1;
        console.log(`  PASS ${target.label} — createClient auth (session + PKCE OAuth URL) and relay channel setup`);
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        failures.push(`${target.label}: ${message}`);
        console.log(`  FAIL ${target.label} — ${message}`);
      }
    }
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
  }

  if (failures.length > 0) {
    console.error(`\n${failures.length} Supabase shim smoke check(s) failed:`);
    for (const failure of failures) console.error(`- ${failure}`);
    process.exitCode = 1;
    return;
  }
  console.log(`\nAll ${passed} Supabase shim runtime checks passed.`);
}

void main().catch((error) => {
  console.error(error instanceof Error ? error.stack ?? error.message : String(error));
  process.exitCode = 1;
});
