import { describe, expect, it } from 'vitest';
import {
  effectiveness,
  incomingDps,
  incomingDpsValue,
  moveCycle,
  moveCycleDps,
  moveDamage,
  moveMultiplierValue,
  moveMultipliers,
  raidStats,
  typeEffectiveness,
} from '../src/damage.js';
import { DEFAULT_LOBBY, presetConfig } from '../src/presets.js';
import type { TypeName } from '../src/types.js';
import { forms, moves } from './helpers.js';

describe('damage model', () => {
  it('applies the floor exactly once', () => {
    expect(moveDamage(100, 200, 100, [1])).toBe(101);
    expect(moveDamage(100, 200, 100, [1.2])).toBe(121);
    expect(moveDamage(60, 180, 200, [1.6])).toBe(44);
  });

  it('uses the published effectiveness steps', () => {
    expect(effectiveness('fire', ['grass', 'ice'])).toBeCloseTo(2.56, 5);
    expect(effectiveness('water', ['grass', 'dragon'])).toBeCloseTo(0.390625, 5);
    expect(typeEffectiveness('normal', ['ghost'])).toBeCloseTo(0.390625, 5);
    expect(typeEffectiveness('ground', ['flying'])).toBeCloseTo(0.390625, 5);
  });

  it('names every multiplier that applies', () => {
    const form = forms.get('charizard')!;
    const move = moves.get('FIRE_SPIN')!;
    const config = presetConfig('party_of_3', { weather: 'sunny', friendship: 'best' });
    const { value, breakdown } = moveMultipliers({
      form,
      move,
      lobby: config.lobby,
      bossTypes: ['grass'],
      attackerTypes: [form.type1, ...(form.type2 ? [form.type2] : [])],
      megaTypes: ['fire', 'flying'],
    });
    const ids = breakdown.map((b) => b.id);
    expect(ids).toContain('stab');
    expect(ids).toContain('type');
    expect(ids).toContain('weather');
    expect(ids).toContain('friendship');
    expect(value).toBeCloseTo(1.2 * 1.6 * 1.2 * 1.1, 5);
  });

  it('never lets damage fall as level rises, across the catalogue', () => {
    let checked = 0;
    for (const form of forms.values()) {
      for (const moveId of form.fastMoves) {
        const move = moves.get(moveId);
        if (!move) continue;
        let previous = 0;
        for (let level = 2; level <= 100; level += 1) {
          const stats = raidStats(form, { atk: 15, def: 15, sta: 15 }, level);
          const damage = moveDamage(move.power, stats.attack, 900, [1.2]);
          expect(damage).toBeGreaterThanOrEqual(previous);
          previous = damage;
          checked++;
        }
      }
    }
    expect(checked).toBeGreaterThan(100_000);
  });

  it('applies shadow attack and defence separately', () => {
    const form = forms.get('tyranitar')!;
    const normal = raidStats(form, { atk: 15, def: 15, sta: 15 }, 80);
    const shadow = raidStats(form, { atk: 15, def: 15, sta: 15 }, 80, { shadow: true });
    expect(shadow.attack / normal.attack).toBeCloseTo(1.2, 5);
    expect(shadow.defence / normal.defence).toBeCloseTo(0.833, 3);
    expect(shadow.hp).toBe(normal.hp);
  });

  it('boosts only the charged move with Party Power, and only with a party', () => {
    const fast = moves.get('DRAGON_TAIL')!;
    const charged = moves.get('OUTRAGE')!;
    const without = moveCycle(fast, charged, 200, 180, [1.2], [1.2], false, 3);
    const withPower = moveCycle(fast, charged, 200, 180, [1.2], [1.2], true, 3);
    expect(withPower.dps).toBeGreaterThan(without.dps);
    expect(withPower.fastDamage).toBe(without.fastDamage);
    expect(withPower.chargedDamage).toBeGreaterThan(without.chargedDamage);
  });

  it('keeps the value-only multiplier in lockstep with the breakdown', () => {
    const form = forms.get('charizard')!;
    const attackerTypes = [form.type1, ...(form.type2 ? [form.type2] : [])];
    const lobbies = [
      DEFAULT_LOBBY,
      { ...DEFAULT_LOBBY, weather: 'sunny' as const, friendship: 'best' as const, remote: true },
      { ...DEFAULT_LOBBY, megaFormId: 'charizard_mega_y', megaLevel: 3 as const },
      { ...DEFAULT_LOBBY, megaFormId: 'charizard_mega_y', megaAlreadyUsed: true },
      { ...DEFAULT_LOBBY, remote: true, remotePenalty: 0.7 },
    ];
    const bossTypes: Array<Array<'grass' | 'water' | 'dragon' | 'ghost'>> = [
      ['grass'],
      ['water', 'dragon'],
      ['ghost'],
    ];
    for (const move of moves.values()) {
      for (const lobby of lobbies) {
        for (const boss of bossTypes) {
          const input = {
            form,
            move,
            lobby,
            bossTypes: boss,
            attackerTypes,
            megaTypes: lobby.megaFormId ? (['fire', 'flying'] as TypeName[]) : undefined,
          };
          expect(moveMultiplierValue(input)).toBeCloseTo(moveMultipliers(input).value, 10);
          expect(moveMultiplierValue({ ...input, bossAttacking: true })).toBeCloseTo(
            moveMultipliers({ ...input, bossAttacking: true }).value,
            10,
          );
        }
      }
    }
  });

  it('keeps the numeric scratch paths equal to the full results', () => {
    const fast = moves.get('DRAGON_TAIL')!;
    const charged = moves.get('OUTRAGE')!;
    const cycle = moveCycle(fast, charged, 200, 180, [1.2], [1.6], true, 3);
    expect(
      moveCycleDps(
        fast,
        charged,
        moveDamage(fast.power, 200, 180, [1.2]),
        moveDamage(charged.power, 200, 180, [1.6]),
        true,
        3,
      ),
    ).toBeCloseTo(cycle.dps, 12);

    const bossForm = forms.get('mewtwo')!;
    const incoming = incomingDps(220, 190, ['dragon', 'flying'], { fast, charged }, DEFAULT_LOBBY, bossForm);
    expect(
      incomingDpsValue(220, 190, ['dragon', 'flying'], { fast, charged }, DEFAULT_LOBBY, bossForm),
    ).toBeCloseTo(incoming.dps, 12);
  });

  it('does not apply a mega boost without a real Mega/Primal form', () => {
    const form = forms.get('charizard')!;
    const move = moves.get('FIRE_SPIN')!;
    const invalid = moveMultipliers({
      form,
      move,
      lobby: { ...DEFAULT_LOBBY, megaFormId: 'pikachu' },
      bossTypes: ['grass'],
      attackerTypes: ['fire', 'flying'],
      megaTypes: [],
    });
    expect(invalid.breakdown.map((b) => b.id)).not.toContain('mega');
    expect(invalid.value).toBeCloseTo(1.2 * 1.6, 5);
  });

  it('treats weather as move-type only', () => {
    const form = forms.get('kyogre')!;
    const move = moves.get('WATERFALL')!;
    const clear = moveMultipliers({
      form,
      move,
      lobby: { ...DEFAULT_LOBBY, weather: 'clear' },
      bossTypes: ['fire'],
      attackerTypes: ['water'],
    });
    const rain = moveMultipliers({
      form,
      move,
      lobby: { ...DEFAULT_LOBBY, weather: 'rainy' },
      bossTypes: ['fire'],
      attackerTypes: ['water'],
    });
    expect(clear.value).toBeCloseTo(1.2 * 1.6, 5);
    expect(rain.value).toBeCloseTo(1.2 * 1.6 * 1.2, 5);
  });
});
