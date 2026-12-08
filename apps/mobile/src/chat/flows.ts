import {
  CHAT_ACCENTS,
  CHAT_ROOM_KINDS,
  createInviteCode,
  messagePreview,
  roomKindInfo,
  roomMatches,
  togglePollVote,
  setRaidJoin,
  setRaidReady,
  toggleRaidJoin,
  toggleRaidReady,
  toggleReaction,
  type ChatCard,
  type ChatMessage,
  type ChatRoom,
  type ChatRelayStatus,
  type ChatRoomKind,
  type ChatState,
  type PollCard,
  type RaidCard,
  type RaidStatus,
  type TradeCard,
} from './types';

export const ROOM_CODE_LENGTH = 6;
const MAX_SYNC_MESSAGES = 30;

export type RoomFilter = 'all' | ChatRoomKind;

export interface RoomSections {
  pinned: ChatRoom[];
  active: ChatRoom[];
  archived: ChatRoom[];
}

export interface RoomPreviewLabels {
  removed: string;
  empty: string;
}

/** Codes ignore spaces, dashes and case so " abc-123 " and "ABC123" are one room. */
export function normalizeRoomCode(value: string): string {
  return value.replace(/[^a-z0-9]/gi, '').toUpperCase();
}

export function isRoomCode(value: string): boolean {
  return normalizeRoomCode(value).length === ROOM_CODE_LENGTH;
}

export interface ParsedInvite {
  code: string | null;
  trainerCode: string | null;
}

const CODE_IN_URL = /\/(?:join|raid-hub|room)\/([a-z0-9]{6})\b/i;
const CODE_IN_QUERY = /[?&](?:code|room)=([a-z0-9]{6})\b/i;
const CODE_LABELLED = /(?:room\s*code|room|code|ルームコード|参加コード)\s*[:：=\-]?\s*([a-z0-9]{6})\b/i;

/**
 * Pull a room code and a trainer code out of anything a host pastes: a bare
 * code, a shared invite, or a `/join/ABC123` link. Unformatted 12-digit trainer
 * codes are matched too, while a 12-digit run never yields a 6-character code.
 */
export function parseInvite(value: string): ParsedInvite {
  const text = value.trim();
  if (!text) return { code: null, trainerCode: null };
  const bare = /^[a-z0-9]{6}$/i.test(normalizeRoomCode(text)) ? normalizeRoomCode(text) : null;
  const found = CODE_IN_URL.exec(text) ?? CODE_IN_QUERY.exec(text) ?? CODE_LABELLED.exec(text);
  const code = normalizeRoomCode(found?.[1] ?? bare ?? '');
  const trainer = /(\d{4})[\s-]?(\d{4})[\s-]?(\d{4})/.exec(text);
  return {
    code: isRoomCode(code) ? code : null,
    trainerCode: trainer ? `${trainer[1]}${trainer[2]}${trainer[3]}` : null,
  };
}

/**
 * Code rooms deliberately get an ID derived from the code. A second device can
 * therefore open the same room without a server allocating or returning it.
 */
export function roomIdForCode(code: string): string {
  return `room:code-${normalizeRoomCode(code).toLowerCase()}`;
}

export function createUniqueRoomCode(rooms: ChatRoom[], seed = Date.now()): string {
  const taken = new Set(rooms.map((room) => normalizeRoomCode(room.inviteCode)));
  for (let attempt = 0; attempt < 64; attempt += 1) {
    const code = createInviteCode(seed + attempt * 7919);
    if (!taken.has(code)) return code;
  }
  return createInviteCode(seed + Math.floor(Math.random() * 1_000_000));
}

export function createCodeRoom(
  code: string,
  kind: ChatRoomKind,
  accent: ChatRoom['accent'],
  now = Date.now(),
): ChatRoom {
  const normalized = normalizeRoomCode(code);
  const info = roomKindInfo(kind);
  return {
    id: roomIdForCode(normalized),
    name: `Room ${normalized}`,
    topic: 'Joined by room code',
    kind,
    icon: info.icon,
    accent,
    createdAt: now,
    updatedAt: now,
    lastReadAt: now,
    pinned: false,
    muted: false,
    archived: false,
    inviteCode: normalized,
  };
}

export function roomPreview(latest: ChatMessage | null, labels: RoomPreviewLabels): string {
  if (!latest) return labels.empty;
  if (latest.deletedAt !== null) return labels.removed;
  return messagePreview(latest);
}

