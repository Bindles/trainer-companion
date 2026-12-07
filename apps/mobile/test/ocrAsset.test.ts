import { describe, expect, it } from 'vitest';
import { ocrAssetUrl } from '../src/native/ocrAsset';

describe('ocrAssetUrl', () => {
  it('resolves from the app root, not a nested route', () => {
    expect(ocrAssetUrl('worker.min.js', '/', 'https://app.example')).toBe(
      'https://app.example/ocr/worker.min.js',
    );
  });

  it('honours a Vite base path', () => {
    expect(ocrAssetUrl('core/tesseract-core-lstm.wasm.js', '/companion/', 'https://app.example')).toBe(
      'https://app.example/companion/ocr/core/tesseract-core-lstm.wasm.js',
    );
  });

  it('keeps absolute asset bases usable', () => {
    expect(ocrAssetUrl('lang/jpn.traineddata.gz', 'https://cdn.example/assets/', 'https://app.example')).toBe(
      'https://cdn.example/assets/ocr/lang/jpn.traineddata.gz',
    );
  });
});
