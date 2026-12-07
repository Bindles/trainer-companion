import { LEAGUE_CAP } from './constants.js';
import { cpAtLevel, ivPercent, maxLevelForCap, statProduct } from './iv.js';
import { LruCache } from './lru.js';
import { powerUpCostBetween } from './powerup.js';
import type { CupRules, Form, Ivs, LeagueId } from './types.js';

export interface PvpRank {
  /** Read-only: `rankFor` returns the cached object, shared by every row with the same IV. */
  readonly rank: number;
  readonly total: number;
  readonly percentile: number;
  readonly levelX2: number;
  readonly cp: number;
  readonly statProduct: number;
  readonly spread: string;
}

export interface RankedSpread extends PvpRank {
  ivs: Ivs;
}

interface RankedEntry {
  total: number;
  /** Dense 16×16×16 rank lookup by IV, zero when the spread is over the cap. */
  ranks: Uint16Array;
  /** Dense level lookup by IV, in half-levels. */
  levels: Uint8Array;
  /** IV index by rank, so rankedSpreads can materialise only when asked. */
  indexByRank: Uint16Array;
}

/**
 * Final per-IV rank rows are small: cache the last 8,192 answers, which covers
 * a box of about 2,700 rows across all three leagues. Beyond that the cache
 * evicts and `rankFor` falls back to re-ranking a form, which is slow but
 * never wrong, so the bound costs latency rather than memory.
 */
const RANK_CACHE_LIMIT = 8_192;
const rankCache = new LruCache<string, PvpRank | null>(RANK_CACHE_LIMIT);

/**
 * Ranking one form at one cap is the expensive calculation. A 512-entry LRU
 * holds roughly 10 MB of typed arrays: enough for the forms being ranked right
 * now, while browsing the whole dex cannot pin every form in memory.
 */
const PVP_CACHE_LIMIT = 512;

const cache = new LruCache<string, RankedEntry>(PVP_CACHE_LIMIT);

function ivsAt(index: number): Ivs {
  return { atk: index >> 8, def: (index >> 4) & 15, sta: index & 15 };
}

function percentileFor(rank: number, total: number): number {
  return Math.round((1 - (rank - 1) / Math.max(1, total - 1)) * 1000) / 10;
}

function spreadAtRank(form: Form, entry: RankedEntry, rankIndex: number): RankedSpread {
  const index = entry.indexByRank[rankIndex]!;
  const ivs = ivsAt(index);
  const levelX2 = entry.levels[index]!;
  const rank = rankIndex + 1;
  return {
    rank,
    total: entry.total,
    percentile: percentileFor(rank, entry.total),
    levelX2,
    cp: cpAtLevel(form, ivs, levelX2),
    statProduct: statProduct(form, ivs, levelX2),
    spread: spreadLabel(ivs),
    ivs,
  };
}

function spreadIndex(ivs: Ivs): number {
  return (ivs.atk << 8) | (ivs.def << 4) | ivs.sta;
}

export function spreadLabel(ivs: Ivs): string {
  return `${ivs.atk}/${ivs.def}/${ivs.sta}`;
}

/**
 * Every legal spread for a form under a cap, ordered the way PvP ranks are:
 * stat product descending, then attack as the tie-break. Cached per form+cap
 * because ranking 4,096 spreads is the one genuinely expensive calculation in
 * the app.
 */
function rankedEntry(form: Form, cap: number, maxLevelX2 = 100): RankedEntry {
  const key = `${form.id}:${cap}:${maxLevelX2}`;
  const hit = cache.get(key);
  if (hit) return hit;

  // Ranking needs stat products, but keeping a 4,096-object graph per
  // form+league made a large box exhaust the heap. Store the sorted result in
  // dense typed arrays instead and materialise spread objects only on demand.
  const scores = new Float64Array(4096);
  const levels = new Uint8Array(4096);
  const valid: number[] = [];
  for (let atk = 0; atk <= 15; atk++) {
    for (let def = 0; def <= 15; def++) {
      for (let sta = 0; sta <= 15; sta++) {
        const ivs = { atk, def, sta };
        const levelX2 = maxLevelForCap(form, ivs, cap, maxLevelX2);
        if (levelX2 === null) continue;
        const index = spreadIndex(ivs);
        levels[index] = levelX2;
        scores[index] = statProduct(form, ivs, levelX2);
        valid.push(index);
      }
    }
  }

  valid.sort(
    (a, b) =>
      scores[b]! - scores[a]! ||
      (b >> 8) - (a >> 8) ||
      ((b >> 4) & 15) - ((a >> 4) & 15) ||
      (b & 15) - (a & 15),
  );

  const ranks = new Uint16Array(4096);
  const indexByRank = new Uint16Array(valid.length);
  for (let i = 0; i < valid.length; i++) {
    const index = valid[i]!;
    ranks[index] = i + 1;
    indexByRank[i] = index;
  }
  const entry = { total: valid.length, ranks, levels, indexByRank };
  cache.set(key, entry);
  return entry;
}

