import type { OcrToken, Region } from '@pt/scanner';
import { normalizeOcrText, parseCp } from './ocrText';

/** Minimum crop that still contains a full header line at small phone widths. */
const MIN_WIDTH = 0.5;
const MIN_HEIGHT = 0.14;
const PAD_X = 0.03;
const PAD_Y = 0.025;

function union(regions: readonly Region[]): Region {
  const left = Math.min(...regions.map((region) => region.x));
  const top = Math.min(...regions.map((region) => region.y));
  const right = Math.max(...regions.map((region) => region.x + region.w));
  const bottom = Math.max(...regions.map((region) => region.y + region.h));
  return { x: left, y: top, w: right - left, h: bottom - top };
}

function grow(region: Region, minWidth: number, minHeight: number): Region {
  const width = Math.max(region.w, minWidth);
  const height = Math.max(region.h, minHeight);
  return {
    x: region.x - (width - region.w) / 2,
    y: region.y - (height - region.h) / 2,
    w: width,
    h: height,
  };
}

function clamp(region: Region): Region {
  const w = Math.min(1, Math.max(0.001, region.w));
  const h = Math.min(1, Math.max(0.001, region.h));
  return {
    x: Math.min(1 - w, Math.max(0, region.x)),
    y: Math.min(1 - h, Math.max(0, region.y)),
    w,
    h,
  };
}

function containsCp(token: OcrToken): boolean {
  return CP_TOKEN.test(normalizeOcrText(token.text)) && parseCp(token.text) !== null;
}

const CP_TOKEN = /CP\s*[:：]?\s*[\d,]{1,7}/i;
const APPRAISE = /apprais|アセスメント/i;

/**
 * Derive a header crop from what OCR actually recognised instead of trusting
 * one fixed y for every phone, aspect ratio and split-screen layout. The CP
 * row is the anchor; the species name above it and the appraisal label below
 * it widen the crop just enough to keep the header together.
 *
 * Returns the fallback untouched when no CP anchor exists. The caller can then
 * retry a wider pass and feed those tokens back in.
 */
export function deriveHeaderRegion(tokens: readonly OcrToken[], fallback: Region): Region {
  const cp = tokens
    .filter(containsCp)
    .sort((a, b) => b.confidence - a.confidence)[0];
  if (!cp) return fallback;

  const included: OcrToken[] = [cp];

  const name = tokens
    .filter((token) => token !== cp && token.box.y < cp.box.y)
    .filter((token) => cp.box.y - (token.box.y + token.box.h) < 0.12)
    .sort((a, b) => b.box.y - a.box.y)[0];
  if (name) included.push(name);

  const appraise = tokens
    .filter((token) => token !== cp && token !== name)
    .filter((token) => APPRAISE.test(token.text))
    .filter((token) => token.box.y >= cp.box.y && token.box.y - cp.box.y < 0.28)
    .sort((a, b) => a.box.y - b.box.y)[0];
  if (appraise) included.push(appraise);

  const box = grow(union(included.map((token) => token.box)), MIN_WIDTH, MIN_HEIGHT);
  const padded = {
    x: box.x - PAD_X,
    y: box.y - PAD_Y,
    w: box.w + PAD_X * 2,
    h: box.h + PAD_Y * 2,
  };
  return clamp(padded);
}

/**
 * A tight crop around a CP token for the whitelisted verification pass. When
 * the token is missing, the caller keeps its fixed fallback strip.
 */
export function cpRegionFor(token: OcrToken | null | undefined, fallback: Region): Region {
  if (!token) return fallback;
  return clamp(
    grow(
      {
        x: token.box.x - 0.04,
        y: token.box.y - 0.02,
        w: token.box.w + 0.08,
        h: token.box.h + 0.04,
      },
      0.24,
      0.07,
    ),
  );
}
