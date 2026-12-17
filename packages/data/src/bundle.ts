import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import {
  EVOLUTION_ITEM_LABELS,
  EVOLUTION_LURE_LABELS,
  TYPES,
  type BundleMeta,
  type Catalogue,
  type GameEvent,
} from '@pt/engine';
import { buildBosses } from './bosses.js';
import { BOSS_SEEDS, buildCups, EVENTS } from './fixtures.js';
import { normalise } from './normalise.js';
import type { SourceFixtures } from './schema.js';

export interface BuildResult {
  bundle: Catalogue;
  warnings: string[];
}

export function buildBundle(fixtures: SourceFixtures, previous?: Catalogue): BuildResult {
  const { pvpoke, pve, jaNames, evolution, rankings, snapshot } = fixtures;
  const normalised = normalise(pvpoke, pve, jaNames, evolution);
  const formIds = new Set(normalised.forms.map((f) => f.id));
  const bosses = buildBosses(BOSS_SEEDS, normalised.forms, normalised.moves);
  const bossIds = new Set(bosses.map((b) => b.id));

  const events: GameEvent[] = EVENTS.map((event) => ({
    ...event,
    featuredFormIds: event.featuredFormIds.filter((id) => formIds.has(id)),
    featuredBossIds: event.featuredBossIds.filter((id) => bossIds.has(id)),
  }));

  const cups = buildCups(rankings, formIds);

  const sources = snapshot.sources.map((source) => ({
    id: source.id,
    label: source.label,
    fetchedAt: source.fetchedAt,
    recordCount:
      source.id === 'pvpoke'
        ? normalised.forms.length
        : source.id === 'pokeminers'
          ? normalised.moves.length
          : source.id === 'pokeapi'
            ? Object.keys(jaNames).length
            : source.id === 'pokeapi-species'
              ? snapshot.counts.genderRates ?? 0
              : 0,
    // The build only runs when every upstream fixture loaded. A source that
    // was fetched more than a day before the build is still called stale here
    // rather than pretending every label is uniformly fresh.
    status: snapshot.fetchedAt - source.fetchedAt > 24 * 3600_000 ? ('stale' as const) : ('ok' as const),
  }));

  const counts = {
    forms: normalised.forms.length,
    moves: normalised.moves.length,
    bosses: bosses.length,
    events: events.length,
    cups: cups.length,
  };

  const contentForHash = { forms: normalised.forms, moves: normalised.moves, bosses, events, cups };
  const version = `v1-${createHash('sha256').update(JSON.stringify(contentForHash)).digest('hex').slice(0, 10)}`;

  const meta: BundleMeta = {
    schemaVersion: 1,
    version,
    builtAt: Math.max(snapshot.fetchedAt, ...snapshot.sources.map((s) => s.fetchedAt)),
    oldestSourceAt: Math.min(...snapshot.sources.map((s) => s.fetchedAt)),
    // Forms and moves are ingested upstream. Bosses, events and cups are
    // curated fixtures; the bundle says so rather than implying a live feed.
    sampleRotation: true,
    sources,
    counts,
  };

  const bundle: Catalogue = { meta, forms: normalised.forms, moves: normalised.moves, bosses, events, cups };
  const errors = validateBundle(bundle);
  if (errors.length > 0) {
    throw new Error(`Bundle validation failed:\n- ${errors.join('\n- ')}`);
  }
  if (previous) {
    meta.changelog = diffBundles(previous, bundle);
  }
  return { bundle, warnings: normalised.warnings };
}

/**
 * Validation is intentionally strict: a bundle that references a missing form
 * or move is a silent wrong answer on the party screen, which is worse than a
 * failed build.
 */
