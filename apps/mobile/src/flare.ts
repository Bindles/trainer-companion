/**
 * A raid flare is a 15-minute call-to-arms, like a Campfire flare: one active
 * flare per device, a countdown and a chat room other trainers can join with
 * its code. It is local-first; only the room code and room messages can reach
 * another device through the optional relay.
 */
export const FLARE_DURATION_MS = 15 * 60_000;
const ROOM_CODE = /^[A-Z0-9]{6}$/;

export interface ActiveFlare {
  id: string;
  bossId: string;
  bossName: string;
  formId: string | null;
  roomCode: string;
  litAt: number;
  expiresAt: number;
}

export interface CreateFlareInput {
  bossId: string;
  bossName: string;
  formId?: string | null;
  roomCode: string;
  now: number;
}

function normalizeFlareCode(value: unknown): string {
  return String(value ?? '').trim().toUpperCase();
}

export function createFlare(input: CreateFlareInput): ActiveFlare {
  const litAt = Number.isFinite(input.now) ? Math.max(0, Math.floor(input.now)) : Date.now();
  const roomCode = normalizeFlareCode(input.roomCode);
  if (!ROOM_CODE.test(roomCode)) throw new Error('A flare needs a 6-character room code.');
  return {
    id: `flare:${litAt}`,
    bossId: input.bossId.trim().slice(0, 80),
    bossName: input.bossName.trim().slice(0, 60) || 'Raid',
    formId: input.formId ? input.formId.trim().slice(0, 100) : null,
    roomCode,
    litAt,
    expiresAt: litAt + FLARE_DURATION_MS,
  };
}

/** Stored settings are untrusted after an import; a flare always lasts 15 minutes. */
export function sanitizeFlare(value: unknown): ActiveFlare | null {
  if (!value || typeof value !== 'object') return null;
  const record = value as Record<string, unknown>;
  const roomCode = normalizeFlareCode(record.roomCode);
  const litAt = Number(record.litAt);
  if (!ROOM_CODE.test(roomCode) || !Number.isFinite(litAt) || litAt <= 0) return null;
  const bossId = String(record.bossId ?? '').trim().slice(0, 80);
  const bossName = String(record.bossName ?? '').trim().slice(0, 60) || 'Raid';
  const formId = String(record.formId ?? '').trim().slice(0, 100) || null;
  const id = typeof record.id === 'string' && record.id ? record.id.slice(0, 120) : `flare:${Math.floor(litAt)}`;
  return {
    id,
    bossId,
    bossName,
    formId,
    roomCode,
    litAt: Math.floor(litAt),
    expiresAt: Math.floor(litAt) + FLARE_DURATION_MS,
  };
}

export function flareIsLive(flare: ActiveFlare | null | undefined, now: number): boolean {
  return Boolean(flare && flare.expiresAt > now);
}

export function flareRemainingSeconds(flare: ActiveFlare | null | undefined, now: number): number {
  if (!flare) return 0;
  return Math.max(0, Math.ceil((flare.expiresAt - now) / 1000));
}

/** Countdown clock for the flare card: 14:59, 00:07, 0:00. */
export function flareClock(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  return `${Math.floor(safe / 60)}:${String(safe % 60).padStart(2, '0')}`;
}
