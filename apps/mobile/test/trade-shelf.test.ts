import { describe, expect, it } from 'vitest';
import { buildDex, tradeFodder } from '@pt/engine';
import { bundle, owned } from '../../../packages/engine/test/helpers';
import type { HuntTarget } from '../src/hunts';
import { buildTradeMessage } from '../src/trade';

function formIdForDex(dex: number): string {
  const form = bundle.forms.find((entry) => entry.dex === dex && entry.released)!;
  return form.id;
}

describe('Trade Shelf data', () => {
  it('counts extra copies as spares and keeps the first copy off the shelf', () => {
    const formId = formIdForDex(445);
    const first = owned({ formId, id: 'first' });
    const second = owned({ formId, id: 'second' });
    const third = owned({ formId, id: 'third' });
    const entries = buildDex(bundle, [first, second, third]);
    const entry = entries.find((row) => row.dex === 445)!;

    expect(entry.caught).toBe(3);
    expect(entry.spares).toBe(2);
    expect(tradeFodder(entries).find((row) => row.dex === 445)?.spares).toBe(2);
  });

  it('does not offer a single copy, and ignores deleted copies', () => {
    const formId = formIdForDex(25);
    const only = owned({ formId, id: 'only' });
    const deleted = owned({ formId, id: 'deleted', deletedAt: 1 });
    const entries = buildDex(bundle, [only, deleted]);

    expect(entries.find((row) => row.dex === 25)?.spares).toBe(0);
    expect(tradeFodder(entries).some((row) => row.dex === 25)).toBe(false);
  });

  it('sorts the shelf by spare quantity and carries species flags', () => {
    const garchomp = formIdForDex(445);
    const pikachu = formIdForDex(25);
    const entries = buildDex(bundle, [
      owned({ formId: garchomp, id: 'g1' }),
      owned({ formId: garchomp, id: 'g2' }),
      owned({ formId: pikachu, id: 'p1' }),
      owned({
        formId: pikachu,
        id: 'p2',
        flags: { ...owned({ formId: pikachu }).flags, shiny: true },
      }),
      owned({ formId: pikachu, id: 'p3' }),
    ]);
    const fodder = tradeFodder(entries);

    expect(fodder[0]?.dex).toBe(25);
    expect(fodder[0]?.spares).toBe(2);
    expect(fodder[0]?.flags.shiny).toBe(true);
    expect(fodder.find((row) => row.dex === 445)?.spares).toBe(1);
  });

  it('has no shelf when every species is unique or the box is empty', () => {
    expect(tradeFodder(buildDex(bundle, []))).toEqual([]);
    const formId = formIdForDex(1);
    expect(tradeFodder(buildDex(bundle, [owned({ formId })]))).toEqual([]);
  });

  it('formats a local LF/FT offer with no upload or remote availability claim', () => {
    const formId = formIdForDex(25);
    const entry = buildDex(bundle, [
      owned({ formId, id: 'p1' }),
      owned({ formId, id: 'p2' }),
    ]).find((row) => row.dex === 25)!;
    const target: HuntTarget = { dex: 25, variant: 'shiny', found: false, addedAt: 1 };

    const message = buildTradeMessage([{ target, entry }], [entry], 'en');
    expect(message).toContain('LF (looking for): Shiny Pikachu');
    expect(message).toContain('FT (for trade): Pikachu ×1');
    expect(message).toContain('Local offer only');
    expect(message).not.toContain('friend has');
  });

  it('formats the Japanese envelope and an empty offer honestly', () => {
    const message = buildTradeMessage([], [], 'ja');
    expect(message).toContain('LF（探しているもの）: —');
    expect(message).toContain('FT（交換できるもの）: —');
    expect(message).toContain('アップロードはしません');
  });
});