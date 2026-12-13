/**
 * Checks and writes the shared community relay values.
 *
 * Usage:
 *   bun run relay:setup --url https://abcdefgh.supabase.co --key sb_publishable_...
 *   bun run relay:setup --check        # verify the values in apps/mobile/.env
 *
 * The check joins a real Realtime channel with two clients and sends one
 * broadcast between them, so a wrong key, a disabled Realtime service, or a
 * blocked network fails here instead of silently leaving rooms local. Only the
 * public publishable (or legacy anon) key is accepted. A secret or service-role
 * key is refused before it can reach the app env.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join as joinPath, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { inspectRelayKey, validateRelayEndpoint } from '../apps/mobile/src/chat/relay-config';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const ENV_PATH = joinPath(ROOT, 'apps/mobile', '.env');
const URL_NAME = 'EXPO_PUBLIC_COMMUNITY_RELAY_URL';
const KEY_NAME = 'EXPO_PUBLIC_COMMUNITY_RELAY_KEY';
const PROBE_TIMEOUT_MS = 15_000;
const RECEIVE_TIMEOUT_MS = 8_000;

interface Options {
  url: string;
  key: string;
  check: boolean;
  help: boolean;
}

function parseArgs(argv: string[]): Options {
  const options: Options = { url: '', key: '', check: false, help: false };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index]!;
    if (arg === '--check') options.check = true;
    else if (arg === '--help' || arg === '-h') options.help = true;
    else if (arg === '--url') options.url = argv[++index] ?? '';
    else if (arg.startsWith('--url=')) options.url = arg.slice('--url='.length);
    else if (arg === '--key') options.key = argv[++index] ?? '';
    else if (arg.startsWith('--key=')) options.key = arg.slice('--key='.length);
    else throw new Error(`Unknown argument: ${arg}`);
  }
  return options;
}

function readEnv(path: string): Map<string, string> {
  const values = new Map<string, string>();
  if (!existsSync(path)) return values;
  for (const line of readFileSync(path, 'utf8').split(/\r?\n/)) {
    const match = /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/.exec(line);
    if (!match) continue;
    let value = match[2]!.trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    values.set(match[1]!, value);
  }
  return values;
}

/** Replaces the two names in place and keeps every other line untouched. */
export function upsertEnv(text: string, values: Record<string, string>): string {
  const pending = new Map(Object.entries(values));
  const out: string[] = [];
  for (const line of text.split(/\r?\n/)) {
    const match = /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=/.exec(line);
    const name = match?.[1];
    if (name && pending.has(name)) {
      out.push(`${name}=${pending.get(name)}`);
      pending.delete(name);
    } else {
      out.push(line);
    }
  }
  while (out.length > 0 && !out[out.length - 1]!.trim()) out.pop();
  if (pending.size > 0) {
    if (out.length > 0) out.push('');
    out.push('# Shared community relay. Public client values; never add a secret key.');
    for (const [name, value] of pending) out.push(`${name}=${value}`);
  }
  return `${out.join('\n')}\n`;
}

interface ProbeResult {
  ok: boolean;
  error?: string;
}

function joinChannel(
  client: { channel: (topic: string, options: unknown) => any },
  topic: string,
  onEvent?: () => void,
): Promise<{ channel: any; error: string | null }> {
  return new Promise((resolveJoin) => {
    let settled = false;
    const channel = client.channel(topic, { config: { broadcast: { self: true } } });
    if (onEvent) channel.on('broadcast', { event: 'probe' }, onEvent);
    const timer = setTimeout(
      () => finish('The relay did not answer in time. Check the URL, the key, and that Realtime is enabled.'),
      PROBE_TIMEOUT_MS,
    );
    const finish = (error: string | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolveJoin({ channel, error });
    };
    channel.subscribe((status: string) => {
      if (status === 'SUBSCRIBED') finish(null);
      else if (status === 'CHANNEL_ERROR') {
        finish('The project refused the Realtime connection. Check the key and that Realtime is enabled.');
      } else if (status === 'TIMED_OUT') {
        finish('The Realtime connection timed out. Try again on a different network.');
      } else if (status === 'CLOSED') {
        finish('The Realtime connection closed before it was ready. Try again.');
      }
    });
  });
}

