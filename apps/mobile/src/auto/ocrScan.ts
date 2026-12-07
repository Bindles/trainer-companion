import { scanScreenshot, type ScanResult, type ScreenProfile } from '@pt/scanner';
import type { Form } from '@pt/engine';
import type { NativeOcrResult } from '../native/ocr';

/**
 * A screenshot can come from either platform layout. Native knows which one it
 * is, but the browser does not, so the web bridge returns both bar layouts and
 * this helper keeps the best read. The first `ok` wins; otherwise the result
 * with the most usable fields is shown for repair.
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
    if (result.status === 'ok') return result;
    if (!best || resultScore(result) > resultScore(best)) best = result;
  }
  return best ?? scanScreenshot({ tokens: [], image: ocr.image }, { forms, profiles });
}

function resultScore(result: ScanResult): number {
  const status = result.status === 'ok' ? 3 : result.status === 'repair' ? 2 : 1;
  const fields = Number(Boolean(result.cp)) + Number(Boolean(result.formId)) + Number(Boolean(result.ivs)) * 2;
  return status * 10 + result.confidence.overall * 4 + fields;
}
