import type { OwnedPokemon } from '@pt/engine';

/**
 * A triage result depends on the exact Pokémon and its mutable state, not only
 * on form and IVs. Keying by form/IVs alone let an ordinary duplicate reuse a
 * lucky/shiny Pokémon's guardrails (or the other way round).
 */
export function triageCacheKey(mon: OwnedPokemon, speciesCount: number): string {
  const flags = mon.flags;
  return [
    mon.id,
    mon.updatedAt,
    mon.formId,
    `${mon.ivAtk}/${mon.ivDef}/${mon.ivSta}`,
    mon.levelX2,
    mon.cp,
    flags.lucky ? 'l' : '',
    flags.shiny ? 's' : '',
    flags.favourite ? 'f' : '',
    flags.bestBuddy ? 'b' : '',
    flags.shadow ? 'h' : '',
    flags.purified ? 'p' : '',
    flags.legendary ? 'g' : '',
    flags.mythical ? 'm' : '',
    speciesCount,
  ].join(':');
}
