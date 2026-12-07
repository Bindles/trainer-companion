import fs from 'node:fs';
import path from 'node:path';
import opentype from 'opentype.js';
import sharp from 'sharp';

const CELL = 96;
const W = 16;
const H = 24;
const INPUT = W * H;
const HIDDEN = 32;
const CLASSES = 11; // 0-9 + junk
const DIGITS = '0123456789';
/** The CP strip is only the "CP" label plus digits; letter lookalikes such
 * as I/O must not steal 1/0. Other crop junk is rejected by geometry. */
const JUNK = 'CP';

type Sample = { x: Float32Array; y: number };
interface Font {
  getPath(text: string, x: number, y: number, fontSize: number): {
    getBoundingBox(): { x1: number; y1: number; x2: number; y2: number };
    toPathData(decimalPlaces: number): string;
  };
}

function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s ^= s << 13;
    s >>>= 0;
    s ^= s >> 17;
    s ^= s << 5;
    s >>>= 0;
    return s / 4294967296;
  };
}

function random(rand: () => number, min: number, max: number): number {
  return min + rand() * (max - min);
}

function glyphSvg(font: Font, char: string, rand: () => number): string {
  const size = 58;
  const glyphPath = font.getPath(char, 0, 0, size);
  const bb = glyphPath.getBoundingBox();
  // Some UI fonts (Montserrat) draw 1 without a foot, so a classifier that
  // only saw footed 1s can call it a 7. Train both footed and footless 1s,
  // with diagonal and block flags, so the vertical stem is what matters.
  const footless = char === '1' && rand() < 0.55;
  const width = bb.x2 - bb.x1;
  const height = bb.y2 - bb.y1;
  const stemX = bb.x2 - width * random(rand, 0.12, 0.22);
  const diagonal = rand() < 0.5;
  const flagDepth = height * random(rand, 0.15, 0.24);
  const d = footless
    ? diagonal
      ? `M ${bb.x2.toFixed(2)} ${bb.y1.toFixed(2)} L ${bb.x2.toFixed(2)} ${bb.y2.toFixed(2)} L ${stemX.toFixed(2)} ${bb.y2.toFixed(2)} L ${stemX.toFixed(2)} ${(bb.y1 + flagDepth).toFixed(2)} L ${bb.x1.toFixed(2)} ${bb.y1.toFixed(2)} Z`
      : `M ${bb.x2.toFixed(2)} ${bb.y1.toFixed(2)} L ${bb.x2.toFixed(2)} ${bb.y2.toFixed(2)} L ${stemX.toFixed(2)} ${bb.y2.toFixed(2)} L ${stemX.toFixed(2)} ${bb.y1.toFixed(2)} L ${bb.x1.toFixed(2)} ${bb.y1.toFixed(2)} Z`
    : glyphPath.toPathData(2);
  const bg = Math.round(random(rand, 18, 70));
  const fill = Math.round(random(rand, 205, 255));
  const sx = random(rand, 0.72, 1.22);
  const sy = random(rand, 0.88, 1.14);
  const rot = random(rand, -6, 6);
  const skew = random(rand, -12, 12);
  const blur = random(rand, 0, 1.4);
  // A stroke covers the heavier game/app UI weights without needing a
  // separate bold font file for every typeface.
  const stroke = random(rand, 0, 2.4);
  const cx = (bb.x1 + bb.x2) / 2;
  const cy = (bb.y1 + bb.y2) / 2;
  const filter = `f${Math.round(rand() * 1e9)}`;
  return (
    `<defs><filter id="${filter}" x="-20%" y="-20%" width="140%" height="140%">` +
    `<feGaussianBlur stdDeviation="${blur.toFixed(2)}"/></filter></defs>` +
    `<rect width="${CELL}" height="${CELL}" fill="rgb(${bg},${bg},${bg})"/>` +
    `<g filter="url(#${filter})" transform="translate(${CELL / 2},${CELL / 2}) ` +
    `rotate(${rot.toFixed(2)}) skewX(${skew.toFixed(2)}) ` +
    `scale(${sx.toFixed(3)},${sy.toFixed(3)}) translate(${(-cx).toFixed(2)},${(-cy).toFixed(2)})">` +
    `<path d="${d}" fill="rgb(${fill},${fill},${fill})" ` +
      `stroke="rgb(${fill},${fill},${fill})" stroke-width="${stroke.toFixed(2)}" ` +
      `stroke-linejoin="round"/></g>`
  );
}

