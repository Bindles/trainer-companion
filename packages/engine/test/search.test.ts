import { describe, expect, it } from 'vitest';
import { matchesSearch, parseSearch } from '../src/search.js';
import { forms, owned } from './helpers.js';

const garchomp = forms.get('garchomp')!;
const mon = owned({
  formId: 'garchomp',
  cp: 3900,
  levelX2: 80,
  ivAtk: 15,
  ivDef: 15,
  ivSta: 14,
  tags: ['raid', 'trade'],
  flags: { ...owned({ formId: 'garchomp' }).flags, lucky: true },
});

describe('box search language', () => {
  it('parses comparators, dex numbers, tags and negation', () => {
    const query = parseSearch('iv>90 level>=40 #445 tag:trade !shiny');
    expect(query.terms.map((t) => t.field)).toEqual(['iv', 'level', 'dex', 'tag', 'flag']);
    expect(query.terms[0]).toMatchObject({ field: 'iv', op: '>', value: 90 });
    expect(query.terms[2]).toMatchObject({ field: 'dex', op: '=', value: 445 });
    expect(query.terms[4]).toMatchObject({ field: 'flag', op: '!', value: 'shiny' });
  });

  it('matches a query against a Pokémon without knowing about the UI', () => {
    expect(matchesSearch(mon, garchomp, parseSearch('iv>90'))).toBe(true);
    expect(matchesSearch(mon, garchomp, parseSearch('iv>99'))).toBe(false);
    expect(matchesSearch(mon, garchomp, parseSearch('#445'))).toBe(true);
    expect(matchesSearch(mon, garchomp, parseSearch('tag:raid'))).toBe(true);
    expect(matchesSearch(mon, garchomp, parseSearch('!lucky'))).toBe(false);
    expect(matchesSearch(mon, garchomp, parseSearch('lucky'))).toBe(true);
    expect(matchesSearch(mon, garchomp, parseSearch('cp>3000'))).toBe(true);
    expect(matchesSearch(mon, garchomp, parseSearch('level>=40'))).toBe(true);
    expect(matchesSearch(mon, garchomp, parseSearch('garchomp'))).toBe(true);
  });

  it('supports a PvP rank filter only when a rank is supplied', () => {
    expect(matchesSearch(mon, garchomp, parseSearch('rank<100'))).toBe(false);
    expect(matchesSearch(mon, garchomp, parseSearch('rank<100'), { rank: 42 })).toBe(true);
    expect(matchesSearch(mon, garchomp, parseSearch('rank<100'), { rank: 420 })).toBe(false);
  });

  it('treats every term as AND', () => {
    expect(matchesSearch(mon, garchomp, parseSearch('iv>90 tag:raid #445'))).toBe(true);
    expect(matchesSearch(mon, garchomp, parseSearch('iv>90 tag:trade #1'))).toBe(false);
  });
});
