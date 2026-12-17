import { EVOLUTION_ITEM_LABELS, EVOLUTION_LURE_LABELS, TYPES } from '@pt/engine';
import type { EvolutionStep, TypeName } from '@pt/engine';
import type { EvolutionFixture, EvolutionFixtureForm, PvpokeGamemaster } from './schema.js';

export interface PmQuestDisplay {
  questRequirementTemplateId?: string;
}

export interface PmEvolutionBranch {
  evolution?: string;
  form?: string;
  candyCost?: number;
  candyCostPurified?: number;
  evolutionItemRequirement?: string;
  evolutionItemRequirementCost?: number;
  lureItemRequirement?: string;
  kmBuddyDistanceRequirement?: number;
  mustBeBuddy?: boolean;
  onlyDaytime?: boolean;
  onlyNighttime?: boolean;
  onlyFullMoon?: boolean;
  genderRequirement?: string;
  onlyUpsideDown?: boolean;
  noCandyCostViaTrade?: boolean;
  questDisplay?: PmQuestDisplay[];
  temporaryEvolution?: string;
}

export interface PmQuestCondition {
  type?: string;
  withOpponentPokemonBattleStatus?: { requireDefeat?: boolean; opponentPokemonType?: string[] };
  withPokemonType?: { pokemonType?: string[] };
  withCombatType?: { combatType?: string[] };
  withThrowType?: { throwType?: string };
}

export interface PmQuestGoal {
  target?: number;
  condition?: PmQuestCondition[];
}

export interface PmEvolutionQuest {
  questTemplateId?: string;
  questType?: string;
  goals?: PmQuestGoal[];
}

export interface PmEvolutionTemplate {
  templateId: string;
  data: {
    pokemonSettings?: {
      pokemonId: string;
      kmBuddyDistance?: number;
      evolutionBranch?: PmEvolutionBranch[];
    };
    evolutionQuestTemplate?: PmEvolutionQuest;
  };
}

const REGIONAL_SUFFIX: Array<[string, string]> = [
  ['_alola', '_alolan'],
  ['_galarian', '_galarian'],
  ['_hisuian', '_hisuian'],
  ['_paldea', '_paldean'],
];

/**
 * PokeMiners form suffixes that do not follow the normal regional spelling.
 * These keep the shipped Dex forms connected to their game-master rows.
 */
const FORM_ALIASES: Record<string, string> = {
  zygarde_ten_percent: 'zygarde_10',
  zygarde_fifty_percent: 'zygarde',
  zygarde_complete_fifty_percent: 'zygarde_complete',
  zygarde_complete_ten_percent: 'zygarde_complete',
  minior: 'minior_core',
  oricorio_pompom: 'oricorio_pom_pom',
};

const TYPE_SET = new Set<string>(TYPES);

/** PokeMiners form suffixes → PvPoke form ids. */
export function mapPmFormSuffix(value: string): string {
  let id = value.toLowerCase();
  for (const [from, to] of REGIONAL_SUFFIX) {
    if (id.endsWith(from)) {
      id = id.slice(0, -from.length) + to;
      break;
    }
  }
  return id;
}

function appendCandidate(out: string[], id: string): void {
  const alias = FORM_ALIASES[id];
  if (alias && !out.includes(alias)) out.push(alias);
  if (!out.includes(id)) out.push(id);
}

function formCandidates(pokemonId: string, suffix: string): string[] {
  const out: string[] = [];
  const mapped = mapPmFormSuffix(suffix);
  appendCandidate(out, mapped);
  if (mapped.endsWith('_normal')) appendCandidate(out, mapped.slice(0, -'_normal'.length));
  if (mapped.endsWith('_standard')) appendCandidate(out, mapped.slice(0, -'_standard'.length));
  appendCandidate(out, pokemonId.toLowerCase());
  return out;
}

function resolveFormId(pokemonId: string, suffix: string, pvpIds: Set<string>): string | null {
  for (const candidate of formCandidates(pokemonId, suffix)) {
    if (pvpIds.has(candidate)) return candidate;
  }
  return null;
}

function resolveTargetId(branch: PmEvolutionBranch, pvpIds: Set<string>): string | null {
  if (!branch.evolution) return null;
  const out: string[] = [];
  if (branch.form) {
    const mapped = mapPmFormSuffix(branch.form);
    appendCandidate(out, mapped);
    if (mapped.endsWith('_normal')) appendCandidate(out, mapped.slice(0, -'_normal'.length));
    if (mapped.endsWith('_standard')) appendCandidate(out, mapped.slice(0, -'_standard'.length));
  }
  appendCandidate(out, branch.evolution.toLowerCase());
  for (const candidate of out) {
    if (pvpIds.has(candidate)) return candidate;
  }
  return null;
}

