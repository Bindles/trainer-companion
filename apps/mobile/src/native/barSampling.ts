/**
 * Collapse a stack of sampled rows into one value per column, keeping the
 * brightest row. The appraisal bar can sit a few pixels above or below its
 * nominal y on a different screen size, so a vertical average would dilute a
 * lit bar into the dark track. This is the original luminance-only rule;
 * `robustBarSamples` below adds colour and glare handling.
 */
export function peakBarSamples(
  pixels: Uint8ClampedArray | Uint8Array,
  width: number,
  height: number,
  channels = 4,
): number[] {
  const out = new Array<number>(width).fill(0);
  for (let x = 0; x < width; x++) {
    let peak = 0;
    for (let y = 0; y < height; y++) {
      const offset = (y * width + x) * channels;
      const value =
        channels >= 3
          ? (0.2126 * pixels[offset]! + 0.7152 * pixels[offset + 1]! + 0.0722 * pixels[offset + 2]!) / 255
          : pixels[offset]! / 255;
      if (value > peak) peak = value;
    }
    out[x] = peak;
  }
  return out;
}

function pixelAt(
  pixels: Uint8ClampedArray | Uint8Array,
  offset: number,
  channels: number,
): { luminance: number; saturation: number } {
  if (channels < 3) {
    return { luminance: pixels[offset]! / 255, saturation: 0 };
  }
  const r = pixels[offset]! / 255;
  const g = pixels[offset + 1]! / 255;
  const b = pixels[offset + 2]! / 255;
  const peak = Math.max(r, g, b);
  const low = Math.min(r, g, b);
  return {
    luminance: 0.2126 * r + 0.7152 * g + 0.0722 * b,
    saturation: peak === 0 ? 0 : (peak - low) / peak,
  };
}

/**
 * Saturated fill survives a dim panel better than luminance alone, while a
 * white glare pixel keeps its luminance (saturation 0) and gains nothing.
 */
function barScore(luminance: number, saturation: number): number {
  return Math.min(1, luminance + 0.22 * saturation * (1 - luminance));
}

/**
 * Colour-aware sampling used by the browser OCR bridge. Three changes over a
 * plain vertical maximum:
 *
 * - a saturated but dim bar is boosted toward the brightness threshold;
 * - a white glare row does not win over a saturated bar in the same column;
 * - a single very bright pixel with no vertical neighbour is discarded, so a
 *   specular highlight cannot extend the fill edge.
 *
 * A one-row bar below 0.9 is still kept; the support rule targets glints, not
 * genuinely thin bars.
 */
export function robustBarSamples(
  pixels: Uint8ClampedArray | Uint8Array,
  width: number,
  height: number,
  channels = 4,
): number[] {
  const out = new Array<number>(width).fill(0);
  for (let x = 0; x < width; x++) {
    const scores = new Array<number>(height).fill(0);
    const lums = new Array<number>(height).fill(0);
    const sats = new Array<number>(height).fill(0);
    let best = 0;
    let bestRow = 0;
    for (let y = 0; y < height; y++) {
      const offset = (y * width + x) * channels;
      const { luminance, saturation } = pixelAt(pixels, offset, channels);
      lums[y] = luminance;
      sats[y] = saturation;
      scores[y] = barScore(luminance, saturation);
      if (scores[y]! > best) {
        best = scores[y]!;
        bestRow = y;
      }
    }
    if (best <= 0) continue;

    // If the winning row is white-ish, prefer a saturated bar row that is not
    // much darker. This keeps a white UI line or highlight from out-voting the
    // actual orange/green fill.
    if (sats[bestRow]! < 0.12) {
      let colourRow = -1;
      let colourScore = 0;
      for (let y = 0; y < height; y++) {
        if (sats[y]! < 0.4 || lums[y]! < 0.55 * lums[bestRow]!) continue;
        if (scores[y]! > colourScore) {
          colourScore = scores[y]!;
          colourRow = y;
        }
      }
      if (colourRow >= 0 && colourScore >= best * 0.8) {
        best = colourScore;
        bestRow = colourRow;
      }
    }

    // A lone specular pixel is not a bar. Take the median of a three-row
    // vertical window — a 50th-percentile read instead of a single maximum —
    // so a real two-row bar survives while a one-row glint is discarded.
    const above = bestRow > 0 ? scores[bestRow - 1]! : 0;
    const below = bestRow < height - 1 ? scores[bestRow + 1]! : 0;
    const window = [above, best, below].sort((a, b) => a - b);
    const localMedian = window[1]!;
    if (localMedian <= 0) continue;
    out[x] = localMedian;
  }
  return out;
}
