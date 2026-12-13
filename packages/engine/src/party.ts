import { breakpointPlan } from './breakpoints.js';
import {
  incomingDpsValue,
  moveCycleDps,
  moveDamageAtMultiplier,
  moveMultiplierValue,
  raidStats,
} from './damage.js';
import { cpAtLevel } from './iv.js';
import { bestMoveset } from './moveset.js';
import { powerUpCostBetween } from './powerup.js';
import { modeLabel } from './presets.js';
import { FRIENDSHIP_LABEL, RELOBBY_SECONDS, WEATHER_LABEL } from './constants.js';
import type {
  Form,
  Ivs,
  LobbyConfig,
  Move,
  OwnedPokemon,
  PartyConfig,
  PartyResult,
  PartySlot,
  PartyVerdict,
  RaidBoss,
  TypeName,
} from './types.js';

export interface CatalogueIndex {
  forms: Map<string, Form>;
  moves: Map<string, Move>;
}

export interface PartyInput {
  box: OwnedPokemon[];
  boss: RaidBoss;
  config: PartyConfig;
  catalogue: CatalogueIndex;
  now: number;
}

interface Candidate {
  mon: OwnedPokemon;
  form: Form;
  fast: Move;
  charged: Move;
  dps: number;
  tdoWorst: number;
  tdoBest: number;
  /** False until the boss movesets were evaluated for this candidate. */
  tdoReady: boolean;
  /** Ranking score, computed once before the selection sort. */
  score: number;
  hp: number;
  defence: number;
  levelX2: number;
  cp: number;
  assumedMoves: boolean;
}

const MODE_SCORE = {
  max_dps: (c: Candidate) => c.dps,
  max_tdo: (c: Candidate) => c.tdoWorst,
  survive_clock: (c: Candidate) => c.tdoWorst,
  cheapest: (c: Candidate) => {
    const cost = powerUpCostBetween(c.levelX2, 80, {
      shadow: c.mon.flags.shadow,
      purified: c.mon.flags.purified,
    });
    return c.dps / (1 + cost.dust / 300_000);
  },
  keep_one_each: (c: Candidate) => c.tdoWorst,
} satisfies Record<PartyConfig['mode'], (c: Candidate) => number>;

