import type { ScanResult } from '@pt/scanner';
import type { NativeOcrResult } from '../native/ocr';
import { recordFailure, type FailureToken } from './failures';

function tokensOf(ocr: NativeOcrResult | null | undefined): FailureToken[] | undefined {
  if (!ocr) return undefined;
  return ocr.tokens.slice(0, 24).map((token) => ({
    text: token.text,
    confidence: token.confidence,
    box: token.box,
  }));
}

/**
 * Only a failed or ambiguous read is worth labelling. A clean save never enters
 * the queue. The record carries the header crop the OCR bridge produced, never
 * the full screenshot, and stays on this device until the user exports it.
 */
export async function captureScanFailure(
  result: ScanResult,
  ocr: NativeOcrResult | null | undefined,
  platform: string,
): Promise<void> {
  if (result.status === 'ok' && result.savable) return;
  await recordFailure({
    platform,
    status: result.status,
    error: result.error,
    message: result.message,
    profileId: result.profileId,
    cp: result.cp,
    formId: result.formId,
    confidence: result.confidence,
    tokens: tokensOf(ocr),
    crop: ocr?.headerCrop,
    image: ocr?.image,
  });
}
