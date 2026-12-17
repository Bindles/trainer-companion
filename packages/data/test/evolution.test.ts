import { describe, expect, it } from 'vitest';
import type { Catalogue, TypeName } from '@pt/engine';
import {
  extractEvolutionFixture,
  parseGenderRates,
  type PmEvolutionBranch,
  type PmEvolutionTemplate,
  type PmQuestGoal,
} from '../src/evolution.js';
import { validateBundle } from '../src/bundle.js';
import type { PvpokeGamemaster, PvpokePokemon } from '../src/schema.js';

function mon(speciesId: string, dex: number, released = true): PvpokePokemon {
  return {
    dex,
    speciesId,
    speciesName: speciesId,
    baseStats: { atk: 100, def: 100, hp: 100 },
    types: ['normal'],
    fastMoves: [],
    chargedMoves: [],
    released,
  };
}

function pvpoke(ids: Array<[string, number]>): PvpokeGamemaster {
  return { timestamp: '2026-12-17', pokemon: ids.map(([id, dex]) => mon(id, dex)), moves: [] };
}

function settings(
  templateId: string,
  pokemonId: string,
  kmBuddyDistance: number,
  evolutionBranch: PmEvolutionBranch[] = [],
): PmEvolutionTemplate {
  return { templateId, data: { pokemonSettings: { pokemonId, kmBuddyDistance, evolutionBranch } } };
}

function quest(templateId: string, questType: string, goals: PmQuestGoal[]): PmEvolutionTemplate {
  return {
    templateId,
    data: { evolutionQuestTemplate: { questTemplateId: templateId, questType, goals } },
  };
}