export function buildParty(input: PartyInput): PartyResult {
  const { box, boss, config, catalogue, now } = input;
  const bossForm = catalogue.forms.get(boss.formId);
  const warnings: string[] = [];
  const bossTypes = formTypes(bossForm);

  const bossMovesets = boss.movesets
    .map((set) => ({
      fast: catalogue.moves.get(set.fast),
      charged: catalogue.moves.get(set.charged),
    }))
    .filter((set): set is { fast: Move; charged: Move } => Boolean(set.fast?.isFast && set.charged && !set.charged.isFast));

  let movesets = bossMovesets;
  if (movesets.length === 0) {
    warnings.push('Boss moveset unknown in this bundle; survival numbers are a neutral estimate.');
    movesets = [{ fast: syntheticMove(true), charged: syntheticMove(false) }];
  } else if (movesets.length > 1) {
    warnings.push(`Ranked against the boss's worst of ${movesets.length} movesets.`);
  }

  const megaCandidate = config.lobby.megaFormId ? catalogue.forms.get(config.lobby.megaFormId) : undefined;
  const megaForm = megaCandidate && (megaCandidate.isMega || megaCandidate.isPrimal) ? megaCandidate : undefined;
  if (config.lobby.megaFormId && !megaCandidate) {
    warnings.push('The selected mega is not in the catalogue; its boost was ignored.');
  } else if (config.lobby.megaFormId && !megaForm) {
    warnings.push('The selected Pokémon is not a Mega or Primal form; its boost was ignored.');
  }
  if (config.lobby.megaFormId && config.lobby.megaAlreadyUsed) {
    warnings.push('A mega has already been used in this lobby, so the mega boost was dropped.');
  }
  if (config.lobby.partyPower && config.lobby.partySize < 2) {
    warnings.push('Party Power needs a party of at least 2; it was ignored.');
  }
  if (config.lobby.partySize > 4) warnings.push('Party Play supports at most 4 trainers; Party Power used the 4-trainer meter.');
  if (boss.endsAt < now) warnings.push('This boss has already despawned in the current bundle.');
  if (boss.startsAt > now) warnings.push('This boss has not hatched yet.');

  const megaTypes = megaForm ? formTypes(megaForm) : undefined;
  // Only these modes rank by survival. Max DPS and cheapest can skip boss
  // damage for the whole box and pay for it on the six picked rows.
  const needsTdo =
    config.mode === 'max_tdo' || config.mode === 'survive_clock' || config.mode === 'keep_one_each';
  const candidates: Candidate[] = [];
  // raidStats and cpAtLevel read the IVs immediately and never keep them.
  // Reuse one object instead of allocating one per box row.
  const ivs: Ivs = { atk: 0, def: 0, sta: 0 };
  for (const mon of box) {
    if (mon.deletedAt !== null) continue;
    if (mon.flags.shadow && !config.filters.allowShadow) continue;
    const form = catalogue.forms.get(mon.formId);
    if (!form) continue;
    ivs.atk = mon.ivAtk;
    ivs.def = mon.ivDef;
    ivs.sta = mon.ivSta;
    const stats = raidStats(form, ivs, mon.levelX2, {
      shadow: mon.flags.shadow,
      bestBuddy: mon.flags.bestBuddy,
    });
    const attackerTypes = formTypes(form);
    const pair = bestMoveset({
      form,
      moves: catalogue.moves,
      lobby: config.lobby,
      bossDefence: boss.bossDef,
      bossTypes,
      attack: stats.attack,
      attackerTypes,
      requireOwnedMoves: config.filters.requireOwnedMoves,
      fastMove: mon.fastMove,
      chargedMove: mon.chargedMove,
      // The party builder has always chosen its pair before the lobby's mega
      // boost and applied that boost to the final cycle below. Keep that order
      // so saved parties and their numbers do not change.
      megaTypes: undefined,
    });
    if (!pair) continue;

    const fastValue = moveMultiplierValue({
      form,
      move: pair.fast,
      lobby: config.lobby,
      bossTypes,
      attackerTypes,
      megaTypes,
    });
    const chargedValue = moveMultiplierValue({
      form,
      move: pair.charged,
      lobby: config.lobby,
      bossTypes,
      attackerTypes,
      megaTypes,
    });
    const dps = moveCycleDps(
      pair.fast,
      pair.charged,
      moveDamageAtMultiplier(pair.fast.power, stats.attack, boss.bossDef, fastValue),
      moveDamageAtMultiplier(pair.charged.power, stats.attack, boss.bossDef, chargedValue),
      config.lobby.partyPower && config.lobby.partySize >= 2,
      Math.min(4, Math.max(2, config.lobby.partySize)),
    );

    const candidate: Candidate = {
      mon,
      form,
      fast: pair.fast,
      charged: pair.charged,
      dps,
      tdoWorst: 0,
      tdoBest: 0,
      tdoReady: false,
      score: 0,
      hp: stats.hp,
      defence: stats.defence,
      levelX2: mon.levelX2,
      cp: cpAtLevel(form, ivs, mon.levelX2),
      assumedMoves: pair.assumed,
    };
    if (needsTdo) {
      fillTdo(candidate, movesets, boss, config, bossForm ?? pseudoForm(boss, bossTypes), bossTypes);
    }
    candidates.push(candidate);
  }

  if (candidates.some((c) => c.assumedMoves)) {
    warnings.push('One or more movesets were assumed because no moves were recorded for that Pokémon.');
  }

  const picked = selectParty(candidates, config);
  // Max DPS and cheapest rank without survival, so only the winners need it.
  if (!needsTdo) {
    const bossPseudo = bossForm ?? pseudoForm(boss, bossTypes);
    for (const c of picked) fillTdo(c, movesets, boss, config, bossPseudo, bossTypes);
  }
  if (picked.length < 6) {
    warnings.push(`Only ${picked.length} usable counter${picked.length === 1 ? '' : 's'} in this box; the party will faint.`);
  }
  if (config.filters.keepOneEach && new Set(picked.map((p) => p.form.speciesId)).size < picked.length) {
    warnings.push('Keep one of each could not be satisfied with this box.');
  }

  const partyDps = picked.reduce((sum, c) => sum + c.dps, 0);
  const partyTdo = picked.reduce((sum, c) => sum + c.tdoWorst, 0);
  const partyTdoBest = picked.reduce((sum, c) => sum + c.tdoBest, 0);
  const partyHp = picked.reduce((sum, c) => sum + c.hp, 0);
  const worst = worstMoveset(movesets, boss, picked, config, bossForm, bossTypes);

  const slots: PartySlot[] = picked.map((c) => {
    const cost = powerUpCostBetween(c.levelX2, c.levelX2, { shadow: c.mon.flags.shadow });
    return {
      pokemonId: c.mon.id,
      formId: c.form.id,
      levelX2: c.levelX2,
      fastMove: c.fast.id,
      chargedMove: c.charged.id,
      dps: round(c.dps),
      tdo: round(c.tdoWorst),
      damageShare: partyTdo > 0 ? round((c.tdoWorst / partyTdo) * 100) : 0,
      ivs: { atk: c.mon.ivAtk, def: c.mon.ivDef, sta: c.mon.ivSta },
      cp: c.cp,
      powerUpDust: cost.dust,
      powerUpCandy: cost.candy,
      powerUpXl: cost.xl,
      reasons: reasonsFor(c, config.mode, picked),
    };
  });

  const verdict = computeVerdict({
    bossHp: boss.bossHp,
    partyDps,
    partyTdo,
    players: config.lobby.players,
    slots: slots.length,
  });

  const upgrade = bestUpgrade(picked, boss.bossDef, config, bossTypes);
  if (upgrade) verdict.advice = `${verdict.advice} ${upgrade}`.trim();

  return {
    bossId: boss.id,
    bossFormId: boss.formId,
    config,
    slots,
    partyDps: round(partyDps),
    partyTdo: round(partyTdo),
    partyHp,
    verdict,
    bestCaseTtwSeconds: round(
      timeToWin(boss.bossHp, partyDps, partyTdoBest, config.lobby.players),
    ),
    worstBossMoveset: worst ? { fast: worst.fast.id, charged: worst.charged.id } : null,
    warnings,
    configSentence: configSentence(config, catalogue.forms),
    generatedAt: now,
  };
}

