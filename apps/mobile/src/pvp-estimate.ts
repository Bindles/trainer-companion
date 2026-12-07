import {
  attackAtLevel,
  bestSpreadAtCap,
  moveCycle,
  staminaAtLevel,
  TYPE_CHART,
  type CupRules,
  type Form,
  type Ivs,
  type Move,
  type TypeName,
} from '@pt/engine';

/**
 * A deliberately small, explainable PvP estimate. It answers "who wins the
 * no-shield 1v1 if both use their best legal moveset" by comparing effective
 * damage × effective HP. It is not a turn-by-turn simulator, and the UI says so.
 */
export interface Estimate {
  win: boolean;
  candidateScore: number;
  opponentScore: number;
  margin: number;
}

export interface MatchupEstimate extends Estimate {
  opponent: Form;
  opponentIvs: Ivs;
  opponentLevelX2: number;
}

export interface TeamPick {
  form: Form;
  ivs: Ivs;
  levelX2: number;
}

export interface CupOpponent extends TeamPick {}

export type TeamRole = 'lead' | 'safe swap' | 'closer';

export interface TeamThreat {
  opponent: Form;
  bestIndex: number;
  bestMargin: number;
  won: boolean;
}

export interface TeamReport {
  picks: TeamPick[];
  opponents: CupOpponent[];
  matrix: MatchupEstimate[][];
  covered: number;
  total: number;
  weightedMargin: number;
  hardLosses: number;
  roles: TeamRole[];
  weaknesses: Array<{ type: TypeName; picks: number }>;
  threats: TeamThreat[];
}

export interface TeamPlan {
  picks: TeamPick[];
  covered: number;
  total: number;
  hardLosses: number;
  weightedMargin: number;
  dust: number;
}

function typeMultiplier(moveType: TypeName, defenderTypes: TypeName[]): number {
  let value = 1;
  for (const type of defenderTypes) {
    const row = TYPE_CHART[moveType] as Partial<Record<TypeName, number>> | undefined;
    value *= row?.[type] ?? 1;
  }
  return value;
}

export function bestPairVs(
  form: Form,
  moves: Map<string, Move>,
  opponentTypes: TypeName[],
): { fast: Move; charged: Move; dps: number } | null {
  const fasts = form.fastMoves.map((id) => moves.get(id)).filter((m): m is Move => Boolean(m?.isFast));
  const chargeds = form.chargedMoves.map((id) => moves.get(id)).filter((m): m is Move => Boolean(m && !m.isFast));
  let best: { fast: Move; charged: Move; dps: number } | null = null;
  const attackerTypes = [form.type1, ...(form.type2 ? [form.type2] : [])];
  for (const fast of fasts) {
    for (const charged of chargeds) {
      const fastMult = typeMultiplier(fast.type, opponentTypes) * (attackerTypes.includes(fast.type) ? 1.2 : 1);
      const chargedMult = typeMultiplier(charged.type, opponentTypes) * (attackerTypes.includes(charged.type) ? 1.2 : 1);
      const cycle = moveCycle(fast, charged, 1000, 200, [fastMult], [chargedMult]);
      if (!best || cycle.dps > best.dps) best = { fast, charged, dps: cycle.dps };
    }
  }
  return best;
}

function effectiveDamageScore(
  form: Form,
  ivs: Ivs,
  levelX2: number,
  moves: Map<string, Move>,
  opponentTypes: TypeName[],
): number {
  const pair = bestPairVs(form, moves, opponentTypes);
  if (!pair) return 0;
  const attack = attackAtLevel(form, ivs, levelX2);
  const attackerTypes = [form.type1, ...(form.type2 ? [form.type2] : [])];
  const fastMult = typeMultiplier(pair.fast.type, opponentTypes) * (attackerTypes.includes(pair.fast.type) ? 1.2 : 1);
  const chargedMult = typeMultiplier(pair.charged.type, opponentTypes) * (attackerTypes.includes(pair.charged.type) ? 1.2 : 1);
  const cycle = moveCycle(pair.fast, pair.charged, attack, 200, [fastMult], [chargedMult]);
  return cycle.dps * staminaAtLevel(form, ivs, levelX2);
}

