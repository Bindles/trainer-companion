import type { BarRead } from './types.js';

/**
 * Quantise a fill fraction to the 15 IV points. The appraisal bar is a
 * continuous strip of light; its length is the only signal, so the quantiser
 * is deliberately simple and the confidence reports how close it landed to a
 * boundary.
 */
export function quantiseBarFill(fill: number): number {
  return Math.max(0, Math.min(15, Math.round(fill * 15)));
}

export function barConfidence(fill: number): number {
  const raw = Math.max(0, Math.min(15, fill * 15));
  const distance = Math.abs(raw - Math.round(raw));
  // 0 at a half-step boundary, 1 dead-centre in an IV bucket.
  return Math.max(0, 1 - distance * 2);
}

/**
 * Measure one bar from luminance samples taken across its track.
 *
 * A sample above `threshold` is lit. We take the last lit sample as the fill
 * boundary, then report the fill fraction. Two guards matter in the real
 * world: a single hot pixel at the end must not read as a full bar, and glare
 * across the middle must not turn into a boundary.
 */
export function measureBar(samples: readonly number[], threshold = 0.55): BarRead {
  const values = samples.filter((v) => Number.isFinite(v)).map((v) => Math.max(0, Math.min(1, v)));
  if (values.length === 0) return { iv: 0, fill: 0, confidence: 0, sampledPixels: 0 };

  let lastLit = -1;
  for (let i = 0; i < values.length; i++) {
    if (values[i]! < threshold) continue;
    // Require the previous sample to be lit too: a lone hot pixel at the end
    // of the track is noise, not a full bar.
    if (i === 0 || values[i - 1]! >= threshold * 0.8) lastLit = i;
  }

  // The last lit sample is a quantised centre. Interpolate the luminance
  // crossing with the next sample so a rounded bar cap does not lose most of
  // an IV step (the old integer read made a correct 3/15 look like 2.8/15).
  let edge = lastLit + 0.5;
  if (lastLit === values.length - 1) {
    edge = values.length;
  } else if (lastLit >= 0) {
    const lit = values[lastLit]!;
    const next = values[lastLit + 1]!;
    if (next < threshold && lit > next) {
      const t = Math.max(0, Math.min(1, (lit - threshold) / (lit - next)));
      edge = lastLit + 0.5 + t;
    }
  }
  const fill = lastLit < 0 ? 0 : edge / values.length;
  const midtones = values.filter((v) => v > threshold * 0.6 && v < threshold * 1.4).length;
  const noise = midtones / values.length;
  const coverage = Math.min(1, values.length / 24);
  const confidence = Math.max(0, Math.min(1, barConfidence(fill) * (1 - noise * 0.35) * coverage));
  return {
    iv: quantiseBarFill(fill),
    fill,
    confidence: Math.round(confidence * 1000) / 1000,
    sampledPixels: values.length,
  };
}

/** Synthetic bar samples, used by tests and the scanner demo harness. */
export function syntheticBar(iv: number, noise = 0): number[] {
  const length = 60;
  const filled = Math.round((iv / 15) * length);
  return Array.from({ length }, (_, i) => {
    const base = i < filled ? 0.95 : 0.08;
    const jitter = noise === 0 ? 0 : (Math.sin(i * 12.9898) * 43758.5453) % 1;
    return Math.max(0, Math.min(1, base + jitter * noise));
  });
}
