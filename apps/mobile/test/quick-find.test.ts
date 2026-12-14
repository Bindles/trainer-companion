import { describe, expect, it } from 'vitest';
import type { Catalogue } from '@pt/engine';
import rawBundle from '../assets/bundle.v1.json';
import {
  buildQuickFindIndex,
  normalizeQuickFindQuery,
  searchQuickFind,
  type QuickFindItem,
} from '../src/search/quickFind';

const bundle = rawBundle as unknown as Catalogue;
const base = { forms: bundle.forms, bosses: bundle.bosses, events: bundle.events };
const en = buildQuickFindIndex({ ...base, language: 'en' });
const ja = buildQuickFindIndex({ ...base, language: 'ja' });

function first(items: QuickFindItem[], query: string, limit = 30): QuickFindItem | undefined {
  return searchQuickFind(items, query, limit)[0];
}

describe('quick find index', () => {
  it('reuses the index for the same catalogue and rebuilds for a new one', () => {
    const forms = [...base.forms];
    const input = { ...base, forms, language: 'en' as const };
    const first = buildQuickFindIndex(input);
    expect(buildQuickFindIndex(input)).toBe(first);
    const fresh = buildQuickFindIndex({ ...input, forms: [...forms] });
    expect(fresh).not.toBe(first);
    expect(fresh).toHaveLength(first.length);
  });

  it('indexes pages, actions and the released catalogue', () => {
    expect(en.filter((item) => item.kind === 'page').length).toBeGreaterThanOrEqual(10);
    expect(en.some((item) => item.id === 'action:scan')).toBe(true);
    expect(en.filter((item) => item.kind === 'pokemon').length).toBeGreaterThan(1_000);
    expect(en.filter((item) => item.kind === 'boss').length).toBe(bundle.bosses.length);
    expect(en.filter((item) => item.kind === 'event').length).toBe(bundle.events.length);
  });

  it('opens as a jump list, not a species dump', () => {
    const results = searchQuickFind(en, '');
    expect(results.length).toBeGreaterThan(0);
    expect(results.every((item) => item.kind === 'page' || item.kind === 'action')).toBe(true);
  });

  it('normalizes case, accents and a leading hash', () => {
    expect(normalizeQuickFindQuery('  #025  PiKa  ')).toBe('025 pika');
    expect(normalizeQuickFindQuery('Flabébé')).toBe('flabebe');
  });
});

describe('quick find ranking', () => {
  it('finds a species by an English prefix', () => {
    expect(first(en, 'pikachu')?.dex).toBe(25);
  });

  it('finds a species by its Japanese name', () => {
    const result = first(ja, 'ピカチュウ');
    expect(result?.dex).toBe(25);
    expect(result?.label).toBe('ピカチュウ');
  });

  it('finds a species by dex number with or without a hash', () => {
    expect(first(en, '25')?.dex).toBe(25);
    expect(first(en, '#025')?.dex).toBe(25);
  });

  it('ranks an exact name above a longer name that contains it', () => {
    const results = searchQuickFind(en, 'mew', 10);
    expect(results[0]?.label).toBe('Mew');
    expect(results.map((item) => item.label)).toContain('Mewtwo');
  });

  it('matches multiple words across a form name', () => {
    const results = searchQuickFind(en, 'alolan raichu', 10);
    expect(results.length).toBeGreaterThan(0);
    expect(results[0]?.label.toLowerCase()).toContain('raichu');
  });

  it('de-duplicates species results by dex', () => {
    const results = searchQuickFind(en, 'raichu', 20);
    const dexs = results.filter((item) => item.kind === 'pokemon').map((item) => item.dex);
    expect(new Set(dexs).size).toBe(dexs.length);
  });

  it('keeps a raid result alongside its species result', () => {
    const boss = bundle.bosses[0]!;
    const form = bundle.forms.find((entry) => entry.id === boss.formId)!;
    const results = searchQuickFind(en, form.nameEn, 40);
    expect(results.some((item) => item.kind === 'boss')).toBe(true);
    expect(results.some((item) => item.kind === 'pokemon' && item.dex === form.dex)).toBe(true);
  });

  it('finds an event by name', () => {
    const event = bundle.events[0]!;
    const results = searchQuickFind(en, event.nameEn, 20);
    expect(results.some((item) => item.id === `event:${event.id}`)).toBe(true);
  });

  it('respects the result limit', () => {
    expect(searchQuickFind(en, 'a', 5)).toHaveLength(5);
  });

  it('returns nothing for a query that matches nothing', () => {
    expect(searchQuickFind(en, 'zzzz-not-a-pokemon')).toEqual([]);
  });

  it('finds the trainer card by its product name', () => {
    const results = searchQuickFind(en, 'trainer card', 10);
    expect(results.some((item) => item.id === 'page:more' || item.id === 'page:account')).toBe(true);
  });
});
