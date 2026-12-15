import { describe, expect, it } from 'vitest';
import { EMPTY_FLAGS, type OwnedPokemon } from '@pt/engine';
import {
  BOX_HISTORY_BATCH_LIMIT,
  BOX_HISTORY_ITEM_LIMIT,
  BOX_HISTORY_LIMIT,
  addBoxHistory,
  classifyBoxChange,
  restoreBox,
  restoreTargets,
  sanitizeBoxHistory,
  type BoxHistoryEntry,
  type BoxHistoryItem,
} from '../src/box-history';
import { defaultSettings, mergeSettings } from '../src/settings';

function owned(overrides: Partial<OwnedPokemon> = {}): OwnedPokemon {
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
    tags: ['raid'],
    notes: null,
    scanId: null,
    thumbnailUri: null,
    createdAt: 100,
    updatedAt: 100,
    deletedAt: null,
    ...overrides,
  };
}

function item(before: OwnedPokemon, after: OwnedPokemon | null): BoxHistoryItem {
  return { pokemonId: before.id, before, after };
}

function entry(
  id: string,
  kind: BoxHistoryEntry['kind'],
  items: BoxHistoryItem[],
  at = 1_000,
): BoxHistoryEntry {
  return { id, at, kind, items };
}

describe('box history classification', () => {
  it('ignores a save that only moves updatedAt', () => {
    expect(classifyBoxChange(owned(), owned({ updatedAt: 999 }))).toBeNull();
  });

  it('logs IV, move, flag, note, tag and nickname changes as edits', () => {
    const before = owned();
    expect(classifyBoxChange(before, owned({ ivAtk: 14 }))).toBe('edit');
    expect(classifyBoxChange(before, owned({ fastMove: 'MUD_SHOT' }))).toBe('edit');
    expect(classifyBoxChange(before, owned({ flags: { ...EMPTY_FLAGS, shiny: true } }))).toBe('edit');
    expect(classifyBoxChange(before, owned({ notes: 'trade' }))).toBe('edit');
    expect(classifyBoxChange(before, owned({ tags: ['pvp'] }))).toBe('edit');
    expect(classifyBoxChange(before, owned({ nickname: 'Chompy' }))).toBe('edit');
  });

  it('recognises a pure level increase as a power-up', () => {
    expect(classifyBoxChange(owned(), owned({ levelX2: 42, cp: 1600, updatedAt: 200 }))).toBe('power_up');
  });

  it('keeps a level decrease or a mixed change as an edit', () => {
    expect(classifyBoxChange(owned(), owned({ levelX2: 38, cp: 1400 }))).toBe('edit');
    expect(classifyBoxChange(owned(), owned({ levelX2: 42, cp: 1600, ivAtk: 15, ivDef: 15 }))).toBe('edit');
  });
});

