import { describe, expect, it } from 'vitest';
import { buildParty, moveCycle, partyToText, presetConfig, timeToWin } from '../src/index.js';
import { demoBox } from '../../data/src/fixtures.js';
import { bundle, forms, moves, owned } from './helpers.js';
import type { OwnedPokemon, PartyMode, PartyPresetId } from '../src/index.js';

const boss = bundle.bosses.find((b) => b.formId === 'mewtwo' && b.kind === 'normal')!;
const catalogue = { forms, moves };
const now = Date.UTC(2026, 11, 1, 12);
const presets: PartyPresetId[] = ['solo', 'duo', 'party_of_3', 'remote_lobby_of_6', 'raid_hour_crowd'];
const modes: PartyMode[] = ['max_dps', 'max_tdo', 'survive_clock', 'cheapest', 'keep_one_each'];

describe('party builder', () => {
  it('builds a usable party for every preset and every mode', () => {
    const box = demoBox(now);
    for (const preset of presets) {
      for (const mode of modes) {
        const result = buildParty({
          box,
          boss,
          config: presetConfig(preset, {}, 'windy', mode),
          catalogue,
          now,
        });
        expect(result.slots.length).toBe(6);
        expect(result.partyDps).toBeGreaterThan(0);
        expect(result.partyTdo).toBeGreaterThan(0);
        expect(result.slots.every((s) => s.dps > 0 && s.tdo > 0)).toBe(true);
        expect(result.slots.reduce((sum, s) => sum + s.damageShare, 0)).toBeGreaterThan(99);
        expect(result.configSentence).toMatch(/player/);
        expect(result.verdict.headline.length).toBeGreaterThan(0);
        expect(result.verdict.advice.length).toBeGreaterThan(0);
      }
    }
  });

  it('is deterministic: the same input produces byte-identical output', () => {
    const box = demoBox(now);
    const config = presetConfig('party_of_3', {}, 'rainy');
    const a = buildParty({ box, boss, config, catalogue, now });
    const b = buildParty({ box, boss, config, catalogue, now });
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });

  it('respects keep one of each at the species level', () => {
    const box: OwnedPokemon[] = [
      ...Array.from({ length: 4 }, (_, i) => owned({ formId: 'garchomp', id: `g${i}` })),
      ...Array.from({ length: 4 }, (_, i) => owned({ formId: 'mewtwo', id: `m${i}` })),
      ...Array.from({ length: 4 }, (_, i) => owned({ formId: 'rayquaza', id: `r${i}` })),
      ...Array.from({ length: 1 }, (_, i) => owned({ formId: 'kyogre', id: `k${i}` })),
      ...Array.from({ length: 1 }, (_, i) => owned({ formId: 'groudon', id: `gd${i}` })),
      ...Array.from({ length: 1 }, (_, i) => owned({ formId: 'machamp', id: `mc${i}` })),
    ];
    for (const mon of box) {
      const form = forms.get(mon.formId)!;
      mon.fastMove = form.fastMoves[0] ?? null;
      mon.chargedMove = form.chargedMoves[0] ?? null;
    }
    const result = buildParty({
      box,
      boss,
      config: presetConfig('party_of_3', {}, 'none', 'keep_one_each'),
      catalogue,
      now,
    });
    const species = result.slots.map((s) => forms.get(s.formId)!.speciesId);
    expect(new Set(species).size).toBe(species.length);
  });

  it('refuses to pretend a short party is complete', () => {
    const box = demoBox(now).slice(0, 3);
    const result = buildParty({ box, boss, config: presetConfig('solo'), catalogue, now });
    expect(result.slots.length).toBe(3);
    expect(result.warnings.join(' ')).toMatch(/only 3 usable/i);
    expect(['will_faint', 'short', 'tight', 'comfortable']).toContain(result.verdict.label);
  });

  it('drops a mega boost when one has already been used, and says why', () => {
    const box = demoBox(now);
    const result = buildParty({
      box,
      boss,
      config: presetConfig('party_of_3', { megaFormId: 'charizard_mega_y', megaAlreadyUsed: true }),
      catalogue,
      now,
    });
    expect(result.warnings.join(' ')).toMatch(/mega has already been used/i);
  });

  it('exports an ordered six-line list for the in-game party screen', () => {
    const result = buildParty({ box: demoBox(now), boss, config: presetConfig('party_of_3'), catalogue, now });
    const text = partyToText(result, catalogue);
    const lines = text.split('\n');
    expect(lines).toHaveLength(6);
    expect(lines[0]!.startsWith('1. ')).toBe(true);
    expect(text).toContain('/');
  });

  it('handles an empty box without crashing or inventing a party', () => {
    const result = buildParty({ box: [], boss, config: presetConfig('solo'), catalogue, now });
    expect(result.slots).toEqual([]);
    expect(result.verdict.label).toBe('will_faint');
    expect(result.verdict.advice.length).toBeGreaterThan(0);
  });

  it('meets the 150 ms p95 budget on a 2,000-Pokémon box', () => {
    const demo = demoBox(now);
    const box = Array.from({ length: 2000 }, (_, i) => ({ ...demo[i % demo.length]!, id: `perf-${i}` }));
    const config = presetConfig('party_of_3', {}, 'windy');
    buildParty({ box, boss, config, catalogue, now });
    const timings: number[] = [];
    for (let i = 0; i < 30; i++) {
      const start = performance.now();
      buildParty({ box, boss, config, catalogue, now });
      timings.push(performance.now() - start);
    }
    const p95 = [...timings].sort((a, b) => a - b)[28]!;
    expect(p95).toBeLessThan(150);
  });

  it('evaluates 10,000 cycles and times-to-win inside the Rust trigger budget', () => {
    const fast = moves.get('DRAGON_TAIL')!;
    const charged = moves.get('OUTRAGE')!;
    const started = performance.now();
    for (let i = 0; i < 10_000; i++) moveCycle(fast, charged, 200, 180, [1.2], [1.2], true, 3);
    for (let i = 0; i < 10_000; i++) timeToWin(15000, 45, 900, 3);
    expect(performance.now() - started).toBeLessThan(1500);
  });
});
