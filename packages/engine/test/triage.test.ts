import { describe, expect, it } from 'vitest';
import { buildTrashReport, evaluateTriage, type TriageInput } from '../src/triage.js';
import type { PvpRank } from '../src/pvp.js';
import { forms, owned } from './helpers.js';

const topFive: PvpRank = { rank: 5, total: 4096, percentile: 99.9, levelX2: 80, cp: 1490, statProduct: 1800, spread: '0/15/15' };

function input(overrides: Partial<TriageInput> = {}): TriageInput {
  return {
    mon: owned({ formId: 'azumarill', ivAtk: 0, ivDef: 15, ivSta: 15 }),
    form: forms.get('azumarill')!,
    ranks: { great: topFive },
    speciesCount: 1,
    ...overrides,
  };
}

describe('keep or transfer', () => {
  it('never proposes transferring a guardrailed Pokémon', () => {
    const cases = [
      { flags: { lucky: true } },
      { flags: { favourite: true } },
      { flags: { bestBuddy: true } },
      { flags: { shiny: true } },
    ];
    for (const c of cases) {
      const result = evaluateTriage(input({ mon: owned({ formId: 'azumarill', ivAtk: 1, ivDef: 1, ivSta: 1, flags: { ...input().mon.flags, ...c.flags } }), speciesCount: 3, ranks: {} }));
      expect(result.verdict).not.toBe('trash');
      expect(result.guardrails.length).toBeGreaterThan(0);
    }
  });

  it('protects the only copy of a species and any top-100 PvP spread', () => {
    const only = evaluateTriage(input({ speciesCount: 1, ranks: {} }));
    expect(only.guardrails.join(' ')).toMatch(/only copy/i);
    const pvp = evaluateTriage(input({ speciesCount: 3, ranks: { great: topFive } }));
    expect(pvp.verdict).toBe('pvp');
    expect(pvp.guardrails.join(' ')).toMatch(/top-100/i);
  });

  it('recommends keeping a hundo for its own reason', () => {
    const result = evaluateTriage(input({
      mon: owned({ formId: 'azumarill', ivAtk: 15, ivDef: 15, ivSta: 15 }),
      speciesCount: 4,
      ranks: {},
    }));
    expect(result.reasons.map((r) => r.ruleId)).toContain('hundo');
    expect(result.verdict).not.toBe('trash');
  });

  it('calls a low-IV duplicate trash, with a reason and no guardrail', () => {
    const result = evaluateTriage(input({
      mon: owned({ formId: 'azumarill', ivAtk: 2, ivDef: 3, ivSta: 4 }),
      speciesCount: 4,
      ranks: {},
    }));
    expect(result.verdict).toBe('trash');
    expect(result.reasons[0]!.textEn.length).toBeGreaterThan(0);
    expect(result.guardrails).toEqual([]);
  });

  it('protects a top-100 spread in Ultra or Master, not only Great', () => {
    const great134: PvpRank = { ...topFive, rank: 134 };
    const ultra84: PvpRank = { ...topFive, rank: 84 };
    const result = evaluateTriage(input({
      ranks: { great: great134, ultra: ultra84, master: null },
      speciesCount: 2,
    }));
    expect(result.guardrails.join(' ')).toMatch(/top-100/i);
    expect(result.guardrails.join(' ')).toMatch(/ultra/i);

    // Venusaur 8/15/15: Great #2309, Ultra #424, Master #88. Passing only
    // Great and Ultra made this look like safe transfer material.
    const master88: PvpRank = { ...topFive, rank: 88 };
    const master = evaluateTriage(input({
      mon: owned({ formId: 'venusaur', ivAtk: 8, ivDef: 15, ivSta: 15 }),
      form: forms.get('venusaur')!,
      ranks: { great: great134, ultra: { ...topFive, rank: 424 }, master: master88 },
      speciesCount: 2,
    }));
    expect(master.guardrails.join(' ')).toMatch(/master/i);

    const report = buildTrashReport([
      {
        mon: owned({ formId: 'venusaur', ivAtk: 0, ivDef: 7, ivSta: 15 }),
        form: forms.get('venusaur')!,
        ranks: { great: great134, ultra: ultra84 },
        speciesCount: 2,
      },
    ]);
    expect(report.candidates).toHaveLength(0);
    expect(report.keptForSafety).toBe(1);
  });

  it('builds a trash report that excludes every guardrail and emits a search string', () => {
    const rows = [
      { mon: owned({ formId: 'azumarill', ivAtk: 2, ivDef: 3, ivSta: 4 }), form: forms.get('azumarill')!, ranks: {}, speciesCount: 4 },
      { mon: owned({ formId: 'azumarill', ivAtk: 3, ivDef: 3, ivSta: 3, flags: { ...input().mon.flags, lucky: true } }), form: forms.get('azumarill')!, ranks: {}, speciesCount: 4 },
      { mon: owned({ formId: 'azumarill', ivAtk: 4, ivDef: 4, ivSta: 4, flags: { ...input().mon.flags, favourite: true } }), form: forms.get('azumarill')!, ranks: {}, speciesCount: 4 },
    ];
    const report = buildTrashReport(rows);
    expect(report.candidates).toHaveLength(1);
    expect(report.keptForSafety).toBe(2);
    expect(report.searchString).toContain('!lucky');
    expect(report.searchString).toContain('!4*');
  });
});
