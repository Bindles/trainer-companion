// @vitest-environment happy-dom
/**
 * Screen wiring for Pro box history and the edited Box/Pokémon paths these
 * changes touch: the empty-Box recovery card, edit draft sync after Undo, Box
 * rows, bulk tagging, bulk transfer, batch rename, notes and transfer prompts.
 * These render the real screens.
 */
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
import type { BoxHistoryEntry } from '../src/box-history';
import { confirmAction } from '../src/platform/confirm';
import { defaultSettings } from '../src/settings';
import { BoxScreen, PokemonScreen } from '../src/screens/box';

const appState = vi.hoisted(() => ({
  current: null as Record<string, unknown> | null,
  rerender: null as (() => void) | null,
}));
const navState = vi.hoisted(() => ({ current: null as Record<string, unknown> | null }));

vi.mock('react-native', async () => await import('react-native-web'));
vi.mock('../src/store', () => ({ useApp: () => appState.current }));
vi.mock('../src/navigation', () => ({ useNav: () => navState.current }));
vi.mock('../src/platform/confirm', () => ({ confirmAction: vi.fn(async () => true) }));
vi.mock('../src/platform/clipboard', () => ({ copyText: vi.fn(async () => true) }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const bundle = bundleJson as unknown as Catalogue;
const forms = new Map<string, Form>(bundle.forms.map((form) => [form.id, form]));
const moves = new Map<string, Move>(bundle.moves.map((move) => [move.id, move]));
const garchomp = forms.get('garchomp')!;
const NOW = Date.UTC(2026, 11, 15, 12, 0);

function mon(overrides: Partial<OwnedPokemon> = {}): OwnedPokemon {
  const ivs = { atk: 15, def: 14, sta: 13 };
  return {
    id: 'mon-1',
    formId: 'garchomp',
    nickname: null,
    cp: cpAtLevel(garchomp, ivs, 40),
    levelX2: 40,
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

function context(overrides: Record<string, unknown> = {}) {
  return {
    box: [] as OwnedPokemon[],
    boxHistory: [] as BoxHistoryEntry[],
    forms,
    moves,
    settings: defaultSettings(),
    language: 'en' as const,
    pro: true,
    tr: (en: string) => en,
    showNotice: vi.fn(),
    setSetting: vi.fn(),
    savePokemon: vi.fn(async () => {}),
    savePokemons: vi.fn(async () => {}),
    renamePokemonMany: vi.fn(async () => 0),
    transferPokemon: vi.fn(async () => {}),
    transferPokemons: vi.fn(async () => {}),
    undoBoxHistory: vi.fn(async () => null),
    bestRankFor: vi.fn(() => null),
    ranksFor: vi.fn(() => ({ great: null, ultra: null, master: null })),
    triageFor: vi.fn(() => null),
    speciesCountFor: vi.fn(() => 1),
    ...overrides,
  };
}

function Host({ screen }: { screen: 'box' | 'pokemon' }) {
  const [, setTick] = React.useState(0);
  appState.rerender = () => setTick((tick) => tick + 1);
  return screen === 'box' ? <BoxScreen /> : <PokemonScreen />;
}

let root: Root | null = null;
let container: HTMLElement | null = null;

async function render(element: React.ReactElement) {
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  await act(async () => {
    root?.render(element);
  });
}

async function rerender() {
  await act(async () => {
    appState.rerender?.();
  });
}

async function clickButton(label: string) {
  const button = [...(container?.querySelectorAll('button, [role="button"]') ?? [])].find(
    (entry) => entry.textContent?.trim() === label || entry.getAttribute('aria-label') === label,
  ) as HTMLElement | undefined;
  expect(button, `button ${label}`).toBeTruthy();
  await act(async () => {
    button?.click();
  });
}

async function clickRow(prefix: string, index = 0) {
  const rows = [...(container?.querySelectorAll(`[aria-label^="${prefix}"]`) ?? [])] as HTMLElement[];
  expect(rows[index], `row ${prefix} ${index}`).toBeTruthy();
  await act(async () => {
    rows[index]?.click();
  });
}

async function typeInto(selector: string, value: string) {
  const input = container?.querySelector(selector) as HTMLInputElement | HTMLTextAreaElement | undefined;
  expect(input, selector).toBeTruthy();
  await act(async () => {
    const proto = input!.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, 'value')?.set?.call(input, value);
    input!.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

beforeEach(() => {
  appState.rerender = null;
  navState.current = {
    route: { name: 'box', key: 'box' },
    back: vi.fn(),
    push: vi.fn(),
    openScan: vi.fn(),
    selectTab: vi.fn(),
    openIvLab: vi.fn(),
  };
});

afterEach(() => {
  act(() => root?.unmount());
  container?.remove();
  root = null;
  container = null;
});

describe('box history screen wiring', () => {
  it('shows the recovery card and Undo on an empty Pro Box after a transfer', async () => {
    const transferred = mon();
    const entry: BoxHistoryEntry = {
      id: 't1',
      at: NOW,
      kind: 'transfer',
      items: [{ pokemonId: transferred.id, before: transferred, after: null }],
    };
    const undoBoxHistory = vi.fn(async () => entry);
    appState.current = context({ box: [], boxHistory: [entry], undoBoxHistory });

    await render(<Host screen="box" />);
    expect(container?.textContent).toContain('Your box is empty');
    expect(container?.textContent).toContain('Transferred Garchomp');

    await clickButton('Undo');
    expect(undoBoxHistory).toHaveBeenCalledTimes(1);
    expect(appState.current?.showNotice).toHaveBeenCalledWith('Last change undone.', 'success');
  });

  it('shows the Pro offer on an empty Box for free trainers', async () => {
    appState.current = context({ box: [], pro: false });
    await render(<Host screen="box" />);
    expect(container?.textContent).toContain('Your box is empty');
    expect(container?.textContent).toContain('Box history and undo');

    await clickButton('See Pro');
    expect(navState.current?.push).toHaveBeenCalledWith(expect.objectContaining({ name: 'pro' }));
  });

  it('syncs the Pokémon edit draft after an Undo so saving keeps the restored IVs', async () => {
    const initial = mon();
    const savedCalls: OwnedPokemon[] = [];
    const savePokemon = vi.fn(async (next: OwnedPokemon) => {
      savedCalls.push(next);
    });
    appState.current = context({ box: [initial], savePokemon });
    navState.current = {
      ...(navState.current ?? {}),
      route: { name: 'pokemon', pokemonId: initial.id },
    };

    await render(<Host screen="pokemon" />);
    await clickButton('Edit');
    await clickButton('Decrease ATK');
    await clickButton('Shiny');
    await clickButton('Shadow');
    await clickButton('Save changes');
    expect(savedCalls).toHaveLength(1);
    const saved = savedCalls[0]!;
    expect(saved.ivAtk).toBe(14);
    expect(saved.flags).toMatchObject({ shiny: true, shadow: true, purified: false });

    const editEntry: BoxHistoryEntry = {
      id: 'e1',
      at: NOW,
      kind: 'edit',
      items: [{ pokemonId: initial.id, before: initial, after: saved }],
    };
    const undoBoxHistory = vi.fn(async () => {
      appState.current = context({ box: [initial], savePokemon, undoBoxHistory });
      return editEntry;
    });
    appState.current = context({
      box: [saved],
      boxHistory: [editEntry],
      savePokemon,
      undoBoxHistory,
    });
    await rerender();
    expect(container?.textContent).toContain('Pokémon history');
    expect(container?.textContent).toContain('Edited Garchomp');

    await clickButton('Undo');
    expect(undoBoxHistory).toHaveBeenCalledTimes(1);
    await rerender();

    await clickButton('Edit');
    await clickButton('Save changes');
    expect(savedCalls).toHaveLength(2);
    expect(savedCalls[1]!.ivAtk).toBe(15);
    expect(savedCalls[1]!.cp).toBe(initial.cp);
  });

  it('hides the history card and Undo while the edit form is open', async () => {
    const initial = mon();
    const edited = mon({ ivAtk: 14, updatedAt: 300 });
    const editEntry: BoxHistoryEntry = {
      id: 'e1',
      at: NOW,
      kind: 'edit',
      items: [{ pokemonId: initial.id, before: initial, after: edited }],
    };
    const undoBoxHistory = vi.fn(async () => editEntry);
    appState.current = context({ box: [edited], boxHistory: [editEntry], undoBoxHistory });
    navState.current = {
      ...(navState.current ?? {}),
      route: { name: 'pokemon', pokemonId: initial.id },
    };

    await render(<Host screen="pokemon" />);
    expect(container?.textContent).toContain('Pokémon history');
    await clickButton('Edit');
    expect(container?.textContent).not.toContain('Pokémon history');
    expect([...(container?.querySelectorAll('button') ?? [])].some((button) => button.textContent?.trim() === 'Undo')).toBe(false);
    await clickButton('Cancel');
    expect(container?.textContent).toContain('Pokémon history');
    await clickButton('Undo');
    expect(undoBoxHistory).toHaveBeenCalledTimes(1);
  });

  it('renders Box rows, filters, bulk tagging, bulk transfer and batch rename', async () => {
    const first = mon({ id: 'a', createdAt: 10 });
    const second = mon({ id: 'b', createdAt: 20, flags: { ...EMPTY_FLAGS, shiny: true } });
    const edited = mon({ id: 'b', ivAtk: 14, updatedAt: 200 });
    const history: BoxHistoryEntry = {
      id: 'e1',
      at: NOW,
      kind: 'edit',
      items: [{ pokemonId: second.id, before: second, after: edited }],
    };
    const savePokemons = vi.fn(async () => {});
    const transferPokemons = vi.fn(async () => {});
    const renamePokemonMany = vi.fn(async () => 2);
    const setSetting = vi.fn();
    appState.current = context({
      box: [second, first],
      boxHistory: [history],
      savePokemons,
      transferPokemons,
      renamePokemonMany,
      setSetting,
    });

    await render(<Host screen="box" />);
    expect(container?.textContent).toContain('Box history');
    expect(container?.textContent).toContain('Edited Garchomp');
    expect(container?.textContent).toContain('2 shown');

    await clickRow('Garchomp CP');
    expect(navState.current?.push).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'pokemon', pokemonId: 'b' }),
    );

    await clickButton('Shiny');
    expect(container?.textContent).toContain('1 shown');
    await clickButton('All');
    expect(container?.textContent).toContain('2 shown');

    await clickButton('Select');
    await clickButton('SELECT ALL SHOWN');
    expect(container?.textContent).toContain('2 selected · 2 safe to transfer');
    await clickRow('Garchomp CP', 0);
    expect(container?.textContent).toContain('1 selected');
    await clickRow('Garchomp CP', 0);
    expect(container?.textContent).toContain('2 selected · 2 safe to transfer');
    await typeInto('input[placeholder="tag name"]', 'raid');
    await clickButton('Tag');
    expect(savePokemons).toHaveBeenCalledWith(
      expect.arrayContaining([
        expect.objectContaining({ id: 'a', tags: ['raid'] }),
        expect.objectContaining({ id: 'b', tags: ['raid'] }),
      ]),
    );
    expect(appState.current?.showNotice).toHaveBeenCalledWith('Tagged 2.', 'success');

    await clickButton('SELECT ALL SHOWN');
    await clickButton('Transfer');
    expect(confirmAction).toHaveBeenCalledWith(
      'Transfer selected?',
      '2 will be removed from this device. This cannot be undone unless you have a backup or Pro box history.',
      'Transfer',
    );
    expect(transferPokemons).toHaveBeenCalledWith(expect.arrayContaining(['a', 'b']));
    expect(appState.current?.showNotice).toHaveBeenCalledWith('Transferred 2.', 'success');

    await clickButton('Batch rename');
    expect(container?.textContent).toContain('Auto naming');
    expect(container?.textContent).toContain('PREVIEW');
    await clickButton('Apply to 2');
    expect(renamePokemonMany).toHaveBeenCalledWith(
      expect.arrayContaining([expect.objectContaining({ id: 'a' }), expect.objectContaining({ id: 'b' })]),
      expect.any(String),
    );
    expect(setSetting).toHaveBeenCalledWith('naming', expect.objectContaining({ format: expect.any(String) }));
    expect(appState.current?.showNotice).toHaveBeenCalledWith('Named 2 Pokémon.', 'success');
  });

  it('clears an empty Box search and restores the rows', async () => {
    const first = mon({ id: 'a', createdAt: 10 });
    const second = mon({ id: 'b', createdAt: 20 });
    appState.current = context({ box: [second, first] });

    await render(<Host screen="box" />);
    await typeInto('input[placeholder="iv>90  tag:trade  !lucky  #150"]', 'zzz-no-match');
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 20));
    });
    expect(container?.textContent).toContain('No matches');
    await clickButton('Clear search');
    expect(container?.textContent).toContain('2 shown');
  });

  it('annotates a Pokémon, opens IV Lab and transfers it', async () => {
    const initial = mon();
    const savePokemon = vi.fn(async () => {});
    const transferPokemon = vi.fn(async () => {});
    appState.current = context({ box: [initial], savePokemon, transferPokemon });
    navState.current = {
      ...(navState.current ?? {}),
      route: { name: 'pokemon', pokemonId: initial.id },
    };

    await render(<Host screen="pokemon" />);
    await typeInto('input[placeholder="New tag"]', 'raid');
    await clickButton('Add');
    expect(savePokemon).toHaveBeenCalledWith(expect.objectContaining({ id: initial.id, tags: ['raid'] }));

    await typeInto('[placeholder="IVs, trade plans, anything"]', 'trade later');
    expect(savePokemon).toHaveBeenCalledWith(expect.objectContaining({ id: initial.id, notes: 'trade later' }));

    await clickButton('Edit');
    await clickButton('Cancel');
    await clickButton('All spreads in IV Lab');
    expect(navState.current?.openIvLab).toHaveBeenCalledWith('garchomp', expect.objectContaining({ ivs: { atk: 15, def: 14, sta: 13 } }));

    await clickButton('Transfer');
    expect(confirmAction).toHaveBeenCalledWith(
      'Transfer this Pokémon?',
      'It will be removed from this device. Restore it from a backup, or undo it with Pro box history.',
      'Transfer',
    );
    expect(transferPokemon).toHaveBeenCalledWith(initial.id);
    expect(navState.current?.back).toHaveBeenCalled();
  });

  it('does not save or log an existing tag in bulk tagging', async () => {
    const tagged = mon({ tags: ['raid'] });
    const savePokemons = vi.fn(async () => {});
    appState.current = context({ box: [tagged], savePokemons });

    await render(<Host screen="box" />);
    await clickButton('Select');
    await clickButton('SELECT ALL SHOWN');
    await typeInto('input[placeholder="tag name"]', 'raid');
    await clickButton('Tag');
    expect(savePokemons).not.toHaveBeenCalled();
    expect(appState.current?.showNotice).toHaveBeenCalledWith('Already tagged.', 'info');
  });

  it('keeps guardrailed Pokémon when a bulk transfer has no safe targets', async () => {
    const protectedMon = mon();
    const transferPokemons = vi.fn(async () => {});
    appState.current = context({
      box: [protectedMon],
      transferPokemons,
      triageFor: vi.fn(() => ({ guardrails: ['favourite'] })),
    });

    await render(<Host screen="box" />);
    await clickButton('Select');
    await clickButton('SELECT ALL SHOWN');
    expect(container?.textContent).toContain('0 safe to transfer');
    await clickButton('Transfer');
    expect(confirmAction).not.toHaveBeenCalled();
    expect(transferPokemons).not.toHaveBeenCalled();
    expect(appState.current?.showNotice).toHaveBeenCalledWith(
      'Every selected Pokémon is protected by a guardrail.',
      'warning',
    );
  });
});
