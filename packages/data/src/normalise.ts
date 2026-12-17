import type { Form, Move, Stats, TypeName } from '@pt/engine';
import type { EvolutionFixture, PveSnapshot, PvpokeGamemaster, PvpokeMove, PvpokePokemon } from './schema.js';

const TYPE_SET = new Set([
  'normal', 'fire', 'water', 'electric', 'grass', 'ice', 'fighting', 'poison',
  'ground', 'flying', 'psychic', 'bug', 'rock', 'ghost', 'dragon', 'dark',
  'steel', 'fairy',
]);

const FORM_SUFFIXES = [
  'shadow', 'mega', 'mega_x', 'mega_y', 'primal', 'alolan', 'galarian', 'hisuian',
  'paldean', 'origin', 'therian', 'incarnate', 'attack', 'defense', 'speed',
  'black', 'white', 'dusk', 'dawn', 'ultra', 'crowned_sword', 'crowned_shield',
  'hero', 'hangry', 'eternamax', 'gigantamax', 'dynamax',
].sort((a, b) => b.length - a.length);

const JA_SUFFIX: Record<string, string> = {
  Shadow: 'シャドウ',
  Mega: 'メガ',
  'Mega X': 'メガX',
  'Mega Y': 'メガY',
  Primal: 'ゲンシ',
  Alolan: 'アローラ',
  Galarian: 'ガラル',
  Hisuian: 'ヒスイ',
  Paldean: 'パルデア',
  Origin: 'オリジン',
  Therian: 'れいじゅう',
  Incarnate: 'けしん',
  Attack: 'アタック',
  Defense: 'ディフェンス',
  Speed: 'スピード',
  Black: 'ブラック',
  White: 'ホワイト',
  Dusk: 'たそがれ',
  Dawn: 'あかつき',
  Ultra: 'ウルトラ',
  'Crowned Sword': 'けんのおう',
  'Crowned Shield': 'たてのおう',
  Hero: 'ヒーロー',
  Hangry: 'はらぺこ',
  Eternamax: 'ムゲンダイ',
  Gigantamax: 'キョダイ',
  Dynamax: 'ダイマックス',
};

export function baseSpeciesId(formId: string): string {
  for (const suffix of FORM_SUFFIXES) {
    if (formId.endsWith(`_${suffix}`)) return formId.slice(0, -(suffix.length + 1));
  }
  return formId;
}

function cleanTypes(types: string[]): [TypeName, TypeName | null] {
  const valid = types.filter((t): t is TypeName => TYPE_SET.has(t));
  return [valid[0] ?? 'normal', valid[1] ?? null];
}

function nameSuffix(name: string): string | null {
  const match = /\(([^)]+)\)\s*$/.exec(name);
  return match ? match[1]! : null;
}

function baseName(name: string): string {
  return name.replace(/\s*\([^)]+\)\s*$/, '').trim();
}

function japaneseName(speciesId: string, dex: number, nameEn: string, ja: Record<string, string>): string {
  const base = ja[String(dex)] ?? baseName(nameEn);
  const suffix = nameSuffix(nameEn);
  if (!suffix) return base;
  const translated = JA_SUFFIX[suffix];
  return translated ? `${base}（${translated}）` : `${base}（${suffix}）`;
}

export interface NormalisedCatalogue {
  forms: Form[];
  moves: Move[];
  warnings: string[];
}

/**
 * One normalisation pass. PvPoke owns identities and PvP move data; PokeMiners
 * owns PvE power/duration/energy; neither shape is allowed into the app.
 */