describe('box history log', () => {
  it('prepends changes newest-first and caps the log', () => {
    let history: BoxHistoryEntry[] = [];
    for (let index = 0; index < BOX_HISTORY_LIMIT + 5; index += 1) {
      const mon = owned({ id: `mon-${index}` });
      history = addBoxHistory(
        history,
        'edit',
        [item(mon, owned({ ...mon, ivAtk: 14, updatedAt: index + 1 }))],
        1_000 + index * 1_000_000,
      );
    }
    expect(history).toHaveLength(BOX_HISTORY_LIMIT);
    expect(history[0]!.items[0]!.pokemonId).toBe(`mon-${BOX_HISTORY_LIMIT + 4}`);
    expect(history.at(-1)!.items[0]!.pokemonId).toBe('mon-5');
  });

  it('coalesces rapid edits to the same Pokémon and keeps the first before-state', () => {
    const original = owned({ ivAtk: 15 });
    const mid = owned({ ivAtk: 14, updatedAt: 2_000 });
    const final = owned({ ivAtk: 13, notes: 'trade', updatedAt: 3_000 });
    const first = addBoxHistory([], 'edit', [item(original, mid)], 1_000);
    const merged = addBoxHistory(first, 'edit', [item(mid, final)], 5_000);

    expect(merged).toHaveLength(1);
    expect(merged[0]!.id).toBe(first[0]!.id);
    expect(merged[0]!.at).toBe(5_000);
    expect(merged[0]!.items).toHaveLength(1);
    expect(merged[0]!.items[0]!.before.ivAtk).toBe(15);
    expect(merged[0]!.items[0]!.after?.ivAtk).toBe(13);
    expect(merged[0]!.items[0]!.after?.notes).toBe('trade');
  });

  it('does not coalesce after the window, across Pokémon, or for power-ups and transfers', () => {
    const original = owned({ ivAtk: 15 });
    const edited = owned({ ivAtk: 14 });
    const first = addBoxHistory([], 'edit', [item(original, edited)], 1_000);

    const late = addBoxHistory(first, 'edit', [item(edited, owned({ ivAtk: 13 }))], 1_000 + 120_001);
    expect(late).toHaveLength(2);

    const other = addBoxHistory(
      first,
      'edit',
      [item(owned({ id: 'mon-2' }), owned({ id: 'mon-2', ivAtk: 10 }))],
      2_000,
    );
    expect(other).toHaveLength(2);

    const power = addBoxHistory(first, 'power_up', [item(edited, owned({ ivAtk: 14, levelX2: 42 }))], 2_000);
    expect(power).toHaveLength(2);
    expect(power[0]!.kind).toBe('power_up');

    const transfer = addBoxHistory(first, 'transfer', [item(edited, null)], 2_000);
    expect(transfer).toHaveLength(2);
    expect(transfer[0]!.kind).toBe('transfer');
    expect(transfer[0]!.items[0]!.after).toBeNull();
  });

  it('stores a bulk transfer as one undoable entry', () => {
    const first = owned({ id: 'a', createdAt: 10 });
    const second = owned({ id: 'b', createdAt: 20 });
    const history = addBoxHistory([], 'transfer', [item(first, null), item(second, null)], 2_000);
    expect(history).toHaveLength(1);
    expect(history[0]!.items.map(({ pokemonId }) => pokemonId)).toEqual(['a', 'b']);
  });

  it('returns an unchanged copy when there is nothing to add', () => {
    const history = addBoxHistory([], 'transfer', [], 2_000);
    expect(history).toEqual([]);
  });

  it('keeps a newest batch above the snapshot budget whole and drops older entries whole', () => {
    const batch = Array.from({ length: BOX_HISTORY_ITEM_LIMIT + 2 }, (_, index) =>
      item(owned({ id: `mon-${index}` }), null),
    );
    const added = addBoxHistory([], 'transfer', batch, 1_000);
    expect(added).toHaveLength(1);
    expect(added[0]!.items).toHaveLength(BOX_HISTORY_ITEM_LIMIT + 2);

    const raw = {
      id: 'big',
      at: 1_000,
      kind: 'transfer',
      items: batch.map(({ pokemonId, before }) => ({ pokemonId, before, after: null })),
    };
    const cleaned = sanitizeBoxHistory([
      raw,
      entry('old', 'transfer', [item(owned({ id: 'old' }), null)], 500),
    ]);
    expect(cleaned).toHaveLength(1);
    expect(cleaned[0]!.items).toHaveLength(BOX_HISTORY_ITEM_LIMIT + 2);
  });

  it('drops an older entry whole instead of slicing it when the budget fills', () => {
    const olderItems = Array.from({ length: 200 }, (_, index) =>
      item(owned({ id: `old-${index}` }), null),
    );
    const newerItems = Array.from({ length: 1_900 }, (_, index) =>
      item(owned({ id: `new-${index}` }), null),
    );
    const older = entry('old', 'transfer', olderItems, 500);
    const added = addBoxHistory([older], 'transfer', newerItems, 2_000);
    expect(added).toHaveLength(1);
    expect(added[0]!.items).toHaveLength(newerItems.length);
    expect(added.some((entry) => entry.id === 'old')).toBe(false);

    const rawNewer = {
      id: 'new',
      at: 2_000,
      kind: 'transfer',
      items: newerItems.map(({ pokemonId, before }) => ({ pokemonId, before, after: null })),
    };
    const cleaned = sanitizeBoxHistory([rawNewer, older]);
    expect(cleaned).toHaveLength(1);
    expect(cleaned[0]!.items).toHaveLength(1_900);
  });

  it('does not log a batch above the hard snapshot cap', () => {
    const tooBig = Array.from({ length: BOX_HISTORY_BATCH_LIMIT + 1 }, (_, index) =>
      item(owned({ id: `bulk-${index}` }), null),
    );
    expect(addBoxHistory([], 'transfer', tooBig, 1_000)).toEqual([]);
    const raw = {
      id: 'big',
      at: 1_000,
      kind: 'transfer',
      items: tooBig.map(({ pokemonId, before }) => ({ pokemonId, before, after: null })),
    };
    expect(sanitizeBoxHistory([raw])).toEqual([]);
  });
});

