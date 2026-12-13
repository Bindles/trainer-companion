import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useAuth } from '../auth/AuthProvider';
import { accountHandle } from '../auth/helpers';
import { useApp } from '../store';
import { latestRoomTimestamp, raidMembers, roomKindInfo, type ChatCard, type ChatIdentity, type ChatMessage, type ChatRoom, type ChatRoomKind, type ChatRelayStatus, type RaidStatus } from './types';
import { createLiveRelay, type LiveEvent, type LivePeer, type LiveRelay } from './live';
import { useRelay } from './RelayProvider';
import {
  createCodeRoom,
  createUniqueRoomCode,
  isRelayedMessage,
  isRelayedRoom,
  isRoomCode,
  mergeLiveMessage,
  mergeLivePollVote,
  mergeLiveRaidJoin,
  mergeLiveRaidReady,
  mergeLiveRaidStatus,
  mergeLiveReaction,
  mergeRelayedRoom,
  mergeSyncedMessage,
  messagesForSync,
  normalizeRoomCode,
  relayRoom,
  roomIdForCode,
  unreadCounts,
} from './flows';
import { TEAM_UP_CODE } from '../teamUp';
import { takeRelayQuota, type RelayQuotaKind } from './relay-quota';
import { relayQuotaBlockedCopy } from './relay-copy';

interface SendMessageInput {
  body: string;
  card?: ChatCard | null;
  replyToId?: string | null;
}

interface CreateRoomInput {
  name: string;
  topic: string;
  kind: ChatRoomKind;
  accent: ChatRoom['accent'];
  /** Optional structured card posted by the host as the room's first action. */
  initialCard?: ChatCard | null;
}

interface ChatContextValue {
  identity: ChatIdentity;
  rooms: ChatRoom[];
  messages: ChatMessage[];
  activeRoom: ChatRoom | null;
  activeRoomId: string | null;
  status: ChatRelayStatus;
  /** The optional project relay is configured in this build. */
  relayConfigured: boolean;
  /** The lazy relay client is loaded, so the project relay can actually connect. */
  relayReady: boolean;
  peers: LivePeer[];
  typingNames: string[];
  unread: Record<string, number>;
  selectRoom: (id: string) => void;

  closeRoom: () => void;
  createRoom: (input: CreateRoomInput) => Promise<ChatRoom | null>;
  updateRoom: (room: ChatRoom, patch: Partial<ChatRoom>) => Promise<void>;
  sendMessage: (input: SendMessageInput) => Promise<ChatMessage | null>;
  /** Post without changing the open room (used by the public Team Up board). */
  postToRoom: (
    room: ChatRoom,
    input: SendMessageInput,
    options?: { quota?: boolean },
  ) => Promise<ChatMessage | null>;
  openRoomByCode: (
    code: string,
    options?: { select?: boolean; name?: string; topic?: string; kind?: ChatRoomKind },
  ) => Promise<ChatRoom | null>;
  editMessage: (id: string, body: string) => Promise<void>;
  /** Replace a card's payload, e.g. a meetup poll question after the plan changes. */
  updateCard: (message: ChatMessage, card: ChatCard) => Promise<void>;
  deleteMessage: (id: string) => Promise<void>;
  togglePin: (message: ChatMessage) => Promise<void>;
  react: (message: ChatMessage, emoji: string) => Promise<void>;
  votePoll: (message: ChatMessage, optionId: string) => Promise<void>;
  joinRaid: (message: ChatMessage) => Promise<void>;
  setRaidReady: (message: ChatMessage) => Promise<void>;
  setRaidStatus: (message: ChatMessage, status: RaidStatus) => Promise<void>;
  setTradeStatus: (message: ChatMessage, status: 'open' | 'reserved' | 'done') => Promise<void>;
  noteTyping: (text: string) => void;
}

const ChatContext = createContext<ChatContextValue | null>(null);

function newMessageId(): string {
  return `msg:${Date.now().toString(36)}:${Math.random().toString(36).slice(2, 7)}`;
}

