import { describe, expect, it } from 'vitest';
import { buildDex } from '../src/index.js';
import { bundle, owned } from './helpers.js';

describe('buildDex', () => {
  it('aggregates copies and flags without counting deleted Pokémon', () => {
    const base = owned({ formId: 'garchomp' });
    const shiny = { ...base, id: 'shiny', flags: { ...base.flags, shiny: true } };
    const deleted = { ...base, id: 'deleted', deletedAt: 1, flags: { ...base.flags, lucky: true } };
    const entries = buildDex(bundle, [shiny, { ...base, id: 'plain' }, deleted], ['garchomp']);
    const entry = entries.find((row) => row.dex === 445)!;
    expect(entry.caught).toBe(2);
    expect(entry.spares).toBe(1);
    expect(entry.flags.shiny).toBe(true);
    expect(entry.flags.lucky).toBe(false);
    expect(entry.inRaids).toBe(true);
    expect(entry.forms.find((form) => form.form.id === 'garchomp')?.caught).toBe(2);
  });
});
