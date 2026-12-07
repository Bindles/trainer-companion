import type { BarRead, OcrToken, ScanInput } from '@pt/scanner';

export interface NativeOcrVariant {
  profileId: string;
  tokens: OcrToken[];
  barSamples?: ScanInput['barSamples'];
  bars?: ScanInput['bars'];
  image: { width: number; height: number };
}

export interface NativeOcrResult {
  tokens: OcrToken[];
  barSamples?: ScanInput['barSamples'];
  bars?: ScanInput['bars'];
  image: { width: number; height: number };
  profileId?: string;
  /** Browser OCR returns one variant per appraisal layout. */
  variants?: NativeOcrVariant[];
  /** Header-only JPEG for the opt-in failure queue, never a full screenshot. */
  headerCrop?: string;
}

export interface OcrRecognizeOptions {
  /** Retry once with the other Tesseract pack when the first pass read the wrong script. */
  autoLanguage?: boolean;
  /** Return a header crop for the local failure queue. */
  captureCrop?: boolean;
}

/** The browser harness has no Vision/ML Kit bridge. */
export async function recognizeScreenshot(
  _base64: string,
  _width: number,
  _height: number,
  _profileId?: string,
  _language?: 'en' | 'ja',
  _options?: OcrRecognizeOptions,
): Promise<NativeOcrResult | null> {
  return null;
}

export type { BarRead };
