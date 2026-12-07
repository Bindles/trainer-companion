import type { Catalogue, Form, OwnedPokemon } from './types.js';

export interface DexFormState {
  form: Form;
  caught: number;
  shiny: boolean;
  shadow: boolean;
  purified: boolean;
  lucky: boolean;
  bestBuddy: boolean;
  mega: boolean;
}

export interface DexEntry {
  dex: number;
  nameEn: string;
  nameJa: string;
  types: string[];
  caught: number;
  forms: DexFormState[];
  flags: { shiny: boolean; shadow: boolean; purified: boolean; lucky: boolean; mega: boolean };
  /** Extra copies beyond the first, offered as trade fodder. */
  spares: number;
  inRaids: boolean;
}

interface CaughtFormState {
  count: number;
  shiny: boolean;
  shadow: boolean;
  purified: boolean;
  lucky: boolean;
  bestBuddy: boolean;
}

const formIndexCache = new WeakMap<Catalogue, Map<string, Form>>();

function formIndex(catalogue: Catalogue): Map<string, Form> {
  const cached = formIndexCache.get(catalogue);
  if (cached) return cached;
  const index = new Map(catalogue.forms.map((form) => [form.id, form]));
  formIndexCache.set(catalogue, index);
  return index;
}

/**
 * The dex is a projection of the box over the catalogue, not a second table.
 * One scan feeds it; nothing here is stored.
 */
export function buildDex(catalogue: Catalogue, box: OwnedPokemon[], liveBossFormIds: string[] = []): DexEntry[] {
  const byDex = new Map<number, DexEntry>();
  const formById = formIndex(catalogue);
  const live = new Set(liveBossFormIds);

  for (const form of catalogue.forms) {
    if (!form.released) continue;
    const existing = byDex.get(form.dex);
    if (!existing) {
      byDex.set(form.dex, {
        dex: form.dex,
        nameEn: baseName(form),
        nameJa: baseName(form, true),
        types: [form.type1, ...(form.type2 ? [form.type2] : [])],
        caught: 0,
        forms: [],
        flags: { shiny: false, shadow: false, purified: false, lucky: false, mega: false },
        spares: 0,
        inRaids: live.has(form.id),
      });
    }
    const entry = byDex.get(form.dex)!;
    entry.forms.push({
      form,
      caught: 0,
      shiny: false,
      shadow: false,
      purified: false,
      lucky: false,
      bestBuddy: false,
      mega: form.isMega,
    });
    if (form.isMega) entry.flags.mega = true;
    if (live.has(form.id)) entry.inRaids = true;
  }

  const caughtByForm = new Map<string, CaughtFormState>();
  for (const mon of box) {
    if (mon.deletedAt !== null) continue;
    const form = formById.get(mon.formId);
    if (!form) continue;
    const entry = byDex.get(form.dex);
    if (!entry) continue;
    const caught = caughtByForm.get(mon.formId) ?? {
      count: 0,
      shiny: false,
      shadow: false,
      purified: false,
      lucky: false,
      bestBuddy: false,
    };
    caught.count += 1;
    caught.shiny ||= mon.flags.shiny;
    caught.shadow ||= mon.flags.shadow;
    caught.purified ||= mon.flags.purified;
    caught.lucky ||= mon.flags.lucky;
    caught.bestBuddy ||= mon.flags.bestBuddy;
    caughtByForm.set(mon.formId, caught);
    entry.caught++;
    entry.flags.shiny ||= mon.flags.shiny;
    entry.flags.shadow ||= mon.flags.shadow || form.isShadow;
    entry.flags.purified ||= mon.flags.purified;
    entry.flags.lucky ||= mon.flags.lucky;
    entry.flags.mega ||= form.isMega;
  }

  for (const entry of byDex.values()) {
    entry.spares = Math.max(0, entry.caught - 1);
    for (const state of entry.forms) {
      const caught = caughtByForm.get(state.form.id);
      if (!caught) continue;
      state.caught = caught.count;
      state.shiny = caught.shiny;
      state.shadow = caught.shadow || state.form.isShadow;
      state.purified = caught.purified;
      state.lucky = caught.lucky;
      state.bestBuddy = caught.bestBuddy;
    }
  }

  return [...byDex.values()].sort((a, b) => a.dex - b.dex);
}

function baseName(form: Form, ja = false): string {
  // "Venusaur (Mega)" → "Venusaur"; the dex row is a species, not a form.
  const name = ja ? form.nameJa : form.nameEn;
  return name.replace(/\s*\(.+\)$/, '');
}

export function dexGaps(entries: DexEntry[], opts: { inRaidsOnly?: boolean; generation?: number } = {}): DexEntry[] {
  return entries.filter((entry) => {
    if (entry.caught > 0) return false;
    if (opts.inRaidsOnly && !entry.inRaids) return false;
    if (opts.generation !== undefined && generationOf(entry.dex) !== opts.generation) return false;
    return true;
  });
}

export function generationOf(dex: number): number {
  const bounds = [151, 251, 386, 493, 649, 721, 809, 905, 1025];
  for (let i = 0; i < bounds.length; i++) {
    if (dex <= bounds[i]!) return i + 1;
  }
  return 9;
}

export function dexProgress(entries: DexEntry[]): { caught: number; total: number; percent: number } {
  const caught = entries.filter((e) => e.caught > 0).length;
  const total = entries.length;
  return { caught, total, percent: total === 0 ? 0 : Math.round((caught / total) * 1000) / 10 };
}

export function tradeFodder(entries: DexEntry[]): DexEntry[] {
  return entries.filter((e) => e.spares > 0).sort((a, b) => b.spares - a.spares);
}
