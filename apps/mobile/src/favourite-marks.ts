/**
 * Five local favourite marks, Poke Genie style. Marks live beside the box in
 * settings so they need no database migration, and travel with a cloud backup
 * because they belong to the collection.
 */
export type FavouriteMark = 'red' | 'blue' | 'green' | 'yellow' | 'purple';

export interface FavouriteMarkInfo {
  id: FavouriteMark;
  en: string;
  ja: string;
  color: string;
}

export const FAVOURITE_MARKS: FavouriteMarkInfo[] = [
  { id: 'red', en: 'Red', ja: '赤', color: '#C94C4C' },
  { id: 'blue', en: 'Blue', ja: '青', color: '#3A78C2' },
  { id: 'green', en: 'Green', ja: '緑', color: '#2E8B57' },
  { id: 'yellow', en: 'Yellow', ja: '黄', color: '#A8780A' },
  { id: 'purple', en: 'Purple', ja: '紫', color: '#7A5AB8' },
];

export const MAX_FAVOURITE_MARKS = 5000;

const MARK_IDS = new Set<string>(FAVOURITE_MARKS.map((entry) => entry.id));
const BLOCKED_KEYS = new Set(['__proto__', 'prototype', 'constructor']);

export function favouriteMarkInfo(id: string | null | undefined): FavouriteMarkInfo | null {
  return FAVOURITE_MARKS.find((entry) => entry.id === id) ?? null;
}

export function sanitizeFavouriteMarks(value: unknown): Record<string, FavouriteMark> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const out: Record<string, FavouriteMark> = {};
  let count = 0;
  for (const [key, mark] of Object.entries(value as Record<string, unknown>)) {
    if (BLOCKED_KEYS.has(key) || key.length === 0 || key.length > 100) continue;
    if (typeof mark !== 'string' || !MARK_IDS.has(mark)) continue;
    out[key] = mark as FavouriteMark;
    count += 1;
    if (count >= MAX_FAVOURITE_MARKS) break;
  }
  return out;
}

/** Set or clear one Pokémon's colour. Clearing the same colour toggles it off. */
export function withFavouriteMark(
  marks: Record<string, FavouriteMark>,
  pokemonId: string,
  mark: FavouriteMark | null,
): Record<string, FavouriteMark> {
  const next = { ...marks };
  if (!mark) delete next[pokemonId];
  else next[pokemonId] = mark;
  return next;
}

export function markFor(marks: Record<string, FavouriteMark>, pokemonId: string): FavouriteMarkInfo | null {
  return favouriteMarkInfo(marks[pokemonId]);
}
