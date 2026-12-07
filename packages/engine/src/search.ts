import { ivPercent } from './iv.js';
import type { Form, OwnedPokemon, SearchQuery, SearchTerm } from './types.js';

/**
 * The one query language the box understands. Everything is AND by default,
 * `!` negates, and comparators work on numbers. Examples:
 *   iv>90  level>=40  #150  tag:trade  !lucky  cp<1500  rank<100  shiny
 */
export function parseSearch(text: string): SearchQuery {
  const terms: SearchTerm[] = [];
  const tokens = text.trim().split(/\s+/).filter(Boolean);
  for (const token of tokens) {
    const negated = token.startsWith('!');
    const body = negated ? token.slice(1) : token;

    if (body.startsWith('#')) {
      const dex = Number(body.slice(1));
      if (Number.isFinite(dex)) {
        terms.push({ field: 'dex', op: negated ? '!' : '=', value: dex });
        continue;
      }
    }

    const match = /^([a-zA-Z_]+)(>=|<=|>|<|=|:)?(.*)$/.exec(body);
    if (!match) {
      terms.push({ field: 'name', op: negated ? '!' : '=', value: body.toLowerCase() });
      continue;
    }
    const key = match[1]!.toLowerCase();
    const operator = match[2] ?? (negated ? '!' : '=');
    const raw = match[3] ?? '';
    const numeric = Number(raw);

    if ((key === 'iv' || key === 'ivpct') && Number.isFinite(numeric)) {
      terms.push({ field: 'iv', op: operator === ':' ? '=' : (operator as SearchTerm['op']), value: numeric });
    } else if (key === 'level' && Number.isFinite(numeric)) {
      terms.push({ field: 'level', op: operator === ':' ? '=' : (operator as SearchTerm['op']), value: numeric });
    } else if (key === 'cp' && Number.isFinite(numeric)) {
      terms.push({ field: 'cp', op: operator === ':' ? '=' : (operator as SearchTerm['op']), value: numeric });
    } else if (key === 'rank' && Number.isFinite(numeric)) {
      terms.push({ field: 'rank', op: operator === ':' ? '=' : (operator as SearchTerm['op']), value: numeric });
    } else if (key === 'tag') {
      terms.push({ field: 'tag', op: negated ? '!' : '=', value: raw.toLowerCase() });
    } else if (key === 'species' || key === 'name') {
      terms.push({ field: 'species', op: negated ? '!' : '=', value: raw.toLowerCase() });
    } else if (['lucky', 'shiny', 'shadow', 'purified', 'favourite', 'favorite', 'bestbuddy', 'legendary', 'mythical', 'hundo'].includes(key)) {
      const canonical = key === 'favorite' ? 'favourite' : key;
      terms.push({ field: 'flag', op: negated ? '!' : '=', value: canonical });
    } else if (key === 'mega') {
      terms.push({ field: 'flag', op: negated ? '!' : '=', value: 'mega' });
    } else {
      terms.push({ field: 'name', op: negated ? '!' : '=', value: body.toLowerCase() });
    }
  }
  return { text, terms };
}

function compare(actual: number, op: SearchTerm['op'], expected: number): boolean {
  switch (op) {
    case '>':
      return actual > expected;
    case '>=':
      return actual >= expected;
    case '<':
      return actual < expected;
    case '<=':
      return actual <= expected;
    case '=':
      return actual === expected;
    case '!':
      return actual !== expected;
  }
}

export interface SearchContext {
  /** Best PvP rank, when the UI has computed one. */
  rank?: number | null;
}

export function matchesSearch(mon: OwnedPokemon, form: Form, query: SearchQuery, ctx: SearchContext = {}): boolean {
  const ivs = { atk: mon.ivAtk, def: mon.ivDef, sta: mon.ivSta };
  for (const term of query.terms) {
    let passes = false;
    switch (term.field) {
      case 'iv':
        passes = compare(ivPercent(ivs), term.op, Number(term.value));
        break;
      case 'level':
        passes = compare(mon.levelX2 / 2, term.op, Number(term.value));
        break;
      case 'cp':
        passes = compare(mon.cp, term.op, Number(term.value));
        break;
      case 'dex':
        passes = compare(form.dex, term.op, Number(term.value));
        break;
      case 'rank':
        passes = term.op === '!' ? !(ctx.rank != null && ctx.rank === Number(term.value)) : ctx.rank != null && compare(ctx.rank, term.op, Number(term.value));
        break;
      case 'tag':
        passes = mon.tags.map((t) => t.toLowerCase()).includes(String(term.value));
        if (term.op === '!') passes = !passes;
        break;
      case 'species':
        passes = `${form.nameEn} ${form.id} ${form.speciesId}`.toLowerCase().includes(String(term.value));
        if (term.op === '!') passes = !passes;
        break;
      case 'flag': {
        const flag = String(term.value);
        if (flag === 'hundo') passes = ivs.atk === 15 && ivs.def === 15 && ivs.sta === 15;
        else if (flag === 'mega') passes = form.isMega;
        else passes = Boolean((mon.flags as Record<string, boolean>)[flag]);
        if (term.op === '!') passes = !passes;
        break;
      }
      case 'name': {
        const needle = String(term.value);
        passes =
          (mon.nickname ?? '').toLowerCase().includes(needle) ||
          form.nameEn.toLowerCase().includes(needle) ||
          form.nameJa.includes(needle);
        if (term.op === '!') passes = !passes;
        break;
      }
    }
    if (!passes) return false;
  }
  return true;
}