export function splitRooms(rooms: ChatRoom[], filter: RoomFilter = 'all', query = ''): RoomSections {
  const visible = rooms
    .filter((room) => !room.archived && roomMatches(room, filter, query))
    .sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      return b.updatedAt - a.updatedAt;
    });
  return {
    pinned: visible.filter((room) => room.pinned),
    active: visible.filter((room) => !room.pinned),
    archived: rooms
      .filter((room) => room.archived && roomMatches(room, filter, query))
      .sort((a, b) => b.updatedAt - a.updatedAt),
  };
}

export function unreadCounts(
  rooms: ChatRoom[],
  messages: ChatMessage[],
  viewerId: string,
): Record<string, number> {
  const counts: Record<string, number> = {};
  const cursors = new Map<string, number>();
  for (const room of rooms) {
    counts[room.id] = 0;
    if (!room.muted && !room.archived) cursors.set(room.id, room.lastReadAt);
  }
  // One pass over the thread instead of one full scan per room. With a long
  // local history and many rooms this was R×M work on every chat state change.
  for (const message of messages) {
    const lastReadAt = cursors.get(message.roomId);
    if (
      lastReadAt === undefined ||
      message.authorId === viewerId ||
      message.deletedAt !== null ||
      message.createdAt <= lastReadAt
    ) {
      continue;
    }
    counts[message.roomId] = (counts[message.roomId] ?? 0) + 1;
  }
  return counts;
}

export function unreadTotal(counts: Record<string, number>): number {
  return Object.values(counts).reduce((sum, count) => sum + count, 0);
}

export interface RaidCardInput {
  bossName: string;
  bossFormId?: string | null;
  slots: number;
  startInMinutes: number;
  note?: string;
  party?: { id: string; name: string } | null;
  hostName?: string | null;
  trainerCode?: string | null;
  remote?: boolean;
  now?: number;
}

export function createRaidCard(input: RaidCardInput): RaidCard {
  const now = input.now ?? Date.now();
  return {
    kind: 'raid',
    bossName: input.bossName.trim() || 'Raid boss',
    bossFormId: input.bossFormId ?? null,
    startsAt: now + Math.max(0, input.startInMinutes) * 60_000,
    slots: Math.min(20, Math.max(1, Math.round(input.slots))),
    joined: [],
    note: input.note?.trim() ?? '',
    partyId: input.party?.id ?? null,
    partyName: input.party?.name ?? null,
    ...(input.hostName?.trim() ? { hostName: input.hostName.trim() } : {}),
    ...(input.trainerCode?.replace(/\D/g, '') ? { trainerCode: input.trainerCode.replace(/\D/g, '').slice(0, 12) } : {}),
    ...(input.remote !== undefined ? { remote: input.remote } : {}),
  };
}

export interface TradeCardInput {
  offering: string;
  seeking: string;
  note?: string;
}

function cardItems(value: string): string[] {
  return value
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean)
    .slice(0, 4);
}

export function createTradeCard(input: TradeCardInput): TradeCard {
  return {
    kind: 'trade',
    offering: cardItems(input.offering),
    seeking: cardItems(input.seeking),
    status: 'open',
    note: input.note?.trim() ?? '',
  };
}

function optionSlug(label: string): string {
  return label.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 18) || 'option';
}

export function createPollCard(question: string, labels: string[]): PollCard {
  return {
    kind: 'poll',
    question: question.trim(),
    options: labels
      .map((label) => label.trim())
      .filter(Boolean)
      .slice(0, 5)
      .map((label, index) => ({
        id: `option:${index}:${optionSlug(label)}`,
        label,
        votes: [],
      })),
  };
}

/**
 * Room fields that travel over the relay. Local read cursors and organization
 * flags never leave the device; receivers preserve their own copies.
 */
export function relayRoom(room: ChatRoom): ChatRoom {
  return {
    ...room,
    lastReadAt: 0,
    pinned: false,
    muted: false,
    archived: false,
  };
}

export function isPlaceholderCodeRoom(room: ChatRoom): boolean {
  return room.name === `Room ${normalizeRoomCode(room.inviteCode)}` && room.id === roomIdForCode(room.inviteCode);
}

