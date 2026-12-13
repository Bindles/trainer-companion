import { kv } from '../platform/kv';

/**
 * Free community-relay limits are device-local. They keep the default shared
 * relay usable without an account and covers every user action that writes to
 * the relay; a device that clears local storage starts a fresh window. A
 * bring-your-own project is not limited by these counters.
 */
export type RelayQuotaKind = 'message' | 'room' | 'listing';

export interface RelayQuotaRule {
  limit: number;
  windowMs: number;
}

export const RELAY_QUOTA_KEY = 'social-relay-quota';

export const RELAY_QUOTA_LIMITS: Record<RelayQuotaKind, RelayQuotaRule> = {
  message: { limit: 120, windowMs: 60 * 60_000 },
  room: { limit: 20, windowMs: 24 * 60 * 60_000 },
  listing: { limit: 12, windowMs: 24 * 60 * 60_000 },
};

interface QuotaWindow {
  used: number;
  resetsAt: number;
}

export interface RelayQuotaState {
  windows: Partial<Record<RelayQuotaKind, QuotaWindow>>;
}

export interface RelayQuotaResult {
  ok: boolean;
  kind: RelayQuotaKind;
  limit: number;
  used: number;
  remaining: number;
  resetsAt: number;
}

export type RelayQuotaSnapshot = Record<RelayQuotaKind, RelayQuotaResult>;

const KINDS: RelayQuotaKind[] = ['message', 'room', 'listing'];

function emptyState(): RelayQuotaState {
  return { windows: {} };
}

function windowFor(state: RelayQuotaState, kind: RelayQuotaKind, now: number): QuotaWindow {
  const previous = state.windows[kind];
  if (previous && now < previous.resetsAt) return previous;
  return { used: 0, resetsAt: now + RELAY_QUOTA_LIMITS[kind].windowMs };
}

/** Pure update so the window and limit rules can be tested without storage. */
export function applyRelayQuota(
  state: RelayQuotaState,
  kind: RelayQuotaKind,
  now: number,
): { state: RelayQuotaState; result: RelayQuotaResult } {
  const rule = RELAY_QUOTA_LIMITS[kind];
  const window = windowFor(state, kind, now);
  const ok = window.used < rule.limit;
  const nextWindow = ok ? { ...window, used: window.used + 1 } : window;
  return {
    state: { windows: { ...state.windows, [kind]: nextWindow } },
    result: {
      ok,
      kind,
      limit: rule.limit,
      used: nextWindow.used,
      remaining: Math.max(0, rule.limit - nextWindow.used),
      resetsAt: nextWindow.resetsAt,
    },
  };
}

/** Read-only view for the relay settings screen. */
export function relayQuotaSnapshot(state: RelayQuotaState, now: number): RelayQuotaSnapshot {
  const snapshot = {} as RelayQuotaSnapshot;
  for (const kind of KINDS) {
    const rule = RELAY_QUOTA_LIMITS[kind];
    const window = windowFor(state, kind, now);
    snapshot[kind] = {
      ok: window.used < rule.limit,
      kind,
      limit: rule.limit,
      used: window.used,
      remaining: Math.max(0, rule.limit - window.used),
      resetsAt: window.resetsAt,
    };
  }
  return snapshot;
}

async function readState(): Promise<RelayQuotaState> {
  try {
    const raw = await kv.read(RELAY_QUOTA_KEY);
    if (!raw) return emptyState();
    const parsed = JSON.parse(raw) as Partial<RelayQuotaState> | null;
    return parsed?.windows && typeof parsed.windows === 'object'
      ? { windows: parsed.windows }
      : emptyState();
  } catch {
    return emptyState();
  }
}

let queue: Promise<unknown> = Promise.resolve();

/**
 * Consume one unit. If storage is unavailable, allow the action: a private-mode
 * quota failure must not stop a local-first chat. The next call retries.
 */
export function takeRelayQuota(
  kind: RelayQuotaKind,
  now = Date.now(),
): Promise<RelayQuotaResult> {
  const run = queue.then(async () => {
    const updated = applyRelayQuota(await readState(), kind, now);
    try {
      await kv.write(RELAY_QUOTA_KEY, JSON.stringify(updated.state));
    } catch {
      return { ...updated.result, ok: true, remaining: Math.max(1, updated.result.remaining) };
    }
    return updated.result;
  });
  queue = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

export async function readRelayQuota(now = Date.now()): Promise<RelayQuotaSnapshot> {
  return relayQuotaSnapshot(await readState(), now);
}

export async function clearRelayQuota(): Promise<void> {
  await kv.remove(RELAY_QUOTA_KEY);
}
