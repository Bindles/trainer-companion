import type { DexEntry } from '@pt/engine';

/**
 * The hunt board is deliberately local and small: one row per species/variant
 * the trainer is chasing. It is not a second copy of the box. A target can be
 * marked found without a scan, which is what makes it useful for shinies and
 * XXL/XXS variants that the box has no flag for.
 */
export const HUNT_VARIANTS = [
  { id: 'shiny', en: 'Shiny', ja: '色違い', icon: '✦' },
  { id: 'hundo', en: 'Hundo', ja: '100%', icon: '4*' },
  { id: 'lucky', en: 'Lucky', ja: 'キラ', icon: 'L' },
  { id: 'xxl', en: 'XXL', ja: 'XXL', icon: 'XL' },
  { id: 'xxs', en: 'XXS', ja: 'XXS', icon: 'XS' },
] as const;

export type HuntVariant = (typeof HUNT_VARIANTS)[number]['id'];

export interface HuntTarget {
  dex: number;
  variant: HuntVariant;
  found: boolean;
  addedAt: number;
}

export const HUNT_TARGET_LIMIT = 3_000;

const VARIANTS = new Set<string>(HUNT_VARIANTS.map((variant) => variant.id));

export function huntKey(dex: number, variant: HuntVariant): string {
  return `${dex}:${variant}`;
}

/** Drop malformed, duplicate and out-of-range rows from persisted settings. */
export function sanitizeHunts(value: unknown): HuntTarget[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const out: HuntTarget[] = [];
  for (const entry of value) {
    if (!entry || typeof entry !== 'object') continue;
    const record = entry as Record<string, unknown>;
    const dex = Math.floor(Number(record.dex));
    const variant = String(record.variant ?? '') as HuntVariant;
    if (!Number.isFinite(dex) || dex < 1 || dex > 2_000 || !VARIANTS.has(variant)) continue;
    const key = huntKey(dex, variant);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({
      dex,
      variant,
      found: record.found === true,
      addedAt: Number(record.addedAt) || 0,
    });
    if (out.length >= HUNT_TARGET_LIMIT) break;
  }
  return out;
}

export function findHunt(
  targets: readonly HuntTarget[],
  dex: number,
  variant: HuntVariant,
): HuntTarget | undefined {
  return targets.find((target) => target.dex === dex && target.variant === variant);
}

export function huntsForDex(targets: readonly HuntTarget[], dex: number): HuntTarget[] {
  return targets.filter((target) => target.dex === dex);
}

/** A compact species query for the board; a leading # and padding are harmless. */
export function huntSearchMatches(
  entry: Pick<DexEntry, 'nameEn' | 'nameJa' | 'dex' | 'types'>,
  value: string,
): boolean {
  const needle = value.trim().toLowerCase().replace(/^#+\s*/, '').replace(/\s+/g, ' ');
  if (!needle) return true;
  return (
    entry.nameEn.toLowerCase().includes(needle) ||
    entry.nameJa.includes(needle) ||
    String(entry.dex) === needle ||
    String(entry.dex).padStart(3, '0') === needle ||
    entry.types.some((type) => type.toLowerCase().includes(needle))
  );
}

/** Active hunts belong above found-only rows; no target keeps the dex order. */
export function huntBoardRank(targets: readonly HuntTarget[]): number {
  if (targets.some((target) => !target.found)) return 2;
  return targets.length > 0 ? 1 : 0;
}

/**
 * Cycle one chip: untracked → wanted → found → untracked. Three states fit in
 * one tap target and avoid a second checkbox on every species row.
 */
export function cycleHunt(
  targets: readonly HuntTarget[],
  dex: number,
  variant: HuntVariant,
  now = Date.now(),
): HuntTarget[] {
  const current = findHunt(targets, dex, variant);
  if (!current) {
    return [
      ...targets,
      { dex, variant, found: false, addedAt: now },
    ].slice(0, HUNT_TARGET_LIMIT);
  }
  if (!current.found) {
    return targets.map((target) =>
      target.dex === dex && target.variant === variant ? { ...target, found: true } : target,
    );
  }
  return targets.filter((target) => !(target.dex === dex && target.variant === variant));
}

export function setHuntFound(
  targets: readonly HuntTarget[],
  dex: number,
  variant: HuntVariant,
  found: boolean,
): HuntTarget[] {
  return targets.map((target) =>
    target.dex === dex && target.variant === variant ? { ...target, found } : target,
  );
}

export interface HuntSummary {
  targets: number;
  wanted: number;
  found: number;
  byVariant: Record<HuntVariant, number>;
}

export function huntSummary(targets: readonly HuntTarget[]): HuntSummary {
  const byVariant: Record<HuntVariant, number> = {
    shiny: 0,
    hundo: 0,
    lucky: 0,
    xxl: 0,
    xxs: 0,
  };
  let wanted = 0;
  let found = 0;
  for (const target of targets) {
    byVariant[target.variant] += 1;
    if (target.found) found += 1;
    else wanted += 1;
  }
  return { targets: targets.length, wanted, found, byVariant };
}

/** A stable label for a target, used by the board and the trade shelf. */
export function huntVariantLabel(variant: HuntVariant, language: 'en' | 'ja'): string {
  const entry = HUNT_VARIANTS.find((row) => row.id === variant);
  return entry ? (language === 'ja' ? entry.ja : entry.en) : variant;
}