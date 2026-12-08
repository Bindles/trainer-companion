import type { Form } from '@pt/engine';

export type SearchableSpecies = Pick<Form, 'nameEn' | 'nameJa' | 'id' | 'speciesId' | 'dex'>;

/** Keep a leading # from turning a valid dex search into a miss. */
export function normalizeSpeciesQuery(value: string): string {
  return value.trim().toLowerCase().replace(/^#+\s*/, '').replace(/\s+/g, ' ');
}

/**
 * One search contract for the small species pickers. The padded dex number is
 * included because trainers read #025, not 25, from the game.
 */
export function matchesSpecies(form: SearchableSpecies, query: string): boolean {
  const needle = normalizeSpeciesQuery(query);
  if (!needle) return false;
  const haystack = [
    form.nameEn,
    form.nameJa,
    form.id,
    form.speciesId,
    String(form.dex),
    String(form.dex).padStart(3, '0'),
  ]
    .join(' ')
    .toLowerCase();
  return haystack.includes(needle);
}