export function mergeRelayedRoom(local: ChatRoom | null, remote: ChatRoom): ChatRoom {
  // A stale peer can answer a code handshake after a newer peer. Do not let it
  // roll back the name/topic/kind the user just saw. A placeholder created by
  // entering a code has no real metadata yet, so it must accept an older host.
  const localPlaceholder = local ? isPlaceholderCodeRoom(local) : false;
  const remotePlaceholder = isPlaceholderCodeRoom(remote);
  // A joiner's placeholder must never overwrite a configured room. It may
  // accept a host's real metadata even when the host's timestamps are older.
  const fresh = local
    ? localPlaceholder || (!remotePlaceholder && remote.updatedAt >= local.updatedAt)
    : true;
  const source = fresh ? remote : (local ?? remote);
  return {
    ...source,
    // The local room ID is the identity messages are stored under. A peer can
    // describe a room with another ID (an older random room ID), but it must
    // not orphan the local thread.
    id: local?.id ?? remote.id,
    lastReadAt: local?.lastReadAt ?? Math.min(remote.createdAt, Date.now()),
    pinned: local?.pinned ?? false,
    muted: local?.muted ?? false,
    archived: local?.archived ?? false,
    updatedAt: Math.max(local?.updatedAt ?? 0, remote.updatedAt),
  };
}

/**
 * Merges a live message without letting relayed room metadata overwrite the
 * receiver's read cursor, mute, archive or pin state. Returns null for a room
 * the user has not joined; a public relay event must not create a room.
 */
export function mergeLiveMessage(
  chat: ChatState,
  incoming: ChatMessage,
  relayedRoom: ChatRoom | null = null,
): { room: ChatRoom; message: ChatMessage } | null {
  const local =
    chat.rooms.find((room) => room.id === incoming.roomId) ??
    (relayedRoom
      ? chat.rooms.find(
          (room) =>
            normalizeRoomCode(room.inviteCode) === normalizeRoomCode(relayedRoom.inviteCode),
        ) ?? null
      : null);
  if (!local) return null;
  const shouldBump = incoming.editedAt === null && incoming.deletedAt === null;
  return {
    room: mergeRelayedRoom(local, {
      ...local,
      ...(relayedRoom ?? {}),
      updatedAt: shouldBump
        ? Math.max(local.updatedAt, incoming.createdAt)
        : local.updatedAt,
    }),
    // Older rooms used random IDs. If the code matched, keep the message in the
    // local thread instead of creating a second invisible room for it.
    message: incoming.roomId === local.id ? incoming : { ...incoming, roomId: local.id },
  };
}

export type CodeShareMode = 'local' | 'connecting' | 'shared' | 'offline';

export function codeShareMode(configured: boolean, status: ChatRelayStatus): CodeShareMode {
  if (!configured) return 'local';
  if (status === 'cloud') return 'shared';
  if (status === 'connecting') return 'connecting';
  return 'offline';
}

export function mergeLiveReaction(
  message: ChatMessage,
  emoji: string,
  userId: string,
): ChatMessage {
  return { ...message, reactions: toggleReaction(message.reactions, emoji, userId) };
}

/**
 * A `joined` flag makes the event idempotent. Peers on an older build omit it
 * and keep the historical toggle behaviour.
 */
export function mergeLiveRaidJoin(
  message: ChatMessage,
  userId: string,
  name = '',
  joined?: boolean,
): ChatMessage | null {
  if (message.card?.kind !== 'raid') return null;
  return {
    ...message,
    card:
      joined === undefined
        ? toggleRaidJoin(message.card, userId, name)
        : setRaidJoin(message.card, userId, name, joined),
  };
}

export function mergeLiveRaidReady(
  message: ChatMessage,
  userId: string,
  ready?: boolean,
): ChatMessage | null {
  if (message.card?.kind !== 'raid') return null;
  return {
    ...message,
    card:
      ready === undefined
        ? toggleRaidReady(message.card, userId)
        : setRaidReady(message.card, userId, ready),
  };
}

export function mergeLiveRaidStatus(
  message: ChatMessage,
  status: RaidStatus,
): ChatMessage | null {
  if (message.card?.kind !== 'raid') return null;
  return { ...message, card: { ...message.card, status } };
}

export function mergeLivePollVote(
  message: ChatMessage,
  optionId: string,
  userId: string,
): ChatMessage | null {
  if (message.card?.kind !== 'poll') return null;
  return { ...message, card: togglePollVote(message.card, optionId, userId) };
}

export function messagesForSync(
  messages: ChatMessage[],
  roomId: string,
  limit = MAX_SYNC_MESSAGES,
): ChatMessage[] {
  return messages
    .filter((message) => message.roomId === roomId)
    .sort((a, b) => a.createdAt - b.createdAt)
    .slice(-Math.max(0, limit));
}

/** A code peer should not overwrite a newer local edit with an older sync copy. */
export function mergeSyncedMessage(
  local: ChatMessage | undefined,
  incoming: ChatMessage,
): ChatMessage {
  if (!local) return incoming;
  if (local.editedAt && (!incoming.editedAt || local.editedAt > incoming.editedAt)) return local;
  if (local.deletedAt && !incoming.deletedAt) return local;
  return incoming;
}

