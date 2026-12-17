import { describe, expect, it } from 'vitest';
import {
  cpAtLevel,
  evolutionFamily,
  evolutionTargets,
  evolutionTraits,
  type Form,
} from '../src/index.js';
import { bundle, forms } from './helpers.js';

function form(id: string): Form {
  const found = forms.get(id);
  if (!found) throw new Error(`missing form ${id}`);
  return found;
}

describe('evolution data', () => {
  it('keeps buddy distance, gender ratio and candy branches in the bundle', () => {
    const bulbasaur = form('bulbasaur');
    expect(bulbasaur.buddyKm).toBe(3);
    expect(bulbasaur.genderRate).toBe(1);
    expect(bulbasaur.evolvesTo).toEqual([{ to: 'ivysaur', candy: 25 }]);
    expect(form('ivysaur').evolvesTo).toEqual([{ to: 'venusaur', candy: 100 }]);
    expect(form('venusaur').evolvesTo).toBeUndefined();
    expect(form('nidoran_female').genderRate).toBe(8);
    expect(form('nidoran_male').genderRate).toBe(0);
    expect(form('gimmighoul').genderRate).toBe(-1);
  });

  it('walks the whole family from any member and keeps Eevee branch conditions', () => {
    const family = evolutionFamily(bundle.forms, 'ivysaur');
    expect(family?.root.id).toBe('bulbasaur');
    expect(family?.nodes.map((node) => [node.form.id, node.depth, node.step?.candy ?? null])).toEqual([
      ['bulbasaur', 0, null],
      ['ivysaur', 1, 25],
      ['venusaur', 2, 100],
    ]);

    const eevee = evolutionFamily(bundle.forms, 'eevee');
    expect(eevee?.nodes).toHaveLength(9);
    const espeon = eevee?.nodes.find((node) => node.form.id === 'espeon')?.step;
    expect(espeon).toMatchObject({ candy: 25, buddyKm: 10, buddy: true, day: true });
    const leafeon = eevee?.nodes.find((node) => node.form.id === 'leafeon')?.step;
    expect(leafeon?.lure).toBe('ITEM_TROY_DISK_MOSSY');
    const sylveon = eevee?.nodes.find((node) => node.form.id === 'sylveon')?.step;
    expect(sylveon).toMatchObject({ candy: 25, buddy: true, hearts: 70 });
  });

  it('maps regional branches and item stacks without inventing targets', () => {
    const alolan = evolutionTargets(bundle.forms, form('sandshrew_alolan'));
    expect(alolan.map((entry) => [entry.form.id, entry.step.candy])).toEqual([['sandslash_alolan', 50]]);
    expect(evolutionTargets(bundle.forms, form('raichu_alolan'))).toEqual([]);
    expect(form('applin').evolvesTo?.map((step) => [step.to, step.item, step.itemCount])).toEqual([
      ['appletun', 'ITEM_SWEET_APPLE', 20],
      ['flapple', 'ITEM_TART_APPLE', 20],
      ['dipplin', 'ITEM_SYRUPY_APPLE', 20],
    ]);
    expect(form('machoke').evolvesTo).toEqual([{ to: 'machamp', candy: 100, trade: true }]);
  });

  it('inherits species traits on shadow forms and computes evolution CP with the same IVs', () => {
    expect(evolutionTraits(bundle.forms, form('bulbasaur_shadow'))).toEqual({ buddyKm: 3, genderRate: 1 });
    const ivs = { atk: 15, def: 14, sta: 13 };
    expect(cpAtLevel(form('ivysaur'), ivs, 51)).toBeGreaterThan(cpAtLevel(form('bulbasaur'), ivs, 51));
  });

  it('keeps quest conditions, Zygarde cells and special form aliases', () => {
    expect(form('sneasel_hisuian').evolvesTo).toContainEqual({
      to: 'sneasler',
      candy: 100,
      day: true,
      buddyKm: 7,
      buddy: true,
    });
    expect(form('snom').evolvesTo).toContainEqual({
      to: 'frosmoth',
      candy: 400,
      night: true,
      hearts: 10,
      buddy: true,
    });
    expect(form('pancham').evolvesTo).toEqual([
      { to: 'pangoro', candy: 50, catchCount: 32, catchTypes: ['dark'] },
    ]);
    expect(form('primeape').evolvesTo).toEqual([
      { to: 'annihilape', candy: 100, defeatCount: 30, defeatTypes: ['ghost', 'psychic'] },
    ]);
    expect(form('farfetchd_galarian').evolvesTo).toEqual([
      { to: 'sirfetchd', candy: 50, excellentThrows: 10 },
    ]);
    expect(form('kubfu').evolvesTo?.[0]).toMatchObject({
      raidWins: 30,
      raidTypes: ['dark'],
      maxBattles: true,
    });
    expect(form('zygarde_10').evolvesTo).toEqual([
      { to: 'zygarde', item: 'ITEM_ZYGARDE_CELLS', itemCount: 50 },
    ]);
    expect(form('zygarde').evolvesTo).toEqual([
      { to: 'zygarde_complete', item: 'ITEM_ZYGARDE_CELLS', itemCount: 200 },
    ]);
    expect(evolutionFamily(bundle.forms, 'zygarde_10')?.nodes.map((node) => node.form.id)).toEqual([
      'zygarde_10',
      'zygarde',
      'zygarde_complete',
    ]);
    expect(evolutionTraits(bundle.forms, form('zygarde_10'))).toEqual({ buddyKm: 20, genderRate: -1 });
    expect(form('minior_core')).toMatchObject({ buddyKm: 3, genderRate: -1 });
    expect(form('oricorio_pom_pom')).toMatchObject({ buddyKm: 3, genderRate: 6 });
    expect(form('sliggoo_hisuian')).toMatchObject({ buddyKm: 5, genderRate: 4 });
    expect(evolutionTraits(bundle.forms, form('bulbasaur_shadow'))).toEqual({ buddyKm: 3, genderRate: 1 });
  });

  it('returns null for an unknown form', () => {
    expect(evolutionFamily(bundle.forms, 'not-a-form')).toBeNull();
  });
});
