import { describe, expect, it } from 'vitest';
import {
  matchesSpecies,
  normalizeSpeciesQuery,
  type SearchableSpecies,
} from '../src/species-search';

const pikachu = {
  id: 'pikachu',
  speciesId: 'pikachu',
  dex: 25,
  nameEn: 'Pikachu',
  nameJa: 'ピカチュウ',
} as SearchableSpecies;

describe('species picker search', () => {
  it('normalises case, padding and a leading hash', () => {
    expect(normalizeSpeciesQuery('  #025  PiKa  ')).toBe('025 pika');
    expect(normalizeSpeciesQuery('###25')).toBe('25');
  });

  it('finds a species by a padded or unpadded dex number', () => {
    expect(matchesSpecies(pikachu, '#025')).toBe(true);
    expect(matchesSpecies(pikachu, '25')).toBe(true);
    expect(matchesSpecies(pikachu, '025')).toBe(true);
  });

  it('finds a species by English, Japanese or form id', () => {
    expect(matchesSpecies(pikachu, 'pika')).toBe(true);
    expect(matchesSpecies(pikachu, 'ピカチュウ')).toBe(true);
    expect(matchesSpecies(pikachu, 'Pikachu')).toBe(true);
  });

  it('does not treat an empty query as every species', () => {
    expect(matchesSpecies(pikachu, '')).toBe(false);
    expect(matchesSpecies(pikachu, '   ')).toBe(false);
    expect(matchesSpecies(pikachu, 'bulbasaur')).toBe(false);
  });
});