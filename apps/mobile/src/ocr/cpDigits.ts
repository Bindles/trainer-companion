import { CP_MODEL } from './cpModel';

export interface CpDigits {
  cp: number;
  digits: number[];
  /** Minimum per-digit confidence; conservative for auto-save. */
  confidence: number;
}

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

function decodeBase64(text: string): Uint8Array {
  const values = new Int16Array(128).fill(-1);
  for (let i = 0; i < ALPHABET.length; i++) values[ALPHABET.charCodeAt(i)] = i;
  const clean = text.replace(/[^A-Za-z0-9+/]/g, '');
  const out = new Uint8Array(Math.floor((clean.length * 3) / 4));
  let at = 0;
  for (let i = 0; i < clean.length; i += 4) {
    const a = values[clean.charCodeAt(i)]!;
    const b = values[clean.charCodeAt(i + 1)]!;
    const c = values[clean.charCodeAt(i + 2)]!;
    const d = values[clean.charCodeAt(i + 3)]!;
    out[at++] = (a << 2) | (b >> 4);
    if (at < out.length) out[at++] = ((b & 15) << 4) | (c >> 2);
    if (at < out.length) out[at++] = ((c & 3) << 6) | d;
  }
  return out;
}

function decodeInt8(text: string): Int8Array {
  const bytes = decodeBase64(text);
  const out = new Int8Array(bytes.length);
  for (let i = 0; i < bytes.length; i++) out[i] = bytes[i]! > 127 ? bytes[i]! - 256 : bytes[i]!;
  return out;
}

const W = CP_MODEL.width;
const H = CP_MODEL.height;
const INPUT = W * H;
const HIDDEN = CP_MODEL.hidden;
const CLASSES = CP_MODEL.classes;
const W1 = decodeInt8(CP_MODEL.weight1);
const W2 = decodeInt8(CP_MODEL.weight2);

if (W1.length !== HIDDEN * INPUT || W2.length !== CLASSES * HIDDEN) {
  throw new Error('The bundled CP classifier weights are incomplete.');
}

interface GlyphClass {
  digit: number | null;
  confidence: number;
}

function classifyGlyph(glyph: Float32Array): GlyphClass {
  const hidden = new Float32Array(HIDDEN);
  for (let h = 0; h < HIDDEN; h++) {
    let sum = CP_MODEL.bias1[h]!;
    for (let i = 0; i < INPUT; i++) {
      sum += glyph[i]! * W1[h * INPUT + i]! * CP_MODEL.scale1;
    }
    hidden[h] = sum > 0 ? sum : 0;
  }
  const logits = new Float32Array(CLASSES);
  let max = -Infinity;
  for (let c = 0; c < CLASSES; c++) {
    let sum = CP_MODEL.bias2[c]!;
    for (let h = 0; h < HIDDEN; h++) {
      sum += hidden[h]! * W2[c * HIDDEN + h]! * CP_MODEL.scale2;
    }
    logits[c] = sum;
    if (sum > max) max = sum;
  }
  let total = 0;
  const probs = new Float32Array(CLASSES);
  for (let c = 0; c < CLASSES; c++) {
    probs[c] = Math.exp(logits[c]! - max);
    total += probs[c]!;
  }
  let best = 0;
  for (let c = 1; c < CLASSES; c++) if (probs[c]! > probs[best]!) best = c;
  const confidence = total === 0 ? 0 : probs[best]! / total;
  return { digit: best === 10 ? null : best, confidence };
}

function lumAt(pixels: Uint8ClampedArray, width: number, x: number, y: number, channels: number): number {
  const i = (y * width + x) * channels;
  return 0.2126 * pixels[i]! + 0.7152 * pixels[i + 1]! + 0.0722 * pixels[i + 2]!;
}

function otsu(lums: Float32Array): number | null {
  const hist = new Uint32Array(256);
  let min = 255;
  let max = 0;
  for (const value of lums) {
    const bin = Math.max(0, Math.min(255, Math.round(value)));
    hist[bin]!++;
    if (bin < min) min = bin;
    if (bin > max) max = bin;
  }
  if (max - min < 45) return null;
  const total = lums.length;
  let sum = 0;
  for (let i = min; i <= max; i++) sum += i * hist[i]!;
  let sumB = 0;
  let weightB = 0;
  let best = -1;
  let threshold = min;
  for (let i = min; i <= max; i++) {
    weightB += hist[i]!;
    if (weightB === 0) continue;
    const weightF = total - weightB;
    if (weightF === 0) break;
    sumB += i * hist[i]!;
    const meanB = sumB / weightB;
    const meanF = (sum - sumB) / weightF;
    const variance = weightB * weightF * (meanB - meanF) * (meanB - meanF);
    if (variance > best) {
      best = variance;
      threshold = i;
    }
  }
  return threshold;
}

interface Component {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  area: number;
}

