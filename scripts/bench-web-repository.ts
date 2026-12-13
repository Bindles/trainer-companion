/**
 * Benchmark the real web repository at a heavy realistic web collection size.
 *
 * The earlier IndexedDB check wrote a padded 1.27 MiB value and reported a
 * ~27 ms p95 put. That answered "what does IndexedDB do with a blob?", not
 * "what does a heavy player's save cost?". This benchmark builds a real
 * snapshot — 2,000 Pokémon, 1,200 chat messages, 500 scans, parties and
 * settings — and drives the actual `createMemoryRepository` +
 * `createIndexedDbStore` code in Chromium.
 *
 * It reports:
 *   put sync   the synchronous structured clone inside IDBObjectStore.put
 *   action     the repository call the UI awaits (includes that clone)
 *   burst      a same-run A/B of 12 fire-and-forget sends with and without
 *              the 120 ms write window
 *   localStorage  the fallback's stringify/setItem and whether it fits at all
 *
 * Frame timers are deliberately not used: headless Chromium throttles rAF and
 * its timer-based event loop is noisy enough to attribute unrelated GC pauses
 * to a save. The synchronous put is the direct main-thread stall.
 *
 * Run:
 *   npm run bench:web-repository
 *   bun scripts/bench-web-repository.ts
 *
 * Chromium is required: IndexedDB timing is only meaningful in a real browser.
 * Install it once with `npx playwright install chromium`.
 */
import { createServer, type Server } from 'node:http';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { chromium, type Browser, type BrowserContext, type Page } from 'playwright';
import { buildWebBenchState, type BenchState } from './bench-web-state.js';
import type {
  ActionResult,
  BurstResult,
  LocalActionResult,
  LocalRawResult,
  Meta,
  RawResult,
  Summary,
} from './bench-web-types.js';

const PAGE_ENTRY = fileURLToPath(new URL('./bench-web-page.ts', import.meta.url));
const KIB = 1024;
const MIB = 1024 * 1024;
const SYNTHETIC_P95_MS = 27;
const SYNTHETIC_MIB = 1.27;
/** 60 Hz frame budget; a save longer than this drops at least one frame. */
const FRAME_MS = 1000 / 60;

interface RateRun {
  rate: number;
  raw: RawResult | null;
  actions: ActionResult[];
  burst: BurstResult | null;
  burstUnbatched: BurstResult | null;
  burstLegacy: BurstResult | null;
  localRaw: LocalRawResult | null;
  local: LocalActionResult | null;
}

interface RateSeries {
  rate: number;
  runs: RateRun[];
}

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
};

