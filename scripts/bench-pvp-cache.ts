import { readFileSync } from 'node:fs';
import {
  maxLevelForCap,
  topCupCandidates,
  type Catalogue,
  type LeagueId,
} from '../packages/engine/src/index.js';

/**
 * Measures the cup ranking path on a box whose rows cycle through many
 * distinct, eligible forms and distinct IVs, and ranks it in all three leagues.
 * Each row is its own rank-cache key, so a 2,000-row box puts 6,000 keys
 * through the per-IV cache. Raise the row count past 2,730 to push more keys
 * than the 8,192-entry bound holds and watch the warm run fall back towards the
 * cold cost; below 4,096 rows every (form, IV, league) key is unique.
 *
 *   npm run bench:pvp-cache -- 1200 3        # 2,000 rows, 6,000 keys
 *   npm run bench:pvp-cache -- 1200 3 3000   # 3,000 rows, 9,000 keys
 */
const distinctTarget = Number(process.argv[2] ?? 800);
const runs = Number(process.argv[3] ?? 3);
const boxRows = Number(process.argv[4] ?? 2_000);
const bundle = JSON.parse(readFileSync('packages/data/out/bundle.v1.json', 'utf8')) as Catalogue;
const forms = new Map(bundle.forms.map((form) => [form.id, form]));
const leagues: LeagueId[] = ['great', 'ultra', 'master'];
const cups = leagues.map((league) => {
  const cup = bundle.cups.find((entry) => entry.league === league);
  if (!cup) throw new Error(`The bundle has no ${league} cup.`);
  return cup;
});
const ivs = { atk: 0, def: 15, sta: 15 };
const eligible = bundle.forms
  .filter(
    (form) =>
      form.released &&
      !form.isMega &&
      !form.isPrimal &&
      maxLevelForCap(form, ivs, cups[0]!.cpCap) !== null,
  )
  .sort((a, b) => a.id.localeCompare(b.id));
const distinct = eligible.slice(0, Math.min(distinctTarget, eligible.length));
const box = Array.from({ length: boxRows }, (_, index) => ({
  id: `bench-${index}`,
  formId: distinct[index % distinct.length]!.id,
  // A different spread per row, so rows do not collapse onto one cache key.
  ivAtk: index & 15,
  ivDef: (index >> 4) & 15,
  ivSta: (index >> 8) & 15,
  levelX2: 40,
  flags: { shadow: false },
}));

console.log(
  JSON.stringify({
    eligibleForms: eligible.length,
    distinctForms: distinct.length,
    boxRows: box.length,
    rowsPerForm: box.length / distinct.length,
    rankKeys: box.length * cups.length,
    // Mirrors RANK_CACHE_LIMIT in packages/engine/src/pvp.ts.
    rankCacheBound: 8_192,
    withinBound: box.length * cups.length <= 8_192,
    leagues,
  }),
);

const timings: number[] = [];
for (let run = 0; run < runs; run++) {
  const start = performance.now();
  let found = 0;
  for (const cup of cups) found += topCupCandidates(box, forms, cup, 20).length;
  const elapsed = performance.now() - start;
  timings.push(elapsed);
  console.log(`run ${run}: ${elapsed.toFixed(1)} ms, ${found} candidates`);
}

const warm = timings.slice(1).sort((a, b) => a - b);
const median = warm[Math.floor(warm.length / 2)] ?? 0;
console.log(
  `cold: ${timings[0]?.toFixed(1) ?? 'n/a'} ms; warm median: ${median.toFixed(1)} ms; ` +
    `keys: ${box.length * cups.length}/${8_192} (${(((box.length * cups.length) / 8_192) * 100).toFixed(0)}%)`,
);
