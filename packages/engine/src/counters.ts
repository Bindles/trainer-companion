import { WEATHER_BOOSTED_TYPES } from './constants.js';
import { incomingDps, moveCycle, moveMultipliers, raidStats, typeEffectiveness } from './damage.js';
import { cpAtLevel } from './iv.js';
import { TYPES } from './types.js';
import type { Form, Ivs, LobbyConfig, Move, RaidBoss, TypeName } from './types.js';

const PERFECT_IVS: Ivs = { atk: 15, def: 15, sta: 15 };
/** Level 40, in half-levels: the level every counter list assumes. */
const LEVEL_40_X2 = 80;
/** Raid catches arrive at level 20, or 25 while weather boosted. */
export const RAID_CATCH_LEVEL_X2 = 40;
export const RAID_CATCH_BOOSTED_LEVEL_X2 = 50;
/** The IV floor a normal raid catch can roll. */
export const RAID_CATCH_IV_FLOOR = 10;
/** Shadow raids hand over a 6/6/6 floor instead. */
export const RAID_SHADOW_CATCH_IV_FLOOR = 6;

/** The catch floor for a boss kind: shadow raids differ from every other raid. */
export function raidCatchIvFloor(kind: RaidBoss['kind']): number {
  return kind === 'shadow' ? RAID_SHADOW_CATCH_IV_FLOOR : RAID_CATCH_IV_FLOOR;
}

export interface CatchCpRange {
  min: number;
  max: number;
}

/**
 * The CP a raid catch can show. Every IV is at least the raid floor, so the
 * range runs from that spread to a perfect one at the same level.
 */
export function catchCpRange(form: Pick<Form, 'base'>, levelX2: number, ivFloor = RAID_CATCH_IV_FLOOR): CatchCpRange {
  const floor = Math.max(0, Math.min(15, Math.floor(ivFloor)));
  return {
    min: cpAtLevel(form, { atk: floor, def: floor, sta: floor }, levelX2),
    max: cpAtLevel(form, PERFECT_IVS, levelX2),
  };
}

export interface CounterRow {
  form: Form;
  fast: Move;
  charged: Move;
  /** Cycle DPS against this boss, with the lobby's weather and bonuses. */
  dps: number;
  /** Damage before the counter faints to the boss's worst moveset. */
  tdo: number;
  /** Seconds for one trainer at this DPS to remove the boss's HP. */
  ttw: number;
  /** Best type multiplier among the chosen moves against the boss. */
  effectiveness: number;
  weatherBoosted: boolean;
}

export interface TopCounterInput {
  forms: Map<string, Form>;
  moves: Map<string, Move>;
  boss: RaidBoss;
  bossForm: Form;
  lobby: LobbyConfig;
  limit?: number;
  levelX2?: number;
  ivs?: Ivs;
}

/**
 * The best attackers in the catalogue for one boss, independent of the box.
 * Every released form (megas and primals included, except in Max Battles where
 * they cannot be brought) is evaluated with its best legal moveset at level 40
 * and a perfect spread, then ranked by DPS. The boss's worst moveset bounds
 * TDO, so a glass cannon cannot win on paper damage alone.
 */
export function topCounters(input: TopCounterInput): CounterRow[] {
  const { forms, moves, boss, bossForm, lobby } = input;
  const limit = input.limit ?? 12;
  const levelX2 = input.levelX2 ?? LEVEL_40_X2;
  const ivs = input.ivs ?? PERFECT_IVS;
  const bossTypes = formTypes(bossForm);
  const boosted = new Set<TypeName>(WEATHER_BOOSTED_TYPES[lobby.weather] ?? []);
  const best = new Map<string, CounterRow>();

  // Max Battles admit only Dynamax Pokémon, and the bundle carries no Dynamax
  // eligibility data: any ordinary ranking here would be unusable advice.
  if (boss.kind === 'max') return [];

  // A mega or primal is a legitimate top counter and appears marked as one.
  const megaForm = lobby.megaFormId ? forms.get(lobby.megaFormId) : undefined;
  const megaTypes =
    megaForm && (megaForm.isMega || megaForm.isPrimal) ? formTypes(megaForm) : undefined;

  for (const form of forms.values()) {
    if (!form.released) continue;
    const fast = form.fastMoves.map((id) => moves.get(id)).filter((move): move is Move => Boolean(move?.isFast));
    const charged = form.chargedMoves
      .map((id) => moves.get(id))
      .filter((move): move is Move => Boolean(move && !move.isFast));
    if (fast.length === 0 || charged.length === 0) continue;

    const attackerTypes = formTypes(form);
    const stats = raidStats(form, ivs, levelX2, { shadow: form.isShadow });
    const incoming = worstIncoming(boss, bossForm, form, attackerTypes, lobby, moves, levelX2, ivs);
    let row: CounterRow | null = null;

    for (const fastMove of fast) {
      const fastMultiplier = moveMultipliers({ form, move: fastMove, lobby, bossTypes, attackerTypes, megaTypes }).value;
      for (const chargedMove of charged) {
        const chargedMultiplier = moveMultipliers({
          form,
          move: chargedMove,
          lobby,
          bossTypes,
          attackerTypes,
          megaTypes,
        }).value;
        const partyPower = lobby.partyPower && lobby.partySize >= 2;
        const cycle = moveCycle(
          fastMove,
          chargedMove,
          stats.attack,
          boss.bossDef,
          [fastMultiplier],
          [chargedMultiplier],
          partyPower,
          Math.min(4, Math.max(2, lobby.partySize)),
        );
        if (!row || cycle.dps > row.dps) {
          const dps = cycle.dps;
          const survival = incoming > 0 ? stats.hp / incoming : stats.hp;
          row = {
            form,
            fast: fastMove,
            charged: chargedMove,
            dps,
            tdo: dps * survival,
            ttw: dps > 0 ? boss.bossHp / dps : Number.POSITIVE_INFINITY,
            effectiveness: Math.max(
              typeEffectiveness(fastMove.type, bossTypes),
              typeEffectiveness(chargedMove.type, bossTypes),
            ),
            weatherBoosted: boosted.has(fastMove.type) || boosted.has(chargedMove.type),
          };
        }
      }
    }

    if (!row) continue;
    // One entry per species, with shadows ranked as their own entry: a shadow
    // and its normal form are different investments, not duplicates.
    // Mega X and Mega Y are distinct legal counters, so each keeps its own slot;
    // ordinary and shadow forms still dedupe per species.
    const key =
      form.isMega || form.isPrimal
        ? `form:${form.id}`
        : `${form.speciesId}:${form.isShadow ? 'shadow' : 'normal'}`;
    const existing = best.get(key);
    if (!existing || row.dps > existing.dps) best.set(key, row);
  }

  return [...best.values()]
    .sort((a, b) => b.dps - a.dps || a.form.nameEn.localeCompare(b.form.nameEn))
    .slice(0, Math.max(0, limit));
}

