import type { EvolutionStep, Form } from './types.js';

export interface EvolutionFamilyNode {
  form: Form;
  depth: number;
  from: string | null;
  step: EvolutionStep | null;
}

export interface EvolutionFamily {
  root: Form;
  nodes: EvolutionFamilyNode[];
}

export interface EvolutionTarget {
  step: EvolutionStep;
  form: Form;
}

export interface EvolutionTraits {
  buddyKm?: number;
  genderRate?: number;
}

export interface EvolutionFamilyCache {
  byId: Map<string, Form>;
  parent: Map<string, string>;
}

export interface EvolutionLabel {
  en: string;
  ja: string;
}

/** One source of labels and valid codes for evolution item requirements. */
export const EVOLUTION_ITEM_LABELS: Record<string, EvolutionLabel> = {
  ITEM_SUN_STONE: { en: 'Sun Stone', ja: 'たいようのいし' },
  ITEM_KINGS_ROCK: { en: "King's Rock", ja: 'おうじゃのしるし' },
  ITEM_METAL_COAT: { en: 'Metal Coat', ja: 'メタルコート' },
  ITEM_DRAGON_SCALE: { en: 'Dragon Scale', ja: 'りゅうのうろこ' },
  ITEM_UP_GRADE: { en: 'Up-Grade', ja: 'アップグレード' },
  ITEM_GEN4_EVOLUTION_STONE: { en: 'Sinnoh Stone', ja: 'シンオウのいし' },
  ITEM_GEN5_EVOLUTION_STONE: { en: 'Unova Stone', ja: 'イッシュのいし' },
  ITEM_SWEET_APPLE: { en: 'Sweet Apple', ja: 'あまーいりんご' },
  ITEM_TART_APPLE: { en: 'Tart Apple', ja: 'すっぱいりんご' },
  ITEM_SYRUPY_APPLE: { en: 'Syrupy Apple', ja: 'みついりりんご' },
  ITEM_GIMMIGHOUL_COIN: { en: 'Gimmighoul Coins', ja: 'コレクレーのコイン' },
  ITEM_ZYGARDE_CELLS: { en: 'Zygarde Cells', ja: 'ジガルデ・セル' },
};

export const EVOLUTION_LURE_LABELS: Record<string, EvolutionLabel> = {
  ITEM_TROY_DISK_MAGNETIC: { en: 'Magnetic Lure', ja: 'マグネットルアー' },
  ITEM_TROY_DISK_MOSSY: { en: 'Mossy Lure', ja: 'ハーブルアー' },
  ITEM_TROY_DISK_GLACIAL: { en: 'Glacial Lure', ja: 'アイスルアー' },
  ITEM_TROY_DISK_RAINY: { en: 'Rainy Lure', ja: 'レイニールアー' },
};

const cache = new WeakMap<readonly Form[], EvolutionFamilyCache>();

function indexFor(forms: readonly Form[]): EvolutionFamilyCache {
  const cached = cache.get(forms);
  if (cached) return cached;
  const byId = new Map(forms.map((form) => [form.id, form]));
  const parent = new Map<string, string>();
  for (const form of forms) {
    for (const step of form.evolvesTo ?? []) {
      if (!byId.has(step.to) || step.to === form.id || parent.has(step.to)) continue;
      parent.set(step.to, form.id);
    }
  }
  const entry = { byId, parent };
  cache.set(forms, entry);
  return entry;
}

/**
 * The evolution tree around one form. Walk back through the first parent to
 * the family root, then forward through every branch. Missing targets and
 * cycles are ignored so bad data cannot hang the screen.
 */
export function evolutionFamily(forms: readonly Form[], formId: string): EvolutionFamily | null {
  const { byId, parent } = indexFor(forms);
  const current = byId.get(formId);
  if (!current) return null;

  let root = current;
  const seen = new Set([root.id]);
  while (parent.has(root.id)) {
    const next = byId.get(parent.get(root.id)!);
    if (!next || seen.has(next.id)) break;
    seen.add(next.id);
    root = next;
  }

  const nodes: EvolutionFamilyNode[] = [];
  const visited = new Set<string>();
  const queue: EvolutionFamilyNode[] = [{ form: root, depth: 0, from: null, step: null }];
  while (queue.length > 0) {
    const node = queue.shift()!;
    if (visited.has(node.form.id)) continue;
    visited.add(node.form.id);
    nodes.push(node);
    for (const step of node.form.evolvesTo ?? []) {
      const target = byId.get(step.to);
      if (!target || target.id === node.form.id || visited.has(target.id)) continue;
      queue.push({ form: target, depth: node.depth + 1, from: node.form.id, step });
    }
  }
  return { root, nodes };
}

/** Direct evolution targets for a form, with each step's requirement data. */
export function evolutionTargets(forms: readonly Form[], form: Form): EvolutionTarget[] {
  const { byId } = indexFor(forms);
  const out: EvolutionTarget[] = [];
  const seen = new Set<string>();
  for (const step of form.evolvesTo ?? []) {
    const target = byId.get(step.to);
    if (!target || target.id === form.id || seen.has(target.id)) continue;
    seen.add(target.id);
    out.push({ step, form: target });
  }
  return out;
}

/**
 * Buddy distance and gender ratio for a form. Shadow and other alternate
 * forms inherit the species traits when their own row has none.
 */
export function evolutionTraits(forms: readonly Form[], form: Form): EvolutionTraits {
  if (form.buddyKm !== undefined || form.genderRate !== undefined) {
    return { buddyKm: form.buddyKm, genderRate: form.genderRate };
  }
  const species = forms.find((entry) => entry.id === form.speciesId);
  if (species && species.id !== form.id) {
    return { buddyKm: species.buddyKm, genderRate: species.genderRate };
  }
  return {};
}
