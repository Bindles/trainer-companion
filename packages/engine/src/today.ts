import { nextBreakpoint } from './breakpoints.js';
import { effectiveness } from './damage.js';
import { DEFAULT_LOBBY } from './presets.js';
import type { Catalogue, Form, GameEvent, Move, OwnedPokemon, RaidBoss, TypeName } from './types.js';

export const STALE_AFTER_SECONDS = 6 * 60 * 60;

export interface TodayEventCard {
  event: GameEvent;
  live: boolean;
  startsInSeconds: number;
  endsInSeconds: number;
}

export interface TodayBossCard {
  boss: RaidBoss;
  form: Form | null;
  live: boolean;
  endsInSeconds: number;
  hasCounters: boolean;
}

export interface TodaySuggestion {
  kind: 'chase' | 'raid' | 'power_up';
  formId?: string;
  bossId?: string;
  eventId?: string;
  textEn: string;
  textJa: string;
}

export interface TodayModel {
  now: number;
  stale: boolean;
  staleReason: string | null;
  freshnessSeconds: number;
  events: TodayEventCard[];
  bosses: TodayBossCard[];
  suggestions: TodaySuggestion[];
}

export interface TodayInput {
  now: number;
  catalogue: Catalogue;
  box: OwnedPokemon[];
}

// Today runs on a timer. Rebuilding the catalogue maps each tick was pure
// overhead; the catalogue object is immutable for the life of a session.
const indexCache = new WeakMap<Catalogue, { forms: Map<string, Form>; moves: Map<string, Move> }>();

function indexFor(catalogue: Catalogue) {
  const hit = indexCache.get(catalogue);
  if (hit) return hit;
  const index = {
    forms: new Map(catalogue.forms.map((f) => [f.id, f])),
    moves: new Map(catalogue.moves.map((m) => [m.id, m])),
  };
  indexCache.set(catalogue, index);
  return index;
}

/**
 * Today is a query: box × events × bosses × clock. When the bundle is older
 * than six hours it still renders, but every "live now" claim is suppressed.
 */
export function buildToday(input: TodayInput): TodayModel {
  const { now, catalogue, box } = input;
  // `oldestSourceAt` is epoch milliseconds; the rest of the model speaks
  // seconds. Mixing the two made every bundle look six hours stale after six
  // seconds and suppressed every live claim.
  const freshnessSeconds = Math.max(0, Math.floor((now - catalogue.meta.oldestSourceAt) / 1000));
  const failed = catalogue.meta.sources.filter((s) => s.status === 'failed');
  const stale = freshnessSeconds > STALE_AFTER_SECONDS || failed.length > 0;
  const staleReason = failed.length > 0
    ? `Source unavailable: ${failed.map((s) => s.label).join(', ')}`
    : stale
      ? 'Data is more than six hours old'
      : null;

  const { forms, moves } = indexFor(catalogue);
  const liveBosses = catalogue.bosses.filter((b) => b.startsAt <= now && b.endsAt >= now);

  const events: TodayEventCard[] = catalogue.events
    .filter((e) => e.endsAt >= now - 3600_000)
    .sort((a, b) => a.startsAt - b.startsAt)
    .slice(0, 6)
    .map((event) => ({
      event,
      live: !stale && event.startsAt <= now && event.endsAt >= now,
      startsInSeconds: Math.max(0, Math.floor((event.startsAt - now) / 1000)),
      endsInSeconds: Math.max(0, Math.floor((event.endsAt - now) / 1000)),
    }));

  const bosses: TodayBossCard[] = liveBosses
    .sort((a, b) => a.endsAt - b.endsAt)
    .map((boss) => {
      const form = forms.get(boss.formId) ?? null;
      return {
        boss,
        form,
        live: !stale,
        endsInSeconds: Math.max(0, Math.floor((boss.endsAt - now) / 1000)),
        hasCounters: hasCounters(box, form, forms, moves),
      };
    });

  const suggestions: TodaySuggestion[] = [];
  const caughtForms = new Set<string>();
  const caughtDex = new Set<number>();
  for (const mon of box) {
    if (mon.deletedAt !== null) continue;
    caughtForms.add(mon.formId);
    const form = forms.get(mon.formId);
    if (form) caughtDex.add(form.dex);
  }

  const chase = stale
    ? undefined
    : liveBosses
        .map((b) => forms.get(b.formId))
        .find((f) => f && !caughtForms.has(f.id) && !caughtDex.has(f.dex));
  if (chase) {
    suggestions.push({
      kind: 'chase',
      formId: chase.id,
      textEn: `${chase.nameEn} is in raids now and missing from your dex.`,
      textJa: `${chase.nameJa}がレイドに出現中。図鑑に未登録です。`,
    });
  }

  const raidTarget = stale ? undefined : bosses.find((b) => b.hasCounters);
  if (raidTarget?.form) {
    suggestions.push({
      kind: 'raid',
      bossId: raidTarget.boss.id,
      formId: raidTarget.form.id,
      textEn: `You have super-effective counters for ${raidTarget.form.nameEn}. It despawns in ${formatDuration(raidTarget.endsInSeconds)}.`,
      textJa: `${raidTarget.form.nameJa}に効果抜群のポケモンがいます。残り${formatDuration(raidTarget.endsInSeconds, true)}。`,
    });
  }

  const powerUp = bestPowerUpTarget(box, forms, moves);
  if (powerUp) suggestions.push(powerUp);

  if (suggestions.length === 0) {
    suggestions.push({
      kind: 'chase',
      textEn: 'Nothing urgent in the next three hours.',
      textJa: '3時間以内に急ぐことはありません。',
    });
  }
  if (stale) {
    // A live claim from a stale bundle is exactly the failure this app exists
    // to avoid, so the refresh prompt goes first and the live cards go quiet.
    suggestions.unshift({
      kind: 'chase',
      textEn: 'Refresh data to see what is live.',
      textJa: 'データを更新すると最新情報が表示されます。',
    });
  }

  return { now, stale, staleReason, freshnessSeconds, events, bosses, suggestions };
}