function sheets(font: Font, chars: string, count: number, rand: () => number) {
  const out: { char: string; n: number; width: number; height: number; svg: string }[] = [];
  const perSheet = 50;
  const cols = 10;
  for (const char of chars) {
    for (let offset = 0; offset < count; offset += perSheet) {
      const n = Math.min(perSheet, count - offset);
      const rows = Math.ceil(n / cols);
      const cells: string[] = [];
      for (let i = 0; i < n; i++) {
        const col = i % cols;
        const row = Math.floor(i / cols);
        cells.push(`<g transform="translate(${col * CELL},${row * CELL})">${glyphSvg(font, char, rand)}</g>`);
      }
      out.push({
        char,
        n,
        width: cols * CELL,
        height: rows * CELL,
        svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${cols * CELL}" height="${rows * CELL}">${cells.join('')}</svg>`,
      });
    }
  }
  return out;
}

function trimNormalize(
  rgb: Buffer,
  width: number,
  ox: number,
  oy: number,
  rand: () => number,
): Float32Array | null {
  const bg = rgb[(oy + 2) * width * 3 + (ox + 2) * 3]!;
  const threshold = bg + Math.max(10, (255 - bg) * 0.16);
  let minX = CELL;
  let minY = CELL;
  let maxX = -1;
  let maxY = -1;
  const lums = new Float32Array(CELL * CELL);
  for (let y = 0; y < CELL; y++) {
    for (let x = 0; x < CELL; x++) {
      const i = ((oy + y) * width + ox + x) * 3;
      const lum = 0.2126 * rgb[i]! + 0.7152 * rgb[i + 1]! + 0.0722 * rgb[i + 2]!;
      lums[y * CELL + x] = lum;
      if (lum > threshold) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < minX || maxY < minY) return null;
  const bw = maxX - minX + 1;
  const bh = maxY - minY + 1;
  if (bw < 2 || bh < 8) return null;
  const out = new Float32Array(INPUT);
  const contrast = random(rand, 0.85, 1.15);
  const gamma = random(rand, 0.85, 1.15);
  const warpX = random(rand, 0, 0.6);
  const warpY = random(rand, 0, 0.4);
  const phaseX = random(rand, 0, Math.PI * 2);
  const phaseY = random(rand, 0, Math.PI * 2);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const sx =
        minX +
        ((x + 0.5) * bw) / W -
        0.5 +
        Math.sin(((y + 0.5) / H) * Math.PI * 2 + phaseX) * warpX;
      const sy =
        minY +
        ((y + 0.5) * bh) / H -
        0.5 +
        Math.sin(((x + 0.5) / W) * Math.PI * 2 + phaseY) * warpY;
      const x0 = Math.max(minX, Math.min(maxX, Math.floor(sx)));
      const y0 = Math.max(minY, Math.min(maxY, Math.floor(sy)));
      const x1 = Math.min(maxX, x0 + 1);
      const y1 = Math.min(maxY, y0 + 1);
      const fx = sx - x0;
      const fy = sy - y0;
      const a = lums[y0 * CELL + x0]!;
      const b = lums[y0 * CELL + x1]!;
      const c = lums[y1 * CELL + x0]!;
      const d = lums[y1 * CELL + x1]!;
      const lum = (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy;
      let v = Math.max(0, Math.min(1, (lum - bg) / Math.max(30, 255 - bg)));
      v = Math.pow(v, gamma) * contrast + random(rand, -0.035, 0.035);
      out[y * W + x] = Math.max(0, Math.min(1.2, v));
    }
  }
  return out;
}

