import { moveCycleDps, moveDamageAtMultiplier, moveMultiplierValue } from './damage.js';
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

/** The legal moves for one form, cached until the moves map changes. */
interface LegalMoves {
  moves: ReadonlyMap<string, Move>;
  fast: Move[];
  charged: Move[];
}

// The bundle is immutable, so a form's legal move objects can be reused for
// every box row. The map identity check keeps custom test catalogues honest.
const legalMovesCache = new WeakMap<Form, LegalMoves>();

function legalMovesFor(form: Form, moves: ReadonlyMap<string, Move>): LegalMoves {
  const hit = legalMovesCache.get(form);
  if (hit && hit.moves === moves) return hit;
  const fast = form.fastMoves
    .map((id) => moves.get(id))
    .filter((move): move is Move => Boolean(move?.isFast));
  const charged = form.chargedMoves
    .map((id) => moves.get(id))
    .filter((move): move is Move => Boolean(move && !move.isFast));
  const value = { moves, fast, charged };
  legalMovesCache.set(form, value);
  return value;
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
  const legal = legalMovesFor(form, moves);
  const legalFast = legal.fast;
  const legalCharged = legal.charged;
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
  // The multiplier and the damage of each move do not depend on the other
  // slot. Compute them once per move, then only combine the pair. The old
  // loop recomputed the charged multiplier for every fast option.
  const chargedDamage = chargedOptions.map((charged) => {
    const multiplier = moveMultiplierValue({
      form,
      move: charged,
      lobby,
      bossTypes,
      attackerTypes,
      megaTypes,
    });
    return moveDamageAtMultiplier(charged.power, attack, bossDefence, multiplier);
  });

  let best: BestMoveset | null = null;
  for (let fastIndex = 0; fastIndex < fastOptions.length; fastIndex += 1) {
    const fast = fastOptions[fastIndex]!;
    const fastHit = moveDamageAtMultiplier(
      fast.power,
      attack,
      bossDefence,
      moveMultiplierValue({
        form,
        move: fast,
        lobby,
        bossTypes,
        attackerTypes,
        megaTypes,
      }),
    );
    for (let chargedIndex = 0; chargedIndex < chargedOptions.length; chargedIndex += 1) {
      const charged = chargedOptions[chargedIndex]!;
      const dps = moveCycleDps(
        fast,
        charged,
        fastHit,
        chargedDamage[chargedIndex]!,
        partyPower,
        partySize,
      );
      if (!best || dps > best.dps || (dps === best.dps && fast.id < best.fast.id)) {
        best = { fast, charged, dps, assumed: false };
      }
    }
  }

  if (!best) return null;
  best.assumed = assumed;
  return best;
}
