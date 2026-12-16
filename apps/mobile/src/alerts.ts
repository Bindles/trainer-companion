import {
  TYPES,
  WEATHER_BOOSTED_TYPES,
  type RaidBoss,
  type TypeName,
  type Weather,
} from '@pt/engine';
import { newId } from './ids';

/**
 * Pro custom alert rules. Rules are tiny local preferences checked on Today:
 * a boss watch rule matches a live rotation entry, and a weather rule matches
 * when the manual weather setting boosts a type. Nothing runs in the
 * background and nothing is uploaded.
 */
export type AlertRule =
  | { id: string; kind: 'boss'; formId: string; createdAt: number }
  | { id: string; kind: 'weather'; type: TypeName; createdAt: number };

export interface AlertRuleResult {
  rule: AlertRule;
  /** True when the rule matches the current bundle and weather. */
  matched: boolean;
  /** Live rotation entries for a boss rule; empty for weather and waiting rules. */
  bosses: RaidBoss[];
  /** Current manual weather for a weather rule; null for a boss rule. */
  weather: Weather | null;
  /** True when a boss match comes from sample rotation data. */
  sample: boolean;
  /** True when stale data pauses a boss match. */
  paused: boolean;
  /** True only for a boss match that is live and not sample or paused. */
  live: boolean;
}

export interface AlertEvaluationInput {
  bosses: readonly RaidBoss[];
  now: number;
  weather: Weather;
  stale: boolean;
  sampleRotation: boolean;
}

/** Unique target key for duplicate checks in settings and the picker. */
export function alertRuleTargetKey(rule: AlertRule): string {
  return rule.kind === 'boss' ? `boss:${rule.formId}` : `weather:${rule.type}`;
}

export function createBossAlert(formId: string, at: number = Date.now()): AlertRule {
  return { id: newId(at), kind: 'boss', formId: formId.trim().slice(0, 100), createdAt: at };
}

export function createWeatherAlert(type: TypeName, at: number = Date.now()): AlertRule {
  return { id: newId(at), kind: 'weather', type, createdAt: at };
}

/**
 * Settings imports are untrusted. Keep valid rules, drop malformed rows and
 * duplicate targets, and impose no product cap: Pro rules are unlimited.
 */
export function sanitizeAlertRules(value: unknown): AlertRule[] {
  if (!Array.isArray(value)) return [];
  const out: AlertRule[] = [];
  const seenIds = new Set<string>();
  const seenTargets = new Set<string>();
  for (const raw of value) {
    if (!raw || typeof raw !== 'object') continue;
    const record = raw as Record<string, unknown>;
    const id = typeof record.id === 'string' ? record.id.trim().slice(0, 100) : '';
    const createdAt = typeof record.createdAt === 'number' && Number.isFinite(record.createdAt) ? record.createdAt : null;
    if (!id || createdAt === null || seenIds.has(id)) continue;
    if (record.kind === 'boss') {
      const formId = typeof record.formId === 'string' ? record.formId.trim().slice(0, 100) : '';
      if (!formId) continue;
      const rule: AlertRule = { id, kind: 'boss', formId, createdAt };
      const target = alertRuleTargetKey(rule);
      if (seenTargets.has(target)) continue;
      seenIds.add(id);
      seenTargets.add(target);
      out.push(rule);
      continue;
    }
    if (record.kind === 'weather') {
      if (typeof record.type !== 'string' || !(TYPES as readonly string[]).includes(record.type)) continue;
      const rule: AlertRule = { id, kind: 'weather', type: record.type as TypeName, createdAt };
      const target = alertRuleTargetKey(rule);
      if (seenTargets.has(target)) continue;
      seenIds.add(id);
      seenTargets.add(target);
      out.push(rule);
    }
  }
  return out;
}

/**
 * Check every rule against the current bundle and manual weather. Boss rules
 * match live rotation entries (startsAt <= now <= endsAt). Weather rules match
 * when WEATHER_BOOSTED_TYPES[weather] contains the watched type. Stale and
 * sample data are flagged so the UI never calls them live.
 */
export function evaluateAlertRules(
  rules: readonly AlertRule[],
  input: AlertEvaluationInput,
): AlertRuleResult[] {
  const { bosses, now, weather, stale, sampleRotation } = input;
  const boosted = WEATHER_BOOSTED_TYPES[weather] ?? [];
  return rules.map((rule) => {
    if (rule.kind === 'weather') {
      return {
        rule,
        matched: boosted.includes(rule.type),
        bosses: [],
        weather,
        sample: false,
        paused: false,
        live: false,
      };
    }
    const matchedBosses = bosses
      .filter((boss) => boss.formId === rule.formId && boss.startsAt <= now && boss.endsAt >= now)
      .sort((a, b) => a.endsAt - b.endsAt);
    const matched = matchedBosses.length > 0;
    return {
      rule,
      matched,
      bosses: matchedBosses,
      weather: null,
      sample: matched && sampleRotation,
      paused: matched && stale,
      live: matched && !stale && !sampleRotation,
    };
  });
}
