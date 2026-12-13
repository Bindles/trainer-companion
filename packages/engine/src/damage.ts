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
  let product = 1;
  for (let index = 0; index < multipliers.length; index += 1) product *= multipliers[index]!;
  return moveDamageAtMultiplier(power, attack, defence, product);
}

/**
 * The same damage formula for the hot path that already multiplied its
 * factors. It avoids a temporary array and a reducer on every candidate.
 */
export function moveDamageAtMultiplier(power: number, attack: number, defence: number, multiplier: number): number {
  return Math.floor(0.5 * power * (attack / defence) * multiplier) + 1;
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
 * The multiplier value without the breakdown objects. The party and counter
 * hot paths call this thousands of times; the UI calls moveMultipliers when
 * it needs the explanation. Keep the two in lockstep, pinned by the parity
 * test in damage.test.ts.
 */
export function moveMultiplierValue(input: MoveMultiplierInput): number {
  const { form, move, lobby, bossTypes, attackerTypes, bossAttacking = false } = input;
  const defenderTypes = bossAttacking ? attackerTypes : bossTypes;
  let value = 1;
  if (form.type1 === move.type || form.type2 === move.type) value *= STAB;
  value *= typeEffectiveness(move.type, defenderTypes);
  if ((WEATHER_BOOSTED_TYPES[lobby.weather] ?? []).includes(move.type)) value *= WEATHER_BOOST;
  if (!bossAttacking && lobby.friendship !== 'none') value *= FRIENDSHIP_MULTIPLIER[lobby.friendship];
  if (!bossAttacking && lobby.megaFormId && !lobby.megaAlreadyUsed && (input.megaTypes?.length ?? 0) > 0) {
    value *= (input.megaTypes ?? []).includes(move.type) ? MEGA_SAME_TYPE : MEGA_ALL_TYPES;
  }
  if (!bossAttacking && lobby.remote) value *= lobby.remotePenalty || REMOTE_ATTACK_PENALTY;
  return value;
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
  return moveCycleFromDamage(
    fast,
    charged,
    moveDamage(fast.power, attack, bossDefence, fastMultipliers),
    moveDamage(charged.power, attack, bossDefence, chargedMultipliers),
    partyPower,
    partySize,
  );
}

// Synchronous callers only: this scratch keeps the pair search allocation-free.
// Read the returned number immediately; do not hold it or call reentrantly.
const cycleScratch: CycleResult = {
  dps: 0,
  cycleSeconds: 0,
  fastCount: 0,
  fastDamage: 0,
  chargedDamage: 0,
  chargedMultiplier: 1,
};

function solveCycle(
  fast: Move,
  charged: Move,
  fastDamage: number,
  chargedDamage: number,
  partyPower: boolean,
  partySize: number,
  out: CycleResult,
): CycleResult {
  if (!fast.isFast || charged.isFast) throw new Error('moveCycle expects a fast and a charged move');
  const gain = Math.max(1, fast.energyDelta);
  const cost = Math.abs(charged.energyDelta) || 1;
  const fastCount = Math.max(1, Math.ceil(cost / gain));
  let chargedMultiplier = 1;
  if (partyPower) {
    const meter = PARTY_POWER_FAST_ATTACKS[partySize] ?? 9;
    // If the cycle fills the meter, every charged hit is doubled; otherwise
    // only the fraction of cycles that complete it are.
    chargedMultiplier = 1 + Math.min(1, fastCount / meter);
  }
  const totalChargedDamage = chargedDamage * chargedMultiplier;
  const cycleSeconds = (fastCount * fast.durationMs + charged.durationMs) / 1000;
  const damage = fastCount * fastDamage + totalChargedDamage;
  out.dps = damage / cycleSeconds;
  out.cycleSeconds = cycleSeconds;
  out.fastCount = fastCount;
  out.fastDamage = fastDamage;
  out.chargedDamage = totalChargedDamage;
  out.chargedMultiplier = chargedMultiplier;
  return out;
}

/**
 * A cycle whose per-move damage is already known. Used by moveCycle and the
 * damage-path tests; the pair search itself calls moveCycleDps.
 */
function moveCycleFromDamage(
  fast: Move,
  charged: Move,
  fastDamage: number,
  chargedDamage: number,
  partyPower = false,
  partySize = 3,
): CycleResult {
  return solveCycle(fast, charged, fastDamage, chargedDamage, partyPower, partySize, {
    dps: 0,
    cycleSeconds: 0,
    fastCount: 0,
    fastDamage: 0,
    chargedDamage: 0,
    chargedMultiplier: 1,
  });
}

/** DPS only, reusing a scratch object so a pair search allocates no cycle. */
export function moveCycleDps(
  fast: Move,
  charged: Move,
  fastDamage: number,
  chargedDamage: number,
  partyPower = false,
  partySize = 3,
): number {
  return solveCycle(fast, charged, fastDamage, chargedDamage, partyPower, partySize, cycleScratch).dps;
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

// Same contract as cycleScratch: synchronous, read the number immediately.
const incomingScratch: IncomingResult = { dps: 0, damagePerFast: 0, damagePerCharged: 0 };

function solveIncoming(
  bossAttack: number,
  attackerDefence: number,
  attackerTypes: TypeName[],
  moveset: BossMoveset,
  lobby: LobbyConfig,
  bossForm: Form,
  out: IncomingResult,
): IncomingResult {
  const fastMult = moveMultiplierValue({
    form: bossForm,
    move: moveset.fast,
    lobby,
    bossTypes: attackerTypes,
    attackerTypes,
    bossAttacking: true,
  });
  const chargedMult = moveMultiplierValue({
    form: bossForm,
    move: moveset.charged,
    lobby,
    bossTypes: attackerTypes,
    attackerTypes,
    bossAttacking: true,
  });
  const fastDamage = moveDamageAtMultiplier(moveset.fast.power, bossAttack, attackerDefence, fastMult);
  const chargedDamage = moveDamageAtMultiplier(moveset.charged.power, bossAttack, attackerDefence, chargedMult);
  const gain = Math.max(1, moveset.fast.energyDelta);
  const cost = Math.abs(moveset.charged.energyDelta) || 1;
  const fastCount = Math.max(1, Math.ceil(cost / gain));
  const cycleSeconds = (fastCount * moveset.fast.durationMs + moveset.charged.durationMs) / 1000;
  const dodgeFactor = lobby.dodge === 'perfect' ? 0.7 : lobby.dodge === 'realistic' ? 0.85 : 1;
  out.dps = ((fastCount * fastDamage + chargedDamage) / cycleSeconds) * dodgeFactor;
  out.damagePerFast = fastDamage;
  out.damagePerCharged = chargedDamage;
  return out;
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
  return solveIncoming(bossAttack, attackerDefence, attackerTypes, moveset, lobby, bossForm, {
    dps: 0,
    damagePerFast: 0,
    damagePerCharged: 0,
  });
}

/** DPS only, reusing a scratch object in the survival ranking loop. */
export function incomingDpsValue(
  bossAttack: number,
  attackerDefence: number,
  attackerTypes: TypeName[],
  moveset: BossMoveset,
  lobby: LobbyConfig,
  bossForm: Form,
): number {
  return solveIncoming(bossAttack, attackerDefence, attackerTypes, moveset, lobby, bossForm, incomingScratch)
    .dps;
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
  const multiplier = moveMultiplierValue({
    form,
    move,
    lobby,
    bossTypes,
    attackerTypes: [form.type1, ...(form.type2 ? [form.type2] : [])],
  });
  const damage = moveDamageAtMultiplier(move.power, stats.attack, bossDefence, multiplier);
  return opts.partyPower && !move.isFast ? damage * 2 : damage;
}

export { typeEffectiveness as effectiveness };
