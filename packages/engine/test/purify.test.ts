import { describe, expect, it } from 'vitest';
import { cpAtLevel, ivPercent, purifiedIvs, purifiedLevelX2, purificationPreview } from '../src/index.js';
import { forms } from './helpers.js';

describe('purification preview', () => {
  it('adds 2 to each IV and caps at 15', () => {
    expect(purifiedIvs({ atk: 15, def: 14, sta: 10 })).toEqual({ atk: 15, def: 15, sta: 12 });
    expect(purifiedIvs({ atk: 13, def: 13, sta: 13 })).toEqual({ atk: 15, def: 15, sta: 15 });
    expect(ivPercent(purifiedIvs({ atk: 10, def: 10, sta: 10 }))).toBe(80);
  });

  it('raises a low level to trainer level, capped at 25, and never lowers a high one', () => {
    expect(purifiedLevelX2(16, 40)).toBe(50);
    expect(purifiedLevelX2(16, 20)).toBe(40);
    expect(purifiedLevelX2(16, 10)).toBe(20);
    expect(purifiedLevelX2(60, 40)).toBe(60);
    expect(purifiedLevelX2(16, Number.NaN)).toBe(16);
  });

  it('reports the new spread, level and CP with the same CP maths as the box', () => {
    const shadow = forms.get('mewtwo_shadow') ?? forms.get('bulbasaur_shadow')!;
    const ivs = { atk: 10, def: 10, sta: 10 };
    const preview = purificationPreview({ form: shadow, ivs, levelX2: 16, trainerLevel: 40 });
    expect(preview.ivs).toEqual({ atk: 12, def: 12, sta: 12 });
    expect(preview.ivPercent).toBe(80);
    expect(preview.levelX2).toBe(50);
    expect(preview.levelRaised).toBe(true);
    expect(preview.cpBefore).toBe(cpAtLevel(shadow, ivs, 16));
    expect(preview.cp).toBe(cpAtLevel(shadow, preview.ivs, 50));
    expect(preview.cp).toBeGreaterThan(preview.cpBefore);
  });

  it('keeps a powered-up shadow at its current level', () => {
    const shadow = forms.get('garchomp_shadow') ?? forms.get('garchomp')!;
    const preview = purificationPreview({
      form: shadow,
      ivs: { atk: 15, def: 14, sta: 13 },
      levelX2: 70,
      trainerLevel: 45,
    });
    expect(preview.levelX2).toBe(70);
    expect(preview.levelRaised).toBe(false);
    expect(preview.ivs).toEqual({ atk: 15, def: 15, sta: 15 });
  });

  it('rejects an invalid spread instead of guessing', () => {
    expect(() => purifiedIvs({ atk: 16, def: 0, sta: 0 })).toThrow(RangeError);
  });
});