async function startServer(directory: string): Promise<{ server: Server; origin: string }> {
  const server = createServer(async (request, response) => {
    const pathname = new URL(request.url ?? '/', 'http://localhost').pathname;
    const file = pathname === '/' ? join(directory, 'index.html') : join(directory, pathname);
    try {
      const body = await readFile(file);
      response.setHeader('Content-Type', MIME[extname(file)] ?? 'application/octet-stream');
      response.setHeader('Cache-Control', 'no-store');
      response.end(body);
    } catch {
      response.statusCode = 404;
      response.end('not found');
    }
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  const address = server.address();
  if (address === null || typeof address === 'string') throw new Error('could not bind the benchmark server');
  return { server, origin: `http://127.0.0.1:${address.port}` };
}

async function buildPage(): Promise<string> {
  const directory = await mkdtemp(join(tmpdir(), 'tc-web-bench-'));
  const outfile = join(directory, 'bench.js');
  await build({
    entryPoints: [PAGE_ENTRY],
    bundle: true,
    outfile,
    format: 'iife',
    platform: 'browser',
    target: ['chrome120'],
    define: { 'process.env.NODE_ENV': '"production"' },
    logLevel: 'silent',
  });
  await writeFile(
    join(directory, 'index.html'),
    '<!doctype html><html><head><meta charset="utf-8"><title>Trainer Companion web repository benchmark</title></head><body><script src="/bench.js"></script></body></html>',
    'utf8',
  );
  return directory;
}

async function openBenchPage(context: BrowserContext, origin: string): Promise<Page> {
  const page = await context.newPage();
  await page.goto(origin, { waitUntil: 'load' });
  await page.waitForFunction(
    () => Boolean((window as unknown as { __bench?: unknown }).__bench),
    undefined,
    { timeout: 30_000 },
  );
  return page;
}

async function setState(page: Page, state: BenchState): Promise<Meta> {
  return page.evaluate(
    (value) => (window as unknown as { __bench: { setState(state: unknown): Meta } }).__bench.setState(value),
    state.state,
  );
}

async function runRate(
  browser: Browser,
  origin: string,
  state: BenchState,
  rate: number,
  options: { full: boolean },
): Promise<RateRun> {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: 'en-US' });
  const page = await openBenchPage(context, origin);
  const cdp = await context.newCDPSession(page);
  if (rate !== 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate });
  await page.bringToFront();
  const check = (label: string, actual: number, expected: number) => {
    if (actual !== expected) throw new Error(`${label}: ${actual}, expected ${expected}`);
  };
  try {
    const meta = await setState(page, state);
    check('browser snapshot chars', meta.chars, state.chars);
    check('browser snapshot bytes', meta.bytes, state.bytes.total);
    check('browser Pokémon', meta.pokemon, state.counts.pokemon);
    check('browser messages', meta.messages, state.counts.chatMessages);
    check('browser scans', meta.scans, state.counts.scans);
    check('browser parties', meta.parties, state.counts.parties);
    check('browser friends', meta.friends, state.counts.friends);
    check('browser cup teams', meta.cupTeams, state.counts.cupTeams);

    // The repository normalizes what it loads. Measure the state it actually
    // holds, not only the object Node serialized into the page.
    const loadedBytes = (await page.evaluate(
      () => (window as unknown as { __bench: { repoSize(): Promise<number> } }).__bench.repoSize(),
    )) as number;
    // The repository merges settings defaults before it holds the snapshot, so
    // its JSON can be a little larger than the generator's. A real mismatch is
    // still fatal; this keeps the benchmark measuring writes, not normalization.
    const sizeDrift = loadedBytes - state.bytes.total;
    if (Math.abs(sizeDrift) > Math.max(4 * KIB, state.bytes.total * 0.01)) {
      throw new Error(`repository sizeBytes(): ${loadedBytes}, expected about ${state.bytes.total}`);
    }

    const raw = (await page.evaluate(
      () => (window as unknown as { __bench: { rawIdb(iterations: number): Promise<RawResult> } }).__bench.rawIdb(20),
    )) as RawResult;
    check('raw write sample count', raw.putSync.n, 20);
    check('raw write bytes', raw.bytes, state.bytes.total);

    const actionNames = options.full ? ['chat', 'pokemon', 'settings', 'scan'] : ['chat', 'pokemon'];
    const actions: ActionResult[] = [];
    for (const action of actionNames) {
      const result = (await page.evaluate(
        ({ name }) => (window as unknown as { __bench: { idbAction(action: string, iterations: number, spacingMs: number): Promise<ActionResult> } }).__bench.idbAction(name, 20, 150),
        { name: action },
      )) as ActionResult;
      // Saves coalesce while one is in flight, and a chat action writes its
      // message record, the order and the rooms. The page asserts that every
      // actual write resolved and that the final record survived.
      if (result.writes === 0 || result.writes > 60) {
        throw new Error(`${action} write count: ${result.writes}, expected 1–60`);
      }
      check(`${action} snapshot bytes`, result.bytes, state.bytes.total);
      actions.push(result);
    }

    const burst = (await page.evaluate(
      () =>
        (
          window as unknown as {
            __bench: {
              idbBurst(count: number, spacingMs: number, coalesceMs: number, sequential: boolean): Promise<BurstResult>;
            };
          }
        ).__bench.idbBurst(12, 40, 120, false),
    )) as BurstResult;
    check('burst actions', burst.actions, 12);
    check('burst snapshot bytes', burst.bytes, state.bytes.total);
    const burstUnbatched = (await page.evaluate(
      () =>
        (
          window as unknown as {
            __bench: {
              idbBurst(count: number, spacingMs: number, coalesceMs: number, sequential: boolean): Promise<BurstResult>;
            };
          }
        ).__bench.idbBurst(12, 40, 0, false),
    )) as BurstResult;
    check('unbatched burst actions', burstUnbatched.actions, 12);
    check('unbatched burst snapshot bytes', burstUnbatched.bytes, state.bytes.total);
    const burstLegacy = (await page.evaluate(
      () =>
        (
          window as unknown as {
            __bench: {
              idbBurst(count: number, spacingMs: number, coalesceMs: number, sequential: boolean): Promise<BurstResult>;
            };
          }
        ).__bench.idbBurst(12, 40, 0, true),
    )) as BurstResult;
    check('legacy burst actions', burstLegacy.actions, 12);
    check('legacy burst snapshot bytes', burstLegacy.bytes, state.bytes.total);

    const localRaw = (await page.evaluate(
      () => (window as unknown as { __bench: { localStorageRaw(): Promise<LocalRawResult> } }).__bench.localStorageRaw(),
    )) as LocalRawResult;
    check('localStorage snapshot chars', localRaw.chars, state.chars);
    check('localStorage snapshot bytes', localRaw.bytes, state.bytes.total);
    if (localRaw.fits) check('localStorage stored chars', localRaw.storedChars, localRaw.chars);

    let local: LocalActionResult | null = null;
    if (localRaw.fits) {
      local = (await page.evaluate(
        () => (window as unknown as { __bench: { localAction(action: string, iterations: number, spacingMs: number): Promise<LocalActionResult> } }).__bench.localAction('chat', 10, 150),
      )) as LocalActionResult;
      check('localStorage save count', local.writes, 10);
      check('localStorage save bytes', local.bytes, state.bytes.total);
    }

    return { rate, raw, actions, burst, burstUnbatched, burstLegacy, localRaw, local };
  } finally {
    await context.close();
  }
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[middle - 1]! + sorted[middle]!) / 2 : sorted[middle]!;
}