export function ChatProvider({ children }: { children: React.ReactNode }) {
  const { chat, settings, setSetting, saveChatRoom, saveChatMessage, showNotice, tr } = useApp();
  const { profile } = useAuth();
  const relaySetup = useRelay();
  // The relay has its own public-key client, so rooms work signed out. Until
  // that lazy client is present Chat stays local instead of advertising a
  // relay it cannot join.
  const relayConfigured = relaySetup.configured;
  const relayReady = relayConfigured && relaySetup.client !== null;
  const communityRelay = relaySetup.config?.source === 'community';
  const [activeRoomId, setActiveRoomId] = useState<string | null>(null);
  const [status, setStatus] = useState<ChatRelayStatus>('off');
  const [peers, setPeers] = useState<LivePeer[]>([]);
  const [typing, setTyping] = useState<Record<string, { name: string; roomId: string; at: number }>>({});
  const [clock, setClock] = useState(Date.now());

  const identity = useMemo<ChatIdentity>(() => {
    const customName = settings.profile.displayName.trim();
    const customHandle = settings.profile.handle.trim();
    return {
      // Chat ownership is device-local, not account-scoped. Switching accounts
      // must not turn your existing messages into someone else's.
      id: settings.profile.localId,
      name:
        customName && customName !== 'Local Trainer'
          ? customName
          : profile?.name?.trim() || customName || 'Local Trainer',
      handle: (customHandle && customHandle !== 'local.trainer'
        ? customHandle
        : profile
          ? accountHandle(profile)
          : 'local.trainer'
      ).replace(/^@/, ''),
      team: settings.profile.team,
      accent: settings.profile.avatarAccent,
    };
  }, [profile, settings.profile.avatarAccent, settings.profile.displayName, settings.profile.handle, settings.profile.localId, settings.profile.team]);

  const chatRef = useRef(chat);
  chatRef.current = chat;
  const activeRoomIdRef = useRef(activeRoomId);
  activeRoomIdRef.current = activeRoomId;
  const identityRef = useRef(identity);
  identityRef.current = identity;
  const relayRef = useRef<LiveRelay | null>(null);
  const lastTypingAt = useRef(0);

  const unread = useMemo(
    () => unreadCounts(chat.rooms, chat.messages, identity.id),
    [chat.messages, chat.rooms, identity.id],
  );

  const activeRoom = useMemo(
    () => chat.rooms.find((room) => room.id === activeRoomId) ?? null,
    [activeRoomId, chat.rooms],
  );

  const markRead = useCallback(
    async (room: ChatRoom | null) => {
      if (!room) return;
      const latest = latestRoomTimestamp(chatRef.current.messages, room.id, room.lastReadAt);
      if (latest <= room.lastReadAt) return;
      await saveChatRoom({ ...room, lastReadAt: latest });
    },
    [saveChatRoom],
  );

  const selectRoom = useCallback(
    (id: string) => {
      setActiveRoomId(id);
      const room = chatRef.current.rooms.find((entry) => entry.id === id) ?? null;
      void markRead(room);
    },
    [markRead],
  );

  const openRoomByCode = useCallback(
    async (
      code: string,
      options?: { select?: boolean; name?: string; topic?: string; kind?: ChatRoomKind },
    ): Promise<ChatRoom | null> => {
      const normalized = normalizeRoomCode(code);
      if (!isRoomCode(normalized)) return null;
      let room =
        chatRef.current.rooms.find(
          (entry) => normalizeRoomCode(entry.inviteCode) === normalized,
        ) ?? null;
      if (!room) {
        // A code room has a deterministic ID, so a second device can create the
        // same room without a server handing out room IDs.
        const kind = options?.kind ?? settings.chat.defaultRoomKind;
        room = createCodeRoom(
          normalized,
          kind,
          settings.chat.accent,
          Date.now(),
        );
        if (options?.name) {
          room = {
            ...room,
            name: options.name.trim().slice(0, 42) || room.name,
            topic: options.topic?.trim().slice(0, 100) || room.topic,
            icon: roomKindInfo(kind).icon,
          };
        }
        const welcome: ChatMessage = {
          id: newMessageId(),
          roomId: room.id,
          authorId: 'system',
          authorName: 'Trainer Companion',
          authorHandle: 'system',
          authorAccent: room.accent,
          body: relayReady
            ? `${identity.name} opened room ${normalized}. Asking peers on this relay for the saved thread.`
            : relayConfigured
              ? `${identity.name} opened room ${normalized}. The room starts on this device while the project relay connects.`
              : `${identity.name} opened room ${normalized}. No relay is configured, so this room stays on this device.`,
          createdAt: room.createdAt,
          editedAt: null,
          deletedAt: null,
          replyToId: null,
          reactions: [],
          card: null,
          // Keep the host's pinned plan visible. The join notice is not pinned.
          pinned: false,
          kind: 'system',
        };
        await saveChatRoom(room);
        await saveChatMessage(welcome);
        // The placeholder is local only. Broadcasting it could overwrite the
        // host's real room name with "Room ABC123" on every join. The hello
        // below asks the host to send its real metadata instead.
      }
      if (options?.select !== false) {
        setActiveRoomId(room.id);
        void markRead(room);
      }
      // Ask any peer already in this code room for its metadata and recent
      // messages. Without a peer this is a harmless broadcast.
      relayRef.current?.send({ type: 'code-hello', code: normalized, requesterId: identity.id });
      return room;
    },
    [
      identity.id,
      identity.name,
      markRead,
      saveChatMessage,
      saveChatRoom,
      settings.chat.accent,
      settings.chat.defaultRoomKind,
    ],
  );

  const closeRoom = useCallback(() => setActiveRoomId(null), []);

  useEffect(() => {
    if (!activeRoom) return;
    const latest = latestRoomTimestamp(chat.messages, activeRoom.id, activeRoom.lastReadAt);
    if (latest > activeRoom.lastReadAt) void markRead(activeRoom);
  }, [activeRoom, chat.messages, markRead]);

  useEffect(() => {
    const timer = setInterval(() => setClock(Date.now()), 10_000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const timer = setInterval(() => {
      setTyping((prev) => {
        const next: typeof prev = {};
        let changed = false;
        for (const [id, entry] of Object.entries(prev)) {
          if (Date.now() - entry.at < 4500) next[id] = entry;
          else changed = true;
        }
        return changed ? next : prev;
      });
    }, 2200);
    return () => clearInterval(timer);
  }, []);

  const handleLiveEvent = useRef<(event: LiveEvent) => void>(() => undefined);
  const refreshTeamUpListingRef = useRef<(message: ChatMessage) => Promise<void>>(async () => undefined);
  handleLiveEvent.current = (event: LiveEvent) => {
    if (event.type === 'message' && event.message) {
      if (!isRelayedMessage(event.message) || (event.room && !isRelayedRoom(event.room))) return;
      const incoming = event.message;
      const merged = mergeLiveMessage(chatRef.current, incoming, event.room ?? null);
      if (!merged) return;
      void saveChatRoom(merged.room);
      void saveChatMessage(merged.message);
      if (activeRoomIdRef.current === merged.message.roomId && incoming.authorId !== identityRef.current.id) {
        const room = chatRef.current.rooms.find((entry) => entry.id === merged.message.roomId);
        if (room) void markRead(room);
      }
      return;
    }
    if (event.type === 'room' && event.room) {
      if (!isRelayedRoom(event.room)) return;
      const local = chatRef.current.rooms.find((entry) => entry.id === event.room.id) ?? null;
      if (!local) return;
      void saveChatRoom(mergeRelayedRoom(local, event.room));
      return;
    }
    if (event.type === 'reaction') {
      const message = chatRef.current.messages.find((entry) => entry.id === event.messageId);
      if (!message) return;
      void saveChatMessage(mergeLiveReaction(message, event.emoji, event.userId));
      return;
    }
    if (event.type === 'raid-join') {
      const message = chatRef.current.messages.find((entry) => entry.id === event.messageId);
      if (!message) return;
      const next = mergeLiveRaidJoin(message, event.userId, event.name ?? '', event.joined);
      if (next) {
        void saveChatMessage(next);
        if (message.authorId === identityRef.current.id) void refreshTeamUpListingRef.current(next);
      }
      return;
    }
    if (event.type === 'raid-ready') {
      const message = chatRef.current.messages.find((entry) => entry.id === event.messageId);
      if (!message) return;
      const next = mergeLiveRaidReady(message, event.userId, event.ready);
      if (next) {
        void saveChatMessage(next);
        if (message.authorId === identityRef.current.id) void refreshTeamUpListingRef.current(next);
      }
      return;
    }
    if (event.type === 'raid-status') {
      const message = chatRef.current.messages.find((entry) => entry.id === event.messageId);
      if (!message) return;
      const next = mergeLiveRaidStatus(message, event.status);
      if (next) void saveChatMessage(next);
      return;
    }
    if (event.type === 'poll-vote') {
      const message = chatRef.current.messages.find((entry) => entry.id === event.messageId);
      if (!message) return;
      const next = mergeLivePollVote(message, event.optionId, event.userId);
      if (next) void saveChatMessage(next);
      return;
    }
    if (event.type === 'code-hello') {
      if (typeof event.code !== 'string' || typeof event.requesterId !== 'string') return;
      if (event.requesterId === identityRef.current.id) return;
      const code = normalizeRoomCode(event.code);
      if (!isRoomCode(code)) return;
      const room = chatRef.current.rooms.find(
        (entry) => normalizeRoomCode(entry.inviteCode) === code,
      );
      if (!room) return;
      relayRef.current?.send({
        type: 'code-sync',
        to: event.requesterId,
        room: relayRoom(room),
        messages: messagesForSync(chatRef.current.messages, room.id),
      });
      return;
    }
    if (event.type === 'code-sync') {
      if (event.to !== identityRef.current.id || !Array.isArray(event.messages)) return;
      const remote = event.room;
      if (!isRelayedRoom(remote)) return;
      const remoteCode = normalizeRoomCode(remote.inviteCode);
      const local =
        chatRef.current.rooms.find((entry) => entry.id === remote.id) ??
        chatRef.current.rooms.find(
          (entry) => normalizeRoomCode(entry.inviteCode) === remoteCode,
        ) ??
        null;
      if (!local || normalizeRoomCode(local.inviteCode) !== remoteCode) return;
      const room = mergeRelayedRoom(local, remote);
      void saveChatRoom(room);
      for (const message of event.messages.slice(-30)) {
        if (!isRelayedMessage(message)) continue;
        const remapped = message.roomId === room.id ? message : { ...message, roomId: room.id };
        const current = chatRef.current.messages.find((entry) => entry.id === remapped.id);
        void saveChatMessage(mergeSyncedMessage(current, remapped));
      }
      return;
    }
    if (event.type === 'typing') {
      setTyping((prev) => ({
        ...prev,
        [event.identity.id]: {
          name: event.identity.name,
          roomId: event.roomId,
          at: event.at || Date.now(),
        },
      }));
    }
  };

  useEffect(() => {
    const relay = createLiveRelay({
      identity,
      roomId: activeRoomIdRef.current,
      onEvent: (event) => handleLiveEvent.current(event),
      onPeers: setPeers,
      onStatus: setStatus,
    }, relaySetup.client);
    relayRef.current = relay;
    return () => {
      relay.close();
      relayRef.current = null;
    };
    // The author ID is the stable ownership key. Name/accent updates are sent
    // through updateIdentity so typing a profile name does not tear down the
    // relay and interrupt an in-flight code handshake. `relay.client` is null
    // until the relay setup has loaded; the local relay covers that gap.
  }, [identity.id, relaySetup.client]);

  useEffect(() => {
    relayRef.current?.updateIdentity(identity);
  }, [identity]);

  useEffect(() => {
    relayRef.current?.updateRoom(activeRoomId);
  }, [activeRoomId]);

  useEffect(() => {
    // A reconnect should re-request the room snapshot; the first handshake may
    // have been sent while the channel was still connecting. The Team Up board
    // is opened with `select: false`, so it is not the active room but still
    // needs the same handshake after the relay connects.
    if (status !== 'cloud') return;
    const active = activeRoomId
      ? chatRef.current.rooms.find((entry) => entry.id === activeRoomId) ?? null
      : null;
    const board =
      chatRef.current.rooms.find(
        (entry) => normalizeRoomCode(entry.inviteCode) === TEAM_UP_CODE,
      ) ?? null;
    const handshake = new Map<string, ChatRoom>();
    if (active) handshake.set(active.id, active);
    if (board) handshake.set(board.id, board);
    for (const room of handshake.values()) {
      relayRef.current?.send({
        type: 'code-hello',
        code: normalizeRoomCode(room.inviteCode),
        requesterId: identity.id,
      });
    }
    if (!active) return;
    const room = active;
    // Re-assert lobby state: a join or ready tap made while the relay was down
    // is otherwise lost, and the host would never list this trainer.
    const latestRaid = chatRef.current.messages
      .filter(
        (message) =>
          message.roomId === room.id && message.card?.kind === 'raid' && message.deletedAt === null,
      )
      .sort((a, b) => b.createdAt - a.createdAt)[0];
    if (!latestRaid || latestRaid.card?.kind !== 'raid') return;
    const member = raidMembers(latestRaid.card).find((entry) => entry.id === identity.id);
    if (!member) return;
    relayRef.current?.send({
      type: 'raid-join',
      roomId: room.id,
      messageId: latestRaid.id,
      userId: identity.id,
      name: identity.name,
      joined: true,
    });
    if (member.ready) {
      relayRef.current?.send({
        type: 'raid-ready',
        roomId: room.id,
        messageId: latestRaid.id,
        userId: identity.id,
        ready: true,
      });
    }
  }, [activeRoomId, identity.id, identity.name, status]);

  const takeCommunityQuota = useCallback(
    async (kind: RelayQuotaKind): Promise<boolean> => {
      if (!communityRelay) return true;
      const result = await takeRelayQuota(kind);
      if (result.ok) return true;
      const reset = new Date(result.resetsAt).toLocaleTimeString();
      const copy = relayQuotaBlockedCopy(kind, result.limit, reset);
      showNotice(
        tr(
          copy.en,
          copy.ja,
        ),
        'warning',
      );
      return false;
    },
    [communityRelay, showNotice, tr],
  );

  const postToRoom = useCallback(
    async (
      room: ChatRoom,
      input: SendMessageInput,
      options?: { quota?: boolean },
    ): Promise<ChatMessage | null> => {
      const body = input.body.trim();
      if (!body && !input.card) return null;
      const quotaKind: RelayQuotaKind =
        room.inviteCode.toUpperCase() === TEAM_UP_CODE && input.card?.kind === 'raid'
          ? 'listing'
          : 'message';
      if (options?.quota !== false && !(await takeCommunityQuota(quotaKind))) return null;
      const createdAt = Date.now();
      const message: ChatMessage = {
        id: newMessageId(),
        roomId: room.id,
        authorId: identity.id,
        authorName: identity.name,
        authorHandle: identity.handle,
        authorAccent: identity.accent,
        body,
        createdAt,
        editedAt: null,
        deletedAt: null,
        replyToId: input.replyToId ?? null,
        reactions: [],
        card: input.card ?? null,
        pinned: false,
        kind: 'text',
      };
      // Local state updates immediately. The two saves share the
      // chat window in the background, so the relay is not delayed by storage.
      // A rejected save is reported once; it must not become an unhandled
      // rejection or show the same warning twice.
      let saveFailureReported = false;
      const reportSaveFailure = () => {
        if (saveFailureReported) return;
        saveFailureReported = true;
        showNotice(
          tr(
            'The message was sent, but some chat data could not be saved on this device.',
            'メッセージは送信されましたが、一部のチャットデータをこの端末に保存できませんでした。',
          ),
          'warning',
        );
      };
      void saveChatMessage(message).catch(reportSaveFailure);
      const nextRoom = { ...room, updatedAt: createdAt, lastReadAt: createdAt };
      void saveChatRoom(nextRoom).catch(reportSaveFailure);
      // The relay copy strips the sender's read cursor and organization flags.
      // Receivers merge the room title/kind while keeping their own local state.
      relayRef.current?.send({ type: 'message', message, room: relayRoom(nextRoom) });
      return message;
    },
    [identity, saveChatMessage, saveChatRoom, showNotice, takeCommunityQuota, tr],
  );

  /** A host's status change becomes a fresh board snapshot for remote joiners. */
  const refreshTeamUpListing = useCallback(
    async (message: ChatMessage) => {
      if (message.authorId !== identity.id || message.card?.kind !== 'raid') return;
      const roomCode = (message.card.roomCode ?? '').toUpperCase();
      if (roomCode.length !== 6) return;
      const board = chatRef.current.rooms.find(
        (room) => room.inviteCode.toUpperCase() === TEAM_UP_CODE,
      );
      if (!board) return;
      const listed = chatRef.current.messages.some(
        (entry) =>
          entry.roomId === board.id &&
          entry.deletedAt === null &&
          entry.authorId === identity.id &&
          entry.card?.kind === 'raid' &&
          (entry.card.roomCode ?? '').toUpperCase() === roomCode,
      );
      if (!listed) return;
      // This is an automatic status refresh, not a new listing. It must not
      // spend the host's daily listing allowance.
      await postToRoom(board, { body: '', card: message.card }, { quota: false });
    },
    [identity.id, postToRoom],
  );
  refreshTeamUpListingRef.current = refreshTeamUpListing;

  const sendMessage = useCallback(
    async (input: SendMessageInput): Promise<ChatMessage | null> => {
      const room = chatRef.current.rooms.find((entry) => entry.id === activeRoomIdRef.current);
      if (!room) return null;
      return postToRoom(room, input);
    },
    [postToRoom],
  );

  const createRoom = useCallback(
    async (input: CreateRoomInput): Promise<ChatRoom | null> => {
      const name = input.name.trim();
      if (!name) return null;
      if (!(await takeCommunityQuota('room'))) return null;
      const now = Date.now();
      const inviteCode = createUniqueRoomCode(chatRef.current.rooms, now);
      const room: ChatRoom = {
        id: roomIdForCode(inviteCode),
        name: name.slice(0, 42),
        topic: input.topic.trim().slice(0, 100),
        kind: input.kind,
        icon: roomKindInfo(input.kind).icon,
        accent: input.accent,
        createdAt: now,
        updatedAt: now,
        lastReadAt: now,
        pinned: false,
        muted: false,
        archived: false,
        inviteCode,
      };
      const welcome: ChatMessage = {
        id: newMessageId(),
        roomId: room.id,
        authorId: 'system',
        authorName: 'Trainer Companion',
        authorHandle: 'system',
        authorAccent: room.accent,
        body: relayReady
          ? `${identity.name} opened ${room.name}. Code ${room.inviteCode} joins this room from another device on the same relay.`
            : relayConfigured
              ? `${identity.name} opened ${room.name}. Code ${room.inviteCode} reopens it here; cross-device rooms wait for the project relay to connect.`
              : `${identity.name} opened ${room.name}. Code ${room.inviteCode} reopens it on this device; no relay is configured.`,
        createdAt: now,
        editedAt: null,
        deletedAt: null,
        replyToId: null,
        reactions: [],
        card: null,
        pinned: true,
        kind: 'system',
      };
      await saveChatRoom(room);
      await saveChatMessage(welcome);
      const initialCard: ChatCard | null = input.initialCard
        ? input.initialCard.kind === 'raid'
          ? { ...input.initialCard, roomCode: inviteCode }
          : input.initialCard
        : null;
      const cardMessage: ChatMessage | null = initialCard
        ? {
            id: newMessageId(),
            roomId: room.id,
            authorId: identity.id,
            authorName: identity.name,
            authorHandle: identity.handle,
            authorAccent: identity.accent,
            body: '',
            createdAt: now + 1,
            editedAt: null,
            deletedAt: null,
            replyToId: null,
            reactions: [],
            card: initialCard,
            pinned: false,
            kind: 'text',
          }
        : null;
      if (cardMessage) await saveChatMessage(cardMessage);
      setActiveRoomId(room.id);
      relayRef.current?.send({ type: 'room', room: relayRoom(room) });
      relayRef.current?.send({ type: 'message', message: welcome, room: relayRoom(room) });
      if (cardMessage) {
        relayRef.current?.send({ type: 'message', message: cardMessage, room: relayRoom(room) });
      }
      return room;
    },
    [identity, saveChatMessage, saveChatRoom, takeCommunityQuota],
  );

  const updateRoom = useCallback(
    async (room: ChatRoom, patch: Partial<ChatRoom>) => {
      if (!(await takeCommunityQuota('message'))) return;
      const next = { ...room, ...patch, updatedAt: Date.now() };
      await saveChatRoom(next);
      // Room title/topic changes (a meetup edit) should not stay on one device.
      // relayRoom strips local read/pin/mute state before it leaves.
      relayRef.current?.send({ type: 'room', room: relayRoom(next) });
    },
    [saveChatRoom, takeCommunityQuota],
  );

  const updateMessage = useCallback(
    async (message: ChatMessage, patch: Partial<ChatMessage>) => {
      if (!(await takeCommunityQuota('message'))) return;
      const next = { ...message, ...patch };
      await saveChatMessage(next);
      relayRef.current?.send({ type: 'message', message: next });
    },
    [saveChatMessage, takeCommunityQuota],
  );

  const editMessage = useCallback(
    async (id: string, body: string) => {
      const message = chatRef.current.messages.find((entry) => entry.id === id);
      if (!message || message.authorId !== identity.id) return;
      const trimmed = body.trim();
      if (!trimmed) return;
      await updateMessage(message, { body: trimmed.slice(0, 1200), editedAt: Date.now() });
    },
    [identity.id, updateMessage],
  );

  const updateCard = useCallback(
    async (message: ChatMessage, card: ChatCard) => {
      if (message.authorId !== identity.id) return;
      await updateMessage(message, { card, editedAt: Date.now() });
    },
    [identity.id, updateMessage],
  );

  const deleteMessage = useCallback(
    async (id: string) => {
      const message = chatRef.current.messages.find((entry) => entry.id === id);
      if (!message || message.authorId !== identity.id) return;
      await updateMessage(message, { body: '', deletedAt: Date.now(), reactions: [] });
      if (activeRoomIdRef.current === message.roomId) {
        const room = chatRef.current.rooms.find((entry) => entry.id === message.roomId);
        if (room) await markRead(room);
      }
    },
    [identity.id, markRead, updateMessage],
  );

  const togglePin = useCallback(
    async (message: ChatMessage) => {
      await updateMessage(message, { pinned: !message.pinned });
    },
    [updateMessage],
  );

  const react = useCallback(
    async (message: ChatMessage, emoji: string) => {
      if (!(await takeCommunityQuota('message'))) return;
      const next = mergeLiveReaction(message, emoji, identity.id);
      await saveChatMessage(next);
      relayRef.current?.send({
        type: 'reaction',
        roomId: message.roomId,
        messageId: message.id,
        emoji,
        userId: identity.id,
      });
    },
    [identity.id, saveChatMessage, takeCommunityQuota],
  );

  const votePoll = useCallback(
    async (message: ChatMessage, optionId: string) => {
      if (message.card?.kind !== 'poll') return;
      if (!(await takeCommunityQuota('message'))) return;
      const next = mergeLivePollVote(message, optionId, identity.id);
      if (!next) return;
      await saveChatMessage(next);
      relayRef.current?.send({
        type: 'poll-vote',
        roomId: message.roomId,
        messageId: message.id,
        optionId,
        userId: identity.id,
      });
      // A meetup room's poll is the shared RSVP; keep the local plan in step.
      if (next.card?.kind === 'poll') {
        const optionIndex = next.card.options.findIndex((option) => option.id === optionId);
        const rsvp = optionIndex === 0 ? 'yes' : optionIndex === 1 ? 'maybe' : optionIndex === 2 ? 'no' : null;
        const voted = next.card.options[optionIndex]?.votes.includes(identity.id) ?? false;
        const meetup = settings.meetups.find((entry) => entry.roomId === message.roomId);
        if (rsvp && voted && meetup && meetup.rsvp !== rsvp) {
          setSetting(
            'meetups',
            settings.meetups.map((entry) =>
              entry.id === meetup.id ? { ...entry, rsvp } : entry,
            ),
          );
        }
      }
    },
    [identity.id, saveChatMessage, setSetting, settings.meetups, takeCommunityQuota],
  );

  const joinRaid = useCallback(
    async (message: ChatMessage) => {
      if (message.card?.kind !== 'raid') return;
      if (!(await takeCommunityQuota('message'))) return;
      const next = mergeLiveRaidJoin(message, identity.id, identity.name);
      if (!next || next.card === message.card) return;
      await saveChatMessage(next);
      relayRef.current?.send({
        type: 'raid-join',
        roomId: message.roomId,
        messageId: message.id,
        userId: identity.id,
        name: identity.name,
        // Explicit intent: a duplicate delivery must not toggle the member out.
        joined: next.card?.kind === 'raid' && next.card.joined.includes(identity.id),
      });
      await refreshTeamUpListing(next);
    },
    [identity.id, identity.name, refreshTeamUpListing, saveChatMessage, takeCommunityQuota],
  );

  const setRaidReady = useCallback(
    async (message: ChatMessage) => {
      if (message.card?.kind !== 'raid') return;
      if (!(await takeCommunityQuota('message'))) return;
      const next = mergeLiveRaidReady(message, identity.id);
      if (!next || next.card === message.card) return;
      await saveChatMessage(next);
      const ready =
        next.card?.kind === 'raid'
          ? (raidMembers(next.card).find((member) => member.id === identity.id)?.ready ?? false)
          : false;
      relayRef.current?.send({
        type: 'raid-ready',
        roomId: message.roomId,
        messageId: message.id,
        userId: identity.id,
        ready,
      });
      await refreshTeamUpListing(next);
    },
    [identity.id, refreshTeamUpListing, saveChatMessage, takeCommunityQuota],
  );

  const setRaidStatus = useCallback(
    async (message: ChatMessage, status: RaidStatus) => {
      if (message.card?.kind !== 'raid') return;
      if (!(await takeCommunityQuota('message'))) return;
      const next = mergeLiveRaidStatus(message, status);
      if (!next) return;
      await saveChatMessage(next);
      relayRef.current?.send({
        type: 'raid-status',
        roomId: message.roomId,
        messageId: message.id,
        status,
      });
      await refreshTeamUpListing(next);
    },
    [refreshTeamUpListing, saveChatMessage, takeCommunityQuota],
  );

  const setTradeStatus = useCallback(
    async (message: ChatMessage, status: 'open' | 'reserved' | 'done') => {
      if (message.card?.kind !== 'trade') return;
      await updateMessage(message, { card: { ...message.card, status } });
    },
    [updateMessage],
  );

  const noteTyping = useCallback(
    (text: string) => {
      const roomId = activeRoomIdRef.current;
      if (!roomId || text.length === 0) return;
      const now = Date.now();
      if (now - lastTypingAt.current < 1600) return;
      lastTypingAt.current = now;
      relayRef.current?.send({
        type: 'typing',
        roomId,
        identity: identityRef.current,
        at: now,
      });
    },
    [],
  );

  const typingNames = useMemo(
    () =>
      Object.entries(typing)
        .filter(([id, entry]) => id !== identity.id && entry.roomId === activeRoomId && clock - entry.at < 4500)
        .map(([, entry]) => entry.name)
        .slice(0, 3),
    [activeRoomId, clock, identity.id, typing],
  );

  const value: ChatContextValue = {
    identity,
    rooms: chat.rooms,
    messages: chat.messages,
    activeRoom,
    activeRoomId,
    status,
    relayConfigured,
    relayReady,
    peers,
    typingNames,
    unread,
    selectRoom,
    openRoomByCode,
    closeRoom,
    createRoom,
    updateRoom,
    sendMessage,
    postToRoom,
    editMessage,
    updateCard,
    deleteMessage,
    togglePin,
    react,
    votePoll,
    joinRaid,
    setRaidReady,
    setRaidStatus,
    setTradeStatus,
    noteTyping,
  };

  return <ChatContext.Provider value={value}>{children}</ChatContext.Provider>;
}

export function useChat(): ChatContextValue {
  const value = useContext(ChatContext);
  if (!value) throw new Error('useChat must be used inside ChatProvider');
  return value;
}

export function chatStatusCopy(status: ChatRelayStatus, tr: (en: string, ja: string) => string): string {
  if (status === 'cloud') return tr('Project relay · live', 'プロジェクトリレー · ライブ');
  if (status === 'local') return tr('Local relay · same device', 'ローカルリレー · 同一端末');
  if (status === 'connecting') return tr('Connecting relay…', 'リレー接続中…');
  return tr('Offline · saved locally', 'オフライン · ローカル保存');
}
