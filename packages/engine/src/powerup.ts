import {
  CANDY_COST,
  PURIFIED_POWERUP_MULTIPLIER,
  SHADOW_POWERUP_MULTIPLIER,
  STARDUST_COST,
  XL_CANDY_COST,
} from './constants.js';

export interface PowerUpCost {
  dust: number;
  candy: number;
  xl: number;
}

export interface PowerUpOptions {
  shadow?: boolean;
  purified?: boolean;
}

const ZERO: PowerUpCost = { dust: 0, candy: 0, xl: 0 };

/**
 * Cost of one half-level power-up. The game master publishes costs per level
 * (both half-steps share the value), plus a separate XL table for 40–50.
 */
export function powerUpStepCost(levelX2: number, opts: PowerUpOptions = {}): PowerUpCost {
  if (levelX2 < 2 || levelX2 >= 100) return ZERO;
  const level = levelX2 / 2;
  const index = Math.floor(level) - 1;
  const factor = opts.shadow ? SHADOW_POWERUP_MULTIPLIER : opts.purified ? PURIFIED_POWERUP_MULTIPLIER : 1;
  const dust = Math.round((STARDUST_COST[index] ?? 0) * factor);
  const candy = Math.round((CANDY_COST[index] ?? 0) * factor);
  const xl =
    level >= 40
      ? Math.round((XL_CANDY_COST[Math.min(XL_CANDY_COST.length - 1, Math.floor(level) - 40)] ?? 0) * factor)
      : 0;
  return { dust, candy, xl };
}

export function powerUpCostBetween(fromLevelX2: number, toLevelX2: number, opts: PowerUpOptions = {}): PowerUpCost {
  if (toLevelX2 <= fromLevelX2) return ZERO;
  const capped = Math.min(toLevelX2, 100);
  const total: PowerUpCost = { dust: 0, candy: 0, xl: 0 };
  for (let levelX2 = fromLevelX2; levelX2 < capped; levelX2++) {
    const step = powerUpStepCost(levelX2, opts);
    total.dust += step.dust;
    total.candy += step.candy;
    total.xl += step.xl;
  }
  return total;
}

/** Total cost to take a Pokémon from caught level to 50. Used by the optimiser. */
export function costToFifty(levelX2: number, opts: PowerUpOptions = {}): PowerUpCost {
  return powerUpCostBetween(levelX2, 100, opts);
}

export function formatCost(cost: PowerUpCost): string {
  const parts = [`${cost.dust.toLocaleString('en-US')} dust`];
  if (cost.candy) parts.push(`${cost.candy} candy`);
  if (cost.xl) parts.push(`${cost.xl} XL`);
  return parts.join(', ');
}