function components(mask: Uint8Array, width: number, height: number): Component[] {
  const seen = new Uint8Array(mask.length);
  const queue = new Int32Array(mask.length);
  const out: Component[] = [];
  for (let start = 0; start < mask.length; start++) {
    if (mask[start] === 0 || seen[start] === 1) continue;
    let head = 0;
    let tail = 0;
    queue[tail++] = start;
    seen[start] = 1;
    let x0 = width;
    let y0 = height;
    let x1 = -1;
    let y1 = -1;
    let area = 0;
    while (head < tail) {
      const index = queue[head++]!;
      const x = index % width;
      const y = (index - x) / width;
      area++;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
      if (x > 0 && mask[index - 1] === 1 && seen[index - 1] === 0) {
        seen[index - 1] = 1;
        queue[tail++] = index - 1;
      }
      if (x + 1 < width && mask[index + 1] === 1 && seen[index + 1] === 0) {
        seen[index + 1] = 1;
        queue[tail++] = index + 1;
      }
      if (y > 0 && mask[index - width] === 1 && seen[index - width] === 0) {
        seen[index - width] = 1;
        queue[tail++] = index - width;
      }
      if (y + 1 < height && mask[index + width] === 1 && seen[index + width] === 0) {
        seen[index + width] = 1;
        queue[tail++] = index + width;
      }
    }
    out.push({ x0, y0, x1, y1, area });
  }
  return out;
}

function normalizeGlyph(
  lums: Float32Array,
  width: number,
  component: Component,
  threshold: number,
): Float32Array {
  const bw = component.x1 - component.x0 + 1;
  const bh = component.y1 - component.y0 + 1;
  const out = new Float32Array(INPUT);
  const floor = threshold;
  const range = Math.max(32, 255 - floor);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const sx = component.x0 + ((x + 0.5) * bw) / W - 0.5;
      const sy = component.y0 + ((y + 0.5) * bh) / H - 0.5;
      const x0 = Math.max(component.x0, Math.min(component.x1, Math.floor(sx)));
      const y0 = Math.max(component.y0, Math.min(component.y1, Math.floor(sy)));
      const x1 = Math.min(component.x1, x0 + 1);
      const y1 = Math.min(component.y1, y0 + 1);
      const fx = sx - x0;
      const fy = sy - y0;
      const a = lums[y0 * width + x0]!;
      const b = lums[y0 * width + x1]!;
      const c = lums[y1 * width + x0]!;
      const d = lums[y1 * width + x1]!;
      const lum = (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy;
      out[y * W + x] = Math.max(0, Math.min(1, (lum - floor) / range));
    }
  }
  return out;
}

/**
 * Read digits only from a CP strip. The classifier rejects the leading C/P
 * glyphs as junk, so a letter that looks like a digit is not read as one.
 * A genuinely low-confidence glyph breaks the run and lets the caller fall
 * back to the verified Tesseract pass instead of guessing.
 */
export function readCpPixels(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
  expectedDigits?: number,
): CpDigits | null {
  if (width < 8 || height < 8) return null;
  const channels = pixels.length / (width * height);
  if (channels < 3) return null;
  const lums = new Float32Array(width * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      lums[y * width + x] = lumAt(pixels, width, x, y, channels);
    }
  }
  const threshold = otsu(lums);
  if (threshold === null) return null;
  const mask = new Uint8Array(lums.length);
  for (let i = 0; i < lums.length; i++) mask[i] = lums[i]! > threshold ? 1 : 0;

  const found = components(mask, width, height)
    .filter((component) => {
      const bw = component.x1 - component.x0 + 1;
      const bh = component.y1 - component.y0 + 1;
      return (
        component.area >= 10 &&
        bh >= Math.max(8, height * 0.3) &&
        bh <= height &&
        bw >= 1 &&
        bw <= Math.max(4, bh * 0.92)
      );
    })
    .sort((a, b) => a.x0 - b.x0);
  if (found.length === 0) return null;

  const classified = found.map((component) => ({
    ...classifyGlyph(normalizeGlyph(lums, width, component, threshold)),
  }));

  const runs: { digits: number[]; confidences: number[] }[] = [];
  let current: { digits: number[]; confidences: number[] } = { digits: [], confidences: [] };
  const flush = () => {
    if (current.digits.length >= 3) runs.push(current);
    current = { digits: [], confidences: [] };
  };
  for (const glyph of classified) {
    if (glyph.digit === null || glyph.confidence < 0.6) {
      flush();
      continue;
    }
    current.digits.push(glyph.digit);
    current.confidences.push(glyph.confidence);
  }
  flush();
  if (runs.length === 0) return null;

  let candidates = runs.filter((run) => run.digits.length <= 5);
  if (candidates.length === 0) return null;
  if (expectedDigits && expectedDigits >= 3 && expectedDigits <= 5) {
    const exact = candidates.filter((run) => run.digits.length === expectedDigits);
    const pool = exact.length > 0 ? exact : candidates;
    candidates = pool.map((run) => ({
      digits: run.digits.slice(-expectedDigits),
      confidences: run.confidences.slice(-expectedDigits),
    }));
  }
  candidates.sort((a, b) => {
    const aScore = Math.min(...a.confidences) + a.digits.length * 0.0001;
    const bScore = Math.min(...b.confidences) + b.digits.length * 0.0001;
    return bScore - aScore;
  });
  const best = candidates[0]!;
  const cp = Number(best.digits.join(''));
  if (!Number.isInteger(cp) || cp <= 0) return null;
  return {
    cp,
    digits: best.digits,
    confidence: Math.min(...best.confidences),
  };
}