const typeCache = new WeakMap<Form, TypeName[]>();

function formTypes(form: Form | undefined): TypeName[] {
  if (!form) return ['normal'];
  const hit = typeCache.get(form);
  if (hit) return hit;
  const types: TypeName[] = [form.type1, ...(form.type2 ? [form.type2] : [])];
  typeCache.set(form, types);
  return types;
}

/**
 * Evaluate the boss movesets for one candidate. Called for every row in the
 * survival modes, and only for the six winners in the DPS modes.
 */
function fillTdo(
  candidate: Candidate,
  movesets: Array<{ fast: Move; charged: Move }>,
  boss: RaidBoss,
  config: PartyConfig,
  bossForm: Form,
  bossTypes: TypeName[],
): void {
  if (candidate.tdoReady) return;
  let tdoWorst = Infinity;
  let tdoBest = 0;
  const attackerTypes = formTypes(candidate.form);
  for (const moveset of movesets) {
    const incoming = incomingDpsValue(
      boss.bossAtk,
      candidate.defence,
      attackerTypes,
      moveset,
      config.lobby,
      bossForm,
    );
    const survival = incoming > 0 ? candidate.hp / incoming : Infinity;
    const tdo = candidate.dps * survival;
    tdoWorst = Math.min(tdoWorst, tdo);
    tdoBest = Math.max(tdoBest, tdo);
  }
  candidate.tdoWorst = Number.isFinite(tdoWorst) ? tdoWorst : 0;
  candidate.tdoBest = tdoBest;
  candidate.tdoReady = true;
}