function medianSummary(items: Summary[]): Summary {
  return {
    n: median(items.map((item) => item.n)),
    p50: median(items.map((item) => item.p50)),
    p95: median(items.map((item) => item.p95)),
    max: median(items.map((item) => item.max)),
  };
}

function medianRaw(items: RawResult[]): RawResult {
  return {
    putSync: medianSummary(items.map((item) => item.putSync)),
    txTotal: medianSummary(items.map((item) => item.txTotal)),
    bytes: median(items.map((item) => item.bytes)),
  };
}

function medianAction(items: ActionResult[]): ActionResult {
  return {
    action: items[0]!.action,
    actions: medianSummary(items.map((item) => item.actions)),
    putSync: medianSummary(items.map((item) => item.putSync)),
    writes: median(items.map((item) => item.writes)),
    bytes: median(items.map((item) => item.bytes)),
  };
}

function medianBurst(items: BurstResult[]): BurstResult {
  return {
    actions: median(items.map((item) => item.actions)),
    writes: median(items.map((item) => item.writes)),
    elapsedMs: median(items.map((item) => item.elapsedMs)),
    putSyncTotalMs: median(items.map((item) => item.putSyncTotalMs)),
    putSync: medianSummary(items.map((item) => item.putSync)),
    bytes: median(items.map((item) => item.bytes)),
  };
}

function medianLocalRaw(items: LocalRawResult[]): LocalRawResult {
  return {
    fits: items.every((item) => item.fits),
    error: items.find((item) => item.error)?.error ?? null,
    chars: median(items.map((item) => item.chars)),
    bytes: median(items.map((item) => item.bytes)),
    stringifyMs: median(items.map((item) => item.stringifyMs)),
    setItemMs: median(items.map((item) => item.setItemMs)),
    storedChars: median(items.map((item) => item.storedChars)),
  };
}