describe('evolution fixture extraction', () => {
  it('parses PokeAPI gender rates and skips invalid rows', () => {
    const csv = [
      'id,identifier,generation_id,evolves_from_species_id,evolution_chain_id,color_id,shape_id,habitat_id,gender_rate,hatch_counter',
      '1,bulbasaur,1,,1,5,8,3,1,20',
      '29,nidoran-f,1,,2,5,8,2,8,20',
      '81,magnemite,1,,10,4,1,, -1,20'.replace(' -1', '-1'),
      '999,bad,1,,11,4,1,,9,20',
    ].join('\n');
    expect(parseGenderRates(csv)).toEqual({ '1': 1, '29': 8, '81': -1 });
  });

  it('reads quest templates, items, max battles and game-master form aliases', () => {
    const pm: PmEvolutionTemplate[] = [
      settings('V0215_POKEMON_SNEASEL_HISUIAN', 'SNEASEL', 3, [
        {
          evolution: 'SNEASLER',
          candyCost: 100,
          onlyDaytime: true,
          questDisplay: [{ questRequirementTemplateId: 'SNEASLER_EVOLUTION_QUEST' }],
        },
      ]),
      quest('SNEASLER_EVOLUTION_QUEST', 'QUEST_BUDDY_EVOLUTION_WALK', [{ target: 7 }]),
      settings('V0872_POKEMON_SNOM', 'SNOM', 5, [
        {
          evolution: 'FROSMOTH',
          candyCost: 400,
          onlyNighttime: true,
          questDisplay: [{ questRequirementTemplateId: 'SNOM_FROSMOTH_EVOLUTION_QUEST' }],
        },
      ]),
      quest('SNOM_FROSMOTH_EVOLUTION_QUEST', 'QUEST_BUDDY_EARN_AFFECTION_POINTS', [{ target: 10 }]),
      settings('V0674_POKEMON_PANCHAM', 'PANCHAM', 3, [
        {
          evolution: 'PANGORO',
          candyCost: 50,
          questDisplay: [{ questRequirementTemplateId: 'PANCHAM_EVOLUTION_QUEST' }],
        },
      ]),
      quest('PANCHAM_EVOLUTION_QUEST', 'QUEST_CATCH_POKEMON', [
        {
          target: 32,
          condition: [
            { type: 'WITH_POKEMON_TYPE', withPokemonType: { pokemonType: ['POKEMON_TYPE_DARK'] } },
          ],
        },
      ]),
      settings('V0902_POKEMON_PRIMEAPE', 'PRIMEAPE', 5, [
        {
          evolution: 'ANNIHILAPE',
          candyCost: 100,
          questDisplay: [{ questRequirementTemplateId: 'ANNIHILAPE_EVOLUTION_QUEST' }],
        },
      ]),
      quest('ANNIHILAPE_EVOLUTION_QUEST', 'QUEST_FIGHT_POKEMON', [
        {
          target: 30,
          condition: [
            {
              type: 'WITH_OPPONENT_POKEMON_BATTLE_STATUS',
              withOpponentPokemonBattleStatus: {
                requireDefeat: true,
                opponentPokemonType: ['POKEMON_TYPE_GHOST', 'POKEMON_TYPE_PSYCHIC'],
              },
            },
          ],
        },
      ]),
      settings('V0634_POKEMON_KUBFU', 'KUBFU', 5, [
        {
          evolution: 'URSHIFU',
          form: 'URSHIFU_RAPID_STRIKE',
          candyCost: 200,
          questDisplay: [{ questRequirementTemplateId: 'KUBFU_RAPID_STRIKE_EVOLUTION_QUEST' }],
        },
      ]),
      quest('KUBFU_RAPID_STRIKE_EVOLUTION_QUEST', 'QUEST_COMPLETE_BATTLE', [
        {
          target: 30,
          condition: [
            { type: 'WITH_WIN_BATTLE_STATUS' },
            {
              type: 'WITH_COMBAT_TYPE',
              withCombatType: { combatType: ['COMBAT_TYPE_RAID', 'COMBAT_TYPE_DMAX', 'COMBAT_TYPE_GMAX'] },
            },
            { type: 'WITH_POKEMON_TYPE', withPokemonType: { pokemonType: ['POKEMON_TYPE_WATER'] } },
          ],
        },
      ]),
      settings('V0833_POKEMON_FARFETCHD_GALARIAN', 'FARFETCHD', 3, [
        {
          evolution: 'SIRFETCHD',
          candyCost: 50,
          questDisplay: [{ questRequirementTemplateId: 'SIRFETCHD_EVOLUTION_QUEST' }],
        },
      ]),
      quest('SIRFETCHD_EVOLUTION_QUEST', 'QUEST_LAND_THROW', [
        {
          target: 10,
          condition: [
            {
              type: 'WITH_THROW_TYPE',
              withThrowType: { throwType: 'ACTIVITY_CATCH_EXCELLENT_THROW' },
            },
          ],
        },
      ]),
      settings('V0684_POKEMON_SWIRLIX', 'SWIRLIX', 3, [
        {
          evolution: 'SLURPUFF',
          candyCost: 50,
          questDisplay: [{ questRequirementTemplateId: 'SWIRLIX_EVOLUTION_QUEST' }],
        },
      ]),
      quest('SWIRLIX_EVOLUTION_QUEST', 'QUEST_BUDDY_FEED', [{ target: 25 }]),
      settings('V0682_POKEMON_SPRITZEE', 'SPRITZEE', 3, [
        {
          evolution: 'AROMATISSE',
          candyCost: 50,
          questDisplay: [{ questRequirementTemplateId: 'SPRITZEE_EVOLUTION_QUEST' }],
        },
      ]),
      quest('SPRITZEE_EVOLUTION_QUEST', 'QUEST_USE_INCENSE', [{ target: 1 }]),
      settings('V0903_POKEMON_SNEASLER', 'SNEASLER', 5),
      settings('V0873_POKEMON_FROSMOTH', 'FROSMOTH', 5),
      settings('V0675_POKEMON_PANGORO', 'PANGORO', 5),
      settings('V0979_POKEMON_ANNIHILAPE', 'ANNIHILAPE', 5),
      settings('V0892_POKEMON_URSHIFU_RAPID_STRIKE', 'URSHIFU', 10),
      settings('V0865_POKEMON_SIRFETCHD', 'SIRFETCHD', 3),
      settings('V0685_POKEMON_SLURPUFF', 'SLURPUFF', 3),
      settings('V0683_POKEMON_AROMATISSE', 'AROMATISSE', 3),
      settings('V0718_POKEMON_ZYGARDE_TEN_PERCENT', 'ZYGARDE', 20, [
        {
          evolution: 'ZYGARDE',
          form: 'ZYGARDE_FIFTY_PERCENT',
          evolutionItemRequirement: 'ITEM_BEANS',
          evolutionItemRequirementCost: 50,
        },
      ]),
      settings('V0718_POKEMON_ZYGARDE_FIFTY_PERCENT', 'ZYGARDE', 20, [
        {
          evolution: 'ZYGARDE',
          form: 'ZYGARDE_COMPLETE',
          evolutionItemRequirement: 'ITEM_BEANS',
          evolutionItemRequirementCost: 200,
        },
      ]),
      settings('V0718_POKEMON_ZYGARDE_COMPLETE', 'ZYGARDE', 20),
      settings('V0774_POKEMON_MINIOR', 'MINIOR', 3),
      settings('V0741_POKEMON_ORICORIO_POMPOM', 'ORICORIO', 3),
      settings('V0840_POKEMON_APPLIN', 'APPLIN', 3, [
        { evolution: 'APPLETUN', evolutionItemRequirement: 'ITEM_OTHER_EVOLUTION_STONE_MAPLE_SOUR' },
      ]),
      settings('V0841_POKEMON_APPLETUN', 'APPLETUN', 3),
    ];
    const fixture = extractEvolutionFixture(
      pm,
      pvpoke([
        ['sneasel_hisuian', 215],
        ['sneasler', 903],
        ['snom', 872],
        ['frosmoth', 873],
        ['pancham', 674],
        ['pangoro', 675],
        ['primeape', 57],
        ['annihilape', 979],
        ['kubfu', 891],
        ['urshifu_rapid_strike', 892],
        ['farfetchd_galarian', 83],
        ['sirfetchd', 865],
        ['swirlix', 684],
        ['slurpuff', 685],
        ['spritzee', 682],
        ['aromatisse', 683],
        ['zygarde_10', 718],
        ['zygarde', 718],
        ['zygarde_complete', 718],
        ['minior_core', 774],
        ['oricorio_pom_pom', 741],
        ['applin', 840],
        ['appletun', 841],
      ]),
      {
        '215': 4,
        '718': -1,
        '774': -1,
        '741': 6,
        '83': 4,
      },
    );

    expect(fixture.forms.sneasel_hisuian).toMatchObject({
      buddyKm: 3,
      genderRate: 4,
      evolvesTo: [{ to: 'sneasler', candy: 100, day: true, buddyKm: 7, buddy: true }],
    });
    expect(fixture.forms.snom).toMatchObject({
      buddyKm: 5,
      evolvesTo: [{ to: 'frosmoth', candy: 400, night: true, hearts: 10, buddy: true }],
    });
    expect(fixture.forms.pancham.evolvesTo).toEqual([
      { to: 'pangoro', candy: 50, catchCount: 32, catchTypes: ['dark'] },
    ]);
    expect(fixture.forms.primeape.evolvesTo).toEqual([
      { to: 'annihilape', candy: 100, defeatCount: 30, defeatTypes: ['ghost', 'psychic'] },
    ]);
    expect(fixture.forms.kubfu.evolvesTo).toEqual([
      { to: 'urshifu_rapid_strike', candy: 200, raidWins: 30, raidTypes: ['water'], maxBattles: true },
    ]);
    expect(fixture.forms.farfetchd_galarian.evolvesTo).toEqual([
      { to: 'sirfetchd', candy: 50, excellentThrows: 10 },
    ]);
    expect(fixture.forms.swirlix.evolvesTo).toEqual([
      { to: 'slurpuff', candy: 50, treats: 25, buddy: true },
    ]);
    expect(fixture.forms.spritzee.evolvesTo).toEqual([
      { to: 'aromatisse', candy: 50, incense: 1 },
    ]);
    expect(fixture.forms.zygarde_10).toEqual({
      buddyKm: 20,
      genderRate: -1,
      evolvesTo: [{ to: 'zygarde', item: 'ITEM_ZYGARDE_CELLS', itemCount: 50 }],
    });
    expect(fixture.forms.zygarde.evolvesTo).toEqual([
      { to: 'zygarde_complete', item: 'ITEM_ZYGARDE_CELLS', itemCount: 200 },
    ]);
    expect(fixture.forms.zygarde_complete).toEqual({ buddyKm: 20, genderRate: -1 });
    expect(fixture.forms.minior_core).toEqual({ buddyKm: 3, genderRate: -1 });
    expect(fixture.forms.oricorio_pom_pom).toEqual({ buddyKm: 3, genderRate: 6 });
    expect(fixture.forms.applin.evolvesTo).toEqual([
      { to: 'appletun', item: 'ITEM_SWEET_APPLE' },
    ]);
  });

  it('marks unknown quests as special and rejects unknown item codes', () => {
    const base = pvpoke([
      ['a', 1],
      ['b', 2],
    ]);
    const special = extractEvolutionFixture(
      [
        settings('V0001_POKEMON_A', 'A', 3, [
          {
            evolution: 'B',
            questDisplay: [{ questRequirementTemplateId: 'MYSTERY_QUEST' }],
          },
        ]),
        quest('MYSTERY_QUEST', 'QUEST_UNKNOWN', [{ target: 5 }]),
      ],
      base,
      {},
    );
    expect(special.forms.a.evolvesTo).toEqual([{ to: 'b', special: true }]);

    expect(() =>
      extractEvolutionFixture(
        [
          settings('V0001_POKEMON_A', 'A', 3, [
            { evolution: 'B', evolutionItemRequirement: 'ITEM_MYSTERY' },
          ]),
        ],
        base,
        {},
      ),
    ).toThrow(/Unmapped evolution item or lure codes: ITEM_MYSTERY/);
  });
});

