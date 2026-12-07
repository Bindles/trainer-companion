import { cpAtLevel, type Form, type Move, type RaidBoss } from '@pt/engine';
import {
  MAX_WINDOW_END,
  MAX_WINDOW_START,
  RAID_HOUR_END,
  RAID_HOUR_START,
  ROTATION_END,
  ROTATION_START,
  WEEKEND_END,
  WEEKEND_START,
  type BossSeed,
} from './fixtures.js';

const TIER_HP: Record<number, number> = { 1: 600, 3: 3600, 5: 15000, 6: 15000 };
const BOSS_CPM = 0.7903;

export function bossHpFor(seed: BossSeed): number {
  if (seed.kind === 'elite') return 22500;
  if (seed.kind === 'shadow') return 15000;
  if (seed.kind === 'max') return 15000;
  return TIER_HP[seed.tier] ?? 15000;
}

function windowFor(seed: BossSeed): { startsAt: number; endsAt: number } {
  switch (seed.window) {
    case 'raid_hour':
      return { startsAt: RAID_HOUR_START, endsAt: RAID_HOUR_END };
    case 'weekend':
      return { startsAt: WEEKEND_START, endsAt: WEEKEND_END };
    case 'max':
      return { startsAt: MAX_WINDOW_START, endsAt: MAX_WINDOW_END };
    default:
      return { startsAt: ROTATION_START, endsAt: ROTATION_END };
  }
}

/**
 * A boss is a form with raid stats, an HP pool and a timetable. Everything the
 * party engine needs is here, so it never asks the network mid-raid.
 */
export function buildBosses(seeds: readonly BossSeed[], forms: Form[], moves: Move[]): RaidBoss[] {
  const formById = new Map(forms.map((f) => [f.id, f]));
  const moveById = new Map(moves.map((m) => [m.id, m]));
  const out: RaidBoss[] = [];

  for (const seed of seeds) {
    const form = formById.get(seed.formId);
    if (!form) continue;
    // Keep every legal move: trimming this list would hide a boss's signature
    // charged move and rank the party against a moveset the raid cannot use.
    const fast = form.fastMoves.filter((id) => moveById.get(id)?.isFast);
    const charged = form.chargedMoves.filter((id) => moveById.get(id) && !moveById.get(id)!.isFast);
    if (fast.length === 0 || charged.length === 0) continue;
    const window = windowFor(seed);
    const ivs = { atk: 15, def: 15, sta: 15 };
    out.push({
      id: `${seed.formId}__${seed.kind}__t${seed.tier}`,
      formId: seed.formId,
      tier: seed.tier,
      kind: seed.kind,
      bossCp: cpAtLevel(form, ivs, 80),
      bossHp: bossHpFor(seed),
      bossAtk: Math.round((form.base.atk + 15) * BOSS_CPM),
      bossDef: Math.round((form.base.def + 15) * BOSS_CPM),
      movesets: fast.flatMap((f) => charged.map((c) => ({ fast: f, charged: c }))),
      startsAt: window.startsAt,
      endsAt: window.endsAt,
    });
  }

  return out;
}