/**
 * Two passes: distinct forms first, then the best remaining duplicates. The
 * game allows duplicates; a party of six Garchomps is legal and occasionally
 * correct, so it is never forbidden — only avoided while a choice exists.
 */
function selectParty(candidates: Candidate[], config: PartyConfig): Candidate[] {
  const scorer = MODE_SCORE[config.mode];
  // Score once per candidate. The cheapest mode called the power-up cost on
  // every comparator swap before this; the sort itself must not do real work.
  for (const candidate of candidates) candidate.score = scorer(candidate);
  const sorted = [...candidates].sort(
    (a, b) => b.score - a.score || b.dps - a.dps || a.mon.id.localeCompare(b.mon.id),
  );
  const picked: Candidate[] = [];
  const seenForms = new Set<string>();
  const seenSpecies = new Set<string>();

  const canTake = (c: Candidate) => {
    if (picked.includes(c)) return false;
    if (config.filters.keepOneEach) return !seenSpecies.has(c.form.speciesId);
    return true;
  };
  const take = (c: Candidate) => {
    picked.push(c);
    seenForms.add(c.form.id);
    seenSpecies.add(c.form.speciesId);
  };

  for (const c of sorted) {
    if (picked.length >= 6) break;
    if (canTake(c) && !seenForms.has(c.form.id)) take(c);
  }
  for (const c of sorted) {
    if (picked.length >= 6) break;
    if (canTake(c)) take(c);
  }
  return picked;
}

function reasonsFor(candidate: Candidate, mode: PartyConfig['mode'], picked: Candidate[]): string[] {
  const reasons: string[] = [];
  const rank = [...picked].sort((a, b) => b.dps - a.dps).findIndex((c) => c === candidate);
  if (rank === 0) reasons.push('Highest DPS in this party');
  const tdoRank = [...picked].sort((a, b) => b.tdoWorst - a.tdoWorst).findIndex((c) => c === candidate);
  if (tdoRank === 0) reasons.push('Highest TDO in this party');
  if (mode === 'cheapest') reasons.push('Already powered; lowest extra investment');
  if (mode === 'keep_one_each') reasons.push('Only one of this species in the party');
  if (candidate.assumedMoves) reasons.push('Moveset assumed (not recorded)');
  if (reasons.length === 0) reasons.push(modeLabel(mode).en);
  return reasons;
}

function worstMoveset(
  movesets: Array<{ fast: Move; charged: Move }>,
  boss: RaidBoss,
  picked: Candidate[],
  config: PartyConfig,
  bossForm: Form | undefined,
  bossTypes: TypeName[],
): { fast: Move; charged: Move } | null {
  if (movesets.length === 0 || picked.length === 0) return null;
  let worst = movesets[0]!;
  let highest = -Infinity;
  for (const set of movesets) {
    let total = 0;
    for (const c of picked) {
      total += incomingDpsValue(
        boss.bossAtk,
        c.defence,
        formTypes(c.form),
        set,
        config.lobby,
        bossForm ?? pseudoForm(boss, bossTypes),
      );
    }
    if (total > highest) {
      highest = total;
      worst = set;
    }
  }
  return worst;
}