export function normalise(
  pvpoke: PvpokeGamemaster,
  pve: PveSnapshot,
  ja: Record<string, string>,
  evolution?: EvolutionFixture,
): NormalisedCatalogue {
  const warnings: string[] = [];
  const pveById = new Map(Object.entries(pve.moves));
  const moves: Move[] = [];

  for (const raw of pvpoke.moves) {
    const move = normaliseMove(raw, pveById);
    if (move) moves.push(move);
    else warnings.push(`PvPoke move ${raw.moveId} has no PvE counterpart and was dropped.`);
  }
  const moveById = new Map(moves.map((m) => [m.id, m]));

  const forms: Form[] = [];
  for (const raw of pvpoke.pokemon) {
    if (raw.released === false) continue;
    const [type1, type2] = cleanTypes(raw.types);
    const fastMoves = raw.fastMoves.filter((id) => moveById.get(id)?.isFast);
    const chargedMoves = raw.chargedMoves.filter((id) => moveById.get(id) && !moveById.get(id)!.isFast);
    const base: Stats = { atk: raw.baseStats.atk, def: raw.baseStats.def, sta: raw.baseStats.hp };
    const traits = evolution?.forms[raw.speciesId];
    const form: Form = {
      id: raw.speciesId,
      speciesId: baseSpeciesId(raw.speciesId),
      dex: raw.dex,
      nameEn: raw.speciesName,
      nameJa: japaneseName(raw.speciesId, raw.dex, raw.speciesName, ja),
      type1,
      type2,
      base,
      isShadow: raw.speciesId.endsWith('_shadow'),
      isMega: /_mega(_x|_y)?$/.test(raw.speciesId),
      isPrimal: raw.speciesId.endsWith('_primal'),
      released: true,
      fastMoves,
      chargedMoves,
      defaultIvs: parseDefaultIvs(raw),
    };
    if (traits?.buddyKm !== undefined) form.buddyKm = traits.buddyKm;
    if (traits?.genderRate !== undefined) form.genderRate = traits.genderRate;
    if (traits?.evolvesTo && traits.evolvesTo.length > 0) form.evolvesTo = traits.evolvesTo;
    forms.push(form);
  }

  // Regional and other stable alternate forms inherit buddy distance and
  // gender ratio from the base form when the game master has no separate row.
  // Shadow, Mega and Primal rows read them through `evolutionTraits` instead
  // so the bundle does not duplicate the same values hundreds of times.
  const byId = new Map(forms.map((form) => [form.id, form]));
  for (const form of forms) {
    if (form.isShadow || form.isMega || form.isPrimal) continue;
    if (form.buddyKm !== undefined && form.genderRate !== undefined) continue;
    const base = byId.get(form.speciesId);
    if (!base || base.id === form.id) continue;
    if (form.buddyKm === undefined && base.buddyKm !== undefined) form.buddyKm = base.buddyKm;
    if (form.genderRate === undefined && base.genderRate !== undefined) form.genderRate = base.genderRate;
  }

  return { forms, moves, warnings };
}

function normaliseMove(raw: PvpokeMove, pveById: Map<string, { type: string; power: number; durationMs: number; energyDelta: number }>): Move | null {
  const fastKey = `${raw.moveId}_FAST`;
  const pveFast = pveById.get(fastKey);
  const pveCharged = pveById.get(raw.moveId);
  const pve = pveFast ?? pveCharged;
  if (!pve) return null;
  const isFast = Boolean(pveFast);
  const type = pve.type as TypeName;
  if (!TYPE_SET.has(type)) return null;
  // A few utility moves carry no power field. Treating them as zero-power
  // moves is honest; letting them through as undefined poisons every sum.
  if (!Number.isFinite(pve.power) || !Number.isFinite(pve.durationMs)) return null;
  return {
    id: raw.moveId,
    name: raw.name,
    type,
    power: Math.max(0, pve.power),
    durationMs: Math.max(1, pve.durationMs),
    energyDelta: isFast ? Math.abs(pve.energyDelta) || 1 : -Math.abs(pve.energyDelta) || -1,
    isFast,
  };
}

function parseDefaultIvs(raw: PvpokePokemon): Form['defaultIvs'] {
  const out: NonNullable<Form['defaultIvs']> = {};
  const mapping = { 1500: 'great', 2500: 'ultra', 10000: 'master' } as const;
  for (const [cap, league] of Object.entries(mapping)) {
    const row = raw.defaultIVs?.[cap];
    if (!row) continue;
    const [level, atk, def, sta] = row;
    out[league] = { level, atk, def, sta };
  }
  return out;
}
