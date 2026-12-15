import type { OwnedPokemon } from '@pt/engine';
import { newId } from './ids';

/** Recent box changes kept for Pro undo. Newest entry is first. */
export const BOX_HISTORY_LIMIT = 100;
/** Snapshot budget for older entries once the newest batch is kept whole. */
export const BOX_HISTORY_ITEM_LIMIT = 2_000;
/** Hard cap for one batch; a bigger change is not logged, never half-saved. */
export const BOX_HISTORY_BATCH_LIMIT = 5_000;
const EDIT_COALESCE_MS = 120_000;

export type BoxHistoryKind = 'edit' | 'power_up' | 'rename' | 'transfer';

export interface BoxHistoryItem {
  pokemonId: string;
  /** State before the change; this is what undo restores. */
  before: OwnedPokemon;
  /** State after the change, or null for a transfer. */
  after: OwnedPokemon | null;
}

export interface BoxHistoryEntry {
  id: string;
  at: number;
  kind: BoxHistoryKind;
  items: BoxHistoryItem[];
}

const KINDS: readonly BoxHistoryKind[] = ['edit', 'power_up', 'rename', 'transfer'];

function coreKey(mon: OwnedPokemon): string {
  return JSON.stringify([
    mon.formId,
    mon.nickname,
    mon.ivAtk,
    mon.ivDef,
    mon.ivSta,
    mon.fastMove,
    mon.chargedMove,
    mon.caughtAt,
    mon.flags,
    mon.tags,
    mon.notes,
    mon.scanId,
    mon.thumbnailUri,
  ]);
}

/**
 * Classify a saved edit. Only a level increase with no other visible change is
 * a power-up; a no-op save (only updatedAt differs) returns null.
 */
export function classifyBoxChange(
  before: OwnedPokemon,
  after: OwnedPokemon,
): 'edit' | 'power_up' | null {
  const sameCore = coreKey(before) === coreKey(after);
  if (sameCore && before.levelX2 === after.levelX2 && before.cp === after.cp) return null;
  return sameCore && after.levelX2 > before.levelX2 ? 'power_up' : 'edit';
}

/** Keep the newest batch whole, then older entries that fit the snapshot budget. */
function trimHistory(history: readonly BoxHistoryEntry[]): BoxHistoryEntry[] {
  const out: BoxHistoryEntry[] = [];
  let count = 0;
  for (const entry of history) {
    if (out.length >= BOX_HISTORY_LIMIT) break;
    if (entry.items.length === 0 || entry.items.length > BOX_HISTORY_BATCH_LIMIT) continue;
    if (out.length > 0 && count + entry.items.length > BOX_HISTORY_ITEM_LIMIT) break;
    out.push(entry);
    count += entry.items.length;
  }
  return out;
}

/**
 * Add a change, coalescing rapid edits to the same Pokémon so typing notes or
 * tags does not fill the log. Transfers, power-ups and renames stay separate.
 */
export function addBoxHistory(
  history: readonly BoxHistoryEntry[],
  kind: BoxHistoryKind,
  items: readonly BoxHistoryItem[],
  at: number = Date.now(),
): BoxHistoryEntry[] {
  if (items.length === 0 || items.length > BOX_HISTORY_BATCH_LIMIT) return [...history];
  const [latest, ...rest] = history;
  const first = items[0]!;
  const merge =
    kind === 'edit' &&
    items.length === 1 &&
    Boolean(first.after) &&
    latest?.kind === 'edit' &&
    latest.items.length === 1 &&
    latest.items[0]!.pokemonId === first.pokemonId &&
    at - latest.at >= 0 &&
    at - latest.at <= EDIT_COALESCE_MS;
  if (merge && latest) {
    const merged: BoxHistoryEntry = {
      ...latest,
      at,
      items: [{ ...first, before: latest.items[0]!.before }],
    };
    return trimHistory([merged, ...rest]);
  }
  return trimHistory([{ id: newId(at), at, kind, items: [...items] }, ...history]);
}

/**
 * Snapshots to save for an undo. Non-transfer entries only target rows still in
 * the box, so they cannot write a hidden row back to storage; transfers keep
 * every item. Timestamps move to the undo time.
 */
export function restoreTargets(
  entry: BoxHistoryEntry,
  at: number,
  present?: ReadonlySet<string>,
): OwnedPokemon[] {
  return entry.items
    .filter((item) => entry.kind === 'transfer' || !present || present.has(item.pokemonId))
    .map((item) => ({ ...item.before, deletedAt: null, updatedAt: at }));
}

/**
 * Apply an undo to box state. Edits and renames replace existing rows; a
 * transfer re-inserts the removed Pokémon in the same created-at order.
 */
export function applyRestore(
  box: readonly OwnedPokemon[],
  entry: BoxHistoryEntry,
  targets: readonly OwnedPokemon[],
): OwnedPokemon[] {
  const byId = new Map(targets.map((mon) => [mon.id, mon]));
  const next = box.map((mon) => byId.get(mon.id) ?? mon);
  if (entry.kind === 'transfer') {
    const have = new Set(next.map((mon) => mon.id));
    for (const mon of targets) {
      if (have.has(mon.id)) continue;
      next.push(mon);
      have.add(mon.id);
    }
    next.sort((a, b) => b.createdAt - a.createdAt);
  }
  return next;
}

