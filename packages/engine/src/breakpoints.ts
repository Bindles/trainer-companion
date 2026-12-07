import { moveDamageAtLevel } from './damage.js';
import { powerUpStepCost } from './powerup.js';
import type { Form, Ivs, LobbyConfig, Move, TypeName } from './types.js';

export interface BreakpointRow {
  levelX2: number;
  level: number;
  damage: number;
  /** Cumulative from the Pokémon's current level. */
  dust: number;
  candy: number;
  xl: number;
  isBreakpoint: boolean;
}

export interface BreakpointPlan {
  moveId: string;
  rows: BreakpointRow[];
  next: BreakpointRow | null;
  maxDamage: number;
}

export interface BreakpointPlanInput {
  form: Form;
  ivs: Ivs;
  fromLevelX2: number;
  toLevelX2?: number;
  move: Move;
  bossDefence: number;
  lobby: LobbyConfig;
  bossTypes: TypeName[];
  shadow?: boolean;
  bestBuddy?: boolean;
  partyPower?: boolean;
}

/**
 * Damage does not rise smoothly with level: it steps when the floor changes.
 * Those steps are breakpoints, and they are derived, never curated.
 */
export function breakpointPlan(input: BreakpointPlanInput): BreakpointPlan {
  return walkBreakpoints(input, false);
}

/**
 * Callers that only show the next breakpoint (the box shopping list, for
 * example) should not pay for every level up to 50. The stop-at-first walk is
 * identical to breakpointPlan().next but usually evaluates a fraction of the
 * levels.
 */
export function nextBreakpoint(input: BreakpointPlanInput): BreakpointRow | null {
  return walkBreakpoints(input, true).next;
}

function walkBreakpoints(input: BreakpointPlanInput, firstOnly: boolean): BreakpointPlan {
  const { form, ivs, fromLevelX2, move, bossDefence, lobby, bossTypes } = input;
  // Levels are half-step integers: 100 is level 50, not level 25.
  const to = Math.min(100, input.toLevelX2 ?? 100);
  const start = Math.max(2, Math.min(fromLevelX2, to));
  const rows: BreakpointRow[] = [];
  // Damage is strictly positive, so zero is a safe sentinel for the level
  // before the first row. This avoids evaluating the starting level twice.
  let previous = 0;
  let maxDamage = 0;
  let dust = 0;
  let candy = 0;
  let xl = 0;
  const costOptions = { shadow: input.shadow };

  for (let levelX2 = start; levelX2 <= to; levelX2++) {
    const damage = moveDamageAtLevel(form, ivs, levelX2, move, bossDefence, lobby, bossTypes, {
      shadow: input.shadow,
      bestBuddy: input.bestBuddy,
      partyPower: input.partyPower,
    });
    // Recomputing the cumulative cost from `start` for every row made the
    // planner quadratic. Costs are a prefix sum: add the half-level entered.
    if (levelX2 > start) {
      const step = powerUpStepCost(levelX2 - 1, costOptions);
      dust += step.dust;
      candy += step.candy;
      xl += step.xl;
    }
    const isBreakpoint = levelX2 > start && damage > previous;
    rows.push({
      levelX2,
      level: levelX2 / 2,
      damage,
      dust,
      candy,
      xl,
      isBreakpoint,
    });
    maxDamage = Math.max(maxDamage, damage);
    previous = damage;
    if (firstOnly && isBreakpoint) break;
  }

  const next = rows.find((row) => row.isBreakpoint) ?? null;
  return { moveId: move.id, rows, next, maxDamage };
}
