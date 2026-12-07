import { describe, expect, it } from 'vitest';
import { bestSpreadAtCap, cupAllows, rankFor, rankedSpreads, topCupCandidates } from '../src/pvp.js';
import { bundle, forms } from './helpers.js';

const azumarill = forms.get('azumarill')!;
const great = bundle.cups.find((c) => c.id === 'great-league')!;

describe('PvP rankings and cups', () => {
  it('ranks all 4,096 spreads with the best stat product at #1', () => {
    const rows = rankedSpreads(azumarill, 1500);
    expect(rows).toHaveLength(4096);
    expect(rows[0]!.rank).toBe(1);
    expect(rows[0]!.statProduct).toBe(Math.max(...rows.map((r) => r.statProduct)));
    expect(rows[0]!.cp).toBeLessThanOrEqual(1500);
    expect(rows[0]!.spread).toBe('0/15/15');
    expect(rows[0]!.levelX2).toBeGreaterThanOrEqual(80);
    expect(rows[0]!.levelX2).toBeLessThanOrEqual(100);
  });

  it('finds the same spread through rankFor', () => {
    const best = rankedSpreads(azumarill, 1500)[0]!;
    const found = rankFor(azumarill, best.ivs, 'great')!;
    expect(found.rank).toBe(1);
    expect(found.levelX2).toBe(best.levelX2);
    expect(found.cp).toBe(best.cp);
    expect(found.statProduct).toBe(best.statProduct);
    expect(found.percentile).toBe(best.percentile);
    expect(rankFor(azumarill, { atk: 15, def: 15, sta: 15 }, 'great')!.rank).toBeGreaterThan(1);
  });

  it('returns the same best spread without materialising all rows', () => {
    expect(bestSpreadAtCap(azumarill, 1500)).toEqual(rankedSpreads(azumarill, 1500)[0]);
  });

  it('applies cup type rules and bans', () => {
    const holiday = bundle.cups.find((c) => c.id === 'holiday-cup')!;
    expect(cupAllows(holiday, azumarill)).toBe(true);
    expect(cupAllows(holiday, forms.get('garchomp')!)).toBe(false);
  });

  it('returns the top candidates from a box with build costs', () => {
    const box = [
      { id: 'a', formId: 'azumarill', ivAtk: 0, ivDef: 15, ivSta: 15, levelX2: 60, flags: { shadow: false } },
      { id: 'b', formId: 'garchomp', ivAtk: 15, ivDef: 15, ivSta: 15, levelX2: 80, flags: { shadow: false } },
      { id: 'c', formId: 'medicham', ivAtk: 5, ivDef: 15, ivSta: 15, levelX2: 70, flags: { shadow: false } },
    ];
    const top = topCupCandidates(box, forms, great, 20);
    expect(top.length).toBeGreaterThan(0);
    expect(top[0]!.rank).toBeLessThanOrEqual(top[top.length - 1]!.rank);
    expect(top[0]!.buildDust).toBeGreaterThanOrEqual(0);
  });

});
