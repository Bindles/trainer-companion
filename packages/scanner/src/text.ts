import type { OcrToken, Region } from './types.js';

export function tokensInRegion(tokens: readonly OcrToken[], region: Region): OcrToken[] {
  return tokens.filter((token) => overlaps(token.box, region));
}

export function overlaps(a: Region, b: Region): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

export interface CpRead {
  cp: number;
  confidence: number;
  token: OcrToken | null;
}

/**
 * CP is the strongest constraint in the whole pipeline, so it gets the
 * strictest parser: four digits, optional thousands separator, and a range
 * check. If two CP values are on screen, the more confident token wins, and a
 * tie is a failure rather than a coin flip.
 */
export function extractCp(tokens: readonly OcrToken[], region?: Region): CpRead | null {
  const scoped = region ? tokensInRegion(tokens, region) : tokens;
  const pool = scoped.length > 0 ? scoped : tokens;
  const reads: CpRead[] = [];

  for (let i = 0; i < pool.length; i++) {
    const token = pool[i]!;
    const direct = /(?:^|\b)CP\s*[:：]?\s*([\d,]{1,7})(?:\b|$)/i.exec(token.text);
    if (direct) {
      const cp = Number(direct[1]!.replace(/,/g, ''));
      if (isValidCp(cp)) reads.push({ cp, confidence: token.confidence, token });
      continue;
    }
    if (/^cp$/i.test(token.text.trim())) {
      const next = pool[i + 1];
      if (next && /^[\d,]+$/.test(next.text.trim())) {
        const cp = Number(next.text.trim().replace(/,/g, ''));
        if (isValidCp(cp)) reads.push({ cp, confidence: Math.min(token.confidence, next.confidence), token: next });
      }
    }
  }

  if (reads.length === 0) {
    // Last resort: a bare four-digit number in the CP region. Only accepted
    // when it is unambiguous and sits where CP belongs.
    const bare = pool.filter((t) => /^\d{3,5}$/.test(t.text.trim()));
    if (bare.length === 1) {
      const cp = Number(bare[0]!.text.trim());
      if (isValidCp(cp)) return { cp, confidence: bare[0]!.confidence * 0.9, token: bare[0]! };
    }
    return null;
  }

  reads.sort((a, b) => b.confidence - a.confidence);
  if (reads.length > 1 && reads[0]!.confidence === reads[1]!.confidence && reads[0]!.cp !== reads[1]!.cp) {
    return null;
  }
  return reads[0]!;
}

export function isValidCp(cp: number): boolean {
  return Number.isInteger(cp) && cp >= 10 && cp <= 10_000;
}

export function tokensToText(tokens: readonly OcrToken[]): string {
  return tokens
    .slice()
    .sort((a, b) => a.box.y - b.box.y || a.box.x - b.box.x)
    .map((t) => t.text)
    .join(' ');
}

/** The native bridge returns tokens; this turns a plain string into them for tests and the demo. */
export function textToTokens(text: string, confidence = 0.95): OcrToken[] {
  return text
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line, index) => ({
      text: line,
      confidence,
      box: { x: 0.05, y: 0.05 + index * 0.05, w: 0.8, h: 0.04 },
    }));
}