function medianLocalAction(items: LocalActionResult[]): LocalActionResult {
  return {
    fits: items.every((item) => item.fits),
    error: items.find((item) => item.error)?.error ?? null,
    actions: medianSummary(items.map((item) => item.actions)),
    saves: medianSummary(items.map((item) => item.saves)),
    writes: median(items.map((item) => item.writes)),
    bytes: median(items.map((item) => item.bytes)),
  };
}

/** Median of three runs, so one host hiccup cannot decide the verdict. */
function aggregateSeries(series: RateSeries): RateRun {
  const runs = series.runs;
  const actionNames = runs[0]!.actions.map((action) => action.action);
  return {
    rate: series.rate,
    raw: runs[0]!.raw ? medianRaw(runs.map((run) => run.raw!)) : null,
    actions: actionNames.map((name) =>
      medianAction(
        runs
          .map((run) => run.actions.find((action) => action.action === name))
          .filter((action): action is ActionResult => action !== undefined),
      ),
    ),
    burst: runs[0]!.burst ? medianBurst(runs.map((run) => run.burst!)) : null,
    burstUnbatched: runs[0]!.burstUnbatched
      ? medianBurst(runs.map((run) => run.burstUnbatched!))
      : null,
    burstLegacy: runs[0]!.burstLegacy ? medianBurst(runs.map((run) => run.burstLegacy!)) : null,
    localRaw: runs[0]!.localRaw ? medianLocalRaw(runs.map((run) => run.localRaw!)) : null,
    local: runs[0]!.local
      ? medianLocalAction(
          runs.map((run) => run.local).filter((local): local is LocalActionResult => local !== null),
        )
      : null,
  };
}

function runCount(count: number): string {
  return `${count} run${count === 1 ? '' : 's'}`;
}

function range(values: number[]): string {
  if (values.length === 0) return 'n/a';
  const low = Math.min(...values);
  const high = Math.max(...values);
  return low === high ? `${ms(low)} ms` : `${ms(low)}–${ms(high)} ms`;
}

function ms(value: number): string {
  return value.toFixed(1);
}

function mib(value: number): string {
  return (value / MIB).toFixed(2);
}

function kib(value: number): string {
  return (value / KIB).toFixed(1);
}

function pad(value: string, width: number): string {
  return value.padStart(width);
}

