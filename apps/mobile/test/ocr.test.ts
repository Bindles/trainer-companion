import { describe, expect, it } from 'vitest';
import { measureBar, type OcrToken } from '@pt/scanner';
import { peakBarSamples, robustBarSamples } from '../src/native/barSampling';
import { cpRegionFor, deriveHeaderRegion } from '../src/native/headerRegion';
import { normalizeOcrText, parseCp } from '../src/native/ocrText';

function rgbaBar(fill: number, top = 4, height = 3): Uint8ClampedArray {
  const width = 240;
  const rows = 12;
  const data = new Uint8ClampedArray(width * rows * 4);
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < width; x++) {
      const offset = (y * width + x) * 4;
      const lit = x < fill && y >= top && y < top + height;
      const value = lit ? 242 : 26;
      data[offset] = value;
      data[offset + 1] = value;
      data[offset + 2] = value;
      data[offset + 3] = 255;
    }
  }
  return data;
}

function rgbaColourBar(fill: number, rgb: [number, number, number], top = 4, height = 3): Uint8ClampedArray {
  const width = 240;
  const rows = 12;
  const data = new Uint8ClampedArray(width * rows * 4);
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < width; x++) {
      const offset = (y * width + x) * 4;
      const lit = x < fill && y >= top && y < top + height;
      data[offset] = lit ? rgb[0] : 26;
      data[offset + 1] = lit ? rgb[1] : 26;
      data[offset + 2] = lit ? rgb[2] : 26;
      data[offset + 3] = 255;
    }
  }
  return data;
}

describe('OCR text', () => {
  it('normalises the glyphs low-contrast Tesseract confuses with CP', () => {
    expect(normalizeOcrText('€P 3199')).toBe('CP 3199');
    expect(normalizeOcrText('GP 1179')).toBe('CP 1179');
    expect(normalizeOcrText('€3199')).toBe('3199');
  });

  it('parses CP only inside the legal range', () => {
    expect(parseCp('CP 3199')).toBe(3199);
    expect(parseCp('GP 1,179')).toBe(1179);
    expect(parseCp('CP 3199 ')).toBe(3199);
    expect(parseCp('CP 9')).toBeNull();
    expect(parseCp('nope')).toBeNull();
  });
});

describe('robust colour bar sampling', () => {
  it('reads the same clean bars as the luminance sampler', () => {
    for (let iv = 0; iv <= 15; iv++) {
      const fill = Math.round((iv / 15) * 240);
      for (const top of [0, 3, 6, 9]) {
        expect(measureBar(robustBarSamples(rgbaBar(fill, top, 2), 240, 12)).iv).toBe(iv);
      }
    }
  });

  it('recovers a dim but saturated bar that luminance alone misses', () => {
    const pixels = rgbaColourBar(128, [200, 110, 20]);
    expect(measureBar(peakBarSamples(pixels, 240, 12)).iv).toBe(0);
    expect(measureBar(robustBarSamples(pixels, 240, 12)).iv).toBe(8);
  });

  it('drops a lone white glint instead of extending the fill edge', () => {
    const pixels = rgbaBar(0);
    const offset = (5 * 240 + 239) * 4;
    pixels[offset] = 255;
    pixels[offset + 1] = 255;
    pixels[offset + 2] = 255;
    expect(measureBar(robustBarSamples(pixels, 240, 12)).iv).toBe(0);
  });
});

describe('anchor-derived header crop', () => {
  const token = (text: string, x: number, y: number, w = 0.35, h = 0.04, confidence = 0.9): OcrToken => ({
    text,
    confidence,
    box: { x, y, w, h },
  });
  const fallback = { x: 0.02, y: 0.08, w: 0.76, h: 0.3 };

  it('follows a header that has moved down the screen', () => {
    const tokens = [
      token('Garchomp', 0.08, 0.24),
      token('CP 3199', 0.08, 0.31),
      token('Appraise', 0.08, 0.4),
    ];
    const region = deriveHeaderRegion(tokens, fallback);
    expect(region.y).toBeLessThanOrEqual(0.24);
    expect(region.y + region.h).toBeGreaterThanOrEqual(0.44);
    expect(region.x).toBeLessThanOrEqual(0.08);
    expect(region.x + region.w).toBeGreaterThanOrEqual(0.43);
  });

  it('never escapes the frame', () => {
    const tokens = [token('CP 10', 0.001, 0.001), token('Appraise', 0.9, 0.3, 0.3)];
    const region = deriveHeaderRegion(tokens, fallback);
    expect(region.x).toBeGreaterThanOrEqual(0);
    expect(region.y).toBeGreaterThanOrEqual(0);
    expect(region.x + region.w).toBeLessThanOrEqual(1.0001);
    expect(region.y + region.h).toBeLessThanOrEqual(1.0001);
  });

  it('keeps the fallback until a CP anchor is visible', () => {
    const tokens = [token('Garchomp', 0.08, 0.24), token('Appraise', 0.08, 0.4)];
    expect(deriveHeaderRegion(tokens, fallback)).toEqual(fallback);
  });

  it('tightens the CP verification strip around the recognised token', () => {
    const region = cpRegionFor(token('CP 3199', 0.2, 0.21, 0.2, 0.03), { x: 0.02, y: 0.19, w: 0.58, h: 0.09 });
    expect(region.x).toBeLessThanOrEqual(0.16);
    expect(region.x + region.w).toBeGreaterThanOrEqual(0.44);
    expect(region.y).toBeLessThanOrEqual(0.19);
    expect(region.h).toBeGreaterThanOrEqual(0.07);
    expect(cpRegionFor(null, fallback)).toEqual(fallback);
  });
});

describe('web bar sampling', () => {
  it('finds a short bar wherever it sits vertically in the profile box', () => {
    for (let iv = 0; iv <= 15; iv++) {
      const fill = Math.round((iv / 15) * 240);
      for (const top of [0, 3, 6, 9]) {
        const samples = peakBarSamples(rgbaBar(fill, top, 2), 240, 12);
        expect(measureBar(samples).iv).toBe(iv);
      }
    }
  });

  it('does not let one hot pixel at the end read as a full bar', () => {
    const data = rgbaBar(0);
    const offset = (5 * 240 + 239) * 4;
    data[offset] = 255;
    data[offset + 1] = 255;
    data[offset + 2] = 255;
    expect(measureBar(peakBarSamples(data, 240, 12)).iv).toBe(0);
  });
});
