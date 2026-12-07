/**
 * Build an OCR asset URL from the app root. The current route must never be
 * part of the base: a page at /boss/venusaur still loads /ocr/worker.min.js.
 */
export function ocrAssetUrl(path: string, baseUrl: string, origin: string): string {
  const base = new URL(baseUrl || '/', origin);
  return new URL(`ocr/${path}`, base).href;
}