export function estimateMatchup(
  candidate: { form: Form; ivs: Ivs; levelX2: number },
  opponent: { form: Form; ivs: Ivs; levelX2: number },
  moves: Map<string, Move>,
): Estimate {
  const candidateTypes = [candidate.form.type1, ...(candidate.form.type2 ? [candidate.form.type2] : [])];
  const opponentTypes = [opponent.form.type1, ...(opponent.form.type2 ? [opponent.form.type2] : [])];
  const candidateScore = effectiveDamageScore(candidate.form, candidate.ivs, candidate.levelX2, moves, opponentTypes);
  const opponentScore = effectiveDamageScore(opponent.form, opponent.ivs, opponent.levelX2, moves, candidateTypes);
  const total = candidateScore + opponentScore;
  const margin = total > 0 ? candidateScore / total : 0.5;
  return {
    win: margin > 0.52,
    candidateScore,
    opponentScore,
    margin,
  };
}

/** The cup's meta, resolved once so every candidate is measured against the same spreads. */
export function cupMetaOpponents(
  cup: CupRules,
  forms: Map<string, Form>,
): CupOpponent[] {
  const out: CupOpponent[] = [];
  for (const id of cup.metaFormIds.slice(0, 20)) {
    const form = forms.get(id);
    if (!form) continue;
    let spread: ReturnType<typeof bestSpreadAtCap>;
    try {
      spread = bestSpreadAtCap(form, cup.cpCap);
    } catch {
      continue;
    }
    out.push({ form, ivs: spread.ivs, levelX2: spread.levelX2 });
  }
  return out;
}

export function estimateAgainst(
  candidate: TeamPick,
  opponents: CupOpponent[],
  moves: Map<string, Move>,
): MatchupEstimate[] {
  return opponents.map((opponent) => ({
    ...estimateMatchup(candidate, opponent, moves),
    opponent: opponent.form,
    opponentIvs: opponent.ivs,
    opponentLevelX2: opponent.levelX2,
  }));
}

export function estimateCupMatchups(
  candidate: { form: Form; ivs: Ivs; levelX2: number },
  cup: CupRules,
  forms: Map<string, Form>,
  moves: Map<string, Move>,
): MatchupEstimate[] {
  return estimateAgainst(candidate, cupMetaOpponents(cup, forms), moves);
}

export function teamCoverage(
  picks: Array<{ form: Form; ivs: Ivs; levelX2: number }>,
  cup: CupRules,
  forms: Map<string, Form>,
  moves: Map<string, Move>,
): { covered: number; total: number; entries: Array<{ opponent: Form; won: boolean }> } {
  const totals = new Map<string, { form: Form; won: boolean }>();
  for (const pick of picks) {
    for (const matchup of estimateCupMatchups(pick, cup, forms, moves)) {
      const current = totals.get(matchup.opponent.id);
      if (!current || (!current.won && matchup.win)) {
        totals.set(matchup.opponent.id, { form: matchup.opponent, won: matchup.win });
      }
    }
  }
  const entries = [...totals.values()];
  return {
    covered: entries.filter((e) => e.won).length,
    total: entries.length,
    entries: entries.map((e) => ({ opponent: e.form, won: e.won })),
  };
}

export function stabTypes(form: Form): TypeName[] {
  return [form.type1, ...(form.type2 ? [form.type2] : [])];
}

/** A pick is pressured by a type when that type is super effective against it. */
export function sharedWeaknesses(
  picks: TeamPick[],
  opponents: CupOpponent[],
): Array<{ type: TypeName; picks: number }> {
  const counts = new Map<TypeName, number>();
  for (const pick of picks) {
    const seen = new Set<TypeName>();
    for (const opponent of opponents) {
      for (const type of stabTypes(opponent.form)) {
        if (seen.has(type)) continue;
        if (typeMultiplier(type, stabTypes(pick.form)) > 1) {
          seen.add(type);
          counts.set(type, (counts.get(type) ?? 0) + 1);
        }
      }
    }
  }
  return [...counts.entries()]
    .filter(([, count]) => count >= 2)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([type, count]) => ({ type, picks: count }));
}

function roleOrder(matrix: MatchupEstimate[][]): TeamRole[] {
  const stats = matrix.map((row) => ({
    wins: row.filter((matchup) => matchup.win).length,
    margin: row.reduce((sum, matchup) => sum + matchup.margin, 0) / Math.max(1, row.length),
  }));
  const roles: TeamRole[] = new Array(matrix.length);
  if (matrix.length === 0) return roles;
  const lead = stats.reduce((best, entry, index) => (entry.margin > stats[best]!.margin ? index : best), 0);
  roles[lead] = 'lead';
  const remaining = stats.map((_, index) => index).filter((index) => index !== lead);
  if (remaining.length > 0) {
    const closer = remaining.reduce((best, index) => (stats[index]!.wins > stats[best]!.wins ? index : best), remaining[0]!);
    roles[closer] = 'closer';
    for (const index of remaining) if (index !== closer) roles[index] = 'safe swap';
  }
  return roles;
}

