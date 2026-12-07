/**
 * The screenshot pipeline budget: 30 mixed appraisals through the real scanner
 * and then the browser two-layout activity path, p95 over 10 runs. `npm test`
 * builds the bundle this reads.
 */
import { readFileSync } from 'node:fs';
import { cpAtLevel, type Catalogue } from '../packages/engine/src/index.js';
import {
  scanBatch,
  syntheticBar,
  type OcrToken,
  type ScanInput,
} from '../packages/scanner/src/index.js';
import { scanOcrResult } from '../apps/mobile/src/auto/ocrScan.js';
import type { NativeOcrResult } from '../apps/mobile/src/native/ocr.js';
import { PERFORMANCE_BUDGETS } from './performance-budgets.js';

const bundle = JSON.parse(
  readFileSync('packages/data/out/bundle.v1.json', 'utf8'),
) as Catalogue;
const forms = bundle.forms;
const garchomp = forms.find((form) => form.id === 'garchomp');
if (!garchomp) throw new Error('garchomp missing from the catalogue bundle');

const ivs = { atk: 15, def: 14, sta: 13 };
const cp = cpAtLevel(garchomp, ivs, 80);

function inputFor(index: number): ScanInput {
  const fuzzy = index % 5 === 0;
  const partialBars = index % 7 === 0;
  const name = fuzzy ? 'Garchornp' : 'Garchomp';
  const tokens: OcrToken[] = [
    { text: name, confidence: 0.97, box: { x: 0.1, y: 0.13, w: 0.4, h: 0.04 } },
    { text: `CP ${cp}`, confidence: 0.97, box: { x: 0.1, y: 0.21, w: 0.3, h: 0.04 } },
    { text: 'Appraise', confidence: 0.99, box: { x: 0.1, y: 0.3, w: 0.3, h: 0.04 } },
  ];
  return {
    profileId: index % 2 === 0 ? 'ios-appraisal-v3' : 'android-appraisal-v3',
    tokens,
    barSamples: partialBars
      ? { atk: syntheticBar(ivs.atk), def: null, sta: null }
      : {
          atk: syntheticBar(ivs.atk),
          def: syntheticBar(ivs.def),
          sta: syntheticBar(ivs.sta),
        },
  };
}

const inputs = Array.from({ length: 30 }, (_, index) => inputFor(index));
const context = { forms };
const image = { width: 1170, height: 2532 };

/** Both layout variants get the same tokens and samples, so they must agree. */
function ocrFor(input: ScanInput): NativeOcrResult {
  return {
    tokens: input.tokens,
    barSamples: input.barSamples,
    image,
    variants: ['ios-appraisal-v3', 'android-appraisal-v3'].map((profileId) => ({
      profileId,
      tokens: input.tokens,
      barSamples: input.barSamples,
      image,
    })),
  };
}

function assertActivity(result: ReturnType<typeof scanOcrResult>): void {
  if (
    result.status === 'rejected' ||
    result.cp !== cp ||
    result.formId !== 'garchomp' ||
    result.error === 'layout_ambiguous'
  ) {
    throw new Error(
      `two-layout activity produced ${result.status}/${result.error ?? 'no error'} for CP ${result.cp} ${result.formId}; expected a readable Garchomp read`,
    );
  }
}

function assertBatch(batch: ReturnType<typeof scanBatch>): void {
  if (
    batch.results.length !== 30 ||
    batch.rejected !== 0 ||
    batch.ok + batch.repaired !== 30 ||
    batch.ok < 20 ||
    batch.repaired < 1
  ) {
    throw new Error(
      `scan batch produced ${batch.ok} ok / ${batch.repaired} repair / ${batch.rejected} rejected; expected readable cases on both paths and 0 rejected`,
    );
  }
}

// Warm the prepared-name cache, then measure complete batches.
for (let i = 0; i < 2; i++) assertBatch(scanBatch(inputs, context));
const timings: number[] = [];
for (let i = 0; i < 10; i++) {
  const start = performance.now();
  assertBatch(scanBatch(inputs, context));
  timings.push(performance.now() - start);
}
timings.sort((a, b) => a - b);
const median = timings[Math.floor(timings.length / 2)]!;
const p95 = timings[Math.min(timings.length - 1, Math.floor(timings.length * 0.95))]!;
const budget = PERFORMANCE_BUDGETS.scanner.batch30P95Ms;
console.log(
  `Scan pipeline, 30 screenshots: median ${median.toFixed(1)} ms, p95 ${p95.toFixed(1)} ms (budget ${budget} ms).`,
);
if (p95 >= budget) {
  console.error(`Scan pipeline p95 ${p95.toFixed(1)} ms exceeds the ${budget} ms budget.`);
  process.exitCode = 1;
}

const activityInputs = inputs.map(ocrFor);
for (let i = 0; i < 2; i++) {
  for (const input of activityInputs) assertActivity(scanOcrResult(input, forms));
}
const activityTimings: number[] = [];
for (let i = 0; i < 10; i++) {
  const start = performance.now();
  for (const input of activityInputs) assertActivity(scanOcrResult(input, forms));
  activityTimings.push(performance.now() - start);
}
activityTimings.sort((a, b) => a - b);
const activityMedian = activityTimings[Math.floor(activityTimings.length / 2)]!;
const activityP95 =
  activityTimings[Math.min(activityTimings.length - 1, Math.floor(activityTimings.length * 0.95))]!;
const activityBudget = PERFORMANCE_BUDGETS.scanner.activity30P95Ms;
console.log(
  `OCR two-layout activity, 30 screenshots: median ${activityMedian.toFixed(1)} ms, p95 ${activityP95.toFixed(1)} ms (budget ${activityBudget} ms).`,
);
if (activityP95 >= activityBudget) {
  console.error(
    `OCR two-layout activity p95 ${activityP95.toFixed(1)} ms exceeds the ${activityBudget} ms budget.`,
  );
  process.exitCode = 1;
}
