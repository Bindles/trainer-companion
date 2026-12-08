import { roomIdForCode } from './chat/flows';
import { raidMembers, raidStatusOf, type ChatMessage, type RaidCard } from './chat/types';

/** A fixed, deterministic room keeps the public board in sync without a server. */
export const TEAM_UP_CODE = 'TEAMUP';

/** A listing is a snapshot; hide it even if its room somehow never closes. */
export const TEAM_UP_TTL_MS = 6 * 60 * 60_000;

export interface TeamUpLobby {
  card: RaidCard;
  roomCode: string;
  messageId: string;
  createdAt: number;
}

export interface OwnedTeamUpListing {
  card: RaidCard;
  roomCode: string;
  messageId: string;
  createdAt: number;
}

/** Listings this device published, including ones restored from storage. */
export function ownedTeamUpListings(
  messages: ChatMessage[],
  boardRoomId: string,
  authorId: string,
): OwnedTeamUpListing[] {
  const seen = new Set<string>();
  return messages
    .filter(
      (message) =>
        message.roomId === boardRoomId &&
        message.deletedAt === null &&
        message.authorId === authorId &&
        message.card?.kind === 'raid' &&
        (message.card.roomCode ?? '').length === 6,
    )
    .sort((a, b) => b.createdAt - a.createdAt)
    .flatMap((message) => {
      if (message.card?.kind !== 'raid') return [];
      const roomCode = (message.card.roomCode ?? '').toUpperCase();
      if (seen.has(roomCode)) return [];
      seen.add(roomCode);
      return [{ card: message.card, roomCode, messageId: message.id, createdAt: message.createdAt }];
    });
}

/** Publishing never mutates the card the host's room already shows. */
export function teamUpCard(card: RaidCard, roomCode: string): RaidCard {
  return { ...card, roomCode: roomCode.toUpperCase().slice(0, 12) };
}

/**
 * Reads the board as a joiner: only open lobbies with a room code that have not
 * started too long ago or outlived the six-hour listing. One lobby per room
 * code, newest card wins, so a host republishing does not duplicate the row.
 * The board copy is only the listing; when this device has the host room, its
 * latest raid card supplies status, member count and slot count, so a completed
 * or full lobby disappears without the host republishing.
 */
export function openTeamUpLobbies(
  messages: ChatMessage[],
  boardRoomId: string,
  now: number,
  limit = 6,
): TeamUpLobby[] {
  const liveCards = new Map<string, ChatMessage>();
  for (const message of messages) {
    if (
      message.roomId === boardRoomId ||
      message.deletedAt !== null ||
      message.card?.kind !== 'raid'
    ) {
      continue;
    }
    const previous = liveCards.get(message.roomId);
    if (!previous || message.createdAt > previous.createdAt) {
      liveCards.set(message.roomId, message);
    }
  }
  const seen = new Set<string>();
  const lobbies: TeamUpLobby[] = [];
  const ordered = messages
    .filter((message) => message.roomId === boardRoomId && message.deletedAt === null)
    .sort((a, b) => b.createdAt - a.createdAt);
  for (const message of ordered) {
    if (message.card?.kind !== 'raid') continue;
    const roomCode = (message.card.roomCode ?? '').toUpperCase();
    if (roomCode.length !== 6 || seen.has(roomCode)) continue;
    // The newest listing for a room decides; an older open copy must not
    // resurrect after the newest copy is full, started or expired.
    seen.add(roomCode);
    if (now - message.createdAt > TEAM_UP_TTL_MS) continue;
    const live = liveCards.get(roomIdForCode(roomCode))?.card;
    const card = live?.kind === 'raid' ? live : message.card;
    if (raidStatusOf(card) !== 'open') continue;
    if (card.startsAt + 30 * 60_000 < now) continue;
    if (raidMembers(card).length >= card.slots) continue;
    lobbies.push({ card, roomCode, messageId: message.id, createdAt: message.createdAt });
    if (lobbies.length >= limit) break;
  }
  return lobbies;
}