async function buildSamples(font: Font, rand: () => number, digitCount: number, junkCount: number): Promise<Sample[]> {
  const samples: Sample[] = [];
  for (const char of DIGITS) {
    for (const sheet of sheets(font, char, digitCount, rand)) {
      const { data, info } = await sharp(Buffer.from(sheet.svg))
        .removeAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true });
      for (let i = 0; i < sheet.n; i++) {
        const img = trimNormalize(
          data,
          info.width,
          (i % 10) * CELL,
          Math.floor(i / 10) * CELL,
          rand,
        );
        if (img) samples.push({ x: img, y: Number(char) });
      }
    }
  }
  for (const char of JUNK) {
    for (const sheet of sheets(font, char, junkCount, rand)) {
      const { data, info } = await sharp(Buffer.from(sheet.svg))
        .removeAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true });
      for (let i = 0; i < sheet.n; i++) {
        const img = trimNormalize(
          data,
          info.width,
          (i % 10) * CELL,
          Math.floor(i / 10) * CELL,
          rand,
        );
        if (img) samples.push({ x: img, y: 10 });
      }
    }
  }
  return samples;
}

function init(rand: () => number, n: number): Float32Array {
  const out = new Float32Array(n);
  const scale = Math.sqrt(2 / n);
  for (let i = 0; i < n; i++) {
    let u = 0;
    for (let k = 0; k < 6; k++) u += rand();
    out[i] = (u / 6 - 0.5) * 2 * scale;
  }
  return out;
}

function softmax(z: Float32Array, out: Float32Array): void {
  let max = -Infinity;
  for (let i = 0; i < z.length; i++) if (z[i]! > max) max = z[i]!;
  let sum = 0;
  for (let i = 0; i < z.length; i++) {
    out[i] = Math.exp(z[i]! - max);
    sum += out[i]!;
  }
  for (let i = 0; i < z.length; i++) out[i] = out[i]! / sum;
}

function forward(
  x: Float32Array,
  w1: Float32Array,
  b1: Float32Array,
  w2: Float32Array,
  b2: Float32Array,
  hidden: Float32Array,
  probs: Float32Array,
): void {
  for (let h = 0; h < HIDDEN; h++) {
    let sum = b1[h]!;
    for (let i = 0; i < INPUT; i++) sum += x[i]! * w1[h * INPUT + i]!;
    hidden[h] = sum > 0 ? sum : 0;
  }
  const logits = new Float32Array(CLASSES);
  for (let c = 0; c < CLASSES; c++) {
    let sum = b2[c]!;
    for (let h = 0; h < HIDDEN; h++) sum += hidden[h]! * w2[c * HIDDEN + h]!;
    logits[c] = sum;
  }
  softmax(logits, probs);
}

