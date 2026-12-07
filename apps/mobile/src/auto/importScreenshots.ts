import type { ScanResult } from '@pt/scanner';
import type { NativeOcrResult, OcrRecognizeOptions } from '../native/ocr';
import type { PickedImage } from '../platform/image';

export const MAX_IMPORT_IMAGES = 30;

export type ImportPlatform = 'ios' | 'android' | 'web';

export interface ScreenshotImportOptions {
  platform: ImportPlatform;
  autoLanguage: boolean;
  saveFailures: boolean;
  autoSave: boolean;
  maxImages?: number;
}

export interface ScreenshotImportDeps {
  loadSource(image: PickedImage): Promise<string | null>;
  recognize(
    source: string,
    image: PickedImage,
    profileId: string | undefined,
    options: OcrRecognizeOptions,
  ): Promise<NativeOcrResult | null>;
  scan(ocr: NativeOcrResult): ScanResult;
  save(scan: ScanResult): Promise<boolean>;
  captureFailure?(scan: ScanResult, ocr: NativeOcrResult): Promise<void>;
  onProgress?(completed: number, total: number): void;
}

export interface ScreenshotImportSummary {
  total: number;
  saved: number;
  review: number;
  failed: number;
}

export interface ScreenshotImportResult {
  summary: ScreenshotImportSummary;
  reviewable: ScanResult[];
}

/**
 * The screenshot import path, separated from the screen state that drives it.
 * One image is loaded/OCR'd at a time so a batch never holds every screenshot's
 * bytes; a per-image failure is counted and the batch continues. Savable reads
 * are saved only when auto-save is on; everything readable but uncertain is
 * returned for review.
 */
export async function importScreenshots(
  picked: readonly PickedImage[],
  options: ScreenshotImportOptions,
  deps: ScreenshotImportDeps,
): Promise<ScreenshotImportResult> {
  const max =
    options.maxImages === undefined
      ? MAX_IMPORT_IMAGES
      : Number.isFinite(options.maxImages)
        ? Math.max(0, Math.floor(options.maxImages))
        : MAX_IMPORT_IMAGES;
  const images = picked.slice(0, max);
  const profileId = profileIdFor(options.platform);
  const reviewable: ScanResult[] = [];
  let saved = 0;
  let failed = 0;

  for (let index = 0; index < images.length; index++) {
    const image = images[index]!;
    try {
      const source = await deps.loadSource(image);
      if (!source) {
        failed += 1;
        continue;
      }
      const ocr = await deps.recognize(source, image, profileId, {
        autoLanguage: options.autoLanguage,
        captureCrop: options.saveFailures,
      });
      if (!ocr) {
        failed += 1;
        continue;
      }
      const scan = deps.scan(ocr);
      if (options.saveFailures && (!scan.savable || scan.status === 'rejected')) {
        await deps.captureFailure?.(scan, ocr);
      }
      if (scan.status === 'rejected') {
        failed += 1;
        continue;
      }
      if (options.autoSave && scan.savable) {
        const stored = await deps.save(scan);
        if (stored) saved += 1;
        else failed += 1;
      } else {
        reviewable.push(scan);
      }
    } catch {
      failed += 1;
    } finally {
      deps.onProgress?.(index + 1, images.length);
    }
  }

  return {
    summary: { total: images.length, saved, review: reviewable.length, failed },
    reviewable,
  };
}

export function profileIdFor(platform: ImportPlatform): string | undefined {
  if (platform === 'web') return undefined;
  return platform === 'android' ? 'android-appraisal-v3' : 'ios-appraisal-v3';
}