export function validateBundle(bundle: Catalogue): string[] {
  const errors: string[] = [];
  const formIds = new Set<string>();
  const moveIds = new Set<string>();
  const bossIds = new Set<string>();
  const eventIds = new Set<string>();
  const cupIds = new Set<string>();

  for (const form of bundle.forms) {
    if (formIds.has(form.id)) errors.push(`Duplicate form id ${form.id}`);
    formIds.add(form.id);
    if (!Number.isFinite(form.base.atk) || !Number.isFinite(form.base.def) || !Number.isFinite(form.base.sta)) {
      errors.push(`Form ${form.id} has non-finite stats`);
    }
    if (form.base.atk <= 0 || form.base.def <= 0 || form.base.sta <= 0) errors.push(`Form ${form.id} has non-positive stats`);
    if (!form.nameEn || !form.nameJa) errors.push(`Form ${form.id} is missing a name`);
    if (form.buddyKm !== undefined && (!Number.isFinite(form.buddyKm) || form.buddyKm <= 0)) {
      errors.push(`Form ${form.id} has an invalid buddy distance`);
    }
    if (
      form.genderRate !== undefined &&
      (!Number.isInteger(form.genderRate) || form.genderRate < -1 || form.genderRate > 8)
    ) {
      errors.push(`Form ${form.id} has an invalid gender rate`);
    }
  }
  for (const form of bundle.forms) {
    const targets = new Set<string>();
    for (const step of form.evolvesTo ?? []) {
      if (!formIds.has(step.to)) errors.push(`Form ${form.id} evolves to missing form ${step.to}`);
      if (step.to === form.id) errors.push(`Form ${form.id} evolves to itself`);
      if (targets.has(step.to)) errors.push(`Form ${form.id} lists evolution target ${step.to} twice`);
      targets.add(step.to);
      if (step.candy !== undefined && (!Number.isFinite(step.candy) || step.candy < 0)) {
        errors.push(`Form ${form.id} evolution to ${step.to} has an invalid candy cost`);
      }
      if (step.buddyKm !== undefined && (!Number.isFinite(step.buddyKm) || step.buddyKm <= 0)) {
        errors.push(`Form ${form.id} evolution to ${step.to} has an invalid buddy distance`);
      }
      if (step.itemCount !== undefined && (!Number.isFinite(step.itemCount) || step.itemCount <= 0)) {
        errors.push(`Form ${form.id} evolution to ${step.to} has an invalid item count`);
      }
      if (step.gender !== undefined && step.gender !== 'male' && step.gender !== 'female') {
        errors.push(`Form ${form.id} evolution to ${step.to} has an invalid gender requirement`);
      }
      if (step.item !== undefined && !(step.item in EVOLUTION_ITEM_LABELS)) {
        errors.push(`Form ${form.id} evolution to ${step.to} has an unmapped item ${step.item}`);
      }
      if (step.lure !== undefined && !(step.lure in EVOLUTION_LURE_LABELS)) {
        errors.push(`Form ${form.id} evolution to ${step.to} has an unmapped lure ${step.lure}`);
      }
      const counts = [
        ['hearts', step.hearts],
        ['treats', step.treats],
        ['incense', step.incense],
        ['catchCount', step.catchCount],
        ['defeatCount', step.defeatCount],
        ['raidWins', step.raidWins],
        ['excellentThrows', step.excellentThrows],
      ] as const;
      for (const [name, value] of counts) {
        if (value !== undefined && (!Number.isInteger(value) || value <= 0)) {
          errors.push(`Form ${form.id} evolution to ${step.to} has an invalid ${name}`);
        }
      }
      const typeLists = [
        ['catchTypes', step.catchTypes],
        ['defeatTypes', step.defeatTypes],
        ['raidTypes', step.raidTypes],
      ] as const;
      for (const [name, values] of typeLists) {
        if (!values) continue;
        if (values.length === 0 || values.some((type) => !(TYPES as readonly string[]).includes(type))) {
          errors.push(`Form ${form.id} evolution to ${step.to} has invalid ${name}`);
        }
      }
    }
  }
  // Evolution branches must be acyclic; a loop would make the tree walker stop
  // early and hide part of the family.
  const visiting = new Set<string>();
  const done = new Set<string>();
  const formById = new Map(bundle.forms.map((form) => [form.id, form]));
  const visit = (id: string): void => {
    if (done.has(id)) return;
    if (visiting.has(id)) {
      errors.push(`Evolution graph has a cycle at ${id}`);
      return;
    }
    visiting.add(id);
    for (const step of formById.get(id)?.evolvesTo ?? []) {
      if (formById.has(step.to)) visit(step.to);
    }
    visiting.delete(id);
    done.add(id);
  };
  for (const form of bundle.forms) visit(form.id);
  for (const move of bundle.moves) {
    if (moveIds.has(move.id)) errors.push(`Duplicate move id ${move.id}`);
    moveIds.add(move.id);
    if (move.power < 0 || move.durationMs <= 0) errors.push(`Move ${move.id} has invalid power/duration`);
  }
  for (const form of bundle.forms) {
    for (const id of form.fastMoves) {
      const move = bundle.moves.find((m) => m.id === id);
      if (!move) errors.push(`Form ${form.id} references missing fast move ${id}`);
      else if (!move.isFast) errors.push(`Form ${form.id} lists ${id} as fast but it is charged`);
    }
    for (const id of form.chargedMoves) {
      const move = bundle.moves.find((m) => m.id === id);
      if (!move) errors.push(`Form ${form.id} references missing charged move ${id}`);
      else if (move.isFast) errors.push(`Form ${form.id} lists ${id} as charged but it is fast`);
    }
  }
  for (const boss of bundle.bosses) {
    if (bossIds.has(boss.id)) errors.push(`Duplicate boss id ${boss.id}`);
    bossIds.add(boss.id);
    if (!formIds.has(boss.formId)) errors.push(`Boss ${boss.id} references missing form ${boss.formId}`);
    if (boss.bossHp <= 0 || boss.bossAtk <= 0 || boss.bossDef <= 0) errors.push(`Boss ${boss.id} has invalid stats`);
    if (boss.movesets.length === 0) errors.push(`Boss ${boss.id} has no movesets`);
    for (const set of boss.movesets) {
      if (!moveIds.has(set.fast) || !moveIds.has(set.charged)) errors.push(`Boss ${boss.id} references a missing move`);
    }
  }
  for (const event of bundle.events) {
    if (eventIds.has(event.id)) errors.push(`Duplicate event id ${event.id}`);
    eventIds.add(event.id);
    for (const id of event.featuredFormIds) if (!formIds.has(id)) errors.push(`Event ${event.id} references missing form ${id}`);
    for (const id of event.featuredBossIds) if (!bossIds.has(id)) errors.push(`Event ${event.id} references missing boss ${id}`);
  }
  for (const cup of bundle.cups) {
    if (cupIds.has(cup.id)) errors.push(`Duplicate cup id ${cup.id}`);
    cupIds.add(cup.id);
    for (const id of cup.metaFormIds) if (!formIds.has(id)) errors.push(`Cup ${cup.id} references missing form ${id}`);
  }
  if (bundle.meta.counts.forms !== bundle.forms.length) errors.push('Bundle form count does not match the array');
  if (bundle.meta.counts.moves !== bundle.moves.length) errors.push('Bundle move count does not match the array');
  return errors;
}

