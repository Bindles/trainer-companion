import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { useApp } from '../../store';
import { useChat } from '../../chat/ChatProvider';
import { useNav } from '../../navigation';
import {
  CHAT_ACCENTS,
  CHAT_ROOM_KINDS,
  type ChatMessage,
  type ChatRoomKind,
} from '../../chat/types';
import { codeShareMode, parseInvite, splitRooms } from '../../chat/flows';
import { RELAY_PUBLIC_WARNING } from '../../chat/relay-copy';
import { chatPalette } from '../../chat/palette';
import { confirmAction } from '../../platform/confirm';
import {
  clearReports,
  emptyModeration,
  isMessageHidden,
  readModeration,
  unblockAll,
  writeModeration,
  type ModerationState,
} from '../../moderation';
import {
  Button,
  Callout,
  Card,
  Chip,
  Screen,
  SectionTitle,
  Text,
  Input,
  SearchField,
} from '../../components/ui';
import { colors, radius, spacing } from '../../theme';
import { LivePill, RoomRow } from './parts';
import { styles } from './styles';

type Filter = 'all' | ChatRoomKind;

export function ChatList() {
  const { tr, now, settings, showNotice } = useApp();
  const { push } = useNav();
  const {
    rooms,
    messages,
    identity,
    unread,
    peers,
    status,
    relayConfigured,
    relayReady,
    selectRoom,
    openRoomByCode,
    createRoom,
  } = useChat();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [creating, setCreating] = useState(false);
  const [joining, setJoining] = useState(false);
  const [code, setCode] = useState('');
  const [codeError, setCodeError] = useState('');
  const [kind, setKind] = useState<ChatRoomKind>(settings.chat.defaultRoomKind);
  const [name, setName] = useState('');
  const [topic, setTopic] = useState('');
  const [accent, setAccent] = useState(settings.chat.accent);
  const [busy, setBusy] = useState(false);
  const [codeBusy, setCodeBusy] = useState(false);
  const [moderation, setModeration] = useState<ModerationState>(emptyModeration);

  useEffect(() => {
    let active = true;
    void readModeration().then((state) => {
      if (active) setModeration(state);
    });
    return () => {
      active = false;
    };
  }, []);

  const blockedCount = moderation.blockedCodes.length + moderation.blockedHandles.length;

  const unblockEveryone = async () => {
    if (blockedCount === 0) return;
    const ok = await confirmAction(
      tr('Unblock everyone?', '全員のブロックを解除？'),
      tr(
        'Their messages and board rows will appear again on this device. Reports are kept.',
        'この端末でメッセージとボード行が再表示されます。通報は残ります。',
      ),
      tr('Unblock', '解除'),
    );
    if (!ok) return;
    const next = unblockAll(moderation);
    setModeration(next);
    await writeModeration(next);
    showNotice(tr('Everyone is unblocked on this device.', 'この端末のブロックをすべて解除しました。'), 'success');
  };

  const clearStoredReports = async () => {
    if (moderation.reports.length === 0) return;
    const ok = await confirmAction(
      tr('Clear saved reports?', '保存した通報を削除？'),
      tr(
        'The local receipts and copies are removed. Send any report you still need first.',
        'ローカルの控えとコピーを削除します。必要な通報は先に送ってください。',
      ),
      tr('Clear reports', '通報を削除'),
    );
    if (!ok) return;
    const next = clearReports(moderation);
    setModeration(next);
    await writeModeration(next);
    showNotice(tr('Saved reports cleared.', '保存した通報を削除しました。'), 'success');
  };

  const sections = useMemo(() => splitRooms(rooms, filter, query), [filter, query, rooms]);
  // Resolve every room preview in one pass instead of scanning the whole
  // thread once per room on every render.
  const latestByRoom = useMemo(() => {
    const latest = new Map<string, ChatMessage>();
    for (const message of messages) {
      if (message.deletedAt !== null || isMessageHidden(moderation, message, identity.id)) continue;
      const previous = latest.get(message.roomId);
      if (!previous || message.createdAt > previous.createdAt) latest.set(message.roomId, message);
    }
    return latest;
  }, [identity.id, messages, moderation]);
  const shareMode = codeShareMode(relayReady, status);
  const pinnedRooms = sections.pinned;
  const otherRooms = sections.active;
  const archivedRooms = sections.archived;

  const parsedJoin = useMemo(() => parseInvite(code), [code]);

  const openCode = async () => {
    if (!parsedJoin.code) {
      setCodeError(tr('Enter the six-character room code.', '6文字のルームコードを入力してください。'));
      return;
    }
    setCodeBusy(true);
    try {
      const room = await openRoomByCode(parsedJoin.code);
      if (room) {
        setJoining(false);
        setCode('');
        setCodeError('');
        return;
      }
      setCodeError(tr('That code could not be opened.', 'そのコードは開けませんでした。'));
    } finally {
      setCodeBusy(false);
    }
  };

  const submit = async () => {
    if (!name.trim()) return;
    setBusy(true);
    try {
      const room = await createRoom({ name, topic, kind, accent });
      if (room) {
        setCreating(false);
        setName('');
        setTopic('');
        selectRoom(room.id);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen
      title={tr('Chat', 'チャット')}
      subtitle={tr('Raid teams, trades and live rooms', 'レイドチーム・交換・ライブルーム')}
      right={
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={tr('Open a room by code', 'コードでルームを開く')}
            onPress={() => {
              setJoining((value) => !value);
              setCreating(false);
              setCodeError('');
            }}
            hitSlop={8}
            style={({ pressed }) => [styles.headerAction, pressed && { opacity: 0.7 }]}
          >
            <Text variant="heading" color={colors.accent}>{joining ? '×' : '#'}</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={tr('Create a chat room', 'チャットルームを作成')}
            onPress={() => {
              setCreating((value) => !value);
              setJoining(false);
            }}
            hitSlop={8}
            style={({ pressed }) => [styles.headerAction, pressed && { opacity: 0.7 }]}
          >
            <Text variant="heading" color={colors.accent}>+</Text>
          </Pressable>
        </View>
      }
    >
      <Card style={styles.chatHero}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <Text variant="caption" color={colors.neonSoft} style={{ flex: 1 }}>
            {tr('LIVE ROOMS', 'ライブルーム')}
          </Text>
          <LivePill status={status} peers={peers.length} tr={tr} />
        </View>
        <Text variant="title" color={colors.nightText}>
          {tr('Plan the next lobby.', '次のロビーを計画。')}
        </Text>
        <Text variant="small" color={colors.nightMuted}>
          {tr(
            'Build a raid team, post a fair trade and keep the conversation with it. Messages are saved on this device; the relay adds live updates.',
            'レイドチームを組み、公平な交換を投稿し、その会話を続けます。メッセージは端末に保存され、リレーがライブ更新を追加します。',
          )}
        </Text>
        <View style={{ flexDirection: 'row', gap: 5, flexWrap: 'wrap' }}>
          <Text variant="caption" color={colors.neonSoft} style={{ textTransform: 'none' }}>
            ◈ {tr('team cards', 'チームカード')}
          </Text>
          <Text variant="caption" color={colors.neonSoft} style={{ textTransform: 'none' }}>
            ⇄ {tr('trade boards', '交換ボード')}
          </Text>
          <Text variant="caption" color={colors.neonSoft} style={{ textTransform: 'none' }}>
            ✦ {tr('live relay', 'ライブリレー')}
          </Text>
        </View>
      </Card>

      {relayConfigured ? (
        <Callout tone="warning" title={tr(RELAY_PUBLIC_WARNING.title.en, RELAY_PUBLIC_WARNING.title.ja)}>
          {tr(
            RELAY_PUBLIC_WARNING.body.en,
            RELAY_PUBLIC_WARNING.body.ja,
          )}
        </Callout>
      ) : null}

      {joining ? (
        <Card style={{ borderColor: colors.accent, borderWidth: 1.5 }}>
          <Text variant="heading">{tr('Open a room', 'ルームを開く')}</Text>
          <Text variant="small" color={colors.muted}>
            {shareMode === 'shared'
              ? tr('Enter the six-character code from Room options. Anyone using this relay who enters it joins the same room.', 'ルーム操作にある6文字のコードを入力します。このリレーを使う人が同じコードを入力すると同じルームに参加します。')
              : shareMode === 'connecting'
                ? tr('Enter a six-character code. The relay is connecting; the room opens here now and will sync when it is ready.', '6文字のコードを入力します。リレー接続中ですが、ルームは今この端末で開き、準備ができ次第同期します。')
                : shareMode === 'offline'
                  ? tr('Enter a six-character code. The relay is offline; the room opens on this device and will sync after reconnecting.', '6文字のコードを入力します。リレーはオフラインですが、この端末でルームを開き、再接続後に同期します。')
                  : relayConfigured
                    ? tr('Enter a six-character code from Room options. The relay is configured but not connected, so the room opens here until it does.', 'ルーム操作にある6文字のコードを入力します。リレーは設定済みですが未接続のため、接続まではこの端末で開きます。')
                    : tr('Enter a six-character code from Room options. Codes open the room on this device; set up the relay to reach another device.', 'ルーム操作にある6文字のコードを入力します。コードはこの端末でルームを開きます。別端末に届けるにはリレーを設定してください。')}
          </Text>
          {shareMode !== 'shared' ? (
            <Text variant="caption" color={colors.warn} style={{ textTransform: 'none', lineHeight: 18 }}>
              {shareMode === 'local'
                ? relayConfigured
                  ? tr('Local-only: the relay is configured but not connected. Check More → Cross-device relay; the code stays here until it connects.', 'ローカル専用：リレーは設定済みですが未接続です。More → 端末間リレーを確認してください。接続まではこの端末内だけです。')
                  : tr('Local-only: no relay is configured. Set one up under More → Cross-device relay; until then this code stays on this device.', 'ローカル専用：リレー未設定です。More → 端末間リレーで設定してください。それまではこの端末内だけです。')
                : shareMode === 'connecting'
                  ? tr('Local copy until the relay connects. The code is saved here, not yet live elsewhere.', 'リレー接続まではローカルコピーです。コードはここに保存され、まだ他の端末にはライブ配信されません。')
                  : tr('Local fallback: the relay is offline. Codes and messages stay on this device until it reconnects.', 'ローカルフォールバック：リレーがオフラインです。再接続するまでコードとメッセージはこの端末に保存されます。')}
            </Text>
          ) : null}
          <Input
            label={tr('Room code', 'ルームコード')}
            value={code}
            onChangeText={(value) => {
              setCode(value);
              setCodeError('');
            }}
            placeholder={tr('ABC123, or paste an invite', 'ABC123、または招待を貼り付け')}
            autoCapitalize="none"
            autoCorrect={false}
            maxLength={400}
          />
          {parsedJoin.code ? (
            <Text variant="caption" color={colors.accent} style={{ textTransform: 'none' }}>
              {tr('Room', 'ルーム')} {parsedJoin.code}
            </Text>
          ) : null}
          {codeError ? <Text variant="caption" color={colors.danger} style={{ textTransform: 'none' }}>{codeError}</Text> : null}
          <Button label={tr('Open room', 'ルームを開く')} onPress={() => void openCode()} disabled={!parsedJoin.code} loading={codeBusy} />
        </Card>
      ) : null}

      {creating ? (
        <Card style={{ borderColor: colors.accent, borderWidth: 1.5 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Text variant="heading" style={{ flex: 1 }}>{tr('New room', '新しいルーム')}</Text>
            <Text variant="caption" color={colors.muted} style={{ textTransform: 'none' }}>
              {shareMode === 'shared'
                ? tr('shared code · relay', '共有コード · リレー')
                : shareMode === 'local'
                  ? tr('local-only code', 'ローカル専用コード')
                  : shareMode === 'connecting'
                    ? tr('code queued for relay', 'リレー待ちコード')
                    : tr('relay offline · local code', 'リレーオフライン · ローカルコード')}
            </Text>
          </View>
          <Text variant="caption" color={colors.muted}>{tr('TYPE', '種類')}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 5 }}>
            {CHAT_ROOM_KINDS.map((entry) => (
              <Chip
                key={entry.id}
                label={`${entry.icon} ${settings.language === 'ja' ? entry.ja : entry.en}`}
                selected={kind === entry.id}
                onPress={() => setKind(entry.id)}
              />
            ))}
          </View>
          <Input
            label={tr('Room name', 'ルーム名')}
            value={name}
            onChangeText={setName}
            placeholder={tr('Tuesday raid bus', '火曜レイドバス')}
            maxLength={42}
          />
          <Input
            label={tr('What is it for?', '目的')}
            value={topic}
            onChangeText={setTopic}
            placeholder={tr('Lobby codes, start times, two flexible spots', 'ロビーコード・開始時刻・残り2枠')}
            maxLength={100}
          />
          <Text variant="caption" color={colors.muted}>{tr('ACCENT', 'アクセント')}</Text>
          <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
            {CHAT_ACCENTS.map((entry) => (
              <Chip
                key={entry.id}
                label={settings.language === 'ja' ? entry.ja : entry.en}
                selected={accent === entry.id}
                onPress={() => setAccent(entry.id)}
                color={chatPalette(entry.id).accent}
              />
            ))}
          </View>
          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            <Button label={tr('Cancel', 'キャンセル')} onPress={() => setCreating(false)} variant="secondary" style={{ flex: 1 }} />
            <Button label={tr('Create room', 'ルーム作成')} onPress={() => void submit()} disabled={!name.trim()} loading={busy} style={{ flex: 1 }} />
          </View>
        </Card>
      ) : null}

      <SearchField
        value={query}
        onChangeText={setQuery}
        placeholder={tr('Search rooms, raid teams or trades', 'ルーム・レイド・交換を検索')}
      />

      <View style={{ flexDirection: 'row', gap: 5, flexWrap: 'wrap' }}>
        <Chip label={tr('All', 'すべて')} selected={filter === 'all'} onPress={() => setFilter('all')} />
        {CHAT_ROOM_KINDS.map((entry) => (
          <Chip
            key={entry.id}
            label={`${entry.icon} ${settings.language === 'ja' ? entry.ja : entry.en}`}
            selected={filter === entry.id}
            onPress={() => setFilter(entry.id)}
          />
        ))}
      </View>

      {pinnedRooms.length > 0 ? (
        <>
          <SectionTitle>{tr('Pinned rooms', 'ピン留めルーム')}</SectionTitle>
          <Card style={{ paddingVertical: 2 }}>
            {pinnedRooms.map((room, index) => (
              <View key={room.id}>
                {index > 0 ? <View style={styles.rowDivider} /> : null}
                <RoomRow
                  room={room}
                  latest={latestByRoom.get(room.id) ?? null}
                  unread={unread[room.id] ?? 0}
                  now={now}
                  onPress={() => selectRoom(room.id)}
                  tr={tr}
                />
              </View>
            ))}
          </Card>
        </>
      ) : null}

      <SectionTitle>{tr('Your rooms', 'あなたのルーム')}</SectionTitle>
      {otherRooms.length === 0 ? (
        <Callout tone="info" title={tr('No rooms match that filter', '条件に合うルームがありません')}>
          {tr('Try a different filter or create a room for your next raid or trade.', '別のフィルターを試すか、次のレイド・交換用のルームを作成してください。')}
        </Callout>
      ) : (
        <Card style={{ paddingVertical: 2 }}>
          {otherRooms.map((room, index) => (
            <View key={room.id}>
              {index > 0 ? <View style={styles.rowDivider} /> : null}
              <RoomRow
                room={room}
                latest={latestByRoom.get(room.id) ?? null}
                unread={unread[room.id] ?? 0}
                now={now}
                onPress={() => selectRoom(room.id)}
                tr={tr}
              />
            </View>
          ))}
        </Card>
      )}

      {archivedRooms.length > 0 ? (
        <>
          <SectionTitle>{tr('Archived rooms', 'アーカイブ済みルーム')}</SectionTitle>
          <Card style={{ paddingVertical: 2 }}>
            {archivedRooms.map((room, index) => (
              <View key={room.id}>
                {index > 0 ? <View style={styles.rowDivider} /> : null}
                <RoomRow
                  room={room}
                  latest={latestByRoom.get(room.id) ?? null}
                  unread={0}
                  now={now}
                  onPress={() => selectRoom(room.id)}
                  tr={tr}
                />
              </View>
            ))}
          </Card>
          <Text variant="caption" color={colors.faint} style={{ textTransform: 'none' }}>
            {tr('Open an archived room and use Room options to bring it back.', 'アーカイブ済みルームを開き、ルーム操作から復元できます。')}
          </Text>
        </>
      ) : null}

      <SectionTitle>{tr('Safety', '安全')}</SectionTitle>
      <Card>
        <Text variant="small" color={colors.ink}>
          {tr(
            `${blockedCount} blocked · ${moderation.reports.length} saved reports on this device.`,
            `この端末でブロック${blockedCount}件 · 保存した通報${moderation.reports.length}件。`,
          )}
        </Text>
        <Text variant="caption" color={colors.faint} style={{ textTransform: 'none' }}>
          {tr(
            'A block hides messages and Team Up rows on this device only. A room code is not an account, so it cannot remove the other person or stop them reading the public relay. A report is saved here and copied for you to send; the app does not send it.',
            'ブロックはこの端末でメッセージとTeam Upの行を隠すだけです。ルームコードはアカウントではないため、相手を削除したり、公開リレーの閲覧を止めたりはできません。通報はここに保存してコピーするだけで、アプリは送信しません。',
          )}
        </Text>
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          <Button
            label={tr('Unblock everyone', '全員のブロックを解除')}
            onPress={() => void unblockEveryone()}
            disabled={blockedCount === 0}
            variant="secondary"
            style={{ flex: 1 }}
          />
          <Button
            label={tr('Clear reports', '通報を削除')}
            onPress={() => void clearStoredReports()}
            disabled={moderation.reports.length === 0}
            variant="ghost"
            style={{ flex: 1 }}
          />
        </View>
      </Card>

      <Card style={{ backgroundColor: colors.surfaceAlt }}>
        <Text variant="caption" color={colors.muted}>{tr('HOW LIVE CHAT WORKS', 'ライブチャットの仕組み')}</Text>
        <Text variant="small" color={colors.ink}>
          {tr(
            'Messages, rooms and reactions are saved locally. With a Supabase project configured, a project-wide channel relays live between devices using that project, and a room code joins the same room on any of them. Without it, codes and browser-tab sync stay on this device.',
            'メッセージ・ルーム・リアクションはローカルに保存されます。Supabaseプロジェクトが設定されていると、そのプロジェクトの端末間でプロジェクト全体のチャンネルがライブ中継し、ルームコードで同じルームに参加できます。未設定の場合、コードとブラウザタブ同期はこの端末内だけです。',
          )}
        </Text>
        <Button
          label={relayConfigured ? tr('Relay settings', 'リレー設定') : tr('Set up cross-device relay', '端末間リレーを設定')}
          onPress={() => push({ name: 'relay', key: `relay:${Date.now()}` })}
          variant="secondary"
        />
      </Card>
    </Screen>
  );
}
