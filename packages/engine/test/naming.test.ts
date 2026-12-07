import { describe, expect, it } from 'vitest';
import {
  DEFAULT_NAMING_FORMAT,
  bestNamingRank,
  formatUsesPvp,
  normalizeNamingFormat,
  renderPokemonName,
  type PvpRank,
} from '../src/index.js';
import { forms, owned } from './helpers.js';

function rank(rankNumber: number, total = 4096): PvpRank {
  return {
    rank: rankNumber,
    total,
    percentile: Math.round((1 - (rankNumber - 1) / (total - 1)) * 1000) / 10,
    levelX2: 80,
    cp: 1500,
    statProduct: 1000,
    spread: '15/14/13',
  };
}

const garchomp = {
  ...owned({ formId: 'garchomp' }),
  ivAtk: 15,
  ivDef: 14,
  ivSta: 13,
  cp: 1500,
  levelX2: 80,
};

describe('naming formats', () => {
  it('infers the best league and uses the compact smart marker only for top-100', () => {
    const top = renderPokemonName({
      mon: garchomp,
      form: forms.get('garchomp')!,
      ranks: { great: rank(12), ultra: rank(80), master: null },
      format: DEFAULT_NAMING_FORMAT,
    });
    expect(top).toBe('G12 15/14/13');
    expect(top.length).toBeLessThanOrEqual(12);

    const ordinary = renderPokemonName({
      mon: garchomp,
      form: forms.get('garchomp')!,
      ranks: { great: rank(412), ultra: rank(900), master: null },
      format: DEFAULT_NAMING_FORMAT,
    });
    expect(ordinary).toBe('15/14/13');
  });

  it('supports readable custom tokens and removes unknown braces', () => {
    const form = forms.get('garchomp')!;
    const name = renderPokemonName({
      mon: { ...garchomp, flags: { ...garchomp.flags, shiny: true } },
      form,
      ranks: { great: rank(12) },
      format: '{name} {ivpct} {shiny} {nope}',
    });
    expect(name).toBe(`${form.nameEn} 93% ✨`);
    expect(formatUsesPvp('{name} {rank}')).toBe(true);
    expect(formatUsesPvp('{name} {iv}')).toBe(false);
    expect(normalizeNamingFormat('   ')).toBe(DEFAULT_NAMING_FORMAT);
  });

  it('picks the best league by rank, then percentile', () => {
    expect(bestNamingRank({ great: rank(20), ultra: rank(5), master: rank(7) })?.league).toBe('ultra');
    expect(bestNamingRank({})).toBeNull();
    expect(bestNamingRank({ great: rank(5, 4096), ultra: rank(5, 2000) })?.league).toBe('great');
  });
});