function hasCounters(
  box: OwnedPokemon[],
  boss: Form | null,
  forms: Map<string, Form>,
  moves: Map<string, Move>,
): boolean {
  if (!boss) return false;
  const bossTypes = [boss.type1, ...(boss.type2 ? [boss.type2] : [])];
  for (const mon of box) {
    if (mon.deletedAt !== null) continue;
    const form = forms.get(mon.formId);
    if (!form) continue;
    const moveIds = [mon.fastMove, mon.chargedMove, ...form.fastMoves, ...form.chargedMoves];
    for (const id of moveIds) {
      const move = id ? moves.get(id) : undefined;
      if (move && effectiveness(move.type, bossTypes) > 1) return true;
    }
  }
  return false;
}

function bestPowerUpTarget(
  box: OwnedPokemon[],
  forms: Map<string, Form>,
  moves: Map<string, Move>,
): TodaySuggestion | null {
  let best: { mon: OwnedPokemon; form: Form; moveId: string; level: number; dust: number } | null = null;
  for (const mon of [...box].sort((a, b) => b.cp - a.cp).slice(0, 12)) {
    if (mon.deletedAt !== null || mon.levelX2 >= 100) continue;
    const form = forms.get(mon.formId);
    if (!form) continue;
    const fastId = mon.fastMove && form.fastMoves.includes(mon.fastMove) ? mon.fastMove : form.fastMoves[0];
    if (!fastId) continue;
    const move = moves.get(fastId);
    if (!move) continue;
    const next = nextBreakpoint({
      form,
      ivs: { atk: mon.ivAtk, def: mon.ivDef, sta: mon.ivSta },
      fromLevelX2: mon.levelX2,
      move,
      bossDefence: 200,
      lobby: { ...DEFAULT_LOBBY },
      bossTypes: ['normal'],
      shadow: mon.flags.shadow,
    });
    if (!next) continue;
    if (!best || next.dust < best.dust) {
      best = { mon, form, moveId: fastId, level: next.level, dust: next.dust };
    }
  }
  if (!best) return null;
  return {
    kind: 'power_up',
    formId: best.form.id,
    textEn: `Power up ${best.form.nameEn} to L${best.level} for its next fast-move breakpoint (${best.dust.toLocaleString('en-US')} dust).`,
    textJa: `${best.form.nameJa}をL${best.level}まで強化すると次のブレイクポイント（ほしのすな${best.dust.toLocaleString('en-US')}）。`,
  };
}

export function formatDuration(seconds: number, ja = false): string {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  if (ja) {
    if (hours > 0) return `${hours}時間${minutes}分`;
    return `${minutes}分`;
  }
  if (hours > 0) return `${hours}h ${minutes}m`;
  return `${minutes}m`;
}

