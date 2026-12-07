import { requireNativeModule } from 'expo-modules-core';
import type { NativeOcrResult, OcrRecognizeOptions } from './ocr';
import { preferredLanguage } from '../ocr/language';

interface VisionOcrModule {
  recognizeScreenshot(
    base64: string,
    width: number,
    height: number,
    profileId?: string,
    language?: string,
    captureCrop?: boolean,
  ): Promise<NativeOcrResult>;
}

let native: VisionOcrModule | null | undefined;
function module(): VisionOcrModule | null {
  if (native !== undefined) return native;
  try {
    native = requireNativeModule<VisionOcrModule>('VisionOcr');
  } catch {
    native = null;
  }
  return native;
}

export async function recognizeScreenshot(
  base64: string,
  width: number,
  height: number,
  profileId?: string,
  language: 'en' | 'ja' = 'en',
  options: OcrRecognizeOptions = {},
): Promise<NativeOcrResult | null> {
  const bridge = module();
  if (!bridge) return null;
  try {
    const first = await bridge.recognizeScreenshot(
      base64,
      width,
      height,
      profileId,
      language,
      options.captureCrop,
    );
    if (!options.autoLanguage) return first;
    const next = first.tokens.length > 0 ? preferredLanguage(language, first.tokens) : language === 'en' ? 'ja' : 'en';
    if (!next) return first;
    const retry = await bridge.recognizeScreenshot(
      base64,
      width,
      height,
      profileId,
      next,
      options.captureCrop,
    );
    return retry.tokens.length > 0 ? retry : first;
  } catch {
    return null;
  }
}

export type { NativeOcrResult } from './ocr';
