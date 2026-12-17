// @vitest-environment happy-dom
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cpAtLevel, type Catalogue, type Form, type Move } from '@pt/engine';
import bundleJson from '../assets/bundle.v1.json';
import { DexEntryScreen } from '../src/screens/dex-entry';
import { defaultSettings } from '../src/settings';
import { genderRatioLabel } from '../src/evolution-copy';

const appState = vi.hoisted(() => ({ current: null as Record<string, unknown> | null }));
const navState = vi.hoisted(() => ({ current: null as Record<string, unknown> | null }));

vi.mock('react-native', async () => await import('react-native-web'));
vi.mock('../src/store', () => ({ useApp: () => appState.current }));
vi.mock('../src/navigation', () => ({ useNav: () => navState.current }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const bundle = bundleJson as unknown as Catalogue;
const forms = new Map<string, Form>(bundle.forms.map((form) => [form.id, form]));
const moves = new Map<string, Move>(bundle.moves.map((move) => [move.id, move]));
const NOW = Date.UTC(2026, 11, 17, 12);
const DEX = 150;

let root: Root | null = null;
let container: HTMLElement | null = null;

beforeEach(() => {
  appState.current = {
    bundle,
    box: [],
    moves,
    settings: defaultSettings(),
    setSetting: vi.fn(),
    showNotice: vi.fn(),
    tr: (en: string) => en,
    language: 'en',
    now: NOW,
  };
  navState.current = {
    route: { name: 'dexEntry', key: `dex:${DEX}`, dex: DEX },
    back: vi.fn(),
    push: vi.fn(),
  };
});

afterEach(() => {
  act(() => root?.unmount());
  container?.remove();
  root = null;
  container = null;
});

describe('Dex entry max CP', () => {
  it('shows max CP at L40/L50 and raid catch CP ranges', async () => {
    const primary = bundle.forms.find((form) => form.dex === DEX && form.released);
    expect(primary).toBeTruthy();
    container = document.createElement('div');
    document.body.append(container);
    root = createRoot(container);
    await act(async () => {
      root?.render(<DexEntryScreen />);
    });

    const text = container.textContent ?? '';
    const max40 = cpAtLevel(primary!, { atk: 15, def: 15, sta: 15 }, 80);
    const max50 = cpAtLevel(primary!, { atk: 15, def: 15, sta: 15 }, 100);
    const catchMin = cpAtLevel(primary!, { atk: 10, def: 10, sta: 10 }, 40);
    const catchMax = cpAtLevel(primary!, { atk: 15, def: 15, sta: 15 }, 40);
    expect(text).toContain('MAX CP L40');
    expect(text).toContain('MAX CP L50');
    expect(text).toContain(String(max40));
    expect(text).toContain(String(max50));
    expect(text).toContain(`Raid catch CP at L20: ${catchMin}–${catchMax}`);
    expect(text).toContain('Buddy distance 20 km');
    expect(text).toContain('Genderless');
    expect(text).toContain('EVOLUTION FAMILY');
    expect(text).toContain('This species does not evolve.');
  });

  it('shows the evolution tree, CP preview and species traits for Bulbasaur', async () => {
    navState.current = {
      route: { name: 'dexEntry', key: 'dex:1', dex: 1 },
      back: vi.fn(),
      push: vi.fn(),
    };
    container = document.createElement('div');
    document.body.append(container);
    root = createRoot(container);
    await act(async () => {
      root?.render(<DexEntryScreen />);
    });
    const text = container.textContent ?? '';
    const perfect = { atk: 15, def: 15, sta: 15 };
    expect(text).toContain('EVOLUTION FAMILY');
    expect(text).toContain('Bulbasaur · Current');
    expect(text).toContain('Ivysaur');
    expect(text).toContain('Venusaur');
    expect(text).toContain('25 Candy');
    expect(text).toContain('100 Candy');
    expect(text).toContain(`CP L40 ${cpAtLevel(forms.get('ivysaur')!, perfect, 80)}`);
    expect(text).toContain(`CP L40 ${cpAtLevel(forms.get('venusaur')!, perfect, 80)}`);
    expect(text).toContain('Buddy distance 3 km');
    expect(text).toContain(genderRatioLabel(1, 'en'));
  });

  it('shows Zygarde 10% traits, Zygarde Cells and the full family tree', async () => {
    navState.current = {
      route: { name: 'dexEntry', key: 'dex:718', dex: 718 },
      back: vi.fn(),
      push: vi.fn(),
    };
    container = document.createElement('div');
    document.body.append(container);
    root = createRoot(container);
    await act(async () => {
      root?.render(<DexEntryScreen />);
    });
    const text = container.textContent ?? '';
    expect(text).toContain('EVOLUTION FAMILY');
    expect(text).toContain('Zygarde (10% Forme) · Current');
    expect(text).toContain('Zygarde (50% Forme)');
    expect(text).toContain('Zygarde (Complete Forme)');
    expect(text).toContain('50 Zygarde Cells');
    expect(text).toContain('200 Zygarde Cells');
    expect(text).toContain('Buddy distance 20 km');
    expect(text).toContain('Genderless');
  });
});
