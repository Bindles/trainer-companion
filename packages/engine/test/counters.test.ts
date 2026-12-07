import { describe, expect, it } from 'vitest';
import {
  RAID_CATCH_BOOSTED_LEVEL_X2,
  RAID_CATCH_LEVEL_X2,
  RAID_SHADOW_CATCH_IV_FLOOR,
  catchCpRange,
  catchableForm,
  raidCatchIvFloor,
  teamCoverage,
  topCounters,
} from '../src/counters.js';
import { powerUpCostBetween } from '../src/powerup.js';
import { DEFAULT_LOBBY } from '../src/presets.js';
import { bundle, forms, moves } from './helpers.js';

const boss = bundle.bosses.find((item) => item.tier >= 5) ?? bundle.bosses[0]!;
const bossForm = forms.get(boss.formId)!;

describe('raid intel', () => {
  it('gives a catch CP range with the raid IV floor', () => {
    const level20 = catchCpRange(bossForm, RAID_CATCH_LEVEL_X2);
    const level25 = catchCpRange(bossForm, RAID_CATCH_BOOSTED_LEVEL_X2);
    expect(level20.min).toBeLessThan(level20.max);
    expect(level25.min).toBeGreaterThan(level20.min);
    expect(catchCpRange(bossForm, RAID_CATCH_LEVEL_X2, 15)).toEqual({ min: level20.max, max: level20.max });
  });

  it('ranks global counters deterministically', () => {
    const rows = topCounters({ forms, moves, boss, bossForm, lobby: DEFAULT_LOBBY, limit: 8 });
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.length).toBeLessThanOrEqual(8);
    for (let index = 1; index < rows.length; index += 1) {
      expect(rows[index - 1]!.dps).toBeGreaterThanOrEqual(rows[index]!.dps);
    }
    expect(new Set(rows.map((row) => `${row.form.speciesId}:${row.form.isShadow}`)).size).toBe(rows.length);
    for (const row of rows) {
      expect(row.form.released).toBe(true);
      expect(row.ttw).toBeGreaterThan(0);
      expect(row.tdo).toBeGreaterThan(0);
      expect(row.effectiveness).toBeGreaterThan(0);
    }
  });

  it('is stable across calls, so the screen and tests agree', () => {
    const once = topCounters({ forms, moves, boss, bossForm, lobby: DEFAULT_LOBBY, limit: 5 });
    const twice = topCounters({ forms, moves, boss, bossForm, lobby: DEFAULT_LOBBY, limit: 5 });
    expect(once.map((row) => row.form.id)).toEqual(twice.map((row) => row.form.id));
  });

  it('uses the 6/6/6 floor for shadow raids', () => {
    expect(raidCatchIvFloor('shadow')).toBe(RAID_SHADOW_CATCH_IV_FLOOR);
    expect(raidCatchIvFloor('normal')).toBe(10);
    const perfect = catchCpRange(bossForm, RAID_CATCH_LEVEL_X2, 6);
    const normalFloor = catchCpRange(bossForm, RAID_CATCH_LEVEL_X2, 10);
    expect(perfect.min).toBeLessThan(normalFloor.min);
    expect(perfect.max).toBe(normalFloor.max);
  });

  it('returns no counters for Max Battles without Dynamax data', () => {
    const maxBoss = bundle.bosses.find((item) => item.kind === 'max');
    expect(maxBoss).toBeTruthy();
    const rows = topCounters({
      forms,
      moves,
      boss: maxBoss!,
      bossForm: forms.get(maxBoss!.formId)!,
      lobby: DEFAULT_LOBBY,
      limit: 40,
    });
    expect(rows).toEqual([]);
  });

  it('ranks megas as their own counters', () => {
    const rows = topCounters({ forms, moves, boss, bossForm, lobby: DEFAULT_LOBBY, limit: 40 });
    expect(rows.some((row) => row.form.isMega || row.form.isPrimal)).toBe(true);
  });

  it('applies Party Power to counter DPS', () => {
    const plain = topCounters({ forms, moves, boss, bossForm, lobby: DEFAULT_LOBBY, limit: 10 });
    const powered = topCounters({
      forms,
      moves,
      boss,
      bossForm,
      lobby: { ...DEFAULT_LOBBY, partyPower: true, partySize: 3 },
      limit: 10,
    });
    expect(powered[0]!.dps).toBeGreaterThan(plain[0]!.dps);
  });

  it('uses the catchable species for a mega catch', () => {
    const mega = [...forms.values()].find((form) => form.isMega)!;
    const caught = catchableForm(mega, forms.values());
    expect(caught.isMega).toBe(false);
    expect(caught.speciesId).toBe(mega.speciesId);
    expect(catchCpRange(mega, RAID_CATCH_LEVEL_X2).min).toBeGreaterThan(catchCpRange(caught, RAID_CATCH_LEVEL_X2).max);
  });

  it('discounts purified power-ups', () => {
    const shadow = powerUpCostBetween(40, 80, { shadow: true });
    const purified = powerUpCostBetween(40, 80, { purified: true });
    const plain = powerUpCostBetween(40, 80);
    expect(shadow.dust).toBeGreaterThan(plain.dust);
    expect(purified.dust).toBeLessThan(plain.dust);
    expect(purified.dust / plain.dust).toBeGreaterThan(0.88);
    expect(purified.dust / plain.dust).toBeLessThanOrEqual(0.9);
  });

  it('reports offensive coverage and shared weaknesses', () => {
    const fire = [...moves.values()].find((move) => move.isFast && move.type === 'fire')!;
    const water = [...moves.values()].find((move) => !move.isFast && move.type === 'water')!;
    const coverage = teamCoverage([{ formId: 'charizard', fastMove: fire.id, chargedMove: water.id }], forms, moves);
    expect(coverage.offense).toContain('grass');
    expect(coverage.offense).toContain('ice');
    expect(coverage.offense).toContain('ground');
    expect(coverage.missing.length).toBe(18 - coverage.offense.length);
    expect(coverage.weaknesses.some((entry) => entry.type === 'rock')).toBe(true);
  });
});