function worstIncoming(
  boss: RaidBoss,
  bossForm: Form,
  attacker: Form,
  attackerTypes: TypeName[],
  lobby: LobbyConfig,
  moves: Map<string, Move>,
  levelX2: number,
  ivs: Ivs,
): number {
  const stats = raidStats(attacker, ivs, levelX2, { shadow: attacker.isShadow });
  let worst = 0;
  for (const moveset of boss.movesets) {
    const fast = moves.get(moveset.fast);
    const charged = moves.get(moveset.charged);
    if (!fast || !charged) continue;
    const result = incomingDps(boss.bossAtk, stats.defence, attackerTypes, { fast, charged }, lobby, bossForm);
    if (result.dps > worst) worst = result.dps;
  }
  return worst;
}

export interface TeamSlotMoves {
  formId: string;
  fastMove: string;
  chargedMove: string;
}

export interface TeamCoverage {
  /** Types the team's moves hit super-effectively (1.6× or better). */
  offense: TypeName[];
  /** Types no move hits super-effectively. */
  missing: TypeName[];
  /** Attacking types the team is weak to, worst first. */
  weaknesses: Array<{ type: TypeName; count: number }>;
}

/**
 * Type coverage for a party: what its moves hit super-effectively, and which
 * attacking types hit its members. It reads the same chart as the damage model,
 * so coverage can be argued with in one place.
 */
export function teamCoverage(
  slots: readonly TeamSlotMoves[],
  forms: Map<string, Form>,
  moves: Map<string, Move>,
): TeamCoverage {
  const moveTypes = new Set<TypeName>();
  for (const slot of slots) {
    for (const id of [slot.fastMove, slot.chargedMove]) {
      const move = moves.get(id);
      if (move) moveTypes.add(move.type);
    }
  }
  const offense = TYPES.filter((target) =>
    [...moveTypes].some((moveType) => typeEffectiveness(moveType, [target]) > 1),
  );

  const weaknesses: Array<{ type: TypeName; count: number }> = [];
  for (const attacking of TYPES) {
    let count = 0;
    for (const slot of slots) {
      const form = forms.get(slot.formId);
      if (form && typeEffectiveness(attacking, formTypes(form)) > 1) count += 1;
    }
    if (count > 0) weaknesses.push({ type: attacking, count });
  }
  weaknesses.sort((a, b) => b.count - a.count || a.type.localeCompare(b.type));

  return {
    offense,
    missing: TYPES.filter((type) => !offense.includes(type)),
    weaknesses,
  };
}

/**
 * The form a raid catch awards. A mega or primal raid still hands over the
 * ordinary species, so its catch CP uses the base form's stats.
 */
export function catchableForm(form: Form, forms: Iterable<Form>): Form {
  if (!form.isMega && !form.isPrimal) return form;
  let fallback: Form | null = null;
  for (const candidate of forms) {
    if (candidate.speciesId !== form.speciesId || candidate.isMega || candidate.isPrimal) continue;
    if (!candidate.isShadow) return candidate;
    fallback ??= candidate;
  }
  return fallback ?? form;
}

function formTypes(form: Form): TypeName[] {
  return form.type2 ? [form.type1, form.type2] : [form.type1];
}