function verdict(series: RateSeries[], state: BenchState): string[] {
  const oneSeries = series.find((entry) => entry.rate === 1);
  const fourSeries = series.find((entry) => entry.rate === 4);
  if (!oneSeries) return ['No desktop run was collected; the result is inconclusive.'];
  const one = aggregateSeries(oneSeries);
  const four = fourSeries ? aggregateSeries(fourSeries) : null;
  const chat = one.actions.find((action) => action.action === 'chat');
  const raw = one.raw;
  const local = one.localRaw;
  const lines: string[] = [];

  if (!chat || !raw || chat.putSync.n === 0) {
    return ['No usable write samples were collected; the result is inconclusive.'];
  }

  const chatRuns = oneSeries.runs
    .map((run) => run.actions.find((action) => action.action === 'chat'))
    .filter((action): action is ActionResult => action !== undefined);
  const p95s = chatRuns.map((action) => action.putSync.p95);
  const p95 = chat.putSync.p95;

  // Each save writes its changed records; use the slowest action measured at
  // 4× as the headline.
  const worstFour = (four?.actions ?? []).slice().sort((a, b) => b.putSync.p95 - a.putSync.p95)[0] ?? null;
  const fourName = worstFour?.action ?? 'save';
  const fourP95 = worstFour?.putSync.p95 ?? null;
  const fourP95s = (fourSeries?.runs ?? [])
    .map((run) => run.actions.find((action) => action.action === fourName)?.putSync.p95)
    .filter((value): value is number => value !== undefined);
  const sizeRatio = state.bytes.total / (SYNTHETIC_MIB * MIB);
  const desktopFrames = p95 / FRAME_MS;
  const desktopFrameText =
    desktopFrames < 1 ? 'below one frame' : desktopFrames < 1.5 ? 'about one frame' : `about ${Math.round(desktopFrames)} frames`;
  const desktopVerdict =
    p95 < FRAME_MS
      ? `desktop was not the problem (${ms(p95)} ms p95, ${desktopFrameText})`
      : `this host was already slow at 1× (${ms(p95)} ms p95, ${desktopFrameText})`;
  const desktopBlockerText =
    p95 < FRAME_MS ? 'but not a desktop blocker' : 'and desktop itself is already dropping frames on this host';

  lines.push(
    `The state is ${mib(state.bytes.total)} MiB, ${sizeRatio.toFixed(1)}× the earlier ${SYNTHETIC_MIB} MiB synthetic blob.`,
  );
  lines.push(
    `A chat save now writes its message record and the order, not the whole snapshot: ${ms(p95)} ms p95 of main-thread work at 1× CPU (${runCount(p95s.length)}: ${range(p95s)}; whole-snapshot clone reference ${ms(raw.putSync.p95)} ms). The earlier synthetic check reported ${SYNTHETIC_P95_MS} ms.`,
  );
  if (fourP95 !== null) {
    lines.push(
      `At 4× CPU — a coarse slow-phone proxy — the worst save clone (${fourName}) is ${ms(fourP95)} ms p95 (${runCount(fourP95s.length)}: ${range(fourP95s)}), about ${(fourP95 / SYNTHETIC_P95_MS).toFixed(1)}× the old synthetic figure.`,
    );
  }
  const batched = one.burst;
  const unbatched = one.burstUnbatched;
  const legacy = one.burstLegacy;
  if (batched && unbatched && legacy) {
    lines.push(
      `A 12-send burst at 40 ms wrote ${legacy.writes} records and ${ms(legacy.putSyncTotalMs)} ms of clone on the old awaited send path, ` +
        `${unbatched.writes} and ${ms(unbatched.putSyncTotalMs)} ms when both saves are fire-and-forget, ` +
        `and ${batched.writes} and ${ms(batched.putSyncTotalMs)} ms with the 120 ms window.`,
    );
  }
  const writes = series.flatMap((rate) => rate.runs.flatMap((run) => run.actions.map((action) => action.writes)));
  if (writes.length > 0) {
    const low = Math.min(...writes);
    const high = Math.max(...writes);
    lines.push(
      low === high
        ? `Write coalescing: ${low} record writes for 20 actions — no overlap in this sample; each action's records landed.`
        : `Write coalescing: ${low}–${high} record writes for 20 actions. The repository deliberately merges a save that arrives while another is in flight; fewer writes is the design, not a dropped save.`,
    );
  }
  const totalMib = state.bytes.total / MIB;
  const oldPerMib = SYNTHETIC_P95_MS / SYNTHETIC_MIB;
  lines.push(
    `Per MiB: old ${oldPerMib.toFixed(1)} ms/MiB; desktop ${(p95 / totalMib).toFixed(1)} ms/MiB` +
      `${fourP95 === null ? '' : `; 4× ${(fourP95 / totalMib).toFixed(1)} ms/MiB`}. ` +
      `${fourP95 !== null && Math.abs(fourP95 / totalMib - oldPerMib) < 3 ? 'The 4× figure lands on the old per-byte cost, which is consistent with a slower CPU rather than a different payload.' : 'The per-byte cost does not line up exactly with the old figure; treat the attribution as approximate.'}`,
  );
  const localSave = one.local?.saves.p95 ?? null;
  const localFour = four?.local?.saves.p95 ?? null;
  if (local) {
    if (!local.fits) {
      lines.push(
        `The localStorage fallback cannot store this state at all (${local.error ?? 'write rejected'}), so fallback saves are silently lost at this size.`,
      );
    } else {
      lines.push(
        `The localStorage fallback fits at ${mib(local.bytes)} MiB, but one save costs ${localSave === null ? 'no measurable time' : `${ms(localSave)} ms p95`} at 1× and ${localFour === null ? 'more' : `${ms(localFour)} ms p95`} at 4×` +
          `${localSave === null ? ' and is the larger stall at this size' : ` — ${(localSave / p95).toFixed(1)}× the IndexedDB path`}.`,
      );
    }
  }

  if (fourP95 !== null && fourP95 >= 50) {
    lines.push(
      `Verdict: ${desktopVerdict}, but the old ${SYNTHETIC_P95_MS} ms number was pointing at the slow-device cost. At 4× CPU the worst save (${fourName}) is ${ms(fourP95)} ms p95 (${range(fourP95s)}), roughly ${Math.max(1, Math.round(fourP95 / FRAME_MS))} dropped frames — a visible hitch whenever a message is sent or a Pokémon is edited, ${desktopBlockerText}.`,
    );
  } else if (fourP95 !== null && fourP95 >= 32) {
    lines.push(
      `Verdict: ${desktopVerdict}; a 4×-slower phone still spends ${ms(fourP95)} ms p95 cloning the snapshot for a ${fourName} save — roughly two to three dropped frames. That is a small, real hitch rather than a crisis, and it is the range the old number was pointing at.`,
    );
  } else if (p95 >= FRAME_MS) {
    lines.push(
      `Verdict: ${desktopVerdict}. At this heavy web size a save is ${desktopFrameText} at desktop speed and ${fourP95 === null ? 'unmeasured' : `${ms(fourP95)} ms`} at 4× CPU: a small but real hitch, not a crisis.`,
    );
  } else {
    lines.push(
      `Verdict: at this size the write is ${desktopFrameText} on this host (${ms(p95)} ms p95). The old ${SYNTHETIC_P95_MS} ms synthetic result did not reproduce with a realistic snapshot, so it is not evidence of a desktop user problem; the 4× CPU tail above is the number to watch on slower phones.`,
    );
  }
  if (localSave !== null && localFour !== null && fourP95 !== null && one.local?.fits && four?.local?.fits) {
    lines.push(
              `The fallback is the larger stall at this size: localStorage costs ${(localSave / p95).toFixed(1)}× the IndexedDB write on desktop and ${(localFour / fourP95).toFixed(1)}× at 4×. IndexedDB is the right web path; do not route a heavy save through localStorage.`,
    );
  }
  return lines;
}