function syntheticMove(fast: boolean): Move {
  return fast
    ? { id: '_neutral_fast', name: 'Neutral fast', type: 'normal', power: 5, durationMs: 1000, energyDelta: 10, isFast: true }
    : { id: '_neutral_charged', name: 'Neutral charged', type: 'normal', power: 50, durationMs: 2000, energyDelta: -50, isFast: false };
}

function pseudoForm(boss: RaidBoss, types: TypeName[]): Form {
  return {
    id: `_boss_${boss.id}`,
    speciesId: boss.formId,
    dex: 0,
    nameEn: 'Boss',
    nameJa: 'ボス',
    type1: types[0] ?? 'normal',
    type2: types[1] ?? null,
    base: { atk: boss.bossAtk, def: boss.bossDef, sta: boss.bossHp },
    isShadow: false,
    isMega: false,
    isPrimal: false,
    released: true,
    fastMoves: [],
    chargedMoves: [],
  };
}

export function timeToWin(bossHp: number, partyDps: number, partyTdo: number, players: number): number {
  const group = Math.max(1, players);
  if (partyDps <= 0 || partyTdo <= 0) return Infinity;
  const damagePerRound = partyTdo * group;
  const fullRounds = Math.floor(bossHp / damagePerRound);
  const remainder = bossHp - fullRounds * damagePerRound;
  const relobbies = remainder > 0 ? fullRounds : Math.max(0, fullRounds - 1);
  const roundSeconds = partyTdo / partyDps;
  const remainderSeconds = remainder / (partyDps * group);
  return fullRounds * roundSeconds + remainderSeconds + relobbies * RELOBBY_SECONDS;
}

function computeVerdict(input: {
  bossHp: number;
  partyDps: number;
  partyTdo: number;
  players: number;
  slots: number;
}): PartyVerdict {
  const players = Math.max(1, input.players);
  const ttwSeconds = timeToWin(input.bossHp, input.partyDps, input.partyTdo, players);
  const coverage = input.partyTdo > 0 ? Math.min(1, (players * input.partyTdo) / input.bossHp) : 0;

  let playersNeeded = 20;
  for (let n = 1; n <= 20; n++) {
    if (timeToWin(input.bossHp, input.partyDps, input.partyTdo, n) <= 300) {
      playersNeeded = n;
      break;
    }
  }

  const fullRounds = input.partyTdo > 0 ? Math.floor(input.bossHp / (players * input.partyTdo)) : 0;
  const remainder = input.bossHp - fullRounds * players * input.partyTdo;
  const relobbies = coverage >= 1 ? 0 : Math.max(0, remainder > 0 ? fullRounds : fullRounds - 1);
  const faintsExpected = Math.min(
    input.slots * players,
    input.slots === 0
      ? 0
      : Math.round(Math.min(input.bossHp, players * input.partyTdo) / (input.partyTdo / input.slots)),
  );

  let label: PartyVerdict['label'];
  let headline: string;
  let advice: string;

  if (input.partyDps <= 0 || input.slots === 0) {
    label = 'will_faint';
    headline = 'No usable counters in this box.';
    advice = 'Scan a few attackers or relax the filters.';
  } else if (coverage < 1) {
    label = 'will_faint';
    headline = `Your party faints at ~${Math.round(coverage * 100)}%; expect ${relobbies || 1} rejoin${relobbies === 1 ? '' : 's'}.`;
    advice =
      playersNeeded > players
        ? `${playersNeeded} players makes it comfortable; you have ${players}.`
        : 'Power up one attacker past its next breakpoint to finish without a rejoin.';
  } else if (ttwSeconds > 300) {
    label = 'short';
    headline = `Short by ${Math.ceil(ttwSeconds - 300)}s at ${players} players.`;
    advice = playersNeeded <= 20 ? `${playersNeeded} players is enough.` : 'More than 20 players, or stronger counters, are needed.';
  } else if (ttwSeconds <= 180) {
    label = 'comfortable';
    headline = `Comfortable: ${Math.round(ttwSeconds)}s at ${players} players.`;
    advice = 'No changes needed.';
  } else {
    label = 'tight';
    headline = `Tight: ${Math.round(ttwSeconds)}s at ${players} players.`;
    advice = playersNeeded > players ? `${playersNeeded} players would make it comfortable.` : 'One extra breakpoint would add margin.';
  }

  if (input.slots < 6 && label !== 'will_faint') {
    advice = 'You have fewer than six usable counters; add players.';
  }

  return {
    ttwSeconds: Number.isFinite(ttwSeconds) ? round(ttwSeconds) : 0,
    firstPartyCoverage: round(coverage * 100),
    playersNeeded,
    faintsExpected,
    relobbies,
    label,
    headline,
    advice,
  };
}

