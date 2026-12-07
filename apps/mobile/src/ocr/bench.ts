import type { ScanResult } from '@pt/scanner';

/** What a labelled screenshot actually contains. Missing fields are not scored. */
export interface OcrTruth {
  cp?: number | null;
  formId?: string | null;
  ivs?: { atk: number; def: number; sta: number } | null;
}

export interface OcrPrediction {
  status: ScanResult['status'];
  cp: number | null;
  formId: string | null;
  ivs: { atk: number; def: number; sta: number } | null;
  savable: boolean;
  ms: number;
  /** Scanner field confidence, used to fit abstention thresholds. */
  confidence?: { cp: number; species: number; iv: number; overall: number };
}

export interface OcrCase {
  name: string;
  truth: OcrTruth;
  prediction: OcrPrediction;
}

export interface FieldScore {
  correct: number;
  total: number;
  accuracy: number;
}

export interface OcrBenchSummary {
  count: number;
  labelled: number;
  cp: FieldScore & { missing: number; offByOne: number; wrong: number };
  species: FieldScore & {
    missing: number;
    confusedWith: Record<string, Record<string, number>>;
  };
  ivs: FieldScore & {
    atk: number[][];
    def: number[][];
    sta: number[][];
  };
  full: FieldScore;
  savable: {
    saved: number;
    correct: number;
    wrong: number;
    precision: number;
    recall: number;
  };
  timing: { avg: number; p50: number; p95: number; min: number; max: number };
}

function hasCp(truth: OcrTruth): truth is OcrTruth & { cp: number } {
  return typeof truth.cp === 'number' && Number.isFinite(truth.cp);
}

function hasForm(truth: OcrTruth): truth is OcrTruth & { formId: string } {
  return typeof truth.formId === 'string' && truth.formId.length > 0;
}

function hasIvs(
  truth: OcrTruth,
): truth is OcrTruth & { ivs: { atk: number; def: number; sta: number } } {
  return (
    Boolean(truth.ivs) &&
    Number.isInteger(truth.ivs?.atk) &&
    Number.isInteger(truth.ivs?.def) &&
    Number.isInteger(truth.ivs?.sta)
  );
}

function matrix(): number[][] {
  return Array.from({ length: 16 }, () => new Array<number>(16).fill(0));
}

function bump(table: number[][], truth: number, predicted: number | null): void {
  if (predicted === null || predicted < 0 || predicted > 15) return;
  table[truth]![predicted]! += 1;
}

export type CalibrationField = 'cp' | 'species' | 'iv';

export interface ThresholdRecommendation {
  field: CalibrationField;
  /** null when no threshold reaches the target on this corpus. */
  threshold: number | null;
  precision: number;
  recall: number;
  support: number;
  note: string;
}

export interface ReliabilityBucket {
  lower: number;
  upper: number;
  count: number;
  predicted: number;
  observed: number;
}

interface CalibrationCase {
  confidence: number;
  correct: boolean;
}

function calibrationCases(cases: readonly OcrCase[], field: CalibrationField): CalibrationCase[] {
  const out: CalibrationCase[] = [];
  for (const entry of cases) {
    const confidence = entry.prediction.confidence?.[field];
    if (typeof confidence !== 'number' || !Number.isFinite(confidence)) continue;
    const { truth, prediction } = entry;
    if (field === 'cp') {
      if (!hasCp(truth)) continue;
      out.push({ confidence, correct: prediction.cp === truth.cp });
    } else if (field === 'species') {
      if (!hasForm(truth)) continue;
      out.push({ confidence, correct: prediction.formId === truth.formId });
    } else {
      if (!hasIvs(truth)) continue;
      out.push({
        confidence,
        correct:
          prediction.ivs?.atk === truth.ivs.atk &&
          prediction.ivs?.def === truth.ivs.def &&
          prediction.ivs?.sta === truth.ivs.sta,
      });
    }
  }
  return out;
}

/**
 * Turn labelled runs into an abstention recommendation. This is the bridge
 * from "the scanner feels confident" to "a threshold saved this corpus at
 * 98% precision": the app's fixed thresholds stay in code until a real run
 * produces these numbers, then they can be copied into SCAN_THRESHOLDS.
 */