async function main(): Promise<void> {
  const state = buildWebBenchState();
  if (state.counts.pokemon !== 2_000 || state.counts.chatMessages !== 1_200) {
    throw new Error(
      `benchmark state has unexpected counts: ${state.counts.pokemon} Pokémon, ${state.counts.chatMessages} messages`,
    );
  }

  let browser: Browser;
  try {
    browser = await chromium.launch({
      args: ['--js-flags=--expose-gc', '--enable-precise-memory-info'],
    });
  } catch (error) {
    const message = error instanceof Error ? error.message.split('\n')[0]! : String(error);
    console.error(`\nWeb repository benchmark needs Chromium for Playwright: ${message}`);
    console.error('Install it once with `npx playwright install chromium`.');
    process.exitCode = 1;
    return;
  }

  const directory = await buildPage();
  const { server, origin } = await startServer(directory);
  try {
    console.log('\nTrainer Companion — web repository at heavy realistic web maximum\n');
    console.log(
      `State: ${state.counts.pokemon.toLocaleString()} Pokémon, ${state.counts.chatMessages.toLocaleString()} messages, ` +
        `${state.counts.scans} scans, ${state.counts.parties} parties, ${state.counts.friends} friends, ` +
        `${state.counts.cupTeams} cup teams, ${state.counts.chatRooms} chat rooms`,
    );
    console.log(
      `Snapshot: ${mib(state.bytes.total)} MiB JSON (${state.chars.toLocaleString()} chars)\n` +
        `  box ${mib(state.bytes.box)} MiB · chat ${mib(state.bytes.chat)} MiB · scans ${mib(state.bytes.scans)} MiB · ` +
        `parties ${kib(state.bytes.parties)} KiB · settings ${kib(state.bytes.settings)} KiB\n` +
        `  Web maximum: the 1,200-message, 500-scan, 100-friend and 30-cup-team caps are full; thumbnails are native-only and null here.\n`,
    );

    const repeats = Number(process.env.BENCH_REPEATS ?? '3');
    if (!Number.isInteger(repeats) || repeats < 1 || repeats > 10) {
      console.error('BENCH_REPEATS must be an integer from 1 to 10.');
      process.exitCode = 1;
      return;
    }
    console.log(`Taking ${repeats} independent sample${repeats === 1 ? '' : 's'} per CPU rate; tables show the median.\n`);
    const series: RateSeries[] = [];
    for (const rate of [1, 4]) {
      const rateRuns: RateRun[] = [];
      for (let rep = 0; rep < repeats; rep += 1) {
        console.log(
          `Measuring at ${rate === 1 ? 'desktop speed (1× CPU)' : 'slow-phone proxy (4× CPU)'} — sample ${rep + 1}/${repeats}…`,
        );
        rateRuns.push(await runRate(browser, origin, state, rate, { full: true }));
        await new Promise((resolve) => setTimeout(resolve, 300));
      }
      series.push({ rate, runs: rateRuns });
    }
    const runs = series.map(aggregateSeries);

    console.log('\nWhole-snapshot IndexedDB write — synchronous main-thread cost\n');
    console.log('  scenario            p50      p95      max     transaction p95');
    for (const run of runs) {
      if (!run.raw) continue;
      console.log(
        `  ${run.rate}× CPU           ${pad(ms(run.raw.putSync.p50), 7)}  ${pad(ms(run.raw.putSync.p95), 7)}  ` +
          `${pad(ms(run.raw.putSync.max), 7)}  ${pad(ms(run.raw.txTotal.p95), 7)} ms`,
      );
    }

    console.log('\nRepository actions at 2,000 Pokémon / 1,200 messages\n');
    console.log('  CPU  action          action p95  put p50  put p95  writes');
    console.log('  (Writes are records: a chat action writes its message and the order; saves coalesce while one is in flight.)');
    for (const run of runs) {
      for (const action of run.actions) {
        console.log(
          `  ${pad(String(run.rate), 2)}×  ${action.action.padEnd(13)}  ${pad(ms(action.actions.p95), 10)}  ` +
            `${pad(ms(action.putSync.p50), 9)}  ${pad(ms(action.putSync.p95), 8)}  ${pad(String(action.writes), 6)}`,
        );
      }
    }

    console.log('\nChat burst (12 fire-and-forget sends, 40 ms apart) — records written and total clone\n');
    for (const run of runs) {
      if (run.burstLegacy) {
        console.log(
          `  ${run.rate}× CPU old awaited send: ${run.burstLegacy.writes} writes, ` +
            `${ms(run.burstLegacy.putSyncTotalMs)} ms total clone`,
        );
      }
      if (run.burstUnbatched) {
        console.log(
          `  ${run.rate}× CPU new send, no window: ${run.burstUnbatched.writes} writes, ` +
            `${ms(run.burstUnbatched.putSyncTotalMs)} ms total clone`,
        );
      }
      if (run.burst) {
        console.log(
          `  ${run.rate}× CPU new send + 120 ms window: ${run.burst.writes} writes, ` +
            `${ms(run.burst.putSyncTotalMs)} ms total clone`,
        );
      }
    }

    console.log('\nlocalStorage fallback\n');
    for (const run of runs) {
      if (!run.localRaw) continue;
      const local = run.localRaw;
      console.log(
        `  ${run.rate}× CPU: ${local.fits ? 'fits' : 'DOES NOT FIT'} — ${mib(local.bytes)} MiB, ` +
          `stringify ${ms(local.stringifyMs)} ms, setItem ${ms(local.setItemMs)} ms` +
          (local.error ? ` (${local.error})` : ''),
      );
      if (run.local?.fits) {
        console.log(
          `         action ${ms(run.local.actions.p95)} ms p95, save ${ms(run.local.saves.p95)} ms p95`
        );
      } else if (run.local?.error) {
        console.log(`         local action failed: ${run.local.error}`);
      }
    }

    console.log('\nScaling (raw whole-snapshot put, 1× CPU)\n');
    console.log('  Pokémon   messages   MiB     clone p50  clone p95  transaction p95');
    console.log('  (The 1.19 MiB point is 94% of the old 1.27 MiB synthetic size: a size control.)');
    // The scaling points reuse the complex generator but keep the message ratio
    // close to a real heavy user's history.
    const scalePoints = [
      { pokemon: 250, messages: 150, scans: 125, parties: 8 },
      { pokemon: 500, messages: 300, scans: 250, parties: 12 },
      { pokemon: 1_000, messages: 600, scans: 500, parties: 18 },
      { pokemon: 2_000, messages: 1_200, scans: 500, parties: 24 },
    ];
    const scaleContext = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: 'en-US' });
    try {
      const page = await openBenchPage(scaleContext, origin);
      for (const point of scalePoints) {
        const scaled = buildWebBenchState(point);
        await setState(page, scaled);
        const result = (await page.evaluate(
          () => (window as unknown as { __bench: { rawIdb(iterations: number): Promise<RawResult> } }).__bench.rawIdb(16),
        )) as RawResult;
        console.log(
          `  ${pad(point.pokemon.toLocaleString(), 7)}   ${pad(point.messages.toLocaleString(), 8)}   ` +
            `${pad(mib(scaled.bytes.total), 5)}   ${pad(ms(result.putSync.p50), 9)}  ${pad(ms(result.putSync.p95), 9)}  ${pad(ms(result.txTotal.p95), 14)}`,
        );
      }
    } finally {
      await scaleContext.close();
    }

    console.log('\nJS heap around 20 chat saves (forced GC before and after)\n');
    const memoryContext = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: 'en-US' });
    try {
      const page = await openBenchPage(memoryContext, origin);
      await setState(page, state);
      const memory = (await page.evaluate(
        () =>
          (
            window as unknown as {
              __bench: {
                repoMemory(iterations: number): Promise<{
                  iterations: number;
                  beforeBytes: number;
                  peakBytes: number;
                  afterBytes: number;
                  retainedBytes: number;
                }>;
              };
            }
          ).__bench.repoMemory(20),
      )) as {
        iterations: number;
        beforeBytes: number;
        peakBytes: number;
        afterBytes: number;
        retainedBytes: number;
      };
      if (memory.beforeBytes === 0) {
        console.log('  Chromium did not expose performance.memory; heap result unavailable.');
      } else {
        console.log(
          `  before ${mib(memory.beforeBytes)} MiB · peak ${mib(memory.peakBytes)} MiB ` +
            `(+${mib(memory.peakBytes - memory.beforeBytes)} MiB) · after ${mib(memory.afterBytes)} MiB · ` +
            `retained ${kib(memory.retainedBytes)} KiB over ${memory.iterations} saves`,
        );
      }
    } finally {
      await memoryContext.close();
    }

    console.log('\nWhat this means\n');
    for (const line of verdict(series, state)) console.log(`- ${line}`);
    console.log(
      '\nHost: Chromium (headless) on this computer, IndexedDB backed by local disk. CPU throttling is a coarse phone proxy, not a device measurement. ' +
        'The write is asynchronous, but the structured clone inside put() is synchronous on the main thread; it delays the next paint.',
    );
  } finally {
    await browser.close();
    server.closeAllConnections();
    server.close();
    await rm(directory, { recursive: true, force: true });
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