function evolutionItem(code: string | undefined, target: string): string | undefined {
  if (!code) return undefined;
  if (code === 'ITEM_BEANS') return 'ITEM_ZYGARDE_CELLS';
  if (code === 'ITEM_OTHER_EVOLUTION_STONE_A') return 'ITEM_GIMMIGHOUL_COIN';
  if (code.startsWith('ITEM_OTHER_EVOLUTION_STONE_MAPLE')) {
    if (target === 'appletun') return 'ITEM_SWEET_APPLE';
    if (target === 'flapple') return 'ITEM_TART_APPLE';
    if (target === 'dipplin') return 'ITEM_SYRUPY_APPLE';
  }
  return code;
}

function mapTypes(values: string[] | undefined): TypeName[] {
  const out: TypeName[] = [];
  for (const raw of values ?? []) {
    const type = raw.replace(/^POKEMON_TYPE_/, '').toLowerCase();
    if (TYPE_SET.has(type) && !out.includes(type as TypeName)) out.push(type as TypeName);
  }
  return out;
}

function typesFrom(
  conditions: PmQuestCondition[],
  pick: (condition: PmQuestCondition) => string[] | undefined,
): TypeName[] {
  const out: TypeName[] = [];
  for (const condition of conditions) {
    for (const type of mapTypes(pick(condition))) {
      if (!out.includes(type)) out.push(type);
    }
  }
  return out;
}

/**
 * Turn one PokeMiners evolution quest template into explicit requirements.
 * Returns false for a quest type we do not understand so the caller keeps the
 * honest "Special condition" marker.
 */
function applyQuest(step: EvolutionStep, quest: PmEvolutionQuest): boolean {
  const goal = quest.goals?.[0];
  if (!goal) return false;
  const target = typeof goal.target === 'number' && goal.target > 0 ? goal.target : undefined;
  if (target === undefined) return false;
  const conditions = goal.condition ?? [];
  switch (quest.questType) {
    case 'QUEST_BUDDY_EVOLUTION_WALK':
      step.buddyKm = step.buddyKm ?? target;
      step.buddy = true;
      return true;
    case 'QUEST_BUDDY_EARN_AFFECTION_POINTS':
      step.hearts = target;
      step.buddy = true;
      return true;
    case 'QUEST_BUDDY_FEED':
      step.treats = target;
      step.buddy = true;
      return true;
    case 'QUEST_USE_INCENSE':
      step.incense = target;
      return true;
    case 'QUEST_CATCH_POKEMON': {
      step.catchCount = target;
      const types = typesFrom(conditions, (condition) =>
        condition.type === 'WITH_POKEMON_TYPE' ? condition.withPokemonType?.pokemonType : undefined,
      );
      if (types.length > 0) step.catchTypes = types;
      return true;
    }
    case 'QUEST_FIGHT_POKEMON': {
      step.defeatCount = target;
      const types = typesFrom(conditions, (condition) =>
        condition.type === 'WITH_OPPONENT_POKEMON_BATTLE_STATUS'
          ? condition.withOpponentPokemonBattleStatus?.opponentPokemonType
          : undefined,
      );
      if (types.length > 0) step.defeatTypes = types;
      return true;
    }
    case 'QUEST_COMPLETE_RAID_BATTLE':
      step.raidWins = target;
      return true;
    case 'QUEST_COMPLETE_BATTLE': {
      step.raidWins = target;
      const types = typesFrom(conditions, (condition) =>
        condition.type === 'WITH_POKEMON_TYPE' ? condition.withPokemonType?.pokemonType : undefined,
      );
      if (types.length > 0) step.raidTypes = types;
      const combatTypes = conditions.flatMap((condition) =>
        condition.type === 'WITH_COMBAT_TYPE' ? condition.withCombatType?.combatType ?? [] : [],
      );
      if (combatTypes.some((type) => type === 'COMBAT_TYPE_DMAX' || type === 'COMBAT_TYPE_GMAX')) {
        step.maxBattles = true;
      }
      return true;
    }
    case 'QUEST_LAND_THROW': {
      const throws = conditions.flatMap((condition) =>
        condition.type === 'WITH_THROW_TYPE' ? [condition.withThrowType?.throwType] : [],
      );
      if (!throws.includes('ACTIVITY_CATCH_EXCELLENT_THROW')) return false;
      step.excellentThrows = target;
      return true;
    }
    default:
      return false;
  }
}

function normaliseBranch(
  branch: PmEvolutionBranch,
  target: string,
  quests: Map<string, PmEvolutionQuest>,
): EvolutionStep {
  const step: EvolutionStep = { to: target };
  if (branch.candyCost !== undefined) step.candy = branch.candyCost;
  const item = evolutionItem(branch.evolutionItemRequirement, target);
  if (item) step.item = item;
  if (branch.evolutionItemRequirementCost !== undefined) step.itemCount = branch.evolutionItemRequirementCost;
  if (branch.lureItemRequirement) step.lure = branch.lureItemRequirement;
  if (branch.kmBuddyDistanceRequirement !== undefined) step.buddyKm = branch.kmBuddyDistanceRequirement;
  if (branch.mustBeBuddy) step.buddy = true;
  if (branch.onlyDaytime) step.day = true;
  if (branch.onlyNighttime) step.night = true;
  if (branch.onlyFullMoon) step.fullMoon = true;
  if (branch.genderRequirement === 'MALE') step.gender = 'male';
  if (branch.genderRequirement === 'FEMALE') step.gender = 'female';
  if (branch.onlyUpsideDown) step.upsideDown = true;
  if (branch.noCandyCostViaTrade) step.trade = true;

  let questHandled = false;
  for (const display of branch.questDisplay ?? []) {
    const quest = display.questRequirementTemplateId
      ? quests.get(display.questRequirementTemplateId)
      : undefined;
    if (quest && applyQuest(step, quest)) questHandled = true;
  }
  const hasQuest = Boolean(branch.questDisplay && branch.questDisplay.length > 0);
  if (hasQuest && !questHandled) step.special = true;
  return step;
}

