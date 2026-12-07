import {
  FRIENDSHIP_MULTIPLIER,
  MEGA_ALL_TYPES,
  MEGA_SAME_TYPE,
  PARTY_POWER_FAST_ATTACKS,
  REMOTE_ATTACK_PENALTY,
  SHADOW_ATTACK,
  SHADOW_DEFENCE,
  STAB,
  SUPER_EFFECTIVE,
  TYPE_CHART,
  WEATHER_BOOST,
  WEATHER_BOOSTED_TYPES,
} from './constants.js';
import { attackAtLevel, defenceAtLevel, effectiveLevelX2, staminaAtLevel } from './iv.js';
import type { Form, Ivs, LobbyConfig, Move, TypeName } from './types.js';

export function typeEffectiveness(moveType: TypeName, defenderTypes: TypeName[]): number {
  let multiplier = 1;
  const chart = TYPE_CHART[moveType];
  for (const type of defenderTypes) {
    multiplier *= chart[type] ?? 1;
  }
  return multiplier;
}

/** The formula the whole app is built on. */
export function moveDamage(power: number, attack: number, defence: number, multipliers: number[]): number {
  const product = multipliers.reduce((a, b) => a * b, 1);
  return Math.floor(0.5 * power * (attack / defence) * product) + 1;
}

export interface RaidAttackerStats {
  attack: number;
  defence: number;
  hp: number;
}

export function raidStats(
  form: Form,
  ivs: Ivs,
  levelX2: number,
  opts: { shadow?: boolean; bestBuddy?: boolean; purified?: boolean } = {},
): RaidAttackerStats {
  const level = effectiveLevelX2(levelX2, opts.bestBuddy);
  const shadow = opts.shadow ? SHADOW_ATTACK : 1;
  const shadowDef = opts.shadow ? SHADOW_DEFENCE : 1;
  return {
    attack: attackAtLevel(form, ivs, level) * shadow,
    defence: defenceAtLevel(form, ivs, level) * shadowDef,
    hp: Math.max(10, staminaAtLevel(form, ivs, level)),
  };
}

export interface MoveMultiplierInput {
  form: Form;
  move: Move;
  lobby: LobbyConfig;
  bossTypes: TypeName[];
  attackerTypes: TypeName[];
  bossAttacking?: boolean;
  /** Types of the mega form in the lobby, so the same-type boost can apply. */
  megaTypes?: TypeName[];
}

/**
 * Every multiplier that applies to one move, in one place. If a number on the
 * party screen is disputed, this is the function to argue with.
 */
export function moveMultipliers(input: MoveMultiplierInput): { value: number; breakdown: Array<{ id: string; value: number }> } {
  const { form, move, lobby, bossTypes, attackerTypes, bossAttacking = false } = input;
  const defenderTypes = bossAttacking ? attackerTypes : bossTypes;
  const breakdown: Array<{ id: string; value: number }> = [];

  if (form.type1 === move.type || form.type2 === move.type) {
    breakdown.push({ id: 'stab', value: STAB });
  }
  const type = typeEffectiveness(move.type, defenderTypes);
  breakdown.push({ id: 'type', value: type });

  if ((WEATHER_BOOSTED_TYPES[lobby.weather] ?? []).includes(move.type)) {
    breakdown.push({ id: 'weather', value: WEATHER_BOOST });
  }

  // Friendship is a raid-only bonus; the two trainers must actually be friends.
  if (!bossAttacking && lobby.friendship !== 'none') {
    breakdown.push({ id: 'friendship', value: FRIENDSHIP_MULTIPLIER[lobby.friendship] });
  }

  if (!bossAttacking && lobby.megaFormId && !lobby.megaAlreadyUsed && (input.megaTypes?.length ?? 0) > 0) {
    // Only the highest mega boost applies, and it never stacks. The caller
    // passes the mega form's types; without a real Mega/Primal form there is no
    // boost, even if `megaFormId` points at an ordinary Pokémon.
    const sameType = (input.megaTypes ?? []).includes(move.type);
    breakdown.push({ id: 'mega', value: sameType ? MEGA_SAME_TYPE : MEGA_ALL_TYPES });
  }

  if (!bossAttacking && lobby.remote) {
    breakdown.push({ id: 'remote_estimate', value: lobby.remotePenalty || REMOTE_ATTACK_PENALTY });
  }

  const value = breakdown.reduce((a, b) => a * b.value, 1);
  return { value, breakdown };
}

export interface CycleResult {
  dps: number;
  cycleSeconds: number;
  fastCount: number;
  fastDamage: number;
  chargedDamage: number;
  chargedMultiplier: number;
}

