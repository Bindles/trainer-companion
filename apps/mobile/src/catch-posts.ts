import type { OwnedPokemon } from '@pt/engine';

/**
 * A local catch post is a snapshot of a Box Pokémon prepared for a share card.
 * Posts never leave the device unless the trainer shares the SVG or text.
 */
export const MAX_CATCH_POSTS = 30;

export interface CatchPost {
  id: string;
  pokemonId: string;
  formId: string;
  nickname: string | null;
  cp: number;
  levelX2: number;
  ivAtk: number;
  ivDef: number;
  ivSta: number;
  shiny: boolean;
  shadow: boolean;
  purified: boolean;
  lucky: boolean;
  fastMove: string | null;
  chargedMove: string | null;
  trainerName: string;
  createdAt: number;
}

function text(value: unknown, max: number): string {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

function boolean(value: unknown): boolean {
  return value === true;
}

function integer(value: unknown, min: number, max: number): number | null {
  const number = Number(value);
  if (!Number.isInteger(number) || number < min || number > max) return null;
  return number;
}

export function catchPostFromOwned(input: {
  mon: OwnedPokemon;
  trainerName: string;
  now: number;
}): CatchPost {
  const { mon } = input;
  return {
    id: `catchpost:${mon.id}`,
    pokemonId: mon.id,
    formId: mon.formId,
    nickname: mon.nickname ? mon.nickname.slice(0, 40) : null,
    cp: Math.max(1, Math.min(100_000, Math.round(mon.cp))),
    levelX2: Math.max(1, Math.min(101, Math.round(mon.levelX2))),
    ivAtk: Math.max(0, Math.min(15, Math.round(mon.ivAtk))),
    ivDef: Math.max(0, Math.min(15, Math.round(mon.ivDef))),
    ivSta: Math.max(0, Math.min(15, Math.round(mon.ivSta))),
    shiny: mon.flags.shiny === true,
    shadow: mon.flags.shadow === true,
    purified: mon.flags.purified === true,
    lucky: mon.flags.lucky === true,
    fastMove: mon.fastMove ? mon.fastMove.slice(0, 100) : null,
    chargedMove: mon.chargedMove ? mon.chargedMove.slice(0, 100) : null,
    trainerName: input.trainerName.trim().slice(0, 28) || 'Local Trainer',
    createdAt: Number.isFinite(input.now) ? Math.floor(input.now) : Date.now(),
  };
}

export function sanitizeCatchPosts(value: unknown): CatchPost[] {
  if (!Array.isArray(value)) return [];
  const candidates: CatchPost[] = [];
  for (const entry of value) {
    if (!entry || typeof entry !== 'object') continue;
    const record = entry as Record<string, unknown>;
    const pokemonId = text(record.pokemonId, 100);
    const formId = text(record.formId, 100);
    const cp = integer(record.cp, 1, 100_000);
    const levelX2 = integer(record.levelX2, 1, 101);
    const ivAtk = integer(record.ivAtk, 0, 15);
    const ivDef = integer(record.ivDef, 0, 15);
    const ivSta = integer(record.ivSta, 0, 15);
    if (
      !pokemonId ||
      !formId ||
      cp === null ||
      levelX2 === null ||
      ivAtk === null ||
      ivDef === null ||
      ivSta === null
    ) {
      continue;
    }
    candidates.push({
      id: text(record.id, 120) || `catchpost:${pokemonId}`,
      pokemonId,
      formId,
      nickname: text(record.nickname, 40) || null,
      cp,
      levelX2,
      ivAtk,
      ivDef,
      ivSta,
      shiny: boolean(record.shiny),
      shadow: boolean(record.shadow),
      purified: boolean(record.purified),
      lucky: boolean(record.lucky),
      fastMove: text(record.fastMove, 100) || null,
      chargedMove: text(record.chargedMove, 100) || null,
      trainerName: text(record.trainerName, 28) || 'Local Trainer',
      createdAt: Number(record.createdAt) || 0,
    });
  }
  // Sort first so an unsorted import keeps the newest post per Pokémon and
  // the newest 30 overall, not whichever rows happened to come first.
  const seenIds = new Set<string>();
  const seenPokemon = new Set<string>();
  const posts: CatchPost[] = [];
  for (const post of candidates.sort((a, b) => b.createdAt - a.createdAt)) {
    if (seenIds.has(post.id) || seenPokemon.has(post.pokemonId)) continue;
    seenIds.add(post.id);
    seenPokemon.add(post.pokemonId);
    posts.push(post);
    if (posts.length >= MAX_CATCH_POSTS) break;
  }
  return posts;
}

export function withCatchPost(posts: CatchPost[], post: CatchPost): CatchPost[] {
  return [post, ...posts.filter((entry) => entry.pokemonId !== post.pokemonId && entry.id !== post.id)]
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, MAX_CATCH_POSTS);
}

export function removeCatchPost(posts: CatchPost[], id: string): CatchPost[] {
  return posts.filter((entry) => entry.id !== id);
}