function scoreStep(step: EvolutionStep): number {
  return Object.keys(step).length;
}

/**
 * Build the compact evolution fixture from one PokeMiners game master, the
 * trimmed PvPoke gamemaster and PokeAPI gender rates keyed by species id.
 * Only targets that exist in the released PvPoke catalogue are kept.
 */
export function extractEvolutionFixture(
  pm: PmEvolutionTemplate[],
  pvpoke: PvpokeGamemaster,
  genderRates: Record<string, number>,
): EvolutionFixture {
  const pvpIds = new Set(
    pvpoke.pokemon.filter((pokemon) => pokemon.released !== false).map((pokemon) => pokemon.speciesId),
  );
  const dexById = new Map(pvpoke.pokemon.map((pokemon) => [pokemon.speciesId, pokemon.dex]));
  const quests = new Map<string, PmEvolutionQuest>();
  for (const template of pm) {
    const quest = template.data.evolutionQuestTemplate;
    if (quest) quests.set(template.templateId, quest);
  }
  const pending = new Map<string, { buddyKm?: number; steps: Map<string, EvolutionStep> }>();
  const unknownItems = new Set<string>();

  for (const template of pm) {
    const settings = template.data.pokemonSettings;
    if (!settings) continue;
    const match = /^V\d+_POKEMON_(.+)$/.exec(template.templateId);
    if (!match) continue;
    const suffix = match[1]!;
    const formId = resolveFormId(settings.pokemonId, suffix, pvpIds);
    if (!formId) continue;
    const entry: { buddyKm?: number; steps: Map<string, EvolutionStep> } =
      pending.get(formId) ?? { steps: new Map<string, EvolutionStep>() };
    if (entry.buddyKm === undefined && typeof settings.kmBuddyDistance === 'number') {
      entry.buddyKm = settings.kmBuddyDistance;
    }
    for (const branch of settings.evolutionBranch ?? []) {
      if (branch.temporaryEvolution || !branch.evolution) continue;
      const target = resolveTargetId(branch, pvpIds);
      if (!target || target === formId) continue;
      const step = normaliseBranch(branch, target, quests);
      if (step.item && !(step.item in EVOLUTION_ITEM_LABELS)) unknownItems.add(step.item);
      if (step.lure && !(step.lure in EVOLUTION_LURE_LABELS)) unknownItems.add(step.lure);
      const existing = entry.steps.get(target);
      if (!existing || scoreStep(step) > scoreStep(existing)) entry.steps.set(target, step);
    }
    pending.set(formId, entry);
  }
  if (unknownItems.size > 0) {
    throw new Error(`Unmapped evolution item or lure codes: ${[...unknownItems].sort().join(', ')}`);
  }

  const forms: Record<string, EvolutionFixtureForm> = {};
  for (const [formId, entry] of [...pending.entries()].sort(([a], [b]) => a.localeCompare(b))) {
    const dex = dexById.get(formId);
    const genderRate = dex !== undefined ? genderRates[String(dex)] : undefined;
    const out: EvolutionFixtureForm = {};
    if (entry.buddyKm !== undefined) out.buddyKm = entry.buddyKm;
    if (genderRate !== undefined && Number.isInteger(genderRate) && genderRate >= -1 && genderRate <= 8) {
      out.genderRate = genderRate;
    }
    if (entry.steps.size > 0) out.evolvesTo = [...entry.steps.values()];
    if (out.buddyKm !== undefined || out.genderRate !== undefined || out.evolvesTo) forms[formId] = out;
  }
  return { forms };
}

/** Parse PokeAPI pokemon_species.csv into species id → female gender rate. */
export function parseGenderRates(csv: string): Record<string, number> {
  const out: Record<string, number> = {};
  for (const line of csv.trim().split(/\r?\n/).slice(1)) {
    const columns = line.split(',');
    const id = columns[0];
    // Header: id, identifier, generation_id, evolves_from_species_id,
    // evolution_chain_id, color_id, shape_id, habitat_id, gender_rate, …
    const rate = Number(columns[8]);
    if (!id || !Number.isInteger(rate) || rate < -1 || rate > 8) continue;
    out[id] = rate;
  }
  return out;
}
