import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  SafeAreaView,
  TextInput,
  Vibration,
  View,
} from 'react-native';
import { messagePreview, quickReactionLabel, type ChatCard, type ChatMessage, type RaidCard, type TradeCard } from '../../chat/types';
import { codeShareMode, createPollCard, createRaidCard, createTradeCard } from '../../chat/flows';
import { RELAY_PUBLIC_WARNING } from '../../chat/relay-copy';
import type { SavedParty } from '../../db/types';
import { chatPalette } from '../../chat/palette';
import { chatStatusCopy, useChat } from '../../chat/ChatProvider';
import { useApp } from '../../store';
import { copyText } from '../../platform/clipboard';
import { makeFriendEntry, withFriendEntry } from '../../friends';
import { confirmAction } from '../../platform/confirm';
import {
  addReport,
  blockCode,
  blockHandle,
  createReport,
  emptyModeration,
  isMessageHidden,
  normalizeCode,
  normalizeHandle,
  readModeration,
  reportText,
  writeModeration,
  type ModerationState,
} from '../../moderation';
import { Button, Chip, Input, Text } from '../../components/ui';
import { colors, radius, spacing } from '../../theme';
import { ChatAvatar, ChatCardView, LivePill, MessageBubble, RoomGlyph } from './parts';
import { styles } from './styles';

type CardMode = 'raid' | 'trade' | 'poll' | null;

