// @vitest-environment happy-dom
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  EMPTY_FLAGS,
  cpAtLevel,
  type Catalogue,
  type Form,
  type Move,
  type OwnedPokemon,
} from '@pt/engine';
import bundleJson from '../assets/bundle.v1.json';
import { PokemonScreen } from '../src/screens/box';
import { defaultSettings } from '../src/settings';

const appState = vi.hoisted(() => ({ current: null as Record<string, unknown> | null }));
const navState = vi.hoisted(() => ({ current: null as Record<string, unknown> | null }));

vi.mock('react-native', async () => await import('react-native-web'));
vi.mock('../src/store', () => ({ useApp: () => appState.current }));
vi.mock('../src/navigation', () => ({ useNav: () => navState.current }));
vi.mock('../src/platform/confirm', () => ({ confirmAction: vi.fn(async () => true) }));
vi.mock('../src/platform/clipboard', () => ({ copyText: vi.fn(async () => true) }));
vi.mock('../src/platform/download', () => ({ downloadText: vi.fn(() => true) }));
vi.mock('../src/platform/share-file', () => ({ shareFile: vi.fn(async () => false) }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const bundle = bundleJson as unknown as Catalogue;
const forms = new Map<string, Form>(bundle.forms.map((form) => [form.id, form]));
const moves = new Map<string, Move>(bundle.moves.map((move) => [move.id, move]));
let root: Root | null = null;
let container: HTMLElement | null = null;

function owned(id: string, formId: string, overrides: Partial<OwnedPokemon> = {}): OwnedPokemon {
  const form = forms.get(formId)!;
  const ivs = { atk: 15, def: 14, sta: 13 };
  return {
    id,
    formId,
    nickname: null,
    cp: cpAtLevel(form, ivs, 51),
    levelX2: 51,
    ivAtk: ivs.atk,
    ivDef: ivs.def,
    ivSta: ivs.sta,
    fastMove: null,
    chargedMove: null,
    caughtAt: 1,
    flags: { ...EMPTY_FLAGS },
    tags: [],
    notes: null,
    scanId: null,
    thumbnailUri: null,
    createdAt: 100,
    updatedAt: 100,
    deletedAt: null,
    ...overrides,
  };
}

beforeEach(() => {
  appState.current = {
    box: [],
    forms,
    moves,
    settings: defaultSettings(),
    language: 'en',
    pro: false,
    tr: (en: string) => en,
    showNotice: vi.fn(),
    setSetting: vi.fn(),
    savePokemon: vi.fn(async () => {}),
    renamePokemonMany: vi.fn(async () => 0),
    transferPokemon: vi.fn(async () => {}),
    ranksFor: vi.fn(() => ({ great: null, ultra: null, master: null })),
    triageFor: vi.fn(() => null),
    speciesCountFor: vi.fn(() => 1),
  };
});

afterEach(() => {
  act(() => root?.unmount());
  container?.remove();
  root = null;
  container = null;
});

async function renderPokemon(mon: OwnedPokemon) {
  appState.current = { ...(appState.current ?? {}), box: [mon] };
  navState.current = {
    route: { name: 'pokemon', key: `pokemon:${mon.id}`, pokemonId: mon.id },
    back: vi.fn(),
    push: vi.fn(),
    openIvLab: vi.fn(),
  };
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  await act(async () => {
    root?.render(<PokemonScreen />);
  });
  return container.textContent ?? '';
}

describe('Pokémon evolution preview', () => {
  it('previews evolution CP with the same IVs and level plus the candy and condition', async () => {
    const mon = owned('mon-bulba', 'bulbasaur');
    const text = await renderPokemon(mon);
    const ivysaur = forms.get('ivysaur')!;
    const expectedCp = cpAtLevel(ivysaur, { atk: 15, def: 14, sta: 13 }, 51);
    expect(text).toContain('EVOLUTION PREVIEW');
    expect(text).toContain('Ivysaur');
    expect(text).toContain(`CP ${expectedCp} · L25.5 · same IVs`);
    expect(text).toContain('25 Candy');
    expect(text).toContain('Buddy distance 3 km');
    expect(text).toContain('87.5% male · 12.5% female');
  });

  it('shows branch conditions for Eevee', async () => {
    const text = await renderPokemon(owned('mon-eevee', 'eevee'));
    expect(text).toContain('EVOLUTION PREVIEW');
    expect(text).toContain('Vaporeon');
    expect(text).toContain('Espeon');
    expect(text).toContain('Walk 10 km as Buddy · Day');
    expect(text).toContain('Mossy Lure');
    expect(text).toContain('Earn 70 Buddy hearts');
    expect(text).not.toContain('Special condition');
  });

  it('shows quest conditions and shadow evolution targets', async () => {
    const sneaselText = await renderPokemon(owned('mon-sneasel', 'sneasel_hisuian'));
    expect(sneaselText).toContain('Sneasler');
    expect(sneaselText).toContain('100 Candy · Walk 7 km as Buddy · Day');

    const shadowText = await renderPokemon(owned('mon-shadow-bulba', 'bulbasaur_shadow'));
    expect(shadowText).toContain('EVOLUTION PREVIEW');
    expect(shadowText).toContain('Ivysaur (Shadow)');
    expect(shadowText).toContain('25 Candy');
  });

  it('marks a final evolution and hides the card for a single-stage species', async () => {
    const finalText = await renderPokemon(owned('mon-saur', 'venusaur'));
    expect(finalText).toContain('EVOLUTION PREVIEW');
    expect(finalText).toContain('Final evolution.');
    const singleText = await renderPokemon(owned('mon-tauros', 'tauros'));
    expect(singleText).not.toContain('EVOLUTION PREVIEW');
  });
});