function train(samples: Sample[], rand: () => number, epochs = 18, lr = 0.003, log = true) {
  const w1 = init(rand, HIDDEN * INPUT).map((v) => v * 0.4);
  const b1 = new Float32Array(HIDDEN);
  const w2 = init(rand, CLASSES * HIDDEN);
  const b2 = new Float32Array(CLASSES);
  const mw1 = new Float32Array(w1.length);
  const vw1 = new Float32Array(w1.length);
  const mb1 = new Float32Array(b1.length);
  const vb1 = new Float32Array(b1.length);
  const mw2 = new Float32Array(w2.length);
  const vw2 = new Float32Array(w2.length);
  const mb2 = new Float32Array(b2.length);
  const vb2 = new Float32Array(b2.length);
  const hidden = new Float32Array(HIDDEN);
  const probs = new Float32Array(CLASSES);
  const dh = new Float32Array(HIDDEN);
  const gw1 = new Float32Array(w1.length);
  const gb1 = new Float32Array(b1.length);
  const gw2 = new Float32Array(w2.length);
  const gb2 = new Float32Array(b2.length);
  const order = new Uint32Array(samples.length);
  for (let i = 0; i < order.length; i++) order[i] = i;
  let step = 0;
  const batch = 64;
  for (let epoch = 0; epoch < epochs; epoch++) {
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      const t = order[i]!;
      order[i] = order[j]!;
      order[j] = t;
    }
    let loss = 0;
    for (let start = 0; start < order.length; start += batch) {
      const end = Math.min(order.length, start + batch);
      gw1.fill(0);
      gb1.fill(0);
      gw2.fill(0);
      gb2.fill(0);
      for (let bi = start; bi < end; bi++) {
        const sample = samples[order[bi]!]!;
        forward(sample.x, w1, b1, w2, b2, hidden, probs);
        loss -= Math.log(Math.max(1e-8, probs[sample.y]!));
        for (let c = 0; c < CLASSES; c++) {
          const d = probs[c]! - (c === sample.y ? 1 : 0);
          for (let h = 0; h < HIDDEN; h++) {
            if (hidden[h]! > 0) gw2[c * HIDDEN + h] += d * hidden[h]!;
          }
          gb2[c] += d;
        }
        dh.fill(0);
        for (let c = 0; c < CLASSES; c++) {
          const d = probs[c]! - (c === sample.y ? 1 : 0);
          for (let h = 0; h < HIDDEN; h++) dh[h] = dh[h]! + d * w2[c * HIDDEN + h]!;
        }
        for (let h = 0; h < HIDDEN; h++) {
          if (hidden[h]! <= 0) continue;
          const g = dh[h]!;
          gb1[h] += g;
          for (let i = 0; i < INPUT; i++) gw1[h * INPUT + i] += g * sample.x[i]!;
        }
      }
      step++;
      const lrNow = lr / (1 + 0.0006 * step);
      const beta1 = 0.9;
      const beta2 = 0.999;
      const eps = 1e-8;
      const corr1 = 1 - Math.pow(beta1, step);
      const corr2 = 1 - Math.pow(beta2, step);
      const count = end - start;
      const update = (w: Float32Array, g: Float32Array, m: Float32Array, v: Float32Array) => {
        for (let i = 0; i < w.length; i++) {
          const gi = g[i]! / count + 1e-5 * w[i]!;
          m[i] = beta1 * m[i]! + (1 - beta1) * gi;
          v[i] = beta2 * v[i]! + (1 - beta2) * gi * gi;
          w[i] = w[i]! - (lrNow * (m[i]! / corr1)) / (Math.sqrt(v[i]! / corr2) + eps);
        }
      };
      update(w1, gw1, mw1, vw1);
      update(b1, gb1, mb1, vb1);
      update(w2, gw2, mw2, vw2);
      update(b2, gb2, mb2, vb2);
    }
    if (log) {
      const accuracy = evaluate(samples, w1, b1, w2, b2).accuracy;
      console.log(`epoch ${epoch + 1} loss ${(loss / samples.length).toFixed(4)} train ${(accuracy * 100).toFixed(2)}%`);
    }
  }
  return { w1, b1, w2, b2 };
}

function evaluate(
  samples: Sample[],
  w1: Float32Array,
  b1: Float32Array,
  w2: Float32Array,
  b2: Float32Array,
  stride = 7,
) {
  const hidden = new Float32Array(HIDDEN);
  const probs = new Float32Array(CLASSES);
  let correct = 0;
  let count = 0;
  const confusion = Array.from({ length: CLASSES }, () => new Uint32Array(CLASSES));
  for (let i = 0; i < samples.length; i += stride) {
    const sample = samples[i]!;
    count++;
    forward(sample.x, w1, b1, w2, b2, hidden, probs);
    let best = 0;
    for (let c = 1; c < CLASSES; c++) if (probs[c]! > probs[best]!) best = c;
    confusion[sample.y]![best]!++;
    if (best === sample.y) correct++;
  }
  return { accuracy: count === 0 ? 0 : correct / count, confusion, count };
}

async function buildFor(
  entries: { path: string; font: Font }[],
  rand: () => number,
  log = false,
): Promise<Sample[]> {
  const samples: Sample[] = [];
  for (const entry of entries) {
    const next = await buildSamples(entry.font, rand, 80, 10);
    if (log) console.log(entry.path, next.length);
    samples.push(...next);
  }
  return samples;
}

