import { raidMembers, raidStatusOf, type ChatMessage, type RaidCard } from './chat/types';

/** A fixed, deterministic room keeps the public board in sync without a server. */
export const TEAM_UP_CODE = 'TEAMUP';

export interface TeamUpLobby {
  card: RaidCard;
  roomCode: string;
  messageId: string;
  createdAt: number;
}

/** Publishing never mutates the card the host's room already shows. */
export function teamUpCard(card: RaidCard, roomCode: string): RaidCard {
  return { ...card, roomCode: roomCode.toUpperCase().slice(0, 12) };
}

/**
 * Reads the board as a joiner: only open lobbies with a room code that have not
 * started too long ago. One lobby per room code, newest card wins, so a host
 * republishing does not duplicate the row.
 */
export function openTeamUpLobbies(
  messages: ChatMessage[],
  boardRoomId: string,
  now: number,
  limit = 6,
): TeamUpLobby[] {
  const seen = new Set<string>();
  const lobbies: TeamUpLobby[] = [];
  const ordered = messages
    .filter((message) => message.roomId === boardRoomId && message.deletedAt === null)
    .sort((a, b) => b.createdAt - a.createdAt);
  for (const message of ordered) {
    if (message.card?.kind !== 'raid') continue;
    const roomCode = (message.card.roomCode ?? '').toUpperCase();
    if (roomCode.length !== 6 || seen.has(roomCode)) continue;
    if (raidStatusOf(message.card) !== 'open') continue;
    if (message.card.startsAt + 30 * 60_000 < now) continue;
    if (raidMembers(message.card).length >= message.card.slots) continue;
    seen.add(roomCode);
    lobbies.push({ card: message.card, roomCode, messageId: message.id, createdAt: message.createdAt });
    if (lobbies.length >= limit) break;
  }
  return lobbies;
}
