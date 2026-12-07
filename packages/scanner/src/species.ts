import type { Form } from '@pt/engine';
import type { ScanCandidate } from './types.js';

/** The floor shared by matchSpecies, the UI candidate list and rival checks. */
export const SPECIES_MATCH_FLOOR = 0.45;

export function normaliseName(value: string): string {
  return value
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\s\-_.'’:：]/g, '')
    .replace(/[()（）]/g, '');
}

/**
 * Exact edit distance with reusable rows. The fuzzy matcher compares one OCR
 * name against every released form, so allocating a fresh array per row was
 * responsible for a large share of scan time.
 */
function editDistance(a: string, b: string, maxDistance = Infinity): number {
  if (a === b) return 0;
  if (a.length === 0) return b.length;
  if (b.length === 0) return a.length;
  if (Math.abs(a.length - b.length) > maxDistance) return maxDistance + 1;

  const width = b.length + 1;
  let previous = new Uint16Array(width);
  let current = new Uint16Array(width);
  for (let j = 0; j < width; j++) previous[j] = j;

  for (let i = 1; i <= a.length; i++) {
    current[0] = i;
    let rowMin = i;
    const charCode = a.charCodeAt(i - 1);
    for (let j = 1; j <= b.length; j++) {
      const cost = charCode === b.charCodeAt(j - 1) ? 0 : 1;
      const value = Math.min(current[j - 1]! + 1, previous[j]! + 1, previous[j - 1]! + cost);
      current[j] = value;
      if (value < rowMin) rowMin = value;
    }
    // No later row can bring the minimum back under this bound, so the edit
    // distance is already outside the useful range.
    if (rowMin > maxDistance) return maxDistance + 1;
    const swap = previous;
    previous = current;
    current = swap;
  }
  return previous[b.length]!;
}

export function levenshtein(a: string, b: string): number {
  return editDistance(a, b);
}

function similarityNormalised(x: string, y: string): number {
  if (!x || !y) return 0;
  if (x === y) return 1;
  if (x.includes(y) || y.includes(x)) {
    return Math.min(x.length, y.length) / Math.max(x.length, y.length);
  }
  return 1 - editDistance(x, y) / Math.max(x.length, y.length);
}

export function similarity(a: string, b: string): number {
  return similarityNormalised(normaliseName(a), normaliseName(b));
}

/**
 * Similarity for the hot matching loop. Values below `minScore` are reported
 * as 0 so the edit-distance calculation can stop as soon as it is impossible
 * to qualify; scores at or above the threshold are exact.
 */
function similarityAtLeast(x: string, y: string, minScore: number): number {
  if (!x || !y) return 0;
  if (x === y) return 1;
  if (x.includes(y) || y.includes(x)) {
    const score = Math.min(x.length, y.length) / Math.max(x.length, y.length);
    return score >= minScore ? score : 0;
  }
  const maxLen = Math.max(x.length, y.length);
  const maxDistance = Math.floor((1 - minScore) * maxLen + 1e-9);
  if (Math.abs(x.length - y.length) > maxDistance) return 0;
  const distance = editDistance(x, y, maxDistance);
  if (distance > maxDistance) return 0;
  return 1 - distance / maxLen;
}

export interface SpeciesMatch {
  candidates: ScanCandidate[];
  best: ScanCandidate | null;
  confidence: number;
  /**
   * Every released form that cleared the scoring floor, not just the shortlist
   * shown in the UI. Numeric ambiguity must be checked against all of them:
   * stopping at the top five lets a sixth plausible name auto-save.
   */
  matches: ScanCandidate[];
}

interface PreparedForm {
  form: Form;
  names: readonly string[];
}

/**
 * Keyed by the forms-array identity. Catalogue forms are immutable for the
 * lifetime of a bundle; rebuilding the array invalidates the cache.
 */
const preparedCache = new WeakMap<readonly Form[], readonly PreparedForm[]>();

function preparedForms(forms: readonly Form[]): readonly PreparedForm[] {
  const cached = preparedCache.get(forms);
  if (cached) return cached;
  const prepared = forms
    .filter((form) => form.released)
    .map((form) => ({
      form,
      names: [
        normaliseName(form.nameEn),
        normaliseName(form.nameJa),
        normaliseName(form.nameEn.replace(/\s*\([^)]*\)\s*$/, '')),
        normaliseName(form.speciesId),
      ],
    }));
  preparedCache.set(forms, prepared);
  return prepared;
}

/**
 * Fuzzy species matching. The game's font, localisation and OCR all hurt
 * accuracy, so the score is edit distance with a length prior, and the margin
 * between the top two candidates is part of the confidence: a clear winner is
 * trustworthy, a tie is not.
 */
export function matchSpecies(tokens: readonly string[], forms: readonly Form[], limit = 5): SpeciesMatch {
  const text = tokens.join(' ').trim();
  if (!text) return { candidates: [], best: null, confidence: 0, matches: [] };
  const query = normaliseName(text);
  const scored: Array<ScanCandidate & { nameScore: number }> = [];

  for (const { form, names } of preparedForms(forms)) {
    let score = 0;
    for (const name of names) {
      const candidateScore = similarityAtLeast(query, name, SPECIES_MATCH_FLOOR);
      if (candidateScore > score) score = candidateScore;
      if (score === 1) break;
    }
    if (score < SPECIES_MATCH_FLOOR) continue;
    scored.push({
      formId: form.id,
      nameEn: form.nameEn,
      nameJa: form.nameJa,
      score: Math.round(score * 1000) / 1000,
      nameScore: score,
    });
  }

  scored.sort((a, b) => b.nameScore - a.nameScore || a.formId.localeCompare(b.formId));
  const all = scored.map(({ nameScore: _nameScore, ...candidate }) => candidate);
  const safeLimit = Number.isFinite(limit) ? Math.max(0, Math.floor(limit)) : all.length;
  const candidates = all.slice(0, safeLimit);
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
  return { candidates, best, confidence: Math.round(confidence * 1000) / 1000, matches: all };
}

/** A single name token is often split by OCR; this joins the useful ones. */
export function nameTokens(tokens: ReadonlyArray<{ text: string; confidence: number }>): string[] {
  return tokens
    .map((t) => t.text.trim())
    .filter((t) => t.length > 1)
    // OCR often returns the whole label line ("CP 2857"), not just the label.
    // Feeding that into the name matcher dilutes an otherwise exact name.
    .filter((t) => !/^cp(?:\s|[:：]|\d|$)/i.test(t))
    .filter((t) => !/^(appraise|アセスメント|hp)$/i.test(t))
    .filter((t) => !/^\d+$/.test(t));
}
