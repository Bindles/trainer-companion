import { cpmAtLevelX2 } from './cpm.js';
import { moveCycle } from './damage.js';
import { powerUpCostBetween } from './powerup.js';
import type { Form, Move, OwnedPokemon } from './types.js';

export interface UpgradeItem {
  pokemonId: string;
  formId: string;
  nameEn: string;
  nameJa: string;
  fromLevelX2: number;
  toLevelX2: number;
  dust: number;
  candy: number;
  xl: number;
  dpsGain: number;
  dpsPerThousandDust: number;
}

export interface UpgradePlan {
  items: UpgradeItem[];
  totalDust: number;
  remainingDust: number;
  skipped: number;
}

/**
 * Budget-constrained power-up plan across the whole box. Greedy is deliberate:
 * the objective is "best use of the dust I have", not a globally optimal
 * knapsack, and a plan a player can read beats an exact one they cannot.
 */
export function optimisePowerUps(input: {
  box: OwnedPokemon[];
  forms: Map<string, Form>;
  moves: Map<string, Move>;
  budgetDust: number;
  targetLevelX2?: number;
}): UpgradePlan {
  const target = Math.min(100, input.targetLevelX2 ?? 80);
  const rows: UpgradeItem[] = [];

  for (const mon of input.box) {
    if (mon.deletedAt !== null || mon.levelX2 >= target) continue;
    const form = input.forms.get(mon.formId);
    if (!form) continue;
    const fastId = mon.fastMove && form.fastMoves.includes(mon.fastMove) ? mon.fastMove : form.fastMoves[0];
    const chargedId = mon.chargedMove && form.chargedMoves.includes(mon.chargedMove) ? mon.chargedMove : form.chargedMoves[0];
    const fast = fastId ? input.moves.get(fastId) : undefined;
    const charged = chargedId ? input.moves.get(chargedId) : undefined;
    if (!fast || !charged) continue;

    const current = moveCycle(fast, charged, attackAtLevel(mon, form, mon.levelX2), 200, [1], [1]);
    const future = moveCycle(fast, charged, attackAtLevel(mon, form, target), 200, [1], [1]);
    const cost = powerUpCostBetween(mon.levelX2, target, {
      shadow: mon.flags.shadow,
      purified: mon.flags.purified,
    });
    if (cost.dust <= 0) continue;
    rows.push({
      pokemonId: mon.id,
      formId: form.id,
      nameEn: form.nameEn,
      nameJa: form.nameJa,
      fromLevelX2: mon.levelX2,
      toLevelX2: target,
      dust: cost.dust,
      candy: cost.candy,
      xl: cost.xl,
      dpsGain: Math.round((future.dps - current.dps) * 100) / 100,
      dpsPerThousandDust: Math.round(((future.dps - current.dps) / cost.dust) * 1000 * 100) / 100,
    });
  }

  rows.sort((a, b) => b.dpsPerThousandDust - a.dpsPerThousandDust || b.dpsGain - a.dpsGain);
  const items: UpgradeItem[] = [];
  let spent = 0;
  let skipped = 0;
  for (const row of rows) {
    if (spent + row.dust <= input.budgetDust) {
      items.push(row);
      spent += row.dust;
    } else {
      skipped++;
    }
  }
  return {
    items,
    totalDust: spent,
    remainingDust: input.budgetDust - spent,
    skipped,
  };
}

function attackAtLevel(mon: OwnedPokemon, form: Form, levelX2: number): number {
  return (form.base.atk + mon.ivAtk) * cpmAtLevelX2(levelX2) * (mon.flags.shadow ? 1.2 : 1);
}