export interface RankedSpreadPage {
  /** Every legal spread at this cap, including the ones not materialised. */
  readonly total: number;
  /** The first `limit` rows, best rank first. */
  readonly rows: RankedSpread[];
}

/**
 * The first `limit` ranked spreads plus the true total. A screen shows at most
 * a hundred rows, so materialising 4,096 spread objects (and calling CP/stat
 * maths for each) only to slice it was pure latency and retained memory.
 */
export function rankedSpreadPage(
  form: Form,
  cap: number,
  limit: number,
  maxLevelX2 = 100,
): RankedSpreadPage {
  const entry = rankedEntry(form, cap, maxLevelX2);
  const count = Math.max(0, Math.min(Math.floor(limit) || 0, entry.total));
  const rows: RankedSpread[] = new Array(count);
  for (let i = 0; i < count; i++) rows[i] = spreadAtRank(form, entry, i);
  return { total: entry.total, rows };
}

export function rankedSpreads(form: Form, cap: number, maxLevelX2 = 100): RankedSpread[] {
  return rankedSpreadPage(form, cap, rankedEntry(form, cap, maxLevelX2).total, maxLevelX2).rows;
}

export function rankFor(form: Form, ivs: Ivs, league: LeagueId): PvpRank | null {
  const key = `${form.id}:${league}:${ivs.atk}/${ivs.def}/${ivs.sta}`;
  const cached = rankCache.get(key);
  if (cached !== undefined) return cached;

  const entry = rankedEntry(form, LEAGUE_CAP[league]);
  const index = spreadIndex(ivs);
  const rank = entry.ranks[index]!;
  if (rank === 0) {
    rankCache.set(key, null);
    return null;
  }
  const levelX2 = entry.levels[index]!;
  const result = {
    rank,
    total: entry.total,
    percentile: percentileFor(rank, entry.total),
    levelX2,
    cp: cpAtLevel(form, ivs, levelX2),
    statProduct: statProduct(form, ivs, levelX2),
    spread: spreadLabel(ivs),
  };
  rankCache.set(key, result);
  return result;
}

/** Best spread for a form in a league, computed not looked up. */
export function bestSpread(form: Form, league: LeagueId): RankedSpread {
  return bestSpreadAtCap(form, LEAGUE_CAP[league]);
}

/** Best spread at a cup cap without materialising all 4,096 rows. */
export function bestSpreadAtCap(form: Form, cap: number): RankedSpread {
  const entry = rankedEntry(form, cap);
  if (entry.total === 0) throw new Error(`${form.id} has no legal spread at CP ${cap}.`);
  return spreadAtRank(form, entry, 0);
}

export function ivPercentLabel(ivs: Ivs): string {
  return `${ivPercent(ivs).toFixed(1)}%`;
}

export function cupAllows(cup: CupRules, form: Form): boolean {
  if (cup.bannedFormIds.includes(form.id)) return false;
  if (cup.bannedSpeciesIds.includes(form.speciesId)) return false;
  if (cup.allowedTypes === null) return true;
  const types = [form.type1, form.type2].filter(Boolean) as string[];
  return types.some((t) => cup.allowedTypes!.includes(t as Form['type1']));
}

export interface CupCandidate {
  form: Form;
  ivs: Ivs;
  rank: number;
  levelX2: number;
  cp: number;
  statProduct: number;
  buildDust: number;
  buildCandy: number;
  buildXl: number;
}

/**
 * Rank a box against a cup. The input is already-filtered collection rows; the
 * engine never owns a second copy of a Pokémon.
 */
export function topCupCandidates(
  box: Array<{ id: string; formId: string; ivAtk: number; ivDef: number; ivSta: number; levelX2: number; flags: { shadow: boolean } }>,
  forms: Map<string, Form>,
  cup: CupRules,
  limit = 20,
): CupCandidate[] {
  const out: CupCandidate[] = [];
  for (const owned of box) {
    const form = forms.get(owned.formId);
    if (!form || !cupAllows(cup, form)) continue;
    const ivs = { atk: owned.ivAtk, def: owned.ivDef, sta: owned.ivSta };
    const levelX2 = maxLevelForCap(form, ivs, cup.cpCap);
    if (levelX2 === null) continue;
    const rank = rankFor(form, ivs, cup.league);
    if (!rank) continue;
    const cost = powerUpCostBetween(owned.levelX2, levelX2, { shadow: owned.flags.shadow });
    out.push({
      form,
      ivs,
      rank: rank.rank,
      levelX2,
      cp: cpAtLevel(form, ivs, levelX2),
      statProduct: rank.statProduct,
      buildDust: cost.dust,
      buildCandy: cost.candy,
      buildXl: cost.xl,
    });
  }
  return out.sort((a, b) => a.rank - b.rank || b.statProduct - a.statProduct).slice(0, limit);
}
