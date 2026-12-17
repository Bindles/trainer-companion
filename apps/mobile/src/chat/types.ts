export type ChatRoomKind = 'raid' | 'trade' | 'battle' | 'shiny' | 'general' | 'dm';

export type ChatAccent = 'moss' | 'violet' | 'gold' | 'ocean' | 'rose';

export type ChatBubble = 'soft' | 'glass' | 'outline';

export type ChatDensity = 'cozy' | 'compact';

export type ChatRelayStatus = 'off' | 'local' | 'connecting' | 'cloud';

export type RaidStatus = 'open' | 'started' | 'done';

export interface RaidMember {
  id: string;
  name: string;
  ready: boolean;
}

export interface ChatReaction {
  emoji: string;
  userIds: string[];
}

export interface RaidCard {
  kind: 'raid';
  bossName: string;
  bossFormId: string | null;
  startsAt: number;
  slots: number;
  /** Participant ids. Mirrors `members` so older cards and older peers still count slots. */
  joined: string[];
  note: string;
  partyId: string | null;
  partyName?: string | null;
  /** Optional host details used by the Raid Hub. Older cards simply omit them. */
  hostName?: string | null;
  trainerCode?: string | null;
  /** The host room's code, used by the public Team Up board. */
  roomCode?: string | null;
  remote?: boolean;
  /** Names and ready state for the people in the lobby. */
  members?: RaidMember[];
  /** Lobby lifecycle: open, raiding, finished. */
  status?: RaidStatus;
}

export interface TradeCard {
  kind: 'trade';
  offering: string[];
  seeking: string[];
  status: 'open' | 'reserved' | 'done';
  note: string;
}

export interface PollCard {
  kind: 'poll';
  question: string;
  options: Array<{ id: string; label: string; votes: string[] }>;
}

export type ChatCard = RaidCard | TradeCard | PollCard;

export interface ChatMessage {
  id: string;
  roomId: string;
  authorId: string;
  authorName: string;
  authorHandle: string;
  authorAccent: ChatAccent;
  body: string;
  createdAt: number;
  editedAt: number | null;
  deletedAt: number | null;
  replyToId: string | null;
  reactions: ChatReaction[];
  card: ChatCard | null;
  pinned: boolean;
  kind: 'text' | 'system';
}

export interface ChatRoom {
  id: string;
  name: string;
  topic: string;
  kind: ChatRoomKind;
  icon: string;
  accent: ChatAccent;
  createdAt: number;
  updatedAt: number;
  lastReadAt: number;
  pinned: boolean;
  muted: boolean;
  archived: boolean;
  inviteCode: string;
}

export interface ChatState {
  rooms: ChatRoom[];
  messages: ChatMessage[];
}

export interface ChatIdentity {
  id: string;
  name: string;
  handle: string;
  team: string;
  accent: ChatAccent;
}

export interface ChatPalette {
  accent: string;
  soft: string;
  ink: string;
}

export const CHAT_ACCENTS: Array<{ id: ChatAccent; en: string; ja: string }> = [
  { id: 'moss', en: 'Moss', ja: 'モス' },
  { id: 'violet', en: 'Violet', ja: 'バイオレット' },
  { id: 'gold', en: 'Gold', ja: 'ゴールド' },
  { id: 'ocean', en: 'Ocean', ja: 'オーシャン' },
  { id: 'rose', en: 'Rose', ja: 'ローズ' },
];

export const CHAT_ROOM_KINDS: Array<{
  id: ChatRoomKind;
  en: string;
  ja: string;
  icon: string;
}> = [
  { id: 'raid', en: 'Raid team', ja: 'レイドチーム', icon: '◈' },
  { id: 'trade', en: 'Trade', ja: '交換', icon: '⇄' },
  { id: 'battle', en: 'Battle', ja: 'バトル', icon: '⚔' },
  { id: 'shiny', en: 'Shiny hunt', ja: '色違い探し', icon: '✦' },
  { id: 'general', en: 'General', ja: '一般', icon: '◎' },
  { id: 'dm', en: 'Direct message', ja: 'ダイレクトメッセージ', icon: '✉' },
];

export const QUICK_REACTIONS = ['🔥', '👏', '✨', '🤝', '⚡', '👀'];

/** Localized screen-reader name for a quick-reaction button. */
export function quickReactionLabel(emoji: string, tr: (en: string, ja: string) => string): string {
  switch (emoji) {
    case '🔥':
      return tr('Fire reaction', '炎のリアクション');
    case '👏':
      return tr('Clap reaction', '拍手のリアクション');
    case '✨':
      return tr('Sparkles reaction', 'きらめきのリアクション');
    case '🤝':
      return tr('Handshake reaction', '握手のリアクション');
    case '⚡':
      return tr('Bolt reaction', '稲妻のリアクション');
    case '👀':
      return tr('Eyes reaction', '目のリアクション');
    default:
      return tr('Quick reaction', 'クイックリアクション');
  }
}

export function roomKindInfo(kind: ChatRoomKind) {
  return CHAT_ROOM_KINDS.find((entry) => entry.id === kind) ?? CHAT_ROOM_KINDS[4]!;
}

export function createInviteCode(seed = Date.now()): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let value = seed;
  let code = '';
  for (let index = 0; index < 6; index += 1) {
    value = (value * 1103515245 + 12345) % 2147483647;
    code += alphabet[Math.abs(value) % alphabet.length];
  }
  return code;
}

