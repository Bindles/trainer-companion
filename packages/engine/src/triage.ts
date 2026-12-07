import { ivPercent, isHundo } from './iv.js';
import type { PvpRank } from './pvp.js';
import type { Form, Ivs, KeepVerdict, LeagueId, OwnedPokemon, TriageResult, VerdictReason } from './types.js';

export interface KeepRules {
  keepIvPercent: number;
  keepPvpRank: number;
  raidAttackThreshold: number;
  raidIvPercent: number;
}

export const DEFAULT_KEEP_RULES: KeepRules = {
  keepIvPercent: 91,
  keepPvpRank: 100,
  raidAttackThreshold: 220,
  raidIvPercent: 82.2,
};

export interface TriageInput {
  mon: OwnedPokemon;
  form: Form;
  /** Best PvP ranks, keyed by league; only leagues that were evaluated. */
  ranks: Partial<Record<LeagueId, PvpRank | null>>;
  speciesCount: number;
  rules?: KeepRules;
}

/**
 * Guardrails run before any suggestion. A Pokémon caught by one of these rules
 * is never proposed for transfer, no matter how poor the spread looks.
 */
export function guardrails(input: TriageInput): Array<{ id: string; en: string; ja: string }> {
  const { mon, ranks } = input;
  const out: Array<{ id: string; en: string; ja: string }> = [];
  if (mon.flags.favourite) out.push({ id: 'favourite', en: 'Favourited', ja: 'お気に入り' });
  if (mon.flags.lucky) out.push({ id: 'lucky', en: 'Lucky trade', ja: 'キラ' });
  if (mon.flags.bestBuddy) out.push({ id: 'best_buddy', en: 'Best Buddy', ja: 'ベストバディ' });
  if (mon.flags.shiny) out.push({ id: 'shiny', en: 'Shiny', ja: '色違い' });
  if (input.speciesCount <= 1) out.push({ id: 'only_copy', en: 'Only copy of this species', ja: 'この種族の唯一の個体' });
  const bestRank = bestPvp(ranks);
  if (bestRank && bestRank.rank <= 100) {
    out.push({ id: 'top_100_pvp', en: `Top-100 PvP spread (${bestRank.league} #${bestRank.rank})`, ja: `PvP上位100位（${bestRank.league} #${bestRank.rank}）` });
  }
  return out;
}

export function bestPvp(ranks: Partial<Record<LeagueId, PvpRank | null>>): { league: LeagueId; rank: number; spread: string } | null {
  let best: { league: LeagueId; rank: number; spread: string } | null = null;
  for (const league of ['great', 'ultra', 'master'] as const) {
    const rank = ranks[league];
    if (!rank) continue;
    if (!best || rank.rank < best.rank) best = { league, rank: rank.rank, spread: rank.spread };
  }
  return best;
}

/**
 * Keep or transfer, with reasons. The verdicts are ordered: a guardrail wins
 * over a hundo, a hundo wins over a PvP rank, and "trash" only survives when
 * nothing else applies.
 */
export function evaluateTriage(input: TriageInput): TriageResult {
  const { mon, form } = input;
  const rules = input.rules ?? DEFAULT_KEEP_RULES;
  const ivs: Ivs = { atk: mon.ivAtk, def: mon.ivDef, sta: mon.ivSta };
  const guards = guardrails(input);
  const best = bestPvp(input.ranks);
  const reasons: VerdictReason[] = [];
  let verdict: KeepVerdict = 'trash';

  if (isHundo(ivs)) {
    reasons.push({ ruleId: 'hundo', weight: 100, textEn: 'Perfect IVs', textJa: '理想個体（15/15/15）' });
    verdict = 'keep';
  }
  if (best && best.rank <= rules.keepPvpRank) {
    reasons.push({
      ruleId: 'pvp_rank',
      weight: 90,
      textEn: `PvP rank #${best.rank} in ${best.league} (${best.spread})`,
      textJa: `${best.league}でPvPランク#${best.rank}（${best.spread}）`,
    });
    verdict = 'pvp';
  }
  if (ivPercent(ivs) >= rules.keepIvPercent) {
    reasons.push({
      ruleId: 'high_iv',
      weight: 70,
      textEn: `${ivPercent(ivs)}% IVs`,
      textJa: `個体値${ivPercent(ivs)}%`,
    });
    if (verdict === 'trash') verdict = 'keep';
  }
  if (form.base.atk >= rules.raidAttackThreshold && ivPercent(ivs) >= rules.raidIvPercent) {
    reasons.push({
      ruleId: 'raid_relevant',
      weight: 50,
      textEn: `Raid-relevant attack (${form.base.atk} base)`,
      textJa: `レイド向きの攻撃力（種族値${form.base.atk}）`,
    });
    if (verdict === 'trash') verdict = 'raid';
  }
  if (input.speciesCount > 1 && !isHundo(ivs) && (!best || best.rank > rules.keepPvpRank)) {
    reasons.push({
      ruleId: 'duplicate',
      weight: 20,
      textEn: `Duplicate of a species you own ${input.speciesCount} of`,
      textJa: `同じ種族を${input.speciesCount}匹所持`,
    });
    // A duplicate below the IV bar is trade fodder; a genuinely poor duplicate
    // is transfer material. The two verdicts drive different screens, so the
    // distinction has to exist rather than collapse into "not a keeper".
    if (verdict === 'trash') verdict = ivPercent(ivs) < 66.7 ? 'trash' : 'trade';
  }
  if (reasons.length === 0) {
    reasons.push({
      ruleId: 'low_value',
      weight: 10,
      textEn: 'No PvP rank, no raid role, below the IV bar',
      textJa: 'PvP順位なし・レイド適性なし・個体値基準以下',
    });
  }
  if (guards.length > 0 && verdict === 'trash') verdict = 'keep';

  return {
    verdict,
    reasons,
    guardrails: guards.map((g) => g.en),
    bestPvpRank: best,
    pvpRankPercent: best ? Math.round((1 - (best.rank - 1) / 4095) * 1000) / 10 : null,
  };
}

export interface TrashCandidate {
  mon: OwnedPokemon;
  form: Form;
  verdict: TriageResult;
}

export interface TrashReport {
  candidates: TrashCandidate[];
  keptForSafety: number;
  searchString: string;
  total: number;
}

/**
 * The trash report is a suggestion, never an action: it excludes every
 * guardrailed Pokémon and produces a search string the player can paste into
 * the game to review the list themselves.
 */
export function buildTrashReport(
  rows: Array<{ mon: OwnedPokemon; form: Form; ranks: Partial<Record<LeagueId, PvpRank | null>>; speciesCount: number }>,
  rules: KeepRules = DEFAULT_KEEP_RULES,
): TrashReport {
  const candidates: TrashCandidate[] = [];
  let keptForSafety = 0;
  for (const row of rows) {
    const verdict = evaluateTriage({ ...row, rules });
    if (verdict.guardrails.length > 0) {
      keptForSafety++;
      continue;
    }
    if (verdict.verdict === 'trash') candidates.push({ mon: row.mon, form: row.form, verdict });
  }
  return {
    candidates: candidates.sort((a, b) => a.mon.cp - b.mon.cp),
    keptForSafety,
    searchString: '!lucky & !shiny & !favorite & !4* & !3* & !legendary & !mythical',
    total: candidates.length,
  };
}