describe('evolution bundle validation', () => {
  const form = {
    id: 'a',
    speciesId: 'a',
    dex: 1,
    nameEn: 'A',
    nameJa: 'A',
    type1: 'normal' as const,
    type2: null,
    base: { atk: 100, def: 100, sta: 100 },
    isShadow: false,
    isMega: false,
    isPrimal: false,
    released: true,
    fastMoves: [],
    chargedMoves: [],
  };
  const bundle = (evolvesTo: NonNullable<Catalogue['forms'][number]['evolvesTo']>): Catalogue => ({
    meta: {
      schemaVersion: 1,
      version: 'test',
      builtAt: 0,
      oldestSourceAt: 0,
      sources: [],
      counts: { forms: 2, moves: 0, bosses: 0, events: 0, cups: 0 },
    },
    forms: [{ ...form, evolvesTo }, { ...form, id: 'b', speciesId: 'b' }],
    moves: [],
    bosses: [],
    events: [],
    cups: [],
  });

  it('rejects unmapped items, bad counts and invalid type lists', () => {
    const errors = validateBundle(
      bundle([
        {
          to: 'b',
          item: 'ITEM_MYSTERY',
          lure: 'ITEM_LURE_MYSTERY',
          hearts: 0,
          excellentThrows: 1.5,
          catchTypes: ['not-a-type' as TypeName],
          defeatTypes: [],
        },
      ]),
    );
    expect(errors.join('\n')).toContain('unmapped item ITEM_MYSTERY');
    expect(errors.join('\n')).toContain('unmapped lure ITEM_LURE_MYSTERY');
    expect(errors.join('\n')).toContain('invalid hearts');
    expect(errors.join('\n')).toContain('invalid excellentThrows');
    expect(errors.join('\n')).toContain('invalid catchTypes');
    expect(errors.join('\n')).toContain('invalid defeatTypes');
  });

  it('accepts known items and valid typed requirements', () => {
    const good = bundle([
      {
        to: 'b',
        candy: 25,
        item: 'ITEM_ZYGARDE_CELLS',
        itemCount: 50,
        hearts: 10,
        treats: 25,
        incense: 1,
        catchCount: 32,
        catchTypes: ['dark'],
        defeatCount: 30,
        defeatTypes: ['ghost', 'psychic'],
        raidWins: 30,
        raidTypes: ['water'],
        maxBattles: true,
        excellentThrows: 10,
      },
    ]);
    expect(validateBundle(good)).toEqual([]);
  });
});