export function recommendThresholds(
  cases: readonly OcrCase[],
  targetPrecision = 0.98,
): ThresholdRecommendation[] {
  return (['cp', 'species', 'iv'] as const).map((field) => {
    const points = calibrationCases(cases, field);
    const totalCorrect = points.filter((point) => point.correct).length;
    const minimumSupport = Math.min(5, points.length);
    let fallback: { threshold: number; precision: number; recall: number; accepted: number } | null = null;

    for (let step = 0; step <= 50; step++) {
      const threshold = Math.round((0.5 + step * 0.01) * 100) / 100;
      const accepted = points.filter((point) => point.confidence >= threshold);
      if (accepted.length === 0) continue;
      const correct = accepted.filter((point) => point.correct).length;
      const precision = correct / accepted.length;
      const recall = totalCorrect === 0 ? 0 : correct / totalCorrect;
      if (!fallback || precision > fallback.precision) fallback = { threshold, precision, recall, accepted: accepted.length };
      if (precision >= targetPrecision && accepted.length >= minimumSupport) {
        return {
          field,
          threshold,
          precision: Math.round(precision * 1000) / 1000,
          recall: Math.round(recall * 1000) / 1000,
          support: accepted.length,
          note: `Lowest threshold reaching ${(targetPrecision * 100).toFixed(0)}% precision.`,
        };
      }
    }

    return {
      field,
      threshold: null,
      precision: fallback ? Math.round(fallback.precision * 1000) / 1000 : 0,
      recall: fallback ? Math.round(fallback.recall * 1000) / 1000 : 0,
      support: points.length,
      note:
        points.length === 0
          ? 'No labelled confidence data for this field.'
          : `No threshold reached ${(targetPrecision * 100).toFixed(0)}% precision; collect more labelled failures.`,
    };
  });
}

/** Predicted-vs-observed accuracy by 0.1 confidence bucket. */
export function reliability(
  cases: readonly OcrCase[],
  field: CalibrationField,
): ReliabilityBucket[] {
  const points = calibrationCases(cases, field);
  const buckets = new Map<number, { count: number; predicted: number; correct: number }>();
  for (const point of points) {
    const lower = Math.min(0.9, Math.max(0.5, Math.floor(point.confidence * 10) / 10));
    const bucket = buckets.get(lower) ?? { count: 0, predicted: 0, correct: 0 };
    bucket.count += 1;
    bucket.predicted += point.confidence;
    bucket.correct += point.correct ? 1 : 0;
    buckets.set(lower, bucket);
  }
  return [...buckets.entries()]
    .sort(([a], [b]) => a - b)
    .map(([lower, bucket]) => ({
      lower,
      upper: Math.min(1, lower + 0.1),
      count: bucket.count,
      predicted: Math.round((bucket.predicted / bucket.count) * 1000) / 1000,
      observed: Math.round((bucket.correct / bucket.count) * 1000) / 1000,
    }));
}

export function percentile(values: readonly number[], p: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const rank = Math.min(sorted.length - 1, Math.max(0, Math.ceil(p * sorted.length) - 1));
  return sorted[rank]!;
}

/**
 * Score a labelled run the way the product actually fails: per field, per IV
 * stat, and as an auto-save. Aggregate accuracy alone hides the expensive
 * case, a confident save that is exactly wrong.
 */
