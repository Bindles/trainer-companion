import { describe, expect, it } from 'vitest';
import { checkCatch, cpAtLevel, staminaAtLevel } from '@pt/engine';

const form = { base: { atk: 112, def: 96, sta: 111 } };
const perfect = { atk: 15, def: 15, sta: 15 };

describe('checkCatch', () => {
  it('identifies a perfect raid CP and keeps the search at L20', () => {
    const cp = cpAtLevel(form, perfect, 40);
    const result = checkCatch(form, cp, { mode: 'raid' });

    expect(result.hundo).not.toBeNull();
    expect(result.hundo?.levelX2).toBe(40);
    expect(result.hundo?.ivs).toEqual(perfect);
    expect(result.solutions.length).toBeGreaterThan(0);
    expect(result.solutions.every((row) => row.levelX2 === 40)).toBe(true);
    expect(result.uniqueSpreads).toBeGreaterThan(0);
  });

  it('returns no candidates for a CP the game cannot produce', () => {
    const result = checkCatch(form, 99_999, { mode: 'raid' });

    expect(result.solutions).toEqual([]);
    expect(result.uniqueSpreads).toBe(0);
    expect(result.hundo).toBeNull();
  });

  it('bounds wild catches to L30, and allows L35 only with weather', () => {
    const cp30 = cpAtLevel(form, perfect, 60);
    const normal = checkCatch(form, cp30, { mode: 'wild' });
    expect(normal.solutions.some((row) => row.levelX2 === 60)).toBe(true);
    expect(normal.solutions.every((row) => row.levelX2 <= 60)).toBe(true);

    const cp35 = cpAtLevel(form, perfect, 70);
    const boosted = checkCatch(form, cp35, { mode: 'wild', weatherBoosted: true });
    expect(boosted.solutions.some((row) => row.levelX2 === 70)).toBe(true);
    expect(boosted.solutions.every((row) => row.levelX2 <= 70)).toBe(true);
  });

  it('applies the raid IV floor instead of offering sub-floor spreads', () => {
    const cp = cpAtLevel(form, { atk: 0, def: 0, sta: 0 }, 40);
    const result = checkCatch(form, cp, { mode: 'raid' });

    expect(result.solutions.every((row) => row.ivs.atk >= 10 && row.ivs.def >= 10 && row.ivs.sta >= 10)).toBe(true);
  });

  it('applies the shadow-raid 6/6/6 floor when asked', () => {
    const cp = cpAtLevel(form, { atk: 6, def: 6, sta: 6 }, 40);
    const result = checkCatch(form, cp, { mode: 'raid', ivFloor: 6 });

    expect(result.solutions.every((row) => row.ivs.atk >= 6 && row.ivs.def >= 6 && row.ivs.sta >= 6)).toBe(true);
    expect(result.raidRange?.floor).toBe(6);
  });

  it('narrows by a known level and HP, including half levels and powered-up Pokémon', () => {
    const ivs = { atk: 15, def: 14, sta: 13 };
    const cp = cpAtLevel(form, ivs, 81);
    const hp = staminaAtLevel(form, ivs, 81);
    const result = checkCatch(form, cp, { mode: 'wild', levelX2: 81, hp });

    expect(result.solutions).toEqual([
      expect.objectContaining({ ivs, levelX2: 81, level: 40.5 }),
    ]);
    expect(result.hundo).toBeNull();
    expect(result.best?.ivs).toEqual(ivs);
    expect(result.perfectCp).toEqual([{ levelX2: 81, cp: cpAtLevel(form, perfect, 81) }]);
  });

  it('uses the game minimum of 10 HP at low levels', () => {
    const lowHpForm = { base: { atk: 100, def: 100, sta: 35 } };
    const cp = cpAtLevel(lowHpForm, { atk: 0, def: 0, sta: 0 }, 2);
    const withMinHp = checkCatch(lowHpForm, cp, { mode: 'wild', levelX2: 2, hp: 10 });
    expect(withMinHp.solutions.length).toBeGreaterThan(0);
    expect(withMinHp.solutions).toContainEqual(
      expect.objectContaining({ ivs: { atk: 0, def: 0, sta: 0 }, levelX2: 2 }),
    );
    const rawHp = checkCatch(lowHpForm, cp, { mode: 'wild', levelX2: 2, hp: 3 });
    expect(rawHp.solutions).toEqual([]);
  });

  it('ignores a malformed HP or level instead of returning a false empty list', () => {
    const cp = cpAtLevel(form, perfect, 40);
    const result = checkCatch(form, cp, { mode: 'raid', levelX2: 1, hp: -3 });

    expect(result.solutions.some((row) => row.ivs.atk === 15 && row.ivs.def === 15 && row.ivs.sta === 15)).toBe(true);
  });
});