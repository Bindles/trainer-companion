import { describe, expect, it } from 'vitest';
import {
  cpAtLevel,
  ivPercent,
  ivStars,
  maxLevelForCap,
  solveFromCpAndBars,
  solveLevels,
  statProduct,
} from '../src/iv.js';
import { forms } from './helpers.js';

describe('CP and level maths', () => {
  it('reproduces known max CP values', () => {
    const mewtwo = forms.get('mewtwo')!;
    expect(mewtwo.base).toEqual({ atk: 300, def: 182, sta: 214 });
    expect(cpAtLevel(mewtwo, { atk: 15, def: 15, sta: 15 }, 80)).toBe(4178);
    expect(cpAtLevel(forms.get('garchomp')!, { atk: 15, def: 15, sta: 15 }, 80)).toBe(3962);
    expect(cpAtLevel(forms.get('rayquaza')!, { atk: 15, def: 15, sta: 15 }, 80)).toBe(3835);
  });

  it('solves the level from CP and a full IV triple', () => {
    const mewtwo = forms.get('mewtwo')!;
    expect(solveLevels(mewtwo, { atk: 15, def: 15, sta: 15 }, 4178)).toEqual([80]);
  });

  it('rejects an impossible combination instead of guessing', () => {
    const mewtwo = forms.get('mewtwo')!;
    expect(solveLevels(mewtwo, { atk: 15, def: 15, sta: 15 }, 4179)).toEqual([]);
    expect(solveFromCpAndBars(mewtwo, 1, { atk: 15, def: 15, sta: 15 })).toEqual([]);
  });

  it('never exceeds a league cap at the chosen level, and does exceed it one step higher', () => {
    for (const form of bundleForms()) {
      const ivs = { atk: 15, def: 14, sta: 13 };
      const level = maxLevelForCap(form, ivs, 1500);
      if (level === null) continue;
      expect(cpAtLevel(form, ivs, level)).toBeLessThanOrEqual(1500);
      if (level < 100) expect(cpAtLevel(form, ivs, level + 1)).toBeGreaterThan(1500);
    }
  });

  it('formats IV percentage and stars the way players quote them', () => {
    expect(ivPercent({ atk: 15, def: 15, sta: 15 })).toBe(100);
    expect(ivPercent({ atk: 15, def: 15, sta: 14 })).toBe(97.8);
    expect(ivStars({ atk: 15, def: 15, sta: 15 })).toBe(4);
    expect(ivStars({ atk: 8, def: 8, sta: 8 })).toBe(1);
  });

  it('increases stat product with level for a fixed spread', () => {
    const form = forms.get('azumarill')!;
    let previous = 0;
    for (let level = 20; level <= 100; level += 2) {
      const value = statProduct(form, { atk: 0, def: 15, sta: 15 }, level);
      expect(value).toBeGreaterThan(previous);
      previous = value;
    }
  });
});

function bundleForms() {
  // A deterministic slice keeps the test fast; the full-catalogue property run
  // lives in damage.test.ts.
  return [...forms.values()].filter((_, index) => index % 37 === 0).slice(0, 40);
}