export function ChatRoomView() {
  const { tr, now, settings, parties, setSetting, showNotice } = useApp();
  const {
    activeRoom,
    messages,
    identity,
    status,
    relayConfigured,
    relayReady,
    peers,
    typingNames,
    closeRoom,
    updateRoom,
    selectRoom,
    sendMessage,
    editMessage,
    deleteMessage,
    togglePin,
    react,
    votePoll,
    joinRaid,
    setRaidReady,
    setRaidStatus,
    setTradeStatus,
    noteTyping,
    unread,
  } = useChat();
  const [body, setBody] = useState('');
  const [replyToId, setReplyToId] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [mode, setMode] = useState<CardMode>(null);
  const [choosing, setChoosing] = useState(false);
  const [draftCard, setDraftCard] = useState<ChatCard | null>(null);
  const [menu, setMenu] = useState(false);
  const [moderation, setModeration] = useState<ModerationState>(emptyModeration);
  const scrollRef = useRef<FlatList<ChatMessage>>(null);

  const room = activeRoom;
  const roomMessages = useMemo(
    () =>
      (room
        ? messages.filter(
            (message) =>
              message.roomId === room.id && !isMessageHidden(moderation, message, identity.id),
          )
        : []
      ).sort((a, b) => a.createdAt - b.createdAt),
    [identity.id, messages, moderation, room],
  );
  const displayedMessages = useMemo(() => [...roomMessages].reverse(), [roomMessages]);
  const messageById = useMemo(
    () => new Map(roomMessages.map((message) => [message.id, message])),
    [roomMessages],
  );
  const pinned = useMemo(
    () =>
      [...roomMessages]
        .filter((message) => message.pinned && message.deletedAt === null)
        .sort((a, b) => b.createdAt - a.createdAt)[0] ?? null,
    [roomMessages],
  );
  const replyTo = useMemo(
    () => (replyToId ? messageById.get(replyToId) ?? null : null),
    [messageById, replyToId],
  );
  const editing = useMemo(
    () => (editingId ? messageById.get(editingId) ?? null : null),
    [editingId, messageById],
  );
  const selected = useMemo(
    () => (selectedId ? messageById.get(selectedId) ?? null : null),
    [messageById, selectedId],
  );
  const palette = useMemo(() => chatPalette(settings.chat.accent), [settings.chat.accent]);
  const shareMode = codeShareMode(relayReady, status);
  const privacyLabel = relayConfigured
    ? tr(`${RELAY_PUBLIC_WARNING.title.en} · not private`, `${RELAY_PUBLIC_WARNING.title.ja}・非公開ではありません`)
    : null;
  const online = useMemo(() => {
    // Presence is relay-wide. Only show peers who told the relay they are in
    // this room, otherwise someone in a trade room looks like a raid member.
    const list = [
      identity,
      ...peers.filter((peer) => peer.id !== identity.id && peer.roomId === room?.id),
    ];
    return list.filter((entry, index) => list.findIndex((other) => other.id === entry.id) === index);
  }, [identity, peers, room?.id]);
  const prompts =
    room?.kind === 'raid'
      ? [
          tr('Lobby code?', 'ロビーコード？'),
          tr('2 spots left', '残り2枠'),
          tr('Starting in 10', '10分後開始'),
        ]
      : room?.kind === 'trade'
        ? [
            tr('Fair swap?', '公平な交換？'),
            tr('Registered trade', '登録交換'),
            tr('Stardust split?', 'ほしのすな分担？'),
          ]
        : room?.kind === 'battle'
          ? [tr('Team help?', 'チーム相談？'), tr('Cup check', 'カップ確認'), tr('Safe swap?', '安全な交代？')]
          : [tr('Who is hunting?', '誰が探してる？'), tr('Shiny check', '色違い報告'), tr('Good route?', '良いルート？')];

  const openActions = useCallback((id: string) => {
    setSelectedId((current) => (current === id ? null : id));
    setMenu(false);
  }, []);

  const saveHostAsFriend = useCallback(
    (message: ChatMessage) => {
      if (message.card?.kind !== 'raid') return;
      const code = (message.card.trainerCode ?? '').replace(/\D/g, '');
      const name = (message.card.hostName ?? '').trim() || tr('Raid host', 'レイドホスト');
      const friend = makeFriendEntry({ name, trainerCode: code, lastRoomId: room?.id ?? null });
      if (!friend) {
        showNotice(tr('This card has no host trainer code yet.', 'このカードにはまだホストのトレーナーコードがありません。'), 'warning');
        return;
      }
      if (settings.social.friends.some((existing) => existing.trainerCode === friend.trainerCode)) {
        showNotice(tr('Already in your raid circle.', 'すでにレイド仲間にいます。'), 'info');
        return;
      }
      setSetting('social', {
        ...settings.social,
        friends: withFriendEntry(settings.social.friends, friend),
      });
      void copyText(code);
      showNotice(
        tr(`${name} saved · trainer code copied.`, `${name}を保存 · トレーナーコードをコピーしました。`),
        'success',
      );
    },
    [room?.id, setSetting, settings.social, showNotice, tr],
  );

  useEffect(() => {
    let active = true;
    void readModeration().then((state) => {
      if (active) setModeration(state);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    // Inverted lists anchor at offset 0 (the newest message).
    const timer = setTimeout(() => scrollRef.current?.scrollToOffset({ offset: 0, animated: true }), 80);
    return () => clearTimeout(timer);
  }, [roomMessages.length, room?.id]);

  const renderMessage = useCallback(
    ({ item: message, index }: { item: ChatMessage; index: number }) => {
      const previous = index < displayedMessages.length - 1 ? displayedMessages[index + 1] : null;
      const showAvatar =
        settings.chat.showAvatars &&
        (!previous || previous.authorId !== message.authorId || message.createdAt - previous.createdAt > 5 * 60_000);
      const reply = message.replyToId ? messageById.get(message.replyToId) ?? null : null;
      return (
        <MessageBubble
          message={message}
          reply={reply}
          own={message.authorId === identity.id}
          viewerId={identity.id}
          palette={palette}
          bubble={settings.chat.bubble}
          density={settings.chat.density}
          now={now}
          tr={tr}
          showAvatar={showAvatar}
          onOpenActions={() => openActions(message.id)}
          onReact={(emoji) => void react(message, emoji)}
          onJoin={() => void joinRaid(message)}
          onVote={(optionId) => void votePoll(message, optionId)}
          onTradeStatus={(next) => void setTradeStatus(message, next)}
          onReady={() => void setRaidReady(message)}
          onRaidStatus={(status) => void setRaidStatus(message, status)}
          onSaveHost={() => saveHostAsFriend(message)}
          onThank={() => {
            setBody(
              tr(
                'Thanks everyone — great raid! Message me here if you want to run another one.',
                'みんなありがとう、いいレイドでした！また走るならここで声をかけてください。',
              ),
            );
          }}
        />
      );
    },
    [
      displayedMessages,
      identity.id,
      joinRaid,
      messageById,
      now,
      openActions,
      palette,
      react,
      saveHostAsFriend,
      setRaidReady,
      setRaidStatus,
      setTradeStatus,
      settings.chat,
      tr,
      votePoll,
    ],
  );

  if (!room) return null;

  const clearComposer = () => {
    setBody('');
    setReplyToId(null);
    setEditingId(null);
    setDraftCard(null);
    setMode(null);
    setChoosing(false);
    setSelectedId(null);
  };

  const send = async () => {
    if (editing) {
      await editMessage(editing.id, body);
      clearComposer();
      return;
    }
    if (!body.trim() && !draftCard) return;
    await sendMessage({ body, card: draftCard, replyToId });
    if (Platform.OS !== 'web' && settings.chat.haptics) Vibration.vibrate(8);
    clearComposer();
  };

  const copyInvite = async () => {
    if (!room) return;
    try {
      await copyText(room.inviteCode);
      showNotice(
        shareMode === 'shared'
          ? tr(`Room code ${room.inviteCode} copied. Others on this relay can join.`, `ルームコード ${room.inviteCode} をコピーしました。このリレーの他の端末が参加できます。`)
          : shareMode === 'connecting'
            ? tr(`Room code ${room.inviteCode} copied. The relay is connecting; sharing starts when it is ready.`, `ルームコード ${room.inviteCode} をコピーしました。リレー接続中で、準備ができ次第共有されます。`)
            : shareMode === 'offline'
              ? tr(`Room code ${room.inviteCode} copied. Relay offline; this stays local until it reconnects.`, `ルームコード ${room.inviteCode} をコピーしました。リレーオフラインのため、再接続までローカル保存です。`)
              : relayConfigured
                ? tr(`Room code ${room.inviteCode} copied. Heads up: the relay is configured but not connected, so this stays local until it does.`, `ルームコード ${room.inviteCode} をコピーしました。リレーは設定済みですが未接続のため、接続まではローカル保存です。`)
                : tr(`Room code ${room.inviteCode} copied. Local-only — set up the relay under More → Cross-device relay.`, `ルームコード ${room.inviteCode} をコピーしました。ローカル専用 — More → 端末間リレーで設定できます。`),
        'success',
      );
    } catch {
      showNotice(tr('Could not copy the room code.', 'ルームコードをコピーできません。'), 'warning');
    }
  };

  const startEdit = () => {
    if (!selected || selected.authorId !== identity.id || selected.deletedAt) return;
    setEditingId(selected.id);
    setBody(selected.body);
    setSelectedId(null);
    setReplyToId(null);
    setDraftCard(null);
  };

  const remove = async () => {
    if (!selected) return;
    const ok = await confirmAction(
      tr('Delete this message?', 'このメッセージを削除？'),
      tr('It will show as removed here and in the live room. This cannot be undone.', 'ここでもライブルームでも「削除済み」と表示されます。元に戻せません。'),
      tr('Delete', '削除'),
    );
    if (!ok) return;
    await deleteMessage(selected.id);
    setSelectedId(null);
  };

  const copyMessage = async () => {
    if (!selected) return;
    try {
      await copyText(selected.body || messagePreview(selected));
      showNotice(tr('Message copied.', 'メッセージをコピーしました。'), 'success');
      setSelectedId(null);
    } catch {
      showNotice(tr('Could not copy that message.', 'メッセージをコピーできません。'), 'warning');
    }
  };

  const reportSelected = async () => {
    if (!selected || !room || selected.authorId === identity.id) return;
    const report = createReport({
      kind: 'chat',
      roomName: room.name,
      roomCode: room.inviteCode,
      authorName: selected.authorName,
      authorHandle: selected.authorHandle,
      trainerCode: selected.card?.kind === 'raid' ? selected.card.trainerCode ?? '' : '',
      excerpt: selected.body || messagePreview(selected),
      detail: selected.card ? 'Reported from a chat card.' : 'Reported from a chat message.',
    });
    const next = addReport(moderation, report);
    setModeration(next);
    await writeModeration(next);
    const copied = await copyText(reportText(report));
    showNotice(
      copied
        ? tr(
            'Report copied. Send it to support@trainercompanion.app. It is also saved on this device.',
            '通報をコピーしました。support@trainercompanion.app へ送ってください。この端末にも保存されます。',
          )
        : tr(
            'Report saved on this device. Email it to support@trainercompanion.app.',
            '通報をこの端末に保存しました。support@trainercompanion.app へメールしてください。',
          ),
      copied ? 'success' : 'warning',
    );
    setSelectedId(null);
  };

  const blockSelected = async () => {
    if (!selected || !room || selected.authorId === identity.id) return;
    const handle = normalizeHandle(selected.authorHandle);
    const code = selected.card?.kind === 'raid' ? normalizeCode(selected.card.trainerCode ?? '') : '';
    const useHandle = handle.length > 0 && handle !== 'local.trainer';
    if (!useHandle && code.length !== 12) {
      showNotice(
        tr(
          'This sender has no handle or trainer code to block. Save their raid card first, then block the code.',
          'この送信者にはブロックできるハンドルもトレーナーコードもありません。先にレイドカードを保存し、コードでブロックしてください。',
        ),
        'warning',
      );
      return;
    }
    const ok = await confirmAction(
      tr('Block this sender?', 'この送信者をブロック？'),
      useHandle
        ? tr(
            `Messages from @${handle} will be hidden on this device. They stay on the public relay, and other devices still show them.`,
            `@${handle} のメッセージはこの端末で非表示になります。公開リレーには残り、他の端末では表示されます。`,
          )
        : tr(
            'This trainer’s raid cards and messages will be hidden on this device. Their listing stays on the public relay, and other devices still show it.',
            'このトレーナーのレイドカードとメッセージはこの端末で非表示になります。掲載は公開リレーに残り、他の端末では表示されます。',
          ),
      tr('Block', 'ブロック'),
    );
    if (!ok) return;
    const next = useHandle ? blockHandle(moderation, handle) : blockCode(moderation, code);
    setModeration(next);
    await writeModeration(next);
    showNotice(
      tr(
        'Sender hidden on this device. Manage blocks in Chat → Safety.',
        '送信者をこの端末で非表示にしました。チャット → 安全 で管理できます。',
      ),
      'success',
    );
    setSelectedId(null);
  };

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.roomHeader}>
        <Pressable accessibilityRole="button" accessibilityLabel={tr('Back to chat rooms', 'チャットルームに戻る')} onPress={closeRoom} hitSlop={12} style={styles.backButton}>
          <Text variant="heading" color={colors.accent}>‹</Text>
        </Pressable>
        <RoomGlyph icon={room.icon} accent={room.accent} size={34} />
        <View style={{ flex: 1, gap: 1 }}>
          <Text variant="heading" numberOfLines={1}>{room.name}</Text>
          <Text
            variant="caption"
            color={relayConfigured ? colors.warn : colors.muted}
            numberOfLines={1}
            style={{ textTransform: 'none' }}
          >
            {chatStatusCopy(status, tr)}
            {privacyLabel ? ` · ${privacyLabel}` : ''}
          </Text>
          <Text
            variant="caption"
            color={colors.faint}
            numberOfLines={1}
            style={{ textTransform: 'none', fontSize: 10 }}
          >
            {room.topic || tr('Room chat', 'ルームチャット')}
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={tr('Room options', 'ルームオプション')}
          onPress={() => {
            setMenu((value) => !value);
            setSelectedId(null);
          }}
          hitSlop={8}
          style={styles.menuButton}
        >
          <Text variant="heading" color={colors.muted}>{menu ? '×' : '⋯'}</Text>
        </Pressable>
      </View>

      {menu ? (
        <View style={styles.roomMenu}>
          <View style={styles.actionsHeader}>
            <Text variant="caption" color={colors.muted} style={{ flex: 1 }}>
              {tr('ROOM CONTROLS', 'ルーム操作')}
            </Text>
            <LivePill status={status} peers={Math.max(0, online.length - 1)} tr={tr} dark={false} />
          </View>
          <View style={styles.menuActions}>
            <Chip
              label={room.pinned ? tr('✓ Pinned', '✓ ピン留め') : tr('Pin room', 'ピン留め')}
              selected={room.pinned}
              onPress={() => void updateRoom(room, { pinned: !room.pinned })}
            />
            <Chip
              label={room.muted ? tr('✓ Muted', '✓ ミュート') : tr('Mute', 'ミュート')}
              selected={room.muted}
              onPress={() => void updateRoom(room, { muted: !room.muted })}
            />
            <Chip label={`${tr('Code', 'コード')} ${room.inviteCode}`} onPress={() => void copyInvite()} />
            <Chip
              label={room.archived ? tr('Unarchive', 'アーカイブ解除') : tr('Archive', 'アーカイブ')}
              selected={room.archived}
              onPress={() => {
                void updateRoom(room, { archived: !room.archived }).then(() => {
                  if (!room.archived) closeRoom();
                });
              }}
            />
          </View>
          <Text
            variant="caption"
            color={shareMode === 'shared' ? colors.muted : colors.warn}
            style={{ textTransform: 'none', lineHeight: 18 }}
          >
            {shareMode === 'shared'
              ? tr('Anyone using this relay can enter this code to join the same room. The joining device receives recent messages; the relay keeps no archive.', 'このリレーを使う人は同じコードで同じルームに参加できます。参加する端末には直近のメッセージが送られ、リレーは保管庫ではありません。')
              : shareMode === 'connecting'
                ? tr('Relay connecting. The code is saved locally and sharing starts when the connection is ready.', 'リレー接続中です。コードはローカルに保存され、接続準備ができ次第共有されます。')
                : shareMode === 'offline'
                  ? tr('Relay offline. This is a local-only code until the relay reconnects.', 'リレーがオフラインです。再接続するまでローカル専用のコードです。')
                  : relayConfigured
                  ? tr('Local-only right now: the relay is configured but not connected. Check it under More → Cross-device relay; the code opens here until it reconnects.', '現在ローカルのみ：リレーは設定済みですが未接続です。More → 端末間リレーで確認してください。再接続まではこの端末で開きます。')
                  : tr('Local-only: no relay is configured. Set one up under More → Cross-device relay to reach another device; until then the code opens here.', 'ローカル専用：リレー未設定です。More → 端末間リレーで設定すると別端末に届きます。それまではこの端末で開きます。')}
          </Text>
        </View>
      ) : null}

      {settings.chat.showPresence ? (
        <View style={styles.presenceRow}>
          {online.slice(0, 4).map((person) => (
            <View key={person.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
              <ChatAvatar name={person.name} accent={person.accent} size={22} />
              <Text variant="caption" color={colors.muted} style={{ textTransform: 'none', fontSize: 10 }}>
                {person.id === identity.id ? tr('You', 'あなた') : person.name}
              </Text>
            </View>
          ))}
          <Text variant="caption" color={colors.faint} style={{ textTransform: 'none', fontSize: 10 }}>
            · {Math.max(0, (unread[room.id] ?? 0))} {tr('new', '新着')}
          </Text>
        </View>
      ) : null}

      {pinned ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={tr('Pinned message', 'ピン留めメッセージ')}
          onPress={() => openActions(pinned.id)}
          style={styles.pinnedStrip}
        >
          <Text variant="caption" color={colors.accent}>{tr('PINNED', 'ピン留め')}</Text>
          <Text variant="caption" color={colors.ink} numberOfLines={2} style={{ textTransform: 'none' }}>
            {pinned.authorName}: {messagePreview(pinned)}
          </Text>
        </Pressable>
      ) : null}

      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        {roomMessages.length === 0 ? (
          <View style={styles.emptyRoom}>
            <Text variant="title" color={palette.accent}>◌</Text>
            <Text variant="heading" align="center">{tr('A quiet room, for now.', 'まだ静かなルームです。')}</Text>
            <Text variant="small" color={colors.muted} align="center">
              {tr('Start with a greeting, a lobby code or a fair trade. Everyone can see the same saved thread.', 'あいさつ・ロビーコード・公平な交換から始めましょう。保存された同じスレッドを全員が閲覧できます。')}
            </Text>
          </View>
        ) : (
          <FlatList
            ref={scrollRef}
            data={displayedMessages}
            keyExtractor={(message) => message.id}
            style={{ flex: 1 }}
            contentContainerStyle={[
              styles.messages,
              { gap: settings.chat.density === 'compact' ? 8 : spacing.md },
            ]}
            keyboardShouldPersistTaps="handled"
            inverted
            initialNumToRender={20}
            maxToRenderPerBatch={12}
            windowSize={11}
            removeClippedSubviews={Platform.OS === 'android'}
            renderItem={renderMessage}
          />
        )}

        {settings.chat.typingIndicators && typingNames.length > 0 ? (
          <View style={styles.typingLine}>
            <Text variant="caption" color={palette.accent} style={{ textTransform: 'none' }}>
              {typingNames.join(', ')} {typingNames.length === 1 ? tr('is typing…', 'が入力中…') : tr('are typing…', 'が入力中…')}
            </Text>
          </View>
        ) : null}

        {selected ? (
          <View style={styles.actionSheet}>
            <View style={styles.actionsHeader}>
              <Text variant="caption" color={colors.muted} style={{ flex: 1 }}>
                {tr('MESSAGE ACTIONS', 'メッセージ操作')}
              </Text>
              <Chip label={selected.authorName} selected={false} color={colors.surfaceAlt} />
              <Chip label={tr('Close', '閉じる')} onPress={() => setSelectedId(null)} />
            </View>
            <View style={styles.actionRow}>
              <Chip label={tr('↩ Reply', '↩ 返信')} onPress={() => { setReplyToId(selected.id); setSelectedId(null); }} />
              {selected.authorId === identity.id && !selected.deletedAt && !selected.card ? (
                <Chip label={tr('Edit', '編集')} onPress={startEdit} />
              ) : null}
              <Chip label={selected.pinned ? tr('Unpin', 'ピン解除') : tr('Pin', 'ピン留め')} onPress={() => void togglePin(selected)} />
              <Chip label={tr('Copy', 'コピー')} onPress={() => void copyMessage()} />
              {selected.authorId === identity.id && !selected.deletedAt ? (
                <Chip label={tr('Delete', '削除')} onPress={() => void remove()} />
              ) : null}
            </View>
            {selected.authorId !== identity.id && !selected.deletedAt && selected.kind !== 'system' ? (
              <View style={{ flexDirection: 'row', gap: spacing.sm }}>
                <Button
                  label={tr('Report', '通報')}
                  onPress={() => void reportSelected()}
                  variant="secondary"
                  style={{ flex: 1 }}
                />
                <Button
                  label={tr('Block', 'ブロック')}
                  onPress={() => void blockSelected()}
                  variant="ghost"
                  style={{ flex: 1 }}
                />
              </View>
            ) : null}
            {!selected.deletedAt && selected.kind !== 'system' ? (
              <View style={styles.reactionRow}>
                <Text variant="caption" color={colors.faint}>{tr('REACT', 'リアクション')}</Text>
                {(settings.chat.quickReactions.length > 0 ? settings.chat.quickReactions : ['🔥', '👏', '✨']).map((emoji) => (
                  <Pressable
                    key={emoji}
                    accessibilityRole="button"
                    accessibilityLabel={quickReactionLabel(emoji, tr)}
                    onPress={() => void react(selected, emoji)}
                    style={styles.emojiButton}
                  >
                    <Text variant="body">{emoji}</Text>
                  </Pressable>
                ))}
              </View>
            ) : null}
          </View>
        ) : null}

        <View style={styles.composerWrap}>
          {editing ? (
            <View style={styles.replyStrip}>
              <Text variant="caption" color={colors.accent} style={{ flex: 1, textTransform: 'none' }}>
                {tr('Editing your message', 'メッセージを編集')}
              </Text>
              <Chip label={tr('Cancel', 'キャンセル')} onPress={() => { setEditingId(null); setBody(''); }} />
            </View>
          ) : null}
          {replyTo ? (
            <View style={styles.replyStrip}>
              <Text variant="caption" color={colors.muted} numberOfLines={1} style={{ flex: 1, textTransform: 'none' }}>
                {tr('Replying to', '返信先')} {replyTo.authorName}: {messagePreview(replyTo)}
              </Text>
              <Chip label="×" onPress={() => setReplyToId(null)} color={colors.surfaceAlt} />
            </View>
          ) : null}
          {draftCard ? (
            <View style={styles.cardPreview}>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <Text variant="caption" color={colors.accent} style={{ flex: 1 }}>
                  {draftCard.kind === 'raid'
                    ? tr('RAID TEAM READY', 'レイドチーム準備完了')
                    : draftCard.kind === 'trade'
                      ? tr('TRADE BOARD READY', '交換ボード準備完了')
                      : tr('POLL READY', '投票準備完了')}
                </Text>
                <Chip label={tr('Remove', '削除')} onPress={() => setDraftCard(null)} color={colors.surfaceAlt} />
              </View>
              <Text variant="small" color={colors.ink}>
                {draftCard.kind === 'raid'
                  ? `${draftCard.bossName} · ${draftCard.slots} slots`
                  : draftCard.kind === 'trade'
                    ? `${draftCard.offering.join(', ')} → ${draftCard.seeking.join(', ')}`
                    : draftCard.question}
              </Text>
            </View>
          ) : null}

          {choosing ? (
            <View style={styles.cardPicker}>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <Text variant="caption" color={palette.accent} style={{ flex: 1 }}>
                  {tr('ADD A CARD', 'カードを追加')}
                </Text>
                <Chip label={tr('Close', '閉じる')} onPress={() => setChoosing(false)} />
              </View>
              <Text variant="small" color={colors.muted}>
                {tr('Pick what the room needs next.', '次にルームへ追加するものを選びます。')}
              </Text>
              <View style={{ flexDirection: 'row', gap: 5, flexWrap: 'wrap' }}>
                <Chip
                  label={tr('◈ Raid team', '◈ レイドチーム')}
                  onPress={() => { setMode('raid'); setChoosing(false); }}
                  color={palette.accent}
                />
                <Chip
                  label={tr('⇄ Trade board', '⇄ 交換ボード')}
                  onPress={() => { setMode('trade'); setChoosing(false); }}
                  color={palette.accent}
                />
                <Chip
                  label={tr('✦ Poll', '✦ 投票')}
                  onPress={() => { setMode('poll'); setChoosing(false); }}
                  color={palette.accent}
                />
              </View>
            </View>
          ) : mode === 'raid' ? (
            <RaidBuilder
              tr={tr}
              parties={parties.map((party) => ({ id: party.id, name: party.name }))}
              defaultSlots={settings.chat.defaultRaidSlots}
              defaultStart={settings.chat.defaultStartMinutes}
              accent={palette.accent}
              hostName={settings.profile.displayName}
              trainerCode={settings.profile.trainerCode}
              onCancel={() => setMode(null)}
              onAttach={(card) => { setDraftCard(card); setMode(null); }}
            />
          ) : mode === 'trade' ? (
            <TradeBuilder
              tr={tr}
              accent={palette.accent}
              onCancel={() => setMode(null)}
              onAttach={(card) => { setDraftCard(card); setMode(null); }}
            />
          ) : mode === 'poll' ? (
            <PollBuilder
              tr={tr}
              accent={palette.accent}
              onCancel={() => setMode(null)}
              onAttach={(card) => { setDraftCard(card); setMode(null); }}
            />
          ) : (
            <>
              <View style={styles.promptRow}>
                {prompts.map((prompt) => (
                  <Chip
                    key={prompt}
                    label={prompt}
                    onPress={() => {
                      setBody((current) => (current ? `${current} ${prompt}` : prompt));
                      noteTyping(prompt);
                    }}
                  />
                ))}
                <Chip
                  label={tr('＋ Card', '＋ カード')}
                  onPress={() => setChoosing(true)}
                  color={palette.accent}
                />
              </View>
              <View style={styles.composerRow}>
                <TextInput
                  value={body}
                  onChangeText={(text) => {
                    setBody(text);
                    noteTyping(text);
                  }}
                  placeholder={
                    editing
                      ? tr('Edit your message…', 'メッセージを編集…')
                      : tr('Message the room…', 'ルームにメッセージ…')
                  }
                  placeholderTextColor={colors.faint}
                  multiline
                  maxLength={1200}
                  style={styles.composerInput}
                  onKeyPress={(event) => {
                    const native = event.nativeEvent as unknown as { key?: string; shiftKey?: boolean };
                    if (settings.chat.sendOnEnter && Platform.OS === 'web' && native.key === 'Enter' && !native.shiftKey) {
                      event.preventDefault();
                      void send();
                    }
                  }}
                />
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={tr('Send message', 'メッセージを送信')}
                  accessibilityState={{ disabled: !body.trim() && !draftCard }}
                  onPress={() => void send()}
                  disabled={!body.trim() && !draftCard}
                  style={({ pressed }) => [
                    styles.sendButton,
                    { backgroundColor: palette.accent },
                    (!body.trim() && !draftCard) && { opacity: 0.4 },
                    pressed && { opacity: 0.75 },
                  ]}
                >
                  <Text variant="heading" color={palette.ink}>↑</Text>
                </Pressable>
              </View>
            </>
          )}
          {settings.chat.readReceipts ? (
            <Text variant="caption" color={colors.faint} style={{ textTransform: 'none', fontSize: 9 }}>
              {tr('Saved locally · relay adds live delivery', 'ローカル保存 · リレーでライブ配信')}
            </Text>
          ) : null}
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function RaidBuilder({
  tr,
  parties,
  defaultSlots,
  defaultStart,
  accent,
  hostName,
  trainerCode,
  onCancel,
  onAttach,
}: {
  tr: (en: string, ja: string) => string;
  parties: Array<Pick<SavedParty, 'id' | 'name'>>;
  defaultSlots: number;
  defaultStart: number;
  accent: string;
  hostName?: string;
  trainerCode?: string;
  onCancel: () => void;
  onAttach: (card: RaidCard) => void;
}) {
  const [boss, setBoss] = useState('Mewtwo');
  const [slots, setSlots] = useState(defaultSlots);
  const [startIn, setStartIn] = useState(defaultStart);
  const [note, setNote] = useState('');
  const [partyId, setPartyId] = useState<string | null>(null);
  const party = parties.find((entry) => entry.id === partyId) ?? null;
  return (
    <View style={styles.cardPicker}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Text variant="caption" color={accent} style={{ flex: 1 }}>{tr('RAID TEAM CARD', 'レイドチームカード')}</Text>
        <Chip label={tr('Close', '閉じる')} onPress={onCancel} />
      </View>
      <Input label={tr('Raid boss', 'レイドボス')} value={boss} onChangeText={setBoss} maxLength={30} />
      <Text variant="caption" color={colors.muted}>{tr('SLOTS', '枠')}</Text>
      <View style={styles.promptRow}>
        {[3, 5, 6].map((value) => (
          <Chip key={value} label={String(value)} selected={slots === value} onPress={() => setSlots(value)} color={accent} />
        ))}
      </View>
      <Text variant="caption" color={colors.muted}>{tr('STARTS', '開始')}</Text>
      <View style={styles.promptRow}>
        {[0, 15, 30, 60].map((value) => (
          <Chip
            key={value}
            label={value === 0 ? tr('Now', '今') : `${value}m`}
            selected={startIn === value}
            onPress={() => setStartIn(value)}
            color={accent}
          />
        ))}
      </View>
      {parties.length > 0 ? (
        <>
          <Text variant="caption" color={colors.muted}>{tr('ATTACH A SAVED PARTY (OPTIONAL)', '保存パーティを添付（任意）')}</Text>
          <View style={styles.promptRow}>
            {parties.slice(0, 4).map((entry) => (
              <Chip
                key={entry.id}
                label={entry.name}
                selected={partyId === entry.id}
                onPress={() => setPartyId(partyId === entry.id ? null : entry.id)}
                color={accent}
              />
            ))}
          </View>
        </>
      ) : null}
      <Input label={tr('Note (optional)', 'メモ（任意）')} value={note} onChangeText={setNote} maxLength={120} placeholder={tr('Two flexible spots', '残り2枠は柔軟に')} />
      <Button
        label={tr('Attach team card', 'チームカードを添付')}
        onPress={() =>
          onAttach(
            createRaidCard({
              bossName: boss,
              slots,
              startInMinutes: startIn,
              note,
              party,
              hostName,
              trainerCode,
            }),
          )
        }
        disabled={!boss.trim()}
      />
    </View>
  );
}

function TradeBuilder({
  tr,
  accent,
  onCancel,
  onAttach,
}: {
  tr: (en: string, ja: string) => string;
  accent: string;
  onCancel: () => void;
  onAttach: (card: TradeCard) => void;
}) {
  const [offering, setOffering] = useState('');
  const [seeking, setSeeking] = useState('');
  const [note, setNote] = useState('');
  return (
    <View style={styles.cardPicker}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Text variant="caption" color={accent} style={{ flex: 1 }}>{tr('TRADE BOARD', '交換ボード')}</Text>
        <Chip label={tr('Close', '閉じる')} onPress={onCancel} />
      </View>
      <Input label={tr('You are offering', '提供するもの')} value={offering} onChangeText={setOffering} placeholder={tr('Shiny Gyarados, Lucky Machop', '色違いギャラドス, ラッキーゴーリキー')} maxLength={100} />
      <Input label={tr('You are looking for', '探しているもの')} value={seeking} onChangeText={setSeeking} placeholder={tr('Shiny Dratini, Shiny Bagon', '色違いミニリュウ, 色違いタツベイ')} maxLength={100} />
      <Input label={tr('Trade note (optional)', '交換メモ（任意）')} value={note} onChangeText={setNote} placeholder={tr('Registered trade · stardust split 50/50', '登録交換 · ほしのすな折半')} maxLength={120} />
      <Button
        label={tr('Attach trade board', '交換ボードを添付')}
        onPress={() => onAttach(createTradeCard({ offering, seeking, note }))}
        disabled={!offering.trim() || !seeking.trim()}
      />
    </View>
  );
}

function PollBuilder({
  tr,
  accent,
  onCancel,
  onAttach,
}: {
  tr: (en: string, ja: string) => string;
  accent: string;
  onCancel: () => void;
  onAttach: (card: ChatCard) => void;
}) {
  const [question, setQuestion] = useState('');
  const [first, setFirst] = useState('');
  const [second, setSecond] = useState('');
  const [third, setThird] = useState('');
  return (
    <View style={styles.cardPicker}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Text variant="caption" color={accent} style={{ flex: 1 }}>{tr('POLL', '投票')}</Text>
        <Chip label={tr('Close', '閉じる')} onPress={onCancel} />
      </View>
      <Input label={tr('Question', '質問')} value={question} onChangeText={setQuestion} placeholder={tr('Which cup should we build for?', 'どのカップ用に組みますか？')} maxLength={80} />
      <View style={styles.fieldGrid}>
        <View style={styles.field}>
          <Input label={tr('Option 1', '選択肢1')} value={first} onChangeText={setFirst} maxLength={32} />
        </View>
        <View style={styles.field}>
          <Input label={tr('Option 2', '選択肢2')} value={second} onChangeText={setSecond} maxLength={32} />
        </View>
      </View>
      <Input label={tr('Option 3 (optional)', '選択肢3（任意）')} value={third} onChangeText={setThird} maxLength={32} />
      <Button
        label={tr('Attach poll', '投票を添付')}
        onPress={() => onAttach(createPollCard(question, [first, second, third]))}
        disabled={!question.trim() || !first.trim() || !second.trim()}
      />
    </View>
  );
}
