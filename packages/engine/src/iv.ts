import { cpmAtLevelX2, MAX_CPM_LEVEL_X2 } from './cpm.js';
import {
  BEST_BUDDY_LEVEL_BONUS_X2,
  MAX_BATTLE_LEVEL_X2,
  MAX_LEVEL_X2,
  MIN_LEVEL_X2,
} from './constants.js';
import type { Form, Ivs } from './types.js';

export function assertIvs(ivs: Ivs): void {
  for (const key of ['atk', 'def', 'sta'] as const) {
    const v = ivs[key];
    if (!Number.isInteger(v) || v < 0 || v > 15) {
      throw new RangeError(`IV ${key} must be an integer 0-15, got ${v}`);
    }
  }
}

export function ivTotal(ivs: Ivs): number {
  return ivs.atk + ivs.def + ivs.sta;
}

/** Percentage as players quote it: 44/45 = 97.8%, rounded to one decimal. */
export function ivPercent(ivs: Ivs): number {
  return Math.round((ivTotal(ivs) / 45) * 1000) / 10;
}

export function ivStars(ivs: Ivs): number {
  const pct = ivPercent(ivs);
  if (pct >= 100) return 4;
  if (pct >= 82.2) return 3;
  if (pct >= 66.7) return 2;
  if (pct >= 51.1) return 1;
  return 0;
}

export function isHundo(ivs: Ivs): boolean {
  return ivs.atk === 15 && ivs.def === 15 && ivs.sta === 15;
}

export function effectiveLevelX2(levelX2: number, bestBuddy = false): number {
  const boosted = bestBuddy ? levelX2 + BEST_BUDDY_LEVEL_BONUS_X2 : levelX2;
  return Math.min(boosted, MAX_BATTLE_LEVEL_X2);
}

/** CP uses the floor exactly once, at the end: that is why breakpoints exist. */
export function cpAtLevel(form: Pick<Form, 'base'>, ivs: Ivs, levelX2: number): number {
  assertIvs(ivs);
  const cpm = cpmAtLevelX2(levelX2);
  const atk = (form.base.atk + ivs.atk) * cpm;
  const def = (form.base.def + ivs.def) * cpm;
  const sta = (form.base.sta + ivs.sta) * cpm;
  return Math.max(10, Math.floor((atk * Math.sqrt(def) * Math.sqrt(sta)) / 10));
}

/** Every level whose CP exactly matches, searched across all legal levels. */
export function solveLevels(form: Pick<Form, 'base'>, ivs: Ivs, cp: number): number[] {
  const out: number[] = [];
  for (let levelX2 = MIN_LEVEL_X2; levelX2 <= MAX_CPM_LEVEL_X2; levelX2++) {
    if (cpAtLevel(form, ivs, levelX2) === cp) out.push(levelX2);
  }
  return out;
}

/**
 * Highest legal level under a CP cap. CP is monotonically non-decreasing in
 * level, so binary search finds the exact boundary in ~7 steps instead of
 * walking up to 99 levels for each of the 4,096 spreads.
 */
export function maxLevelForCap(
  form: Pick<Form, 'base'>,
  ivs: Ivs,
  cap: number,
  maxLevelX2 = MAX_LEVEL_X2,
): number | null {
  let low = MIN_LEVEL_X2;
  let high = maxLevelX2;
  let best: number | null = null;
  while (low <= high) {
    const mid = (low + high) >> 1;
    if (cpAtLevel(form, ivs, mid) <= cap) {
      best = mid;
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }
  return best;
}

export function* allSpreads(): Generator<Ivs> {
  for (let atk = 0; atk <= 15; atk++) {
    for (let def = 0; def <= 15; def++) {
      for (let sta = 0; sta <= 15; sta++) {
        yield { atk, def, sta };
      }
    }
  }
}

export interface CpSolution {
  ivs: Ivs;
  levelX2: number;
}

/**
 * Every (spread, level) pair that produces this CP. Used when the appraisal
 * bars are missing or only partially read: the UI can offer the shortlist
 * instead of inventing an answer.
 */
export function solveFromCp(form: Pick<Form, 'base'>, cp: number): CpSolution[] {
  const out: CpSolution[] = [];
  for (const ivs of allSpreads()) {
    // Binary search the monotone CP(level) curve for the matching level.
    let lo = MIN_LEVEL_X2;
    let hi = MAX_CPM_LEVEL_X2;
    while (lo <= hi) {
      const mid = Math.floor((lo + hi) / 2);
      const value = cpAtLevel(form, ivs, mid);
      if (value === cp) {
        out.push({ ivs, levelX2: mid });
        break;
      }
      if (value < cp) lo = mid + 1;
      else hi = mid - 1;
    }
  }
  return out;
}

/**
 * Narrow the shortlist with whatever the appraisal read. A bar is only passed
 * when it is known; unknown bars stay `null` and every value is allowed.
 */
export function solveFromCpAndBars(
  form: Pick<Form, 'base'>,
  cp: number,
  bars: { atk: number | null; def: number | null; sta: number | null },
): CpSolution[] {
  return solveFromCp(form, cp).filter(
    (s) =>
      (bars.atk === null || s.ivs.atk === bars.atk) &&
      (bars.def === null || s.ivs.def === bars.def) &&
      (bars.sta === null || s.ivs.sta === bars.sta),
  );
}

export function attackAtLevel(form: Pick<Form, 'base'>, ivs: Ivs, levelX2: number): number {
  return (form.base.atk + ivs.atk) * cpmAtLevelX2(levelX2);
}

export function defenceAtLevel(form: Pick<Form, 'base'>, ivs: Ivs, levelX2: number): number {
  return (form.base.def + ivs.def) * cpmAtLevelX2(levelX2);
}

export function staminaAtLevel(form: Pick<Form, 'base'>, ivs: Ivs, levelX2: number): number {
  return Math.floor((form.base.sta + ivs.sta) * cpmAtLevelX2(levelX2));
}

/** PvP "stat product", the quantity every IV rank is sorted by. */
export function statProduct(form: Pick<Form, 'base'>, ivs: Ivs, levelX2: number): number {
  return (
    attackAtLevel(form, ivs, levelX2) *
    defenceAtLevel(form, ivs, levelX2) *
    staminaAtLevel(form, ivs, levelX2)
  );
}
