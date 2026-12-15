// @vitest-environment happy-dom
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EMPTY_FLAGS, type Form, type OwnedPokemon } from '@pt/engine';
import { BoxHistoryCard } from '../src/components/box-history';
import type { BoxHistoryEntry } from '../src/box-history';

const appState = vi.hoisted(() => ({ current: null as Record<string, unknown> | null }));
const navState = vi.hoisted(() => ({ current: null as Record<string, unknown> | null }));

vi.mock('react-native', async () => await import('react-native-web'));
vi.mock('../src/store', () => ({ useApp: () => appState.current }));
vi.mock('../src/navigation', () => ({ useNav: () => navState.current }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function mon(overrides: Partial<OwnedPokemon> = {}): OwnedPokemon {
  return {
    id: 'mon-1',
    formId: 'garchomp',
    nickname: null,
    cp: 1500,
    levelX2: 40,
    ivAtk: 15,
    ivDef: 14,
    ivSta: 13,
    fastMove: 'DRAGON_TAIL',
    chargedMove: 'OUTRAGE',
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

const forms = new Map<string, Form>([
  [
    'garchomp',
    {
      id: 'garchomp',
      speciesId: 'garchomp',
      dex: 445,
      nameEn: 'Garchomp',
      nameJa: 'ガブリアス',
    } as unknown as Form,
  ],
]);

const NOW = Date.UTC(2026, 11, 15, 12, 0);

function makeEntry(
  id: string,
  kind: BoxHistoryEntry['kind'],
  before: OwnedPokemon,
  after: OwnedPokemon | null,
  at = NOW,
): BoxHistoryEntry {
  return { id, at, kind, items: [{ pokemonId: before.id, before, after }] };
}

function context(overrides: Record<string, unknown> = {}) {
  return {
    boxHistory: [] as BoxHistoryEntry[],
    forms,
    language: 'en' as const,
    pro: true,
    showNotice: vi.fn(),
    tr: (en: string) => en,
    undoBoxHistory: vi.fn(async () => null),
    ...overrides,
  };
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

async function clickButton(label: string) {
  const button = [...(container?.querySelectorAll('button, [role="button"]') ?? [])].find(
    (entry) => entry.textContent?.trim() === label || entry.getAttribute('aria-label') === label,
  ) as HTMLElement | undefined;
  expect(button, `button ${label}`).toBeTruthy();
  await act(async () => {
    button?.click();
  });
}

beforeEach(() => {
  appState.current = context();
  navState.current = { push: vi.fn(), back: vi.fn(), selectTab: vi.fn(), openScan: vi.fn(), openIvLab: vi.fn() };
});

afterEach(() => {
  act(() => root?.unmount());
  container?.remove();
  root = null;
  container = null;
});

describe('BoxHistoryCard', () => {
  it('shows the Pro offer to free trainers and links to the Pro screen', async () => {
    appState.current = context({ pro: false });
    await render(<BoxHistoryCard />);

    expect(container?.textContent).toContain('Box history and undo');
    expect(container?.textContent).toContain('IV log and power-up history, so a bad transfer is recoverable.');
    expect(container?.querySelector('button')?.textContent).not.toContain('Undo');
    await clickButton('See Pro');
    expect(navState.current?.push).toHaveBeenCalledWith(expect.objectContaining({ name: 'pro' }));
  });

  it('stays out of the way on a Pokémon screen for free trainers', async () => {
    appState.current = context({ pro: false });
    await render(<BoxHistoryCard pokemonId="mon-1" />);
    expect(container?.textContent).toBe('');
  });

  it('shows an empty Pro log without an Undo button', async () => {
    await render(<BoxHistoryCard />);
    expect(container?.textContent).toContain('Box history');
    expect(container?.textContent).toContain('No changes yet.');
    expect(container?.textContent).toContain('renames');
    expect(container?.textContent).toContain('Only the newest change can be undone.');
    expect(container?.textContent).not.toContain('Undo');
    expect(container?.textContent).not.toContain('Show history');
  });

  it('shows a transfer and calls undo from Box history', async () => {
    const entry = makeEntry('t1', 'transfer', mon(), null);
    const undoBoxHistory = vi.fn(async () => entry);
    appState.current = context({ boxHistory: [entry], undoBoxHistory });
    await render(<BoxHistoryCard />);

    expect(container?.textContent).toContain('Transferred Garchomp');
    expect(container?.textContent).toContain('1/100');
    await clickButton('Undo');
    expect(undoBoxHistory).toHaveBeenCalledTimes(1);
    expect(appState.current?.showNotice).toHaveBeenCalledWith('Last change undone.', 'success');
  });

  it('ignores a second Undo tap while the first undo is still saving', async () => {
    const original = mon();
    const edited = mon({ ivAtk: 14, updatedAt: 200 });
    const entry = makeEntry('e1', 'edit', original, edited);
    let resolveUndo!: (value: BoxHistoryEntry | null) => void;
    const undoBoxHistory = vi.fn(
      () =>
        new Promise<BoxHistoryEntry | null>((resolve) => {
          resolveUndo = resolve;
        }),
    );
    appState.current = context({ boxHistory: [entry], undoBoxHistory });
    await render(<BoxHistoryCard />);

    const undo = [...(container?.querySelectorAll('button, [role="button"]') ?? [])].find(
      (button) => button.textContent?.trim() === 'Undo',
    ) as HTMLElement | undefined;
    expect(undo).toBeTruthy();
    act(() => {
      undo?.click();
      undo?.click();
    });
    expect(undoBoxHistory).toHaveBeenCalledTimes(1);

    await act(async () => {
      resolveUndo(entry);
      await Promise.resolve();
    });
    expect(appState.current?.showNotice).toHaveBeenCalledTimes(1);
    expect(appState.current?.showNotice).toHaveBeenCalledWith('Last change undone.', 'success');
  });

  it('lists edit details and keeps Undo on the newest change only', async () => {
    const original = mon();
    const powered = mon({ levelX2: 42, cp: 1600, updatedAt: 200 });
    const ivEdited = mon({ ivAtk: 14, updatedAt: 300 });
    const history = [
      makeEntry('t2', 'transfer', ivEdited, null, NOW + 3_000),
      makeEntry('p1', 'power_up', original, powered, NOW + 2_000),
      makeEntry('e1', 'edit', original, ivEdited, NOW + 1_000),
    ];
    appState.current = context({ boxHistory: history });
    await render(<BoxHistoryCard />);

    expect(container?.textContent).toContain('Transferred Garchomp');
    expect(container?.textContent).not.toContain('Powered up Garchomp');
    const undoButtons = [...(container?.querySelectorAll('button') ?? [])].filter(
      (button) => button.textContent?.trim() === 'Undo',
    );
    expect(undoButtons).toHaveLength(1);

    await clickButton('Show history (3)');
    expect(container?.textContent).toContain('Powered up Garchomp');
    expect(container?.textContent).toContain('L20 → L21 · CP 1500 → 1600');
    expect(container?.textContent).toContain('Edited Garchomp');
    expect(container?.textContent).toContain('IV 15/14/13 → 14/14/13');
    const allUndo = [...(container?.querySelectorAll('button') ?? [])].filter(
      (button) => button.textContent?.trim() === 'Undo',
    );
    expect(allUndo).toHaveLength(1);
  });

  it('summarises a rename and prefers the nickname in the log', async () => {
    const before = mon();
    const after = mon({ nickname: 'Chompy' });
    const history = [makeEntry('r1', 'rename', before, after, NOW)];
    appState.current = context({ boxHistory: history });
    await render(<BoxHistoryCard />);
    expect(container?.textContent).toContain('Renamed Garchomp to Chompy');
  });

  it('filters to one Pokémon and only offers Undo when its change is the newest overall', async () => {
    const garchomp = mon({ id: 'g1', updatedAt: 300 });
    const snorlax = mon({ id: 's1', formId: 'snorlax', updatedAt: 300 });
    const garchompEdit = makeEntry('g-edit', 'edit', mon({ id: 'g1' }), garchomp, NOW);
    const snorlaxTransfer = makeEntry('s-send', 'transfer', snorlax, null, NOW + 1_000);

    appState.current = context({ boxHistory: [snorlaxTransfer, garchompEdit] });
    await render(<BoxHistoryCard pokemonId="g1" />);
    expect(container?.textContent).toContain('Pokémon history');
    expect(container?.textContent).toContain('Edited Garchomp');
    expect(container?.textContent).not.toContain('Snorlax');
    expect(container?.textContent).not.toContain('Undo');

    appState.current = context({ boxHistory: [garchompEdit, snorlaxTransfer] });
    act(() => root?.unmount());
    container?.remove();
    root = null;
    await render(<BoxHistoryCard pokemonId="g1" />);
    expect(container?.textContent).toContain('Edited Garchomp');
    await clickButton('Undo');
  });

  it('shows every entry when expanded past ten', async () => {
    const oldestDetail = 'IV 15/14/13 → 0/14/13';
    const history = Array.from({ length: 12 }, (_, index) => {
      const before = mon({ id: `m${index}` });
      const after = mon({
        id: `m${index}`,
        ivAtk: index === 11 ? 0 : 15,
        ivDef: index === 11 ? 14 : 13,
        updatedAt: 300,
      });
      return makeEntry(`e${index}`, 'edit', before, after, NOW - index * 1_000);
    });
    appState.current = context({ boxHistory: history });
    await render(<BoxHistoryCard />);

    expect(container?.textContent).toContain('Show history (12)');
    expect(container?.textContent).not.toContain(oldestDetail);
    await clickButton('Show history (12)');
    expect(container?.textContent).toContain(oldestDetail);
    expect([...container!.textContent!.matchAll(/Edited Garchomp/g)]).toHaveLength(12);
    await clickButton('Hide history');
    expect(container?.textContent).not.toContain(oldestDetail);
  });

  it('summarises rename and transfer batches without per-Pokémon detail', async () => {
    const history: BoxHistoryEntry[] = [
      {
        id: 'rename-batch',
        at: NOW,
        kind: 'rename',
        items: [
          { pokemonId: 'a', before: mon({ id: 'a' }), after: mon({ id: 'a', nickname: 'A' }) },
          { pokemonId: 'b', before: mon({ id: 'b' }), after: mon({ id: 'b', nickname: 'B' }) },
        ],
      },
      {
        id: 'transfer-batch',
        at: NOW - 1_000,
        kind: 'transfer',
        items: [
          { pokemonId: 'a', before: mon({ id: 'a' }), after: null },
          { pokemonId: 'b', before: mon({ id: 'b' }), after: null },
        ],
      },
    ];
    appState.current = context({ boxHistory: history });
    await render(<BoxHistoryCard />);
    expect(container?.textContent).toContain('Renamed 2 Pokémon');
    await clickButton('Show history (2)');
    expect(container?.textContent).toContain('Transferred 2 Pokémon');
  });
});
