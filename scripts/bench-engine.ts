/**
 * The §18 Rust trigger, measured rather than argued:
 *   - party build p95 for a 2,000-Pokémon box (target: under 150 ms)
 *   - median/p95 for every party mode on the same box
 *   - retained heap over 25 builds when run under Bun (base/peak/retained)
 *   - 10,000 move-cycle and time-to-win evaluations (target: under 1.5 s)
 *
 * If any budget fails on a Pixel 5a, port packages/engine to Rust behind the fixed
 * SimInput → SimResult interface. Until then, TypeScript is the right call.
 */
import { readFileSync } from 'node:fs';
import { demoBox } from '../packages/data/src/fixtures.js';
import {
  buildParty,
  cpAtLevel,
  moveCycle,
  presetConfig,
  timeToWin,
  type Catalogue,
  type OwnedPokemon,
  type PartyConfig,
  type PartyMode,
} from '../packages/engine/src/index.js';
import { PERFORMANCE_BUDGETS } from './performance-budgets.js';

const bundle = JSON.parse(readFileSync('packages/data/out/bundle.v1.json', 'utf8')) as Catalogue;
const forms = new Map(bundle.forms.map((f) => [f.id, f]));
const moves = new Map(bundle.moves.map((m) => [m.id, m]));
const boss = bundle.bosses.find((b) => b.formId === 'mewtwo' && b.kind === 'normal') ?? bundle.bosses[0]!;

for (const id of ['mewtwo', 'rayquaza', 'garchomp', 'tyranitar', 'metagross']) {
  const form = forms.get(id);
  if (!form) continue;
  console.log(
    `${id}: base ${form.base.atk}/${form.base.def}/${form.base.sta}, CP40 perfect ${cpAtLevel(form, { atk: 15, def: 15, sta: 15 }, 80)}, moves ${form.fastMoves.length}/${form.chargedMoves.length}`,
  );
}

const demo = demoBox(Date.UTC(2026, 11, 1));
const box: OwnedPokemon[] = [];
for (let i = 0; i < 2000; i++) {
  const source = demo[i % demo.length]!;
  box.push({ ...source, id: `bench-${i}` });
}

const catalogue = { forms, moves };
const config: PartyConfig = presetConfig('party_of_3', { weather: 'windy' });
const now = Date.UTC(2026, 11, 1);

function percentile(values: number[], p: number): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length))]!;
}

// Warm the caches, then measure.
buildParty({ box, boss, config, catalogue, now });
const timings: number[] = [];
for (let i = 0; i < 30; i++) {
  const start = performance.now();
  buildParty({ box, boss, config, catalogue, now });
  timings.push(performance.now() - start);
}
const partyP95 = percentile(timings, 95);
console.log(
  `Party build, 2,000 box: median ${percentile(timings, 50).toFixed(1)} ms, p95 ${partyP95.toFixed(1)} ms (budget ${PERFORMANCE_BUDGETS.engine.partyP95Ms} ms).`,
);

const modes: PartyMode[] = ['max_dps', 'max_tdo', 'survive_clock', 'cheapest', 'keep_one_each'];
for (const mode of modes) {
  const modeConfig = presetConfig('party_of_3', {}, 'windy', mode);
  buildParty({ box, boss, config: modeConfig, catalogue, now });
  const samples: number[] = [];
  for (let i = 0; i < 30; i++) {
    const start = performance.now();
    buildParty({ box, boss, config: modeConfig, catalogue, now });
    samples.push(performance.now() - start);
  }
  console.log(
    `Mode ${mode.padEnd(13)}: median ${percentile(samples, 50).toFixed(1)} ms, p95 ${percentile(samples, 95).toFixed(1)} ms.`,
  );
}

const bun = (globalThis as unknown as { Bun?: { gc: (force: boolean) => void } }).Bun;
if (bun) {
  bun.gc(true);
  const base = process.memoryUsage().heapUsed;
  let peak = base;
  for (let i = 0; i < 25; i++) {
    buildParty({ box, boss, config, catalogue, now });
    peak = Math.max(peak, process.memoryUsage().heapUsed);
  }
  bun.gc(true);
  const retained = process.memoryUsage().heapUsed;
  const mib = 1024 * 1024;
  console.log(
    `Heap, 25 builds: base ${(base / mib).toFixed(2)} MiB, peak ${(peak / mib).toFixed(2)} MiB, retained ${(
      (retained - base) / 1024
    ).toFixed(1)} KiB.`,
  );
} else {
  console.log('Heap: skipped (run with bun to enable Bun.gc).');
}

const fast = moves.get('DRAGON_TAIL');
const charged = moves.get('OUTRAGE');
const attack = 200;
const bossDef = 180;
const startCycle = performance.now();
for (let i = 0; i < 10_000; i++) moveCycle(fast!, charged!, attack, bossDef, [1.2, 1.6], [1.2, 1.6]);
const cycleMs = performance.now() - startCycle;
console.log(`10,000 move cycles: ${cycleMs.toFixed(1)} ms (budget ${PERFORMANCE_BUDGETS.engine.moveCycles10kMs} ms).`);

const startTtw = performance.now();
for (let i = 0; i < 10_000; i++) timeToWin(15000, 45, 900, 3);
const ttwMs = performance.now() - startTtw;
console.log(`10,000 time-to-win evaluations: ${ttwMs.toFixed(1)} ms (budget ${PERFORMANCE_BUDGETS.engine.ttw10kMs} ms).`);

const failures = [
  partyP95 >= PERFORMANCE_BUDGETS.engine.partyP95Ms
    ? `party p95 ${partyP95.toFixed(1)} ms ≥ ${PERFORMANCE_BUDGETS.engine.partyP95Ms} ms`
    : null,
  cycleMs >= PERFORMANCE_BUDGETS.engine.moveCycles10kMs
    ? `10,000 move cycles ${cycleMs.toFixed(1)} ms ≥ ${PERFORMANCE_BUDGETS.engine.moveCycles10kMs} ms`
    : null,
  ttwMs >= PERFORMANCE_BUDGETS.engine.ttw10kMs
    ? `10,000 time-to-win ${ttwMs.toFixed(1)} ms ≥ ${PERFORMANCE_BUDGETS.engine.ttw10kMs} ms`
    : null,
].filter((failure): failure is string => failure !== null);

if (failures.length > 0) {
  console.error('\nEngine performance budget failed:');
  for (const failure of failures) console.error(`- ${failure}`);
  console.error('Trigger met — port the engine to Rust behind SimInput → SimResult.');
  process.exit(1);
}
console.log('Verdict: TypeScript holds; no Rust port warranted.');