export function chatWhen(timestamp: number, now: number): string {
  const seconds = Math.max(0, Math.floor((now - timestamp) / 1000));
  if (seconds < 45) return 'now';
  if (seconds < 3600) return `${Math.max(1, Math.floor(seconds / 60))}m`;
  if (seconds < 86_400) return `${Math.floor(seconds / 3600)}h`;
  return `${Math.floor(seconds / 86_400)}d`;
}

export function unreadForRoom(
  messages: ChatMessage[],
  roomId: string,
  lastReadAt: number,
  viewerId: string,
): number {
  return messages.filter(
    (message) =>
      message.roomId === roomId &&
      message.authorId !== viewerId &&
      message.createdAt > lastReadAt &&
      message.deletedAt === null,
  ).length;
}

export function latestRoomTimestamp(
  messages: ChatMessage[],
  roomId: string,
  fallback: number,
): number {
  return messages.reduce(
    (max, message) => (message.roomId === roomId ? Math.max(max, message.createdAt) : max),
    fallback,
  );
}

export function latestMessage(messages: ChatMessage[], roomId: string): ChatMessage | null {
  let latest: ChatMessage | null = null;
  for (const message of messages) {
    if (message.roomId !== roomId || message.deletedAt !== null) continue;
    if (!latest || message.createdAt > latest.createdAt) latest = message;
  }
  return latest;
}

export function messagePreview(message: ChatMessage | null): string {
  if (!message) return 'No messages yet';
  if (message.kind === 'system') return message.body;
  if (message.card?.kind === 'raid') return `Raid team · ${message.card.bossName}`;
  if (message.card?.kind === 'trade') return `Trade · ${message.card.offering.join(', ')}`;
  if (message.card?.kind === 'poll') return `Poll · ${message.card.question}`;
  return message.body || 'Attachment';
}

/** Cards written before members existed only carry ids; give them placeholder names. */
export function raidMembers(card: RaidCard): RaidMember[] {
  if (card.members && card.members.length > 0) return card.members;
  return card.joined.map((id) => ({ id, name: '', ready: false }));
}

export function raidStatusOf(card: RaidCard): RaidStatus {
  return card.status ?? 'open';
}

export function raidReadyCount(card: RaidCard): number {
  return raidMembers(card).filter((member) => member.ready).length;
}

/**
 * Sets one member's presence to an explicit value. Relay events are replayed
 * after reconnects, so applying "joined" twice must not remove the member.
 */
export function setRaidJoin(card: RaidCard, userId: string, name = '', joined = true): RaidCard {
  const members = raidMembers(card);
  const existing = members.find((member) => member.id === userId);
  if (!joined) {
    if (!existing) return card;
    const next = members.filter((member) => member.id !== userId);
    return { ...card, joined: next.map((member) => member.id), members: next };
  }
  if (existing) {
    const trimmed = name.trim().slice(0, 28);
    if (!trimmed || trimmed === existing.name) return card;
    const next = members.map((member) =>
      member.id === userId ? { ...member, name: trimmed } : member,
    );
    return { ...card, joined: next.map((member) => member.id), members: next };
  }
  if (members.length >= card.slots) return card;
  const next = [...members, { id: userId, name: name.trim().slice(0, 28), ready: false }];
  return { ...card, joined: next.map((member) => member.id), members: next };
}

export function toggleRaidJoin(card: RaidCard, userId: string, name = ''): RaidCard {
  const joined = raidMembers(card).some((member) => member.id === userId);
  return setRaidJoin(card, userId, name, !joined);
}

/** Explicit ready state for the same reason as `setRaidJoin`. */
export function setRaidReady(card: RaidCard, userId: string, ready = true): RaidCard {
  const members = raidMembers(card);
  const existing = members.find((member) => member.id === userId);
  if (!existing || existing.ready === ready) return card;
  return {
    ...card,
    members: members.map((member) =>
      member.id === userId ? { ...member, ready } : member,
    ),
  };
}

export function toggleRaidReady(card: RaidCard, userId: string): RaidCard {
  const existing = raidMembers(card).find((member) => member.id === userId);
  if (!existing) return card;
  return setRaidReady(card, userId, !existing.ready);
}

export function togglePollVote(card: PollCard, optionId: string, userId: string): PollCard {
  return {
    ...card,
    options: card.options.map((option) => {
      if (option.id === optionId) {
        const has = option.votes.includes(userId);
        return {
          ...option,
          votes: has
            ? option.votes.filter((id) => id !== userId)
            : [...option.votes.filter((id) => id !== userId), userId],
        };
      }
      return { ...option, votes: option.votes.filter((id) => id !== userId) };
    }),
  };
}

export function toggleReaction(
  reactions: ChatReaction[],
  emoji: string,
  userId: string,
): ChatReaction[] {
  const existing = reactions.find((reaction) => reaction.emoji === emoji);
  if (!existing) return [...reactions, { emoji, userIds: [userId] }];
  const has = existing.userIds.includes(userId);
  const next = has
    ? existing.userIds.filter((id) => id !== userId)
    : [...existing.userIds, userId];
  if (next.length === 0) return reactions.filter((reaction) => reaction.emoji !== emoji);
  return reactions.map((reaction) =>
    reaction.emoji === emoji ? { ...reaction, userIds: next } : reaction,
  );
}

export function roomMatches(
  room: ChatRoom,
  filter: 'all' | ChatRoomKind,
  query: string,
): boolean {
  if (filter !== 'all' && room.kind !== filter) return false;
  const search = query.trim().toLowerCase();
  if (!search) return true;
  return `${room.name} ${room.topic}`.toLowerCase().includes(search);
}