/**
 * One fast/charged cycle. A charged move needs `ceil(cost / gain)` fast moves;
 * the cycle therefore contains exactly that many fast attacks and one charged
 * attack. Party Power adds an expected doubling to the charged hit.
 */
export function moveCycle(
  fast: Move,
  charged: Move,
  attack: number,
  bossDefence: number,
  fastMultipliers: number[],
  chargedMultipliers: number[],
  partyPower = false,
  partySize = 3,
): CycleResult {
  if (!fast.isFast || charged.isFast) throw new Error('moveCycle expects a fast and a charged move');
  const gain = Math.max(1, fast.energyDelta);
  const cost = Math.abs(charged.energyDelta) || 1;
  const fastCount = Math.max(1, Math.ceil(cost / gain));
  const fastDamage = moveDamage(fast.power, attack, bossDefence, fastMultipliers);
  let chargedMultiplier = 1;
  if (partyPower) {
    const meter = PARTY_POWER_FAST_ATTACKS[partySize] ?? 9;
    // If the cycle fills the meter, every charged hit is doubled; otherwise
    // only the fraction of cycles that complete it are.
    chargedMultiplier = 1 + Math.min(1, fastCount / meter);
  }
  const chargedDamage = moveDamage(charged.power, attack, bossDefence, chargedMultipliers) * chargedMultiplier;
  const cycleSeconds = (fastCount * fast.durationMs + charged.durationMs) / 1000;
  const damage = fastCount * fastDamage + chargedDamage;
  return {
    dps: damage / cycleSeconds,
    cycleSeconds,
    fastCount,
    fastDamage,
    chargedDamage,
    chargedMultiplier,
  };
}

export interface BossMoveset {
  fast: Move;
  charged: Move;
}

export interface IncomingResult {
  dps: number;
  damagePerFast: number;
  damagePerCharged: number;
}

/**
 * Boss damage against one attacker. This is what turns DPS into TDO: a glass
 * cannon with the same DPS as a tank faints sooner and contributes less.
 */
export function incomingDps(
  bossAttack: number,
  attackerDefence: number,
  attackerTypes: TypeName[],
  moveset: BossMoveset,
  lobby: LobbyConfig,
  bossForm: Form,
): IncomingResult {
  const fastMult = moveMultipliers({
    form: bossForm,
    move: moveset.fast,
    lobby,
    bossTypes: attackerTypes,
    attackerTypes,
    bossAttacking: true,
  }).value;
  const chargedMult = moveMultipliers({
    form: bossForm,
    move: moveset.charged,
    lobby,
    bossTypes: attackerTypes,
    attackerTypes,
    bossAttacking: true,
  }).value;
  const fastDamage = moveDamage(moveset.fast.power, bossAttack, attackerDefence, [fastMult]);
  const chargedDamage = moveDamage(moveset.charged.power, bossAttack, attackerDefence, [chargedMult]);
  const gain = Math.max(1, moveset.fast.energyDelta);
  const cost = Math.abs(moveset.charged.energyDelta) || 1;
  const fastCount = Math.max(1, Math.ceil(cost / gain));
  const cycleSeconds = (fastCount * moveset.fast.durationMs + moveset.charged.durationMs) / 1000;
  const dodgeFactor = lobby.dodge === 'perfect' ? 0.7 : lobby.dodge === 'realistic' ? 0.85 : 1;
  return {
    dps: ((fastCount * fastDamage + chargedDamage) / cycleSeconds) * dodgeFactor,
    damagePerFast: fastDamage,
    damagePerCharged: chargedDamage,
  };
}

/** Damage of a single move at a level, used by the breakpoint planner. */
export function moveDamageAtLevel(
  form: Form,
  ivs: Ivs,
  levelX2: number,
  move: Move,
  bossDefence: number,
  lobby: LobbyConfig,
  bossTypes: TypeName[],
  opts: { shadow?: boolean; bestBuddy?: boolean; partyPower?: boolean } = {},
): number {
  const stats = raidStats(form, ivs, levelX2, {
    shadow: opts.shadow,
    bestBuddy: opts.bestBuddy,
  });
  const multiplier = moveMultipliers({
    form,
    move,
    lobby,
    bossTypes,
    attackerTypes: [form.type1, ...(form.type2 ? [form.type2] : [])],
  }).value;
  const damage = moveDamage(move.power, stats.attack, bossDefence, [multiplier]);
  return opts.partyPower && !move.isFast ? damage * 2 : damage;
}

export { typeEffectiveness as effectiveness };
