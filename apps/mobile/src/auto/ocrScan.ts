import { scanScreenshot, type ScanResult, type ScreenProfile } from '@pt/scanner';
import type { Form } from '@pt/engine';
import type { NativeOcrResult } from '../native/ocr';

/**
 * A screenshot can come from either platform layout. Native knows which one it
 * is, but the browser does not, so the web bridge returns both bar layouts and
 * this helper keeps the best read. A single clean read wins; if two readable
 * layouts disagree, the result becomes a non-savable repair instead of letting
 * array order choose the IVs. Otherwise the result with the most usable fields
 * is shown for repair.
 */
export function scanOcrResult(
  ocr: NativeOcrResult,
  forms: readonly Form[],
  profiles?: readonly ScreenProfile[],
): ScanResult {
  const variants =
    ocr.variants && ocr.variants.length > 0
      ? ocr.variants
      : [
          {
            profileId: ocr.profileId,
            tokens: ocr.tokens,
            barSamples: ocr.barSamples,
            bars: ocr.bars,
            image: ocr.image,
          },
        ];

  let best: ScanResult | null = null;
  const results: ScanResult[] = [];
  for (const variant of variants) {
    const result = scanScreenshot(
      {
        profileId: variant.profileId,
        tokens: variant.tokens,
        barSamples: variant.barSamples,
        bars: variant.bars,
        image: variant.image,
      },
      { forms, profiles },
    );
    results.push(result);
    if (!best || resultScore(result) > resultScore(best)) best = result;
  }

  // Compare identity even when one layout has no unique IV solution. A repair
  // with a different species or CP is evidence the layouts disagree, and a
  // clean read from the other layout must not auto-save past it.
  const parsed = results.filter((result) => result.status !== 'rejected' && result.cp !== null);
  const firstParsed = parsed[0];
  if (
    firstParsed &&
    parsed.some((result) => result.cp !== firstParsed.cp || result.formId !== firstParsed.formId)
  ) {
    const chosen = [...parsed].sort((a, b) => resultScore(b) - resultScore(a))[0]!;
    return layoutAmbiguous(chosen);
  }

  // Compare every readable layout, not only the clean ones: a low-confidence
  // bar read is still evidence that the first layout may be wrong. Array order
  // is not evidence at all. This also covers two repair reads, where neither
  // layout is clean enough to save but both still propose different IVs.
  const readable = results.filter(
    (result) => result.ivs !== null && result.formId !== null && result.cp !== null,
  );
  const first = readable[0];
  if (first && readable.some((result) => !sameRead(first, result))) {
    const chosen = [...readable].sort((a, b) => resultScore(b) - resultScore(a))[0]!;
    return layoutAmbiguous(chosen);
  }
  const ok = results.find((result) => result.status === 'ok');
  if (ok) return ok;
  return best ?? scanScreenshot({ tokens: [], image: ocr.image }, { forms, profiles });
}

function layoutAmbiguous(chosen: ScanResult): ScanResult {
  return {
    ...chosen,
    status: 'repair',
    error: 'layout_ambiguous',
    message: 'The iOS and Android appraisal layouts gave different species, CP, or IV reads. Enter the appraisal values before saving.',
    bars: { atk: null, def: null, sta: null },
    levelX2: null,
    level: null,
    ivs: null,
    bestBuddy: false,
    confidence: { ...chosen.confidence, iv: 0, overall: 0 },
    savable: false,
  };
}

function sameRead(a: ScanResult, b: ScanResult): boolean {
  return (
    a.formId === b.formId &&
    a.cp === b.cp &&
    a.levelX2 === b.levelX2 &&
    a.bestBuddy === b.bestBuddy &&
    a.ivs?.atk === b.ivs?.atk &&
    a.ivs?.def === b.ivs?.def &&
    a.ivs?.sta === b.ivs?.sta
  );
}

function resultScore(result: ScanResult): number {
  const status = result.status === 'ok' ? 3 : result.status === 'repair' ? 2 : 1;
  const fields = Number(Boolean(result.cp)) + Number(Boolean(result.formId)) + Number(Boolean(result.ivs)) * 2;
  return status * 10 + result.confidence.overall * 4 + fields;
}
