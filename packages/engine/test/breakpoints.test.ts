import { describe, expect, it } from 'vitest';
import { DEFAULT_LOBBY, breakpointPlan, nextBreakpoint, powerUpCostBetween } from '../src/index.js';
import { forms, moves } from './helpers.js';

describe('breakpoint planner costs', () => {
  it('keeps the prefix-sum row costs identical to powerUpCostBetween', () => {
    const form = forms.get('garchomp')!;
    const move = moves.get('DRAGON_TAIL')!;
    for (const fromLevelX2 of [2, 50, 78]) {
      for (const shadow of [false, true]) {
        const plan = breakpointPlan({
          form,
          ivs: { atk: 15, def: 14, sta: 13 },
          fromLevelX2,
          move,
          bossDefence: 200,
          lobby: { ...DEFAULT_LOBBY },
          bossTypes: ['normal'],
          shadow,
        });
        for (const row of plan.rows) {
          const expected = powerUpCostBetween(fromLevelX2, row.levelX2, { shadow });
          expect(row.dust, `dust at L${row.level}`).toBe(expected.dust);
          expect(row.candy, `candy at L${row.level}`).toBe(expected.candy);
          expect(row.xl, `XL at L${row.level}`).toBe(expected.xl);
        }
      }
    }
  });

  it('finds the same first breakpoint without walking the full plan', () => {
    const form = forms.get('garchomp')!;
    const move = moves.get('DRAGON_TAIL')!;
    for (const fromLevelX2 of [2, 50, 78, 99]) {
      const input = {
        form,
        ivs: { atk: 15, def: 14, sta: 13 },
        fromLevelX2,
        move,
        bossDefence: 200,
        lobby: { ...DEFAULT_LOBBY },
        bossTypes: ['normal' as const],
        shadow: false,
      };
      expect(nextBreakpoint(input)).toEqual(breakpointPlan(input).next);
    }
  });
});
