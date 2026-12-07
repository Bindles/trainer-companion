import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import sharp from 'sharp';
import { CP_MODEL } from '../src/ocr/cpModel';
import { readCpPixels } from '../src/ocr/cpDigits';

async function fixture(name: string): Promise<{ pixels: Uint8ClampedArray; width: number; height: number }> {
  const file = readFileSync(new URL(`./fixtures/${name}.png`, import.meta.url));
  const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return {
    pixels: new Uint8ClampedArray(data.buffer, data.byteOffset, data.byteLength),
    width: info.width,
    height: info.height,
  };
}

describe('tiny CP digit classifier', () => {
  it('keeps every held-out font above the 98% accuracy gate', () => {
    expect(CP_MODEL.metadata.samples).toBeGreaterThan(2000);
    expect(CP_MODEL.metadata.crossFont).toHaveLength(3);
    for (const font of CP_MODEL.metadata.crossFont) {
      expect(font.accuracy, font.font).toBeGreaterThanOrEqual(0.98);
    }
  });

  it('replaces the second Tesseract pass on a CP strip', async () => {
    const image = await fixture('CP-3199');
    const result = readCpPixels(image.pixels, image.width, image.height, 4);
    expect(result?.cp).toBe(3199);
    expect(result?.digits).toEqual([3, 1, 9, 9]);
    expect(result?.confidence).toBeGreaterThan(0.9);
  });

  it('reads a three-digit CP and a dim panel', async () => {
    const short = await fixture('CP-678');
    expect(readCpPixels(short.pixels, short.width, short.height, 3)?.cp).toBe(678);
    const dim = await fixture('CP-3199-dim');
    const result = readCpPixels(dim.pixels, dim.width, dim.height, 4);
    expect(result?.cp).toBe(3199);
    expect(result?.confidence).toBeGreaterThan(0.85);
  });

  it('abstains on a blank panel instead of inventing a CP', async () => {
    const blank = await fixture('cp-blank');
    expect(readCpPixels(blank.pixels, blank.width, blank.height, 4)).toBeNull();
  });
});