export function summariseOcrBench(cases: readonly OcrCase[]): OcrBenchSummary {
  const cp = { correct: 0, total: 0, accuracy: 0, missing: 0, offByOne: 0, wrong: 0 };
  const species = {
    correct: 0,
    total: 0,
    accuracy: 0,
    missing: 0,
    confusedWith: {} as Record<string, Record<string, number>>,
  };
  const ivs = {
    correct: 0,
    total: 0,
    accuracy: 0,
    atk: matrix(),
    def: matrix(),
    sta: matrix(),
  };
  const full = { correct: 0, total: 0, accuracy: 0 };
  const savable = { saved: 0, correct: 0, wrong: 0, precision: 0, recall: 0 };
  const durations: number[] = [];
  let labelled = 0;

  for (const entry of cases) {
    const { truth, prediction } = entry;
    if (Number.isFinite(prediction.ms) && prediction.ms >= 0) durations.push(prediction.ms);
    if (hasCp(truth) || hasForm(truth) || hasIvs(truth)) labelled += 1;

    if (hasCp(truth)) {
      cp.total += 1;
      if (prediction.cp === null) cp.missing += 1;
      else if (prediction.cp === truth.cp) cp.correct += 1;
      else if (Math.abs(prediction.cp - truth.cp) === 1) cp.offByOne += 1;
      else cp.wrong += 1;
    }

    if (hasForm(truth)) {
      species.total += 1;
      if (prediction.formId === null) species.missing += 1;
      else if (prediction.formId === truth.formId) species.correct += 1;
      const row = (species.confusedWith[truth.formId] ??= {});
      const key = prediction.formId ?? 'missing';
      row[key] = (row[key] ?? 0) + 1;
    }

    const ivTruth = hasIvs(truth);
    if (ivTruth) {
      for (const key of ['atk', 'def', 'sta'] as const) {
        bump(ivs[key], truth.ivs[key], prediction.ivs?.[key] ?? null);
      }
      ivs.total += 1;
      if (
        prediction.ivs?.atk === truth.ivs.atk &&
        prediction.ivs?.def === truth.ivs.def &&
        prediction.ivs?.sta === truth.ivs.sta
      ) {
        ivs.correct += 1;
      }
    }

    const fullTruth = hasCp(truth) && hasForm(truth) && ivTruth;
    if (fullTruth) {
      full.total += 1;
      const exact =
        prediction.cp === truth.cp &&
        prediction.formId === truth.formId &&
        prediction.ivs?.atk === truth.ivs.atk &&
        prediction.ivs?.def === truth.ivs.def &&
        prediction.ivs?.sta === truth.ivs.sta;
      if (exact) full.correct += 1;
      if (prediction.savable) {
        savable.saved += 1;
        if (exact) savable.correct += 1;
        else savable.wrong += 1;
      }
    }
  }

  const ratio = (correct: number, total: number) => (total === 0 ? 0 : Math.round((correct / total) * 1000) / 1000);
  cp.accuracy = ratio(cp.correct, cp.total);
  species.accuracy = ratio(species.correct, species.total);
  ivs.accuracy = ratio(ivs.correct, ivs.total);
  full.accuracy = ratio(full.correct, full.total);
  savable.precision = ratio(savable.correct, savable.correct + savable.wrong);
  savable.recall = ratio(savable.correct, full.correct);

  const avg =
    durations.length === 0 ? 0 : Math.round(durations.reduce((sum, value) => sum + value, 0) / durations.length);
  return {
    count: cases.length,
    labelled,
    cp,
    species,
    ivs,
    full,
    savable,
    timing: {
      avg,
      p50: percentile(durations, 0.5),
      p95: percentile(durations, 0.95),
      min: durations.length === 0 ? 0 : Math.min(...durations),
      max: durations.length === 0 ? 0 : Math.max(...durations),
    },
  };
}

/** Human-readable one-screen report for the bench page. */
export function formatOcrBench(summary: OcrBenchSummary): string {
  const pct = (value: number) => `${(value * 100).toFixed(1)}%`;
  const lines = [
    `Screens: ${summary.count} (${summary.labelled} labelled)`,
    `CP exact: ${summary.cp.correct}/${summary.cp.total} ${pct(summary.cp.accuracy)} · off-by-one ${summary.cp.offByOne} · wrong ${summary.cp.wrong} · missing ${summary.cp.missing}`,
    `Species: ${summary.species.correct}/${summary.species.total} ${pct(summary.species.accuracy)} · missing ${summary.species.missing}`,
    `IVs: ${summary.ivs.correct}/${summary.ivs.total} ${pct(summary.ivs.accuracy)}`,
    `Full exact: ${summary.full.correct}/${summary.full.total} ${pct(summary.full.accuracy)}`,
    `Auto-save: ${summary.savable.correct} correct · ${summary.savable.wrong} wrong · precision ${pct(summary.savable.precision)} · recall ${pct(summary.savable.recall)}`,
    `Timing: avg ${summary.timing.avg} ms · p50 ${summary.timing.p50} ms · p95 ${summary.timing.p95} ms`,
  ];
  const confusions = Object.entries(summary.species.confusedWith)
    .flatMap(([truth, row]) =>
      Object.entries(row)
        .filter(([predicted]) => predicted !== truth)
        .map(([predicted, count]) => `${truth} → ${predicted}: ${count}`),
    )
    .slice(0, 12);
  if (confusions.length > 0) lines.push('', 'Species mix-ups:', ...confusions);
  return lines.join('\n');
}