describe('box history undo', () => {
  it('restores an edit snapshot and the previous timestamp', () => {
    const before = owned({ ivAtk: 15 });
    const after = owned({ ivAtk: 10, updatedAt: 2_000 });
    const edit = entry('e1', 'edit', [item(before, after)]);
    const targets = restoreTargets(edit, 9_000);
    expect(targets[0]).toMatchObject({ id: 'mon-1', ivAtk: 15, updatedAt: 9_000, deletedAt: null });

    const result = restoreBox([after, owned({ id: 'other', createdAt: 50 })], edit, 9_000);
    expect(result.map((mon) => mon.id)).toEqual(['mon-1', 'other']);
    expect(result[0]).toMatchObject({ ivAtk: 15, updatedAt: 9_000 });
  });

  it('does not resurrect a missing Pokémon for an edit undo', () => {
    const edit = entry('e1', 'edit', [item(owned(), owned({ ivAtk: 10 }))]);
    expect(restoreBox([], edit, 9_000)).toEqual([]);
  });

  it('skips absent rows in non-transfer targets but keeps every transfer target', () => {
    const edit = entry('e1', 'edit', [item(owned(), owned({ ivAtk: 10 }))]);
    expect(restoreTargets(edit, 9_000, new Set())).toEqual([]);
    const transfer = entry('t1', 'transfer', [
      { pokemonId: 'a', before: owned({ id: 'a' }), after: null },
      { pokemonId: 'b', before: owned({ id: 'b' }), after: null },
    ]);
    expect(restoreTargets(transfer, 9_000, new Set()).map((mon) => mon.id)).toEqual(['a', 'b']);
  });

  it('re-inserts a transferred Pokémon in created-at order', () => {
    const older = owned({ id: 'older', createdAt: 10 });
    const newer = owned({ id: 'newer', createdAt: 30 });
    const kept = owned({ id: 'kept', createdAt: 20 });
    const transfer = entry('t1', 'transfer', [
      { pokemonId: older.id, before: older, after: null },
      { pokemonId: newer.id, before: newer, after: null },
    ]);
    const result = restoreBox([kept], transfer, 9_000);
    expect(result.map((mon) => mon.id)).toEqual(['newer', 'kept', 'older']);
    expect(result.every((mon) => mon.deletedAt === null)).toBe(true);
    expect(result.find((mon) => mon.id === 'newer')?.updatedAt).toBe(9_000);
  });

  it('restores every Pokémon in a batch rename', () => {
    const beforeA = owned({ id: 'a', nickname: 'A' });
    const beforeB = owned({ id: 'b', nickname: 'B' });
    const rename = entry('r1', 'rename', [
      item(beforeA, owned({ ...beforeA, nickname: 'New A' })),
      item(beforeB, owned({ ...beforeB, nickname: 'New B' })),
    ]);
    const result = restoreBox(
      [owned({ ...beforeA, nickname: 'New A' }), owned({ ...beforeB, nickname: 'New B' })],
      rename,
      9_000,
    );
    expect(result.map((mon) => mon.nickname)).toEqual(['A', 'B']);
  });
});

