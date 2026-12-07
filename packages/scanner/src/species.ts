import type { Form } from '@pt/engine';
import type { ScanCandidate } from './types.js';

export function normaliseName(value: string): string {
  return value
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\s\-_.'’:：]/g, '')
    .replace(/[()（）]/g, '');
}

export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (a.length === 0) return b.length;
  if (b.length === 0) return a.length;
  let previous = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const current = [i];
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      current[j] = Math.min(current[j - 1]! + 1, previous[j]! + 1, previous[j - 1]! + cost);
    }
    previous = current;
  }
  return previous[b.length]!;
}

export function similarity(a: string, b: string): number {
  const x = normaliseName(a);
  const y = normaliseName(b);
  if (!x || !y) return 0;
  if (x === y) return 1;
  if (x.includes(y) || y.includes(x)) {
    return Math.min(x.length, y.length) / Math.max(x.length, y.length);
  }
  return 1 - levenshtein(x, y) / Math.max(x.length, y.length);
}

export interface SpeciesMatch {
  candidates: ScanCandidate[];
  best: ScanCandidate | null;
  confidence: number;
}

/**
 * Fuzzy species matching. The game's font, localisation and OCR all hurt
 * accuracy, so the score is edit distance with a length prior, and the margin
 * between the top two candidates is part of the confidence: a clear winner is
 * trustworthy, a tie is not.
 */
export function matchSpecies(tokens: readonly string[], forms: readonly Form[], limit = 5): SpeciesMatch {
  const text = tokens.join(' ').trim();
  if (!text) return { candidates: [], best: null, confidence: 0 };
  const scored: Array<ScanCandidate & { nameScore: number }> = [];

  for (const form of forms) {
    if (!form.released) continue;
    const scores = [
      similarity(text, form.nameEn),
      similarity(text, form.nameJa),
      similarity(text, form.nameEn.replace(/\s*\([^)]*\)\s*$/, '')),
      similarity(text, form.speciesId.replace(/_/g, ' ')),
    ];
    const score = Math.max(...scores);
    if (score < 0.45) continue;
    scored.push({
      formId: form.id,
      nameEn: form.nameEn,
      nameJa: form.nameJa,
      score: Math.round(score * 1000) / 1000,
      nameScore: score,
    });
  }

  scored.sort((a, b) => b.nameScore - a.nameScore || a.formId.localeCompare(b.formId));
  const candidates = scored.slice(0, limit).map(({ nameScore: _nameScore, ...candidate }) => candidate);
  const best = candidates[0] ?? null;
  const second = scored[1]?.nameScore ?? 0;
  const margin = best ? best.score - second : 0;
  // An exact name is exact. The margin only matters when OCR was fuzzy, where
  // a clear winner is trustworthy and a tie is not.
  const confidence = !best
    ? 0
    : best.score >= 0.999
      ? 1
      : Math.max(0, Math.min(1, best.score * 0.85 + margin * 0.9));
  return { candidates, best, confidence: Math.round(confidence * 1000) / 1000 };
}

/** A single name token is often split by OCR; this joins the useful ones. */
export function nameTokens(tokens: ReadonlyArray<{ text: string; confidence: number }>): string[] {
  return tokens
    .map((t) => t.text.trim())
    .filter((t) => t.length > 1)
    .filter((t) => !/^(cp|appraise|アセスメント|hp)$/i.test(t))
    .filter((t) => !/^\d+$/.test(t));
}