export function restoreBox(
  box: readonly OwnedPokemon[],
  entry: BoxHistoryEntry,
  at: number,
): OwnedPokemon[] {
  const present = new Set(box.map((mon) => mon.id));
  return applyRestore(box, entry, restoreTargets(entry, at, present));
}

function cleanPokemon(value: unknown): OwnedPokemon | null {
  if (!value || typeof value !== 'object') return null;
  const raw = value as Record<string, unknown>;
  const text = (input: unknown, max: number): string | null =>
    typeof input === 'string' ? input.slice(0, max) : null;
  const int = (input: unknown, min: number, max: number): number | null =>
    typeof input === 'number' && Number.isFinite(input) && input >= min && input <= max ? input : null;
  const maybeNumber = (input: unknown): number | null =>
    typeof input === 'number' && Number.isFinite(input) ? input : null;
  const id = text(raw.id, 100);
  const formId = text(raw.formId, 100);
  const cp = int(raw.cp, 1, 100_000);
  const levelX2 = int(raw.levelX2, 1, 101);
  const ivAtk = int(raw.ivAtk, 0, 15);
  const ivDef = int(raw.ivDef, 0, 15);
  const ivSta = int(raw.ivSta, 0, 15);
  if (!id || !formId || cp === null || levelX2 === null || ivAtk === null || ivDef === null || ivSta === null) {
    return null;
  }
  const flags = (raw.flags && typeof raw.flags === 'object' ? raw.flags : {}) as Record<string, unknown>;
  const tags = Array.isArray(raw.tags)
    ? raw.tags.filter((tag): tag is string => typeof tag === 'string').slice(0, 20).map((tag) => tag.slice(0, 40))
    : [];
  return {
    id,
    formId,
    nickname: text(raw.nickname, 40),
    cp,
    levelX2,
    ivAtk,
    ivDef,
    ivSta,
    fastMove: text(raw.fastMove, 100),
    chargedMove: text(raw.chargedMove, 100),
    caughtAt: maybeNumber(raw.caughtAt),
    flags: {
      lucky: flags.lucky === true,
      shadow: flags.shadow === true,
      purified: flags.purified === true,
      bestBuddy: flags.bestBuddy === true,
      favourite: flags.favourite === true,
      shiny: flags.shiny === true,
      legendary: flags.legendary === true,
      mythical: flags.mythical === true,
    },
    tags,
    notes: text(raw.notes, 140),
    scanId: text(raw.scanId, 100),
    thumbnailUri: text(raw.thumbnailUri, 1_000),
    createdAt: maybeNumber(raw.createdAt) ?? 0,
    updatedAt: maybeNumber(raw.updatedAt) ?? 0,
    deletedAt: maybeNumber(raw.deletedAt),
  };
}

/** Settings imports are untrusted; rebuild each entry and drop anything invalid. */
export function sanitizeBoxHistory(value: unknown): BoxHistoryEntry[] {
  if (!Array.isArray(value)) return [];
  const out: BoxHistoryEntry[] = [];
  const seen = new Set<string>();
  let total = 0;
  for (const raw of value) {
    if (out.length >= BOX_HISTORY_LIMIT) break;
    if (!raw || typeof raw !== 'object') continue;
    const entry = raw as Record<string, unknown>;
    const id = typeof entry.id === 'string' && entry.id ? entry.id.slice(0, 100) : '';
    const kind = KINDS.includes(entry.kind as BoxHistoryKind) ? (entry.kind as BoxHistoryKind) : null;
    const at = typeof entry.at === 'number' && Number.isFinite(entry.at) ? entry.at : null;
    if (!id || !kind || at === null || seen.has(id) || !Array.isArray(entry.items)) continue;
    if (entry.items.length > BOX_HISTORY_BATCH_LIMIT) continue;
    const items: BoxHistoryItem[] = [];
    const ids = new Set<string>();
    for (const itemRaw of entry.items) {
      if (!itemRaw || typeof itemRaw !== 'object') continue;
      const item = itemRaw as Record<string, unknown>;
      const before = cleanPokemon(item.before);
      if (!before || before.deletedAt !== null || before.id !== item.pokemonId || ids.has(before.id)) continue;
      if (kind === 'transfer') {
        items.push({ pokemonId: before.id, before, after: null });
        ids.add(before.id);
        continue;
      }
      const after = cleanPokemon(item.after);
      if (!after || after.deletedAt !== null || after.id !== before.id) continue;
      items.push({ pokemonId: before.id, before, after });
      ids.add(before.id);
    }
    if (items.length === 0) continue;
    if (out.length > 0 && total + items.length > BOX_HISTORY_ITEM_LIMIT) break;
    seen.add(id);
    total += items.length;
    out.push({ id, at, kind, items });
  }
  return out;
}