export function diffBundles(previous: Catalogue, next: Catalogue): string[] {
  const out: string[] = [];
  const prevForms = new Map(previous.forms.map((f) => [f.id, f]));
  const nextForms = new Map(next.forms.map((f) => [f.id, f]));
  for (const [id, form] of nextForms) {
    const old = prevForms.get(id);
    if (!old) {
      out.push(`+ form ${id} (${form.nameEn})`);
      continue;
    }
    if (old.base.atk !== form.base.atk || old.base.def !== form.base.def || old.base.sta !== form.base.sta) {
      out.push(`~ form ${id} stats ${old.base.atk}/${old.base.def}/${old.base.sta} → ${form.base.atk}/${form.base.def}/${form.base.sta}`);
    }
    if (old.fastMoves.join(',') !== form.fastMoves.join(',') || old.chargedMoves.join(',') !== form.chargedMoves.join(',')) {
      out.push(`~ form ${id} moves`);
    }
  }
  for (const id of prevForms.keys()) if (!nextForms.has(id)) out.push(`- form ${id}`);

  const prevMoves = new Map(previous.moves.map((m) => [m.id, m]));
  const nextMoves = new Map(next.moves.map((m) => [m.id, m]));
  for (const [id, move] of nextMoves) {
    const old = prevMoves.get(id);
    if (!old) out.push(`+ move ${id}`);
    else if (old.power !== move.power || old.durationMs !== move.durationMs || old.energyDelta !== move.energyDelta) {
      out.push(`~ move ${id} ${old.power}/${old.durationMs}ms → ${move.power}/${move.durationMs}ms`);
    }
  }
  for (const id of prevMoves.keys()) if (!nextMoves.has(id)) out.push(`- move ${id}`);

  const prevBosses = new Set(previous.bosses.map((b) => b.id));
  const nextBosses = new Set(next.bosses.map((b) => b.id));
  for (const id of nextBosses) if (!prevBosses.has(id)) out.push(`+ boss ${id}`);
  for (const id of prevBosses) if (!nextBosses.has(id)) out.push(`- boss ${id}`);

  const prevEvents = new Set(previous.events.map((e) => e.id));
  const nextEvents = new Set(next.events.map((e) => e.id));
  for (const id of nextEvents) if (!prevEvents.has(id)) out.push(`+ event ${id}`);
  for (const id of prevEvents) if (!nextEvents.has(id)) out.push(`- event ${id}`);

  return out.slice(0, 60);
}

export interface WrittenBundle {
  bundlePath: string;
  metaPath: string;
  gzipBytes: number;
  rawBytes: number;
}

export function writeBundle(bundle: Catalogue, outDir: string): WrittenBundle {
  mkdirSync(outDir, { recursive: true });
  const json = JSON.stringify(bundle);
  const metaJson = JSON.stringify(
    { ...bundle.meta, gzipBytes: gzipSync(Buffer.from(json)).byteLength, rawBytes: Buffer.byteLength(json) },
    null,
    2,
  );
  const bundlePath = join(outDir, 'bundle.v1.json');
  const metaPath = join(outDir, 'meta.json');
  writeFileSync(bundlePath, json);
  writeFileSync(metaPath, metaJson);
  return {
    bundlePath,
    metaPath,
    gzipBytes: gzipSync(Buffer.from(json)).byteLength,
    rawBytes: Buffer.byteLength(json),
  };
}

export function readBundle(path: string): Catalogue | undefined {
  if (!existsSync(path)) return undefined;
  try {
    return JSON.parse(readFileSync(path, 'utf8')) as Catalogue;
  } catch {
    return undefined;
  }
}
