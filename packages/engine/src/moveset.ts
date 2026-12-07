import { moveCycle, moveMultipliers } from './damage.js';
import type { Form, LobbyConfig, Move, TypeName } from './types.js';

export interface BestMovesetInput {
  form: Form;
  moves: Map<string, Move>;
  lobby: LobbyConfig;
  bossDefence: number;
  bossTypes: TypeName[];
  attack: number;
  attackerTypes: TypeName[];
  /**
   * Types of the lobby's mega or primal form when its boost should shape the
   * choice. Pass `undefined` to choose the pair before the mega multiplier;
   * the caller can still apply it to the final cycle, as the party builder
   * does. Required so every caller states this policy explicitly.
   */
  megaTypes: TypeName[] | undefined;
  /** When true, a recorded move is binding and a missing slot falls back. */
  requireOwnedMoves?: boolean;
  fastMove?: string | null;
  chargedMove?: string | null;
}

export interface BestMoveset {
  fast: Move;
  charged: Move;
  dps: number;
  assumed: boolean;
}

/**
 * The one place a fast/charged pair is chosen. It evaluates every legal pair
 * with the same multipliers and cycle maths the rest of the engine uses, so
 * the raid counter ranking and the party builder share one pair-selection
 * calculation instead of two that can drift apart.
 *
 * Callers supply the inputs they already had: the counter list ranks with the
 * lobby's full boost set, while the party builder picks before the mega boost
 * and then applies that boost to the final cycle. Both keep the moves and
 * numbers they displayed before this calculation was shared. An exact DPS tie
 * goes to the smaller fast-move id, then the first charged move in bundle
 * order, so the answer never depends on iteration accidents.
 *
 * The party builder deliberately passes `undefined` for `megaTypes`: it has
 * always picked its pair before the mega boost. A generic mega lobby can
 * therefore choose a different pair from the counter list; both keep the
 * output they displayed before, and the split is pinned by the parity tests.
 */
export function bestMoveset(input: BestMovesetInput): BestMoveset | null {
  const { form, moves, lobby, bossDefence, bossTypes, attack, attackerTypes, megaTypes } = input;
  const legalFast = form.fastMoves
    .map((id) => moves.get(id))
    .filter((move): move is Move => Boolean(move?.isFast));
  const legalCharged = form.chargedMoves
    .map((id) => moves.get(id))
    .filter((move): move is Move => Boolean(move && !move.isFast));
  if (legalFast.length === 0 || legalCharged.length === 0) return null;

  let fastOptions = legalFast;
  let chargedOptions = legalCharged;
  let assumed = false;

  if (input.requireOwnedMoves && input.fastMove) {
    const owned = legalFast.find((move) => move.id === input.fastMove);
    if (owned) fastOptions = [owned];
    else assumed = true;
  } else if (input.requireOwnedMoves && !input.fastMove) {
    assumed = true;
  }
  if (input.requireOwnedMoves && input.chargedMove) {
    const owned = legalCharged.find((move) => move.id === input.chargedMove);
    if (owned) chargedOptions = [owned];
    else assumed = true;
  } else if (input.requireOwnedMoves && !input.chargedMove) {
    assumed = true;
  }
  if (!input.requireOwnedMoves) assumed = false;

  const partyPower = lobby.partyPower && lobby.partySize >= 2;
  const partySize = Math.min(4, Math.max(2, lobby.partySize));
  let best: { fast: Move; charged: Move; dps: number } | null = null;

  for (const fast of fastOptions) {
    const fastMultiplier = moveMultipliers({
      form,
      move: fast,
      lobby,
      bossTypes,
      attackerTypes,
      megaTypes,
    }).value;
    for (const charged of chargedOptions) {
      const chargedMultiplier = moveMultipliers({
        form,
        move: charged,
        lobby,
        bossTypes,
        attackerTypes,
        megaTypes,
      }).value;
      const cycle = moveCycle(
        fast,
        charged,
        attack,
        bossDefence,
        [fastMultiplier],
        [chargedMultiplier],
        partyPower,
        partySize,
      );
      if (!best || cycle.dps > best.dps || (cycle.dps === best.dps && fast.id < best.fast.id)) {
        best = { fast, charged, dps: cycle.dps };
      }
    }
  }

  return best ? { ...best, assumed } : null;
}