export function teamReport(
  picks: TeamPick[],
  cup: CupRules,
  forms: Map<string, Form>,
  moves: Map<string, Move>,
): TeamReport {
  const opponents = cupMetaOpponents(cup, forms);
  const matrix = picks.map((pick) => estimateAgainst(pick, opponents, moves));
  const threats: TeamThreat[] = opponents.map((opponent, index) => {
    let bestIndex = 0;
    let bestMargin = -1;
    matrix.forEach((row, pickIndex) => {
      const margin = row[index]?.margin ?? 0;
      if (margin > bestMargin) {
        bestMargin = margin;
        bestIndex = pickIndex;
      }
    });
    return {
      opponent: opponent.form,
      bestIndex,
      bestMargin,
      won: matrix.some((row) => row[index]?.win),
    };
  });
  const weightedMargin = threats.reduce((sum, threat) => sum + threat.bestMargin, 0);
  return {
    picks,
    opponents,
    matrix,
    covered: threats.filter((threat) => threat.won).length,
    total: threats.length,
    weightedMargin,
    hardLosses: threats.filter((threat) => threat.bestMargin < 0.45).length,
    roles: roleOrder(matrix),
    weaknesses: sharedWeaknesses(picks, opponents),
    threats: [...threats].sort((a, b) => a.bestMargin - b.bestMargin),
  };
}

/**
 * Search the top of the eligible box for the three that answer the most of the
 * meta, preferring teams that are not weak to the same types. Candidate
 * matchups are computed once and reused across every combination.
 */
export function planCupTeams(
  candidates: Array<{ form: Form; ivs: Ivs; levelX2: number; buildDust: number }>,
  cup: CupRules,
  forms: Map<string, Form>,
  moves: Map<string, Move>,
  options: { limit?: number; affordableDust?: number | null; maxPlans?: number } = {},
): TeamPlan[] {
  const opponents = cupMetaOpponents(cup, forms);
  const pool = candidates.slice(0, Math.max(3, options.limit ?? 14));
  if (pool.length < 3 || opponents.length === 0) return [];
  const matrices = pool.map((candidate) => estimateAgainst(candidate, opponents, moves));
  const plans: TeamPlan[] = [];
  for (let a = 0; a < pool.length - 2; a += 1) {
    for (let b = a + 1; b < pool.length - 1; b += 1) {
      for (let c = b + 1; c < pool.length; c += 1) {
        const indices = [a, b, c];
        // Species clause: a PvP team cannot field two of the same species.
        if (new Set(indices.map((index) => pool[index]!.form.speciesId)).size < 3) continue;
        const dust = indices.reduce((sum, index) => sum + pool[index]!.buildDust, 0);
        if (options.affordableDust !== null && options.affordableDust !== undefined && dust > options.affordableDust) {
          continue;
        }
        let covered = 0;
        let weightedMargin = 0;
        let hardLosses = 0;
        for (let opponent = 0; opponent < opponents.length; opponent += 1) {
          let best = -1;
          for (const index of indices) {
            const margin = matrices[index]![opponent]?.margin ?? 0;
            if (margin > best) best = margin;
          }
          if (best > 0.52) covered += 1;
          weightedMargin += best;
          if (best < 0.45) hardLosses += 1;
        }
        plans.push({
          picks: indices.map((index) => ({ form: pool[index]!.form, ivs: pool[index]!.ivs, levelX2: pool[index]!.levelX2 })),
          covered,
          total: opponents.length,
          hardLosses,
          weightedMargin,
          dust,
        });
      }
    }
  }
  plans.sort(
    (a, b) =>
      b.covered - a.covered ||
      a.hardLosses - b.hardLosses ||
      b.weightedMargin - a.weightedMargin ||
      a.dust - b.dust,
  );
  const seen = new Set<string>();
  const unique: TeamPlan[] = [];
  for (const plan of plans) {
    const key = plan.picks
      .map((pick) => `${pick.form.id}:${pick.ivs.atk}/${pick.ivs.def}/${pick.ivs.sta}`)
      .sort()
      .join('|');
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(plan);
    if (unique.length >= (options.maxPlans ?? 3)) break;
  }
  return unique;
}
