import type { ScanResult } from '@pt/scanner';

export interface ScanReviewDefaults {
  formId: string | null;
  cp: string;
  ivAtk: number;
  ivDef: number;
  ivSta: number;
  bestBuddy: boolean;
  /** True when two readable layouts disagreed and no IVs may be prefilled. */
  layoutAmbiguous: boolean;
}

/**
 * The confirm screen starts from the scan, but a layout disagreement must not
 * prefill either layout's bars. Zeroes are only a starting point; `canSaveReview`
 * keeps Save disabled until the user edits an IV or CP.
 */
export function scanReviewDefaults(scan: ScanResult): ScanReviewDefaults {
  const layoutAmbiguous = scan.error === 'layout_ambiguous';
  return {
    formId: scan.formId ?? scan.candidates[0]?.formId ?? null,
    cp: scan.cp ? String(scan.cp) : '',
    // Ignore leftover bars on a layout disagreement: showing one layout's
    // values here is exactly the one-tap wrong-save this guard prevents.
    ivAtk: layoutAmbiguous ? 0 : scan.ivs?.atk ?? scan.bars.atk?.iv ?? 0,
    ivDef: layoutAmbiguous ? 0 : scan.ivs?.def ?? scan.bars.def?.iv ?? 0,
    ivSta: layoutAmbiguous ? 0 : scan.ivs?.sta ?? scan.bars.sta?.iv ?? 0,
    bestBuddy: scan.bestBuddy,
    layoutAmbiguous,
  };
}

export function canSaveReview(
  valid: boolean,
  defaults: Pick<ScanReviewDefaults, 'layoutAmbiguous'>,
): boolean {
  return valid && !defaults.layoutAmbiguous;
}

export type ReviewEdit = 'cp' | 'iv' | 'confirm';

/**
 * Only an explicit confirmation resolves a layout disagreement. A CP or IV
 * edit is not evidence that the other layout's values are wrong, so it must
 * not re-enable Save; the trainer has to confirm the values they entered.
 */
export function resolveLayoutAmbiguity(current: boolean, edit: ReviewEdit): boolean {
  if (!current) return false;
  return edit !== 'confirm';
}