describe('box history sanitising', () => {
  it('starts empty and sanitises stored settings', () => {
    expect(defaultSettings().boxHistory).toEqual([]);
    const valid = entry('e1', 'edit', [item(owned(), owned({ ivAtk: 10 }))]);
    const merged = mergeSettings({ boxHistory: [valid, { id: 'bad' } as unknown as BoxHistoryEntry] });
    expect(merged.boxHistory).toHaveLength(1);
    expect(merged.boxHistory[0]!.id).toBe('e1');
  });

  it('rejects non-arrays and malformed entries', () => {
    expect(sanitizeBoxHistory(null)).toEqual([]);
    expect(sanitizeBoxHistory('nope')).toEqual([]);
    expect(sanitizeBoxHistory([null, 1, {}, { id: 'x', kind: 'edit', at: 1, items: [] }])).toEqual([]);
    const valid = entry('e1', 'edit', [item(owned(), owned({ ivAtk: 10 }))]);
    expect(sanitizeBoxHistory([{ ...valid, id: '' }])).toEqual([]);
    expect(sanitizeBoxHistory([{ ...valid, kind: 'nope' }])).toEqual([]);
    expect(sanitizeBoxHistory([{ ...valid, at: Number.NaN }])).toEqual([]);
    expect(sanitizeBoxHistory([valid, valid])).toHaveLength(1);
  });

  it('rebuilds only known Pokémon fields and drops invalid snapshots', () => {
    const before = { ...owned(), extra: 'drop me', tags: ['raid', 5, 'pvp'], flags: { shiny: true } };
    const after = { ...owned({ ivAtk: 10 }), thumbnailUri: 'x'.repeat(2_000) };
    const cleaned = sanitizeBoxHistory([
      {
        id: 'e1',
        at: 50,
        kind: 'edit',
        items: [{ pokemonId: 'mon-1', before, after }],
      },
    ]);
    expect(cleaned).toHaveLength(1);
    const saved = cleaned[0]!.items[0]!;
    expect(saved.before.tags).toEqual(['raid', 'pvp']);
    expect(saved.before.flags).toMatchObject({ shiny: true, lucky: false });
    expect((saved.before as unknown as Record<string, unknown>).extra).toBeUndefined();
    expect(saved.after?.thumbnailUri).toHaveLength(1_000);

    const invalid = sanitizeBoxHistory([
      {
        id: 'e2',
        at: 50,
        kind: 'edit',
        items: [{ pokemonId: 'mon-1', before: { ...owned(), cp: 'high' }, after: owned() }],
      },
      {
        id: 'e3',
        at: 50,
        kind: 'edit',
        items: [{ pokemonId: 'wrong-id', before: owned(), after: owned() }],
      },
      {
        id: 'e4',
        at: 50,
        kind: 'transfer',
        items: [{ pokemonId: 'mon-1', before: owned({ deletedAt: 5 }), after: null }],
      },
      {
        id: 'e5',
        at: 50,
        kind: 'edit',
        items: [{ pokemonId: 'mon-1', before: owned(), after: owned({ deletedAt: 5 }) }],
      },
      {
        id: 'e6',
        at: 50,
        kind: 'edit',
        items: [{ pokemonId: 'mon-1', before: owned(), after: owned({ id: 'mon-2' }) }],
      },
    ]);
    expect(invalid).toEqual([]);
  });

  it('accepts a transfer entry without an after snapshot and dedupes its items', () => {
    const before = owned({ deletedAt: null });
    const cleaned = sanitizeBoxHistory([
      {
        id: 't1',
        at: 50,
        kind: 'transfer',
        items: [
          { pokemonId: before.id, before, after: null },
          { pokemonId: before.id, before, after: null },
          { pokemonId: 'bad', before: null, after: null },
        ],
      },
    ]);
    expect(cleaned).toHaveLength(1);
    expect(cleaned[0]!.kind).toBe('transfer');
    expect(cleaned[0]!.items).toHaveLength(1);
    expect(cleaned[0]!.items[0]!.after).toBeNull();
  });

  it('caps restored history to the newest 100 entries', () => {
    const entries = Array.from({ length: BOX_HISTORY_LIMIT + 4 }, (_, index) =>
      entry(`e${index}`, 'edit', [item(owned({ id: `mon-${index}` }), owned({ id: `mon-${index}`, ivAtk: 1 }))]),
    );
    const cleaned = sanitizeBoxHistory(entries);
    expect(cleaned).toHaveLength(BOX_HISTORY_LIMIT);
    expect(cleaned[0]!.id).toBe('e0');
    expect(cleaned.at(-1)!.id).toBe(`e${BOX_HISTORY_LIMIT - 1}`);
  });
});
