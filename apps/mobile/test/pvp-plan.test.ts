import { describe, expect, it } from 'vitest';
import { topCupCandidates, type Catalogue, type CupCandidate, type CupRules, type Form } from '@pt/engine';
import rawBundle from '../assets/bundle.v1.json';
import { defaultSettings, mergeSettings, type SavedCupTeam } from '../src/settings';
import {
  cupMetaOpponents,
  estimateAgainst,
  estimateCupMatchups,
  planCupTeams,
  sharedWeaknesses,
  teamReport,
} from '../src/pvp-estimate';
import type { OwnedPokemon } from '@pt/engine';

const bundle = rawBundle as unknown as Catalogue;
const forms = new Map(bundle.forms.map((form) => [form.id, form]));
const moves = new Map(bundle.moves.map((move) => [move.id, move]));

function owned(formId: string, index: number, levelX2 = 40): OwnedPokemon {
  return {
    id: `plan-mon-${index}-${formId}`,
    formId,
    nickname: null,
    cp: 1500,
    levelX2,
    ivAtk: index % 3 === 0 ? 15 : 0,
    ivDef: 15,
    ivSta: index % 2 === 0 ? 15 : 14,
    fastMove: null,
    chargedMove: null,
    caughtAt: null,
    flags: {
      lucky: false,
      shadow: false,
      purified: false,
      bestBuddy: false,
      favourite: false,
      shiny: false,
      legendary: false,
      mythical: false,
    },
    tags: [],
    notes: null,
    scanId: null,
    createdAt: 1,
    updatedAt: 1,
    deletedAt: null,
  };
}

/** A cup with enough distinct species that a full search can fill three slots. */
function usableCup(): CupRules {
  const cup = bundle.cups.find((entry) => entry.metaFormIds.length >= 6) ?? bundle.cups[0]!;
  return cup;
}

function planBox(cup: CupRules): OwnedPokemon[] {
  const seen = new Set<string>();
  const out: OwnedPokemon[] = [];
  for (const formId of cup.metaFormIds) {
    const form = forms.get(formId);
    if (!form || seen.has(form.speciesId)) continue;
    seen.add(form.speciesId);
    out.push(owned(formId, out.length));
    if (out.length >= 8) break;
  }
  return out;
}

describe('cup meta opponents', () => {
  it('resolves the meta once with legal spreads', () => {
    const cup = usableCup();
    const opponents = cupMetaOpponents(cup, forms);
    expect(opponents.length).toBeGreaterThan(0);
    expect(opponents.length).toBeLessThanOrEqual(20);
    for (const opponent of opponents) {
      expect(opponent.levelX2).toBeGreaterThan(0);
      expect(opponent.levelX2).toBeLessThanOrEqual(100);
      expect(opponent.ivs.atk).toBeGreaterThanOrEqual(0);
      expect(opponent.ivs.atk).toBeLessThanOrEqual(15);
    }
  });

  it('matches the estimateCupMatchups wrapper', () => {
    const cup = usableCup();
    const pick = { form: forms.get(cup.metaFormIds[0]!)!, ivs: { atk: 0, def: 15, sta: 15 }, levelX2: 40 };
    const direct = estimateAgainst(pick, cupMetaOpponents(cup, forms), moves);
    const wrapped = estimateCupMatchups(pick, cup, forms, moves);
    expect(wrapped.map((entry) => entry.opponent.id)).toEqual(direct.map((entry) => entry.opponent.id));
  });
});

