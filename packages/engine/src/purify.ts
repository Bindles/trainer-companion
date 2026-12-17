import { assertIvs, cpAtLevel, ivPercent } from './iv.js';
import type { Form, Ivs } from './types.js';

/** Purification adds 2 to each IV, capped at 15. */
export const PURIFICATION_IV_GAIN = 2;
/** Purification raises a lower-level Pokémon to trainer level, up to 25. */
export const PURIFICATION_MAX_LEVEL_X2 = 50;

export interface PurificationPreviewInput {
  form: Pick<Form, 'base'>;
  ivs: Ivs;
  levelX2: number;
  trainerLevel: number;
}

export interface PurificationPreview {
  ivs: Ivs;
  ivPercent: number;
  levelX2: number;
  levelRaised: boolean;
  cpBefore: number;
  cp: number;
}

export function purifiedIvs(ivs: Ivs): Ivs {
  assertIvs(ivs);
  return {
    atk: Math.min(15, ivs.atk + PURIFICATION_IV_GAIN),
    def: Math.min(15, ivs.def + PURIFICATION_IV_GAIN),
    sta: Math.min(15, ivs.sta + PURIFICATION_IV_GAIN),
  };
}

/**
 * Level after purification: at least the trainer's level, capped at 25, and
 * never lower than the current level. A trainer below level 25 caps the raise.
 */
export function purifiedLevelX2(levelX2: number, trainerLevel: number): number {
  const current = Math.max(2, Math.min(100, Math.round(levelX2)));
  const trainer = Number.isFinite(trainerLevel)
    ? Math.max(1, Math.min(25, Math.floor(trainerLevel)))
    : 1;
  return Math.max(current, trainer * 2);
}

export function purificationPreview(input: PurificationPreviewInput): PurificationPreview {
  const startLevelX2 = Math.max(2, Math.min(100, Math.round(input.levelX2)));
  const ivs = purifiedIvs(input.ivs);
  const levelX2 = purifiedLevelX2(startLevelX2, input.trainerLevel);
  return {
    ivs,
    ivPercent: ivPercent(ivs),
    levelX2,
    levelRaised: levelX2 > startLevelX2,
    cpBefore: cpAtLevel(input.form, input.ivs, startLevelX2),
    cp: cpAtLevel(input.form, ivs, levelX2),
  };
}