function bestUpgrade(
  picked: Candidate[],
  bossDefence: number,
  config: PartyConfig,
  bossTypes: TypeName[],
): string | null {
  if (picked.length === 0) return null;
  let best: { text: string; gain: number } | null = null;
  for (const c of picked.slice(0, 3)) {
    const plan = breakpointPlan({
      form: c.form,
      ivs: { atk: c.mon.ivAtk, def: c.mon.ivDef, sta: c.mon.ivSta },
      fromLevelX2: c.levelX2,
      move: c.fast,
      bossDefence,
      lobby: config.lobby,
      bossTypes,
      shadow: c.mon.flags.shadow,
      bestBuddy: c.mon.flags.bestBuddy,
    });
    if (!plan.next || plan.next.dust > 150_000) continue;
    const current = plan.rows.find((r) => r.levelX2 === c.levelX2)?.damage ?? 0;
    const gain = plan.next.damage - current;
    if (gain > 0 && (!best || gain > best.gain)) {
      best = {
        text: `Power up ${c.form.nameEn} to level ${plan.next.level} for +${gain} fast-move damage (${plan.next.dust.toLocaleString('en-US')} dust).`,
        gain,
      };
    }
  }
  return best?.text ?? null;
}

export function partyToText(result: PartyResult, catalogue: CatalogueIndex, lang: 'en' | 'ja' = 'en'): string {
  const lines = result.slots.map((slot, index) => {
    const form = catalogue.forms.get(slot.formId);
    const fast = catalogue.moves.get(slot.fastMove);
    const charged = catalogue.moves.get(slot.chargedMove);
    const name = form ? (lang === 'ja' ? form.nameJa : form.nameEn) : slot.formId;
    return `${index + 1}. ${name} L${formatLevel(slot.levelX2)} — ${fast?.name ?? slot.fastMove} / ${charged?.name ?? slot.chargedMove}`;
  });
  return lines.join('\n');
}

export function formatLevel(levelX2: number): string {
  return levelX2 % 2 === 0 ? String(levelX2 / 2) : `${(levelX2 / 2).toFixed(1)}`;
}

export function configSentence(config: PartyConfig, forms: Map<string, Form>): string {
  const lobby: LobbyConfig = config.lobby;
  const bits: string[] = [
    `${lobby.players} player${lobby.players === 1 ? '' : 's'}`,
    lobby.remote ? 'remote' : 'in person',
    WEATHER_LABEL[lobby.weather].en,
  ];
  if (lobby.megaFormId && !lobby.megaAlreadyUsed) {
    const mega = forms.get(lobby.megaFormId);
    bits.push(`${mega?.nameEn ?? lobby.megaFormId} boosting`);
  }
  if (lobby.partyPower && lobby.partySize >= 2) bits.push(`Party Power (${lobby.partySize})`);
  if (lobby.friendship !== 'none') bits.push(FRIENDSHIP_LABEL[lobby.friendship].en);
  bits.push(modeLabel(config.mode).en);
  if (lobby.remote) bits.push('remote damage is an estimate');
  return bits.join(', ');
}

function round(value: number): number {
  return Math.round(value * 100) / 100;
}