function quantize(weights: Float32Array): { data: string; scale: number } {
  let max = 1e-8;
  for (const value of weights) max = Math.max(max, Math.abs(value));
  const scale = max / 127;
  const quantized = new Int8Array(weights.length);
  for (let i = 0; i < weights.length; i++) {
    quantized[i] = Math.max(-127, Math.min(127, Math.round(weights[i]! / scale)));
  }
  const bytes = Buffer.from(quantized.buffer, quantized.byteOffset, quantized.byteLength);
  return { data: bytes.toString('base64'), scale };
}

function serialize(
  model: ReturnType<typeof train>,
  metadata: Record<string, unknown>,
): string {
  const w1 = quantize(model.w1);
  const w2 = quantize(model.w2);
  return `/**
 * Generated by scripts/train-cp-classifier.ts. Do not edit by hand.
 * Synthetic CP-strip glyphs only: no screenshots or real-device images.
 */
export const CP_MODEL = {
  width: ${W},
  height: ${H},
  hidden: ${HIDDEN},
  classes: ${CLASSES},
  weight1: '${w1.data}',
  scale1: ${w1.scale},
  bias1: [${Array.from(model.b1).map((v) => v.toFixed(6)).join(', ')}],
  weight2: '${w2.data}',
  scale2: ${w2.scale},
  bias2: [${Array.from(model.b2).map((v) => v.toFixed(6)).join(', ')}],
  metadata: ${JSON.stringify(metadata, null, 2)},
} as const;
`;
}

async function main() {
  const fonts = process.argv.slice(2);
  if (fonts.length < 2) {
    throw new Error('usage: tsx scripts/train-cp-classifier.ts font1.ttf font2.ttf [font3.ttf ...]');
  }
  const rand = rng(20261202);
  const loaded = fonts.map((fontPath) => {
    const bytes = fs.readFileSync(fontPath);
    const font = opentype.parse(
      bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer,
    ) as unknown as Font;
    return { path: fontPath, font };
  });

  // Cross-font validation: hold each font out once. This is the number that
  // must stay above the accuracy gate; training on the same font proves
  // nothing.
  const crossFont: { font: string; accuracy: number; samples: number }[] = [];
  for (let held = 0; held < loaded.length; held++) {
    const training = loaded.filter((_, index) => index !== held);
    const test = loaded[held]!;
    const foldRand = rng(20261202 + held * 97);
    const trainSamples = await buildFor(training, foldRand);
    const foldModel = train(trainSamples, foldRand, 22, 0.003, false);
    const testSamples = await buildSamples(test.font, foldRand, 50, 5);
    const result = evaluate(testSamples, foldModel.w1, foldModel.b1, foldModel.w2, foldModel.b2, 1);
    crossFont.push({
      font: path.basename(test.path),
      accuracy: Math.round(result.accuracy * 10000) / 10000,
      samples: result.count,
    });
    console.log(`cross-font ${path.basename(test.path)} ${(result.accuracy * 100).toFixed(2)}%`);
  }

  // Production model: all fonts, broader glyph coverage.
  const randFinal = rng(20261202);
  const trainSamples = await buildFor(loaded, randFinal, true);
  console.log('total', trainSamples.length);
  if (trainSamples.length === 0) throw new Error('No training glyphs were rendered.');
  const model = train(trainSamples, randFinal, 22);

  const outPath = path.join(
    path.dirname(new URL(import.meta.url).pathname),
    '..',
    'apps',
    'mobile',
    'src',
    'ocr',
    'cpModel.ts',
  );
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(
    outPath,
    serialize(model, {
      fonts: loaded.map((entry) => path.basename(entry.path)),
      samples: trainSamples.length,
      epochs: 22,
      crossFont,
      generatedAt: new Date().toISOString(),
    }),
  );
  console.log('model output', outPath);
}
main().catch((error) => {
  console.error(error);
  process.exit(1);
});
