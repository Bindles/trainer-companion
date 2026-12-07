import type { Catalogue } from '@pt/engine';
import rawBundle from '../../assets/bundle.v1.json';
import { scanOcrResult } from '../auto/ocrScan';
import { recognizeScreenshot } from '../native/ocr.web';
import {
  formatOcrBench,
  recommendThresholds,
  reliability,
  summariseOcrBench,
  type OcrCase,
  type OcrPrediction,
  type OcrTruth,
} from '../ocr/bench';

const bundle = rawBundle as unknown as Catalogue;

const imagesInput = document.getElementById('images') as HTMLInputElement;
const labelsInput = document.getElementById('labels') as HTMLInputElement;
const languageSelect = document.getElementById('language') as HTMLSelectElement;
const runButton = document.getElementById('run') as HTMLButtonElement;
const downloadButton = document.getElementById('download') as HTMLButtonElement;
const summaryOutput = document.getElementById('summary') as HTMLPreElement;
const rowsOutput = document.getElementById('rows') as HTMLTableSectionElement;

let downloadUrl: string | null = null;

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error(`Could not read ${file.name}`));
    reader.readAsDataURL(file);
  });
}

function basename(name: string): string {
  return name.split(/[\\/]/).pop() ?? name;
}

function normaliseTruth(value: unknown): OcrTruth {
  if (!value || typeof value !== 'object') return {};
  const input = value as {
    cp?: unknown;
    formId?: unknown;
    ivs?: { atk?: unknown; def?: unknown; sta?: unknown };
    form?: unknown;
  };
  const ivs =
    input.ivs &&
    Number.isInteger(input.ivs.atk) &&
    Number.isInteger(input.ivs.def) &&
    Number.isInteger(input.ivs.sta)
      ? {
          atk: input.ivs.atk as number,
          def: input.ivs.def as number,
          sta: input.ivs.sta as number,
        }
      : null;
  return {
    cp: Number.isFinite(input.cp) ? (input.cp as number) : null,
    formId:
      typeof input.formId === 'string'
        ? input.formId
        : typeof input.form === 'string'
          ? input.form
          : null,
    ivs,
  };
}

async function readLabels(file: File | null): Promise<Record<string, OcrTruth>> {
  if (!file) return {};
  const parsed = JSON.parse(await file.text()) as unknown;
  const out: Record<string, OcrTruth> = {};
  if (Array.isArray(parsed)) {
    for (const entry of parsed) {
      if (!entry || typeof entry !== 'object') continue;
      const record = entry as { name?: unknown; filename?: unknown; file?: unknown };
      const name = record.name ?? record.filename ?? record.file;
      if (typeof name === 'string') out[basename(name)] = normaliseTruth(entry);
    }
    return out;
  }
  if (parsed && typeof parsed === 'object') {
    for (const [name, truth] of Object.entries(parsed)) out[basename(name)] = normaliseTruth(truth);
  }
  return out;
}

function addRow(entry: OcrCase, exact: boolean, fullyScored: boolean): void {
  const row = document.createElement('tr');
  const values = [
    entry.name,
    entry.prediction.status,
    entry.prediction.cp === null ? '—' : String(entry.prediction.cp),
    entry.prediction.formId ?? '—',
    entry.prediction.ivs
      ? `${entry.prediction.ivs.atk}/${entry.prediction.ivs.def}/${entry.prediction.ivs.sta}`
      : '—',
    entry.prediction.savable ? 'yes' : 'no',
    String(entry.prediction.ms),
  ];
  for (const value of values) {
    const cell = document.createElement('td');
    cell.textContent = value;
    row.appendChild(cell);
  }
  if (fullyScored) {
    const verdict = document.createElement('td');
    verdict.textContent = exact ? 'exact' : 'miss';
    verdict.className = exact ? 'good' : 'bad';
    row.appendChild(verdict);
  }
  rowsOutput.appendChild(row);
}

async function run(): Promise<void> {
  const files = Array.from(imagesInput.files ?? []);
  if (files.length === 0) {
    summaryOutput.textContent = 'Choose at least one screenshot.';
    return;
  }
  runButton.disabled = true;
  downloadButton.disabled = true;
  rowsOutput.replaceChildren();
  summaryOutput.textContent = `Reading ${files.length} screens…`;

  const labels = await readLabels(labelsInput.files?.[0] ?? null);
  const language = languageSelect.value === 'ja' ? 'ja' : 'en';
  const cases: OcrCase[] = [];

  for (const [index, file] of files.entries()) {
    summaryOutput.textContent = `Reading ${index + 1}/${files.length}: ${file.name}`;
    const started = performance.now();
    let prediction: OcrPrediction = {
      status: 'rejected',
      cp: null,
      formId: null,
      ivs: null,
      savable: false,
      ms: 0,
    };
    try {
      const dataUrl = await fileToDataUrl(file);
      const ocr = await recognizeScreenshot(dataUrl, 0, 0, undefined, language);
      if (ocr) {
        const scan = scanOcrResult(ocr, bundle.forms);
        prediction = {
          status: scan.status,
          cp: scan.cp,
          formId: scan.formId,
          ivs: scan.ivs,
          savable: scan.savable,
          ms: 0,
          confidence: scan.confidence,
        };
      }
    } catch (error) {
      console.warn('[ocr-bench]', file.name, error);
    }
    prediction.ms = Math.round(performance.now() - started);
    const truth = labels[basename(file.name)] ?? {};
    const fullyScored = Boolean(truth.cp && truth.formId && truth.ivs);
    const exact =
      fullyScored &&
      truth.cp === prediction.cp &&
      truth.formId === prediction.formId &&
      truth.ivs?.atk === prediction.ivs?.atk &&
      truth.ivs?.def === prediction.ivs?.def &&
      truth.ivs?.sta === prediction.ivs?.sta;
    const entry: OcrCase = { name: file.name, truth, prediction };
    cases.push(entry);
    addRow(entry, exact, fullyScored);
  }

  const summary = summariseOcrBench(cases);
  const recommendations = recommendThresholds(cases);
  const reliabilityByField = {
    cp: reliability(cases, 'cp'),
    species: reliability(cases, 'species'),
    iv: reliability(cases, 'iv'),
  };
  const calibrationText = recommendations
    .map((entry) =>
      entry.threshold === null
        ? `${entry.field}: no threshold (${entry.note})`
        : `${entry.field}: ${entry.threshold.toFixed(2)} · precision ${(entry.precision * 100).toFixed(1)}% · recall ${(entry.recall * 100).toFixed(1)}% · n=${entry.support}`,
    )
    .join('\n');
  summaryOutput.textContent = `${formatOcrBench(summary)}\n\nRecommended abstention thresholds\n${calibrationText}`;
  const report = {
    generatedAt: new Date().toISOString(),
    summary,
    calibration: { recommendations, reliability: reliabilityByField },
    cases,
  };
  const blob = new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' });
  if (downloadUrl) URL.revokeObjectURL(downloadUrl);
  downloadUrl = URL.createObjectURL(blob);
  downloadButton.disabled = false;
  runButton.disabled = false;
}

runButton.addEventListener('click', () => {
  void run().catch((error: unknown) => {
    summaryOutput.textContent = error instanceof Error ? error.message : 'The gate could not run.';
    runButton.disabled = false;
  });
});

downloadButton.addEventListener('click', () => {
  if (!downloadUrl) return;
  const link = document.createElement('a');
  link.href = downloadUrl;
  link.download = `ocr-bench-${new Date().toISOString().slice(0, 10)}.json`;
  link.click();
});