/** Two independent clients prove the relay carries a frame between two devices. */
async function probeRelay(url: string, key: string): Promise<ProbeResult> {
  let createClient: typeof import('@supabase/supabase-js').createClient;
  try {
    ({ createClient } = await import('@supabase/supabase-js'));
  } catch {
    return {
      ok: false,
      error: 'The Supabase client is not installed. Run `bun install` in the repository root, then try again.',
    };
  }

  const options = {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  };
  const sender = createClient(url, key, options);
  const receiver = createClient(url, key, options);
  const topic = `trainer-companion-setup-${Date.now().toString(36)}`;
  let received = false;
  try {
    let receive: (() => void) | null = null;
    const receivedPromise = new Promise<boolean>((resolveReceived) => {
      const timer = setTimeout(() => resolveReceived(false), RECEIVE_TIMEOUT_MS);
      receive = () => {
        clearTimeout(timer);
        received = true;
        resolveReceived(true);
      };
    });

    const joinedReceiver = await joinChannel(receiver, topic, () => receive?.());
    if (joinedReceiver.error) return { ok: false, error: joinedReceiver.error };
    const joinedSender = await joinChannel(sender, topic);
    if (joinedSender.error) return { ok: false, error: joinedSender.error };

    const sent = await joinedSender.channel.send({
      type: 'broadcast',
      event: 'probe',
      payload: { at: Date.now() },
    });
    if (sent !== 'ok') {
      return { ok: false, error: 'The relay accepted the connection but refused the test message.' };
    }
    if (!(await receivedPromise)) {
      return {
        ok: false,
        error: 'The first client sent a message but the second client did not receive it. Check the project’s Realtime settings.',
      };
    }
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : 'The relay check could not finish.',
    };
  } finally {
    void sender.removeAllChannels();
    void receiver.removeAllChannels();
    sender.realtime.disconnect();
    receiver.realtime.disconnect();
  }
}

async function main(): Promise<number> {
  let options: Options;
  try {
    options = parseArgs(process.argv.slice(2));
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    return 2;
  }

  if (options.help) {
    console.log('Usage: bun run relay:setup --url <project-url> --key <publishable-or-anon-key>');
    console.log('       bun run relay:setup --check');
    console.log('');
    console.log('Writes the two public values to apps/mobile/.env after a live two-client check.');
    return 0;
  }

  if (options.check) {
    const env = readEnv(ENV_PATH);
    options.url = env.get(URL_NAME) ?? '';
    options.key = env.get(KEY_NAME) ?? '';
    if (!options.url || !options.key) {
      console.error(`No relay values in apps/mobile/.env. Run relay:setup with --url and --key first.`);
      return 1;
    }
  } else if (!options.url || !options.key) {
    console.error('Both --url and --key are required. Run with --help for an example.');
    return 2;
  }

  const validated = validateRelayEndpoint(options.url, options.key);
  if (!validated.ok) {
    console.error(`Invalid ${validated.field === 'url' ? 'project URL' : 'key'}: ${validated.error}`);
    return 1;
  }
  const kind = inspectRelayKey(validated.endpoint.key).kind;
  const project = validated.project;

  console.log(`Checking ${project} with two Realtime clients...`);
  const probe = await probeRelay(validated.endpoint.url, validated.endpoint.key);
  if (!probe.ok) {
    console.error(`Relay check failed: ${probe.error}`);
    return 1;
  }
  console.log(`Relay check passed: two clients exchanged one message through ${project}.`);
  console.log(`Key: ${kind === 'publishable' ? 'publishable (public)' : 'anon (public)'}.`);

  if (options.check) {
    console.log('apps/mobile/.env is valid and was not changed.');
    return 0;
  }

  const existing = existsSync(ENV_PATH) ? readFileSync(ENV_PATH, 'utf8') : '';
  writeFileSync(ENV_PATH, upsertEnv(existing, { [URL_NAME]: validated.endpoint.url, [KEY_NAME]: validated.endpoint.key }), 'utf8');
  console.log(`Wrote ${URL_NAME} and ${KEY_NAME} to apps/mobile/.env (gitignored).`);
  console.log('Rebuild the app so the values are baked into the client bundle.');
  return 0;
}

if (import.meta.main) {
  process.exitCode = await main();
}