const ROOM_KIND_IDS = CHAT_ROOM_KINDS.map((entry) => entry.id);
const ACCENT_IDS = CHAT_ACCENTS.map((entry) => entry.id);

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((entry) => typeof entry === 'string');
}

function isRelayedCard(value: unknown): value is ChatCard {
  if (!value || typeof value !== 'object') return false;
  const card = value as Record<string, unknown>;
  if (card.kind === 'raid') {
    const membersOk =
      card.members === undefined ||
      (Array.isArray(card.members) &&
        card.members.every((member) => {
          if (!member || typeof member !== 'object') return false;
          const entry = member as Record<string, unknown>;
          return (
            typeof entry.id === 'string' &&
            typeof entry.name === 'string' &&
            typeof entry.ready === 'boolean'
          );
        }));
    const statusOk =
      card.status === undefined || ['open', 'started', 'done'].includes(String(card.status));
    const roomCodeOk =
      card.roomCode === undefined ||
      card.roomCode === null ||
      (typeof card.roomCode === 'string' && card.roomCode.length <= 12);
    const hostRoomIdOk =
      card.hostRoomId === undefined ||
      card.hostRoomId === null ||
      typeof card.hostRoomId === 'string';
    return (
      typeof card.bossName === 'string' &&
      typeof card.startsAt === 'number' &&
      typeof card.slots === 'number' &&
      isStringArray(card.joined) &&
      typeof card.note === 'string' &&
      (card.partyId === null || typeof card.partyId === 'string') &&
      membersOk &&
      statusOk &&
      roomCodeOk &&
      hostRoomIdOk
    );
  }
  if (card.kind === 'trade') {
    return (
      isStringArray(card.offering) &&
      isStringArray(card.seeking) &&
      ['open', 'reserved', 'done'].includes(String(card.status)) &&
      typeof card.note === 'string'
    );
  }
  if (card.kind === 'poll') {
    return (
      typeof card.question === 'string' &&
      Array.isArray(card.options) &&
      card.options.every((option) => {
        if (!option || typeof option !== 'object') return false;
        const entry = option as Record<string, unknown>;
        return (
          typeof entry.id === 'string' &&
          typeof entry.label === 'string' &&
          isStringArray(entry.votes)
        );
      })
    );
  }
  return false;
}

export function isRelayedRoom(value: unknown): value is ChatRoom {
  if (!value || typeof value !== 'object') return false;
  const room = value as Record<string, unknown>;
  return (
    typeof room.id === 'string' &&
    typeof room.name === 'string' &&
    typeof room.topic === 'string' &&
    typeof room.kind === 'string' &&
    ROOM_KIND_IDS.includes(room.kind as ChatRoomKind) &&
    typeof room.icon === 'string' &&
    typeof room.accent === 'string' &&
    ACCENT_IDS.includes(room.accent as ChatRoom['accent']) &&
    typeof room.createdAt === 'number' &&
    typeof room.updatedAt === 'number' &&
    typeof room.inviteCode === 'string'
  );
}

export function isRelayedMessage(value: unknown): value is ChatMessage {
  if (!value || typeof value !== 'object') return false;
  const message = value as Record<string, unknown>;
  if (
    typeof message.id !== 'string' ||
    typeof message.roomId !== 'string' ||
    typeof message.authorId !== 'string' ||
    typeof message.authorName !== 'string' ||
    typeof message.authorHandle !== 'string' ||
    typeof message.authorAccent !== 'string' ||
    !ACCENT_IDS.includes(message.authorAccent as ChatMessage['authorAccent']) ||
    typeof message.body !== 'string' ||
    typeof message.createdAt !== 'number' ||
    !Array.isArray(message.reactions) ||
    !message.reactions.every((reaction) => {
      if (!reaction || typeof reaction !== 'object') return false;
      const entry = reaction as Record<string, unknown>;
      return typeof entry.emoji === 'string' && isStringArray(entry.userIds);
    }) ||
    !['text', 'system'].includes(String(message.kind))
  ) {
    return false;
  }
  if (message.card !== null) {
    if (!isRelayedCard(message.card)) return false;
  }
  if (typeof message.pinned !== 'boolean') return false;
  if (message.editedAt !== null && typeof message.editedAt !== 'number') return false;
  if (message.deletedAt !== null && typeof message.deletedAt !== 'number') return false;
  if (message.replyToId !== null && typeof message.replyToId !== 'string') return false;
  return true;
}