describe('team report', () => {
  it('reports coverage, distinct roles and a threat for every opponent', () => {
    const cup = usableCup();
    const box = planBox(cup);
    const candidates = box
      .map((mon) => {
        const form = forms.get(mon.formId);
        return form ? { form, ivs: { atk: mon.ivAtk, def: mon.ivDef, sta: mon.ivSta }, levelX2: mon.levelX2 } : null;
      })
      .filter((entry): entry is { form: Form; ivs: { atk: number; def: number; sta: number }; levelX2: number } => Boolean(entry))
      .slice(0, 3);
    const report = teamReport(candidates, cup, forms, moves);
    expect(report.total).toBe(cupMetaOpponents(cup, forms).length);
    expect(report.threats).toHaveLength(report.total);
    expect(report.covered).toBeLessThanOrEqual(report.total);
    expect(new Set(report.roles).size).toBe(candidates.length);
    expect(report.matrix).toHaveLength(candidates.length);
    for (const row of report.matrix) expect(row).toHaveLength(report.total);
  });

  it('only flags a type when it pressures at least two picks', () => {
    const cup = usableCup();
    const opponents = cupMetaOpponents(cup, forms);
    const form = forms.get(cup.metaFormIds[0]!)!;
    const weaknesses = sharedWeaknesses(
      [{ form, ivs: { atk: 0, def: 15, sta: 15 }, levelX2: 40 }],
      opponents,
    );
    expect(weaknesses).toEqual([]);
  });
});

describe('auto team plans', () => {
  const cup = usableCup();
  const box = planBox(cup);

  it('builds three distinct-species plans from the eligible box', () => {
    const candidates = candidatesFor(cup, box);
    const plans = planCupTeams(candidates, cup, forms, moves, { maxPlans: 3 });
    expect(plans.length).toBeGreaterThan(0);
    expect(plans.length).toBeLessThanOrEqual(3);
    for (const plan of plans) {
      expect(plan.picks).toHaveLength(3);
      expect(new Set(plan.picks.map((pick) => pick.form.speciesId)).size).toBe(3);
      const expectedDust = plan.picks.reduce((sum, pick) => {
        const candidate = candidates.find(
          (entry) =>
            entry.form.id === pick.form.id &&
            entry.ivs.atk === pick.ivs.atk &&
            entry.ivs.def === pick.ivs.def &&
            entry.ivs.sta === pick.ivs.sta,
        );
        return sum + (candidate?.buildDust ?? 0);
      }, 0);
      expect(plan.dust).toBe(expectedDust);
      expect(plan.covered).toBeLessThanOrEqual(plan.total);
      expect(plan.hardLosses).toBeLessThanOrEqual(plan.total);
    }
    for (let index = 1; index < plans.length; index += 1) {
      expect(plans[index]!.covered).toBeLessThanOrEqual(plans[index - 1]!.covered);
    }
  });

  it('honours a dust ceiling', () => {
    const candidates = candidatesFor(cup, box);
    expect(planCupTeams(candidates, cup, forms, moves, { affordableDust: 1 })).toEqual([]);
  });

  it('needs three candidates before it plans', () => {
    const candidates = candidatesFor(cup, box).slice(0, 2);
    expect(planCupTeams(candidates, cup, forms, moves)).toEqual([]);
  });
});

function candidatesFor(cup: CupRules, box: OwnedPokemon[]): CupCandidate[] {
  // The screen feeds planCupTeams exactly this ranking.
  return topCupCandidates(box, forms, cup, 100);
}

describe('saved cup teams', () => {
  it('defaults to no teams and survives a null settings blob', () => {
    expect(defaultSettings().pvp.teams).toEqual([]);
    expect(mergeSettings(null).pvp.teams).toEqual([]);
  });

  it('drops malformed rows and caps the list', () => {
    const entry = (index: number, overrides: Partial<SavedCupTeam> = {}): SavedCupTeam => ({
      id: `team-${index}`,
      cupId: 'great',
      name: `Team ${index}`,
      pokemonIds: ['a', 'b', 'c'],
      createdAt: index,
      ...overrides,
    });
    const merged = mergeSettings({
      pvp: {
        teams: [
          entry(1, { name: '  A team  ', pokemonIds: ['a', 'b', 'c', 'd'] }),
          entry(1),
          entry(2, { id: '' }),
          entry(3, { pokemonIds: [] }),
          ...Array.from({ length: 35 }, (_, index) => entry(index + 10)),
        ],
      },
    } as never);
    expect(merged.pvp.teams).toHaveLength(30);
    expect(merged.pvp.teams[0]).toMatchObject({ id: 'team-1', name: 'A team', pokemonIds: ['a', 'b', 'c'] });
  });
});
