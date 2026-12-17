import {
  RAID_CATCH_BOOSTED_LEVEL_X2,
  RAID_CATCH_IV_FLOOR,
  RAID_CATCH_LEVEL_X2,
  catchCpRange,
} from './counters.js';
import { cpAtLevel, solveFromCp, staminaAtLevel } from './iv.js';
import type { Form, Ivs } from './types.js';

/**
 * A pre-catch answer is deliberately narrower than an IV scan: the trainer has
 * a CP and a species, but no appraisal bars yet. The level range is the part
 * that turns an impossible-looking list into a useful one, because a CP can be
 * legal on many wild levels but only one raid level.
 */
export type CatchCheckMode = 'wild' | 'raid';

/** Wild catches are level 1–30, or 1–35 while weather boosted. */
export const WILD_MAX_LEVEL_X2 = 60;
export const WILD_BOOSTED_MAX_LEVEL_X2 = 70;

export interface CatchCheckOptions {
  mode?: CatchCheckMode;
  weatherBoosted?: boolean;
  /** Raid catches use the normal 10/10/10 floor; shadow raids pass 6. */
  ivFloor?: number;
  /** A known level (half-level units 2–100) replaces the encounter range. */
  levelX2?: number;
  /** A known HP value narrows the spread list. */
  hp?: number;
}

export interface CatchCheckSolution {
  ivs: Ivs;
  levelX2: number;
  level: number;
  ivTotal: number;
}

export interface CatchCheckPerfectCp {
  levelX2: number;
  cp: number;
}

export interface CatchCheckRange {
  floor: number;
  base: { min: number; max: number };
  boosted: { min: number; max: number };
}

export interface CatchCheckResult {
  cp: number;
  mode: CatchCheckMode;
  weatherBoosted: boolean;
  minLevelX2: number;
  maxLevelX2: number;
  solutions: CatchCheckSolution[];
  uniqueSpreads: number;
  hundo: CatchCheckSolution | null;
  /** Highest IV total first; a hundo always wins when it is legal. */
  best: CatchCheckSolution | null;
  perfectCp: CatchCheckPerfectCp[];
  raidRange: CatchCheckRange | null;
}

function clampFloor(value: number | undefined): number {
  if (!Number.isFinite(value)) return RAID_CATCH_IV_FLOOR;
  return Math.max(0, Math.min(15, Math.floor(value as number)));
}

/**
 * Every legal (spread, level) pair for a CP at the levels the encounter can
 * produce. This is intentionally pure: the UI can ask again for every CP
 * keystroke without touching storage or the network.
 */
export function checkCatch(
  form: Pick<Form, 'base'>,
  cp: number,
  options: CatchCheckOptions = {},
): CatchCheckResult {
  const mode = options.mode === 'raid' ? 'raid' : 'wild';
  const weatherBoosted = options.weatherBoosted === true;
  const floor = mode === 'raid' ? clampFloor(options.ivFloor) : 0;
  const knownLevelX2 =
    Number.isInteger(options.levelX2) && options.levelX2! >= 2 && options.levelX2! <= 100
      ? options.levelX2!
      : null;
  const knownHp =
    Number.isInteger(options.hp) && options.hp! >= 1 && options.hp! <= 2000 ? options.hp! : null;
  const encounterMin = mode === 'raid' ? RAID_CATCH_LEVEL_X2 : 2;
  const encounterMax =
    mode === 'raid'
      ? weatherBoosted
        ? RAID_CATCH_BOOSTED_LEVEL_X2
        : RAID_CATCH_LEVEL_X2
      : weatherBoosted
        ? WILD_BOOSTED_MAX_LEVEL_X2
        : WILD_MAX_LEVEL_X2;
  const minLevelX2 = knownLevelX2 ?? encounterMin;
  const maxLevelX2 = knownLevelX2 ?? encounterMax;
  const empty: CatchCheckResult = {
    cp: Number.isFinite(cp) ? cp : 0,
    mode,
    weatherBoosted,
    minLevelX2,
    maxLevelX2,
    solutions: [],
    uniqueSpreads: 0,
    hundo: null,
    best: null,
    perfectCp: [],
    raidRange: null,
  };
  if (!Number.isFinite(cp) || cp <= 0 || cp > 100_000) return empty;

  const solutions: CatchCheckSolution[] = [];
  for (const solution of solveFromCp(form, cp)) {
    if (solution.levelX2 < minLevelX2 || solution.levelX2 > maxLevelX2) continue;
    const { atk, def, sta } = solution.ivs;
    if (atk < floor || def < floor || sta < floor) continue;
    if (knownHp !== null && Math.max(10, staminaAtLevel(form, solution.ivs, solution.levelX2)) !== knownHp) continue;
    solutions.push({
      ivs: solution.ivs,
      levelX2: solution.levelX2,
      level: solution.levelX2 / 2,
      ivTotal: atk + def + sta,
    });
  }
  solutions.sort((a, b) => b.ivTotal - a.ivTotal || b.levelX2 - a.levelX2);

  const hundo = solutions.find((row) => row.ivs.atk === 15 && row.ivs.def === 15 && row.ivs.sta === 15) ?? null;
  const uniqueSpreads = new Set(
    solutions.map((row) => `${row.ivs.atk}/${row.ivs.def}/${row.ivs.sta}`),
  ).size;
  const perfect = { atk: 15, def: 15, sta: 15 };
  const perfectLevels = [...new Set([minLevelX2, maxLevelX2])];
  const perfectCp = perfectLevels.map((levelX2) => ({
    levelX2,
    cp: cpAtLevel(form, perfect, levelX2),
  }));

  return {
    ...empty,
    solutions,
    uniqueSpreads,
    hundo,
    best: hundo ?? solutions[0] ?? null,
    perfectCp,
    raidRange:
      mode === 'raid'
        ? {
            floor,
            base: catchCpRange(form, RAID_CATCH_LEVEL_X2, floor),
            boosted: catchCpRange(form, RAID_CATCH_BOOSTED_LEVEL_X2, floor),
          }
        : null,
  };
}

/** Short, copyable description used by the Catch Check and tests. */
export function describeCatchCheck(result: CatchCheckResult): string {
  if (result.solutions.length === 0) return 'No legal spread at this CP.';
  const levels = [...new Set(result.solutions.map((row) => row.level))].sort((a, b) => a - b);
  const levelText = levels.length === 1 ? `L${levels[0]}` : `L${levels[0]}–L${levels[levels.length - 1]}`;
  return `${result.uniqueSpreads} spread${result.uniqueSpreads === 1 ? '' : 's'} · ${levelText}${result.hundo ? ' · hundo possible' : ''}`;
}