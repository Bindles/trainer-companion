import type { ChatCard, ChatMessage, ChatRoom, ChatState } from './types';

const MINUTE = 60_000;

function room(
  id: string,
  name: string,
  topic: string,
  kind: ChatRoom['kind'],
  icon: string,
  accent: ChatRoom['accent'],
  now: number,
  lastReadMinutesAgo = 40,
  pinned = false,
): ChatRoom {
  return {
    id,
    name,
    topic,
    kind,
    icon,
    accent,
    createdAt: now - 4 * 24 * 60 * MINUTE,
    updatedAt: now - lastReadMinutesAgo * MINUTE,
    lastReadAt: now - lastReadMinutesAgo * MINUTE,
    pinned,
    muted: false,
    archived: false,
    inviteCode: id.slice(-6).toUpperCase().padEnd(6, 'X'),
  };
}

function message(
  id: string,
  roomId: string,
  authorId: string,
  authorName: string,
  authorHandle: string,
  accent: ChatMessage['authorAccent'],
  body: string,
  minutesAgo: number,
  now: number,
  extra: Partial<ChatMessage> = {},
): ChatMessage {
  return {
    id,
    roomId,
    authorId,
    authorName,
    authorHandle,
    authorAccent: accent,
    body,
    createdAt: now - minutesAgo * MINUTE,
    editedAt: null,
    deletedAt: null,
    replyToId: null,
    reactions: [],
    card: null,
    pinned: false,
    kind: authorId === 'system' ? 'system' : 'text',
    ...extra,
  };
}

export function defaultRooms(now = Date.now()): ChatRoom[] {
  return [
    room('room:raid-lounge', 'Raid Lounge', 'Lobby codes, counters and raid-hour plans.', 'raid', '◈', 'moss', now, 22, true),
    room('room:trade-hub', 'Trade Hub', 'Fair swaps, lucky trades and stardust checks.', 'trade', '⇄', 'gold', now, 51),
    room('room:shiny-corner', 'Shiny Corner', 'Hunt routes, shiny reports and IV brags.', 'shiny', '✦', 'violet', now, 18),
    room('room:battle-lab', 'Battle Lab', 'Cup teams, breakpoints and PvP questions.', 'battle', '⚔', 'ocean', now, 64),
  ];
}

export function defaultMessages(now = Date.now(), withSamples = true): ChatMessage[] {
  const welcome = defaultRooms(now).map((entry) =>
    message(
      `seed:welcome:${entry.id}`,
      entry.id,
      'system',
      'Trainer Companion',
      'system',
      entry.accent,
      `Welcome to ${entry.name}. Keep it friendly, share the lobby code, and never post personal account details.`,
      150,
      now,
      { pinned: true },
    ),
  );
  if (!withSamples) return welcome.sort((a, b) => a.createdAt - b.createdAt);

  const raidCard: ChatCard = {
    kind: 'raid',
    bossName: 'Mewtwo',
    bossFormId: null,
    startsAt: now + 42 * MINUTE,
    slots: 6,
    joined: ['sample:rosa', 'sample:kai'],
    note: 'Two flexible spots. Psychic counters preferred; lobby code in the thread.',
    partyId: null,
    hostName: 'Kai',
    members: [
      { id: 'sample:rosa', name: 'Rosa', ready: true },
      { id: 'sample:kai', name: 'Kai', ready: false },
    ],
    status: 'open',
  };
  const tradeCard: ChatCard = {
    kind: 'trade',
    offering: ['Shiny Gyarados', 'Lucky Machop'],
    seeking: ['Shiny Dratini', 'Shiny Bagon'],
    status: 'open',
    note: 'Registered and ready. Happy to mirror a lucky swap during the next event.',
  };

  const samples: ChatMessage[] = [
    message('seed:raid:1', 'room:raid-lounge', 'sample:rosa', 'Rosa', 'rosa.catches', 'violet', 'Raid hour is stacked today. Drop your lobby code here and I will pin it.', 36, now, {
      reactions: [{ emoji: '🔥', userIds: ['sample:kai', 'sample:mina'] }],
    }),
    message('seed:raid:2', 'room:raid-lounge', 'sample:kai', 'Kai', 'kai.lobbies', 'ocean', 'Building a Mewtwo team now. Two spots open, flexible on levels.', 31, now, {
      card: raidCard,
      replyToId: 'seed:raid:1',
    }),
    message('seed:raid:3', 'room:raid-lounge', 'sample:rosa', 'Rosa', 'rosa.catches', 'violet', 'Pinned the team card. Please join from the card so the slot count stays right.', 27, now, {
      reactions: [{ emoji: '👏', userIds: ['sample:kai'] }],
    }),
    message('seed:trade:1', 'room:trade-hub', 'sample:mina', 'Mina', 'mina.swaps', 'rose', 'Post what you are offering and what you need. Add the stardust cost if it is not a registered trade.', 48, now),
    message('seed:trade:2', 'room:trade-hub', 'sample:mina', 'Mina', 'mina.swaps', 'rose', 'Lucky swap available this weekend. Looking for a shiny dragon in return.', 45, now, {
      card: tradeCard,
      reactions: [{ emoji: '🤝', userIds: ['sample:rosa'] }],
    }),
    message('seed:shiny:1', 'room:shiny-corner', 'sample:kai', 'Kai', 'kai.lobbies', 'ocean', 'Finally found the blue Nidoran after 214 checks. The hunt route around the park is still producing.', 15, now, {
      reactions: [{ emoji: '✨', userIds: ['sample:rosa', 'sample:mina'] }],
    }),
    message('seed:shiny:2', 'room:shiny-corner', 'sample:mina', 'Mina', 'mina.swaps', 'rose', 'Three shinies in one Community Day window is absurd. Congratulations!', 12, now, {
      replyToId: 'seed:shiny:1',
    }),
    message('seed:battle:1', 'room:battle-lab', 'sample:rosa', 'Rosa', 'rosa.catches', 'violet', 'Cup team help: is the extra bulk worth losing breakpoint damage on the lead?', 62, now),
    message('seed:battle:2', 'room:battle-lab', 'sample:kai', 'Kai', 'kai.lobbies', 'ocean', 'For this cup I would keep the breakpoint. The safe swap already covers the bulky core.', 57, now, {
      reactions: [{ emoji: '⚡', userIds: ['sample:rosa'] }],
    }),
  ];
  return [...welcome, ...samples].sort((a, b) => a.createdAt - b.createdAt);
}

export function seedChat(now = Date.now(), withSamples = true): ChatState {
  const rooms = defaultRooms(now);
  return { rooms, messages: defaultMessages(now, withSamples) };
}
