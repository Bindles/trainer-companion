import { describe, expect, it } from 'vitest';
import {
  GAME_SEARCH_FLAGS,
  GAME_SEARCH_PRESETS,
  buildGameSearch,
  gameSearchPreset,
} from '@pt/engine';

describe('buildGameSearch', () => {
  it('returns an empty string when nothing is selected', () => {
    expect(buildGameSearch({})).toBe('');
    expect(buildGameSearch({ include: [], exclude: [] })).toBe('');
  });

  it('maps hundo and appraisal stars to the game terms', () => {
    expect(buildGameSearch({ include: ['hundo'] })).toBe('4*');
    expect(buildGameSearch({ include: ['threeStar'] })).toBe('3*');
    expect(buildGameSearch({ include: ['zeroStar'] })).toBe('0*');
    expect(buildGameSearch({ include: ['shiny', 'legendary'] })).toBe('shiny&legendary');
  });

  it('builds CP minimum, maximum, exact and range terms', () => {
    expect(buildGameSearch({ cpMin: 1500 })).toBe('cp1500-');
    expect(buildGameSearch({ cpMax: 1500 })).toBe('cp-1500');
    expect(buildGameSearch({ cpMin: 1500, cpMax: 1500 })).toBe('cp1500');
    expect(buildGameSearch({ cpMin: 1000, cpMax: 1500 })).toBe('cp1000-1500');
    expect(buildGameSearch({ cpMin: 1500, cpMax: 1000 })).toBe('cp1000-1500');
  });

  it('distinguishes today from a day window', () => {
    expect(buildGameSearch({ ageDays: 0 })).toBe('age0');
    expect(buildGameSearch({ ageDays: 7 })).toBe('age0-7');
  });

  it('de-duplicates repeated flags and repeated terms', () => {
    expect(buildGameSearch({ include: ['shiny', 'shiny', 'shiny'] })).toBe('shiny');
    expect(buildGameSearch({ include: ['shiny', 'shiny'], cpMax: 1500, ageDays: 0 })).toBe(
      'shiny&cp-1500&age0',
    );
  });

  it('combines includes and excludes with AND and NOT', () => {
    expect(buildGameSearch({ include: ['shiny', 'lucky'], exclude: ['shadow'] })).toBe(
      'shiny&lucky&!shadow',
    );
    expect(buildGameSearch({ include: ['shiny'], exclude: ['shiny'] })).toBe(
      'shiny&!shiny',
    );
  });

  it('keeps the CP and age terms after the flag terms in a stable order', () => {
    expect(
      buildGameSearch({
        include: ['hundo'],
        exclude: ['mythical'],
        cpMin: 1000,
        cpMax: 1500,
        ageDays: 7,
      }),
    ).toBe('4*&!mythical&cp1000-1500&age0-7');
  });
});

describe('curated game-search presets', () => {
  it('exposes stable IDs for the Field Kit', () => {
    expect(GAME_SEARCH_PRESETS.map((preset) => preset.id)).toEqual([
      'shiny',
      'hundo',
      'pvpGreat',
      'recent',
      'shadow',
      'transferReview',
    ]);
  });

  it('looks up a preset by ID and returns undefined for an unknown one', () => {
    expect(gameSearchPreset('shiny')?.labelEn).toBe('Shiny check');
    expect(gameSearchPreset('missing')).toBeUndefined();
  });

  it('builds every simple preset through the same pure builder', () => {
    expect(buildGameSearch(gameSearchPreset('shiny')!.input)).toBe('shiny');
    expect(buildGameSearch(gameSearchPreset('hundo')!.input)).toBe('4*');
    expect(buildGameSearch(gameSearchPreset('pvpGreat')!.input)).toBe('3*&cp-1500');
    expect(buildGameSearch(gameSearchPreset('recent')!.input)).toBe('age0-7');
    expect(buildGameSearch(gameSearchPreset('shadow')!.input)).toBe('shadow');
  });

  it('keeps the preset flags inside the shared flag list', () => {
    const allowed = new Set<string>(GAME_SEARCH_FLAGS);
    for (const preset of GAME_SEARCH_PRESETS) {
      for (const flag of preset.input.include ?? []) expect(allowed.has(flag)).toBe(true);
      for (const flag of preset.input.exclude ?? []) expect(allowed.has(flag)).toBe(true);
    }
  });

  it('builds a transfer review that is possible, not 0★ AND 3★', () => {
    const query = buildGameSearch(gameSearchPreset('transferReview')!.input);
    expect(query).toBe('0*&!lucky&!shiny&!4*&!legendary&!mythical&!shadow&!purified');
    expect(query).not.toContain('3*');
  });
});
