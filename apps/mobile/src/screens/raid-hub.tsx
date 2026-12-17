import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, View } from 'react-native';
import { raidMembers, raidStatusOf, type ChatMessage, type ChatRoom, type RaidStatus } from '../chat/types';
import { createRaidCard, isRoomCode, normalizeRoomCode, parseInvite } from '../chat/flows';
import { RELAY_PUBLIC_WARNING } from '../chat/relay-copy';
import { openTeamUpLobbies, ownedTeamUpListings, teamUpCard, TEAM_UP_CODE, type TeamUpLobby } from '../teamUp';
import { useChat } from '../chat/ChatProvider';
import { LivePill, RoomGlyph } from './chat/parts';
import { useApp } from '../store';
import { useNav } from '../navigation';
import { PokemonAvatar } from '../components/pokemon';
import {
  Button,
  Callout,
  Card,
  Chip,
  Divider,
  EmptyState,
  Screen,
  SectionTitle,
  Segmented,
  Text,
  Input,
} from '../components/ui';
import { colors, radius, spacing } from '../theme';
import { copyText } from '../platform/clipboard';
import { shareText } from '../platform/share';
import { confirmAction } from '../platform/confirm';
import {
  addReport,
  blockCode,
  blockHandle,
  createReport,
  emptyModeration,
  filterLobbiesByBlocked,
  isMessageHidden,
  normalizeCode,
  normalizeHandle,
  readModeration,
  reportText,
  writeModeration,
  type ModerationState,
} from '../moderation';
import { countdown } from '../format';
import { createFlare, flareClock, flareIsLive, flareRemainingSeconds } from '../flare';

type HubMode = 'host' | 'join';

interface HostedLobby {
  room: ChatRoom;
  invite: string;
  listed: boolean;
}

function formatTrainerCode(code: string): string {
  return code.replace(/(\d{4})(?=\d)/g, '$1 ');
}

function statusLabelFor(status: RaidStatus, tr: (en: string, ja: string) => string): string {
  if (status === 'open') return tr('open', '募集中');
  if (status === 'started') return tr('raiding', 'レイド中');
  return tr('complete', '完了');
}

function latestRaidForRoom(messages: ChatMessage[], roomId: string): ChatMessage | null {
  let latest: ChatMessage | null = null;
  for (const message of messages) {
    if (message.roomId !== roomId || message.card?.kind !== 'raid' || message.deletedAt !== null) continue;
    if (!latest || message.createdAt > latest.createdAt) latest = message;
  }
  return latest;
}

export function RaidHubScreen() {
  const {
    bundle,
    forms,
    settings,
    setSetting,
    tr,
    language,
    now,
    showNotice,
  } = useApp();
  const { route, back, push, openTab, selectTab } = useNav();
  const {
    rooms,
    messages,
    identity,
    status,
    peers,
    relayConfigured,
    relayReady,
    createRoom,
    openRoomByCode,
    postToRoom,
    deleteMessage,
    selectRoom,
  } = useChat();

  const requestedBossId = route.name === 'raidHub' ? route.bossId : undefined;
  const requestedMode = route.name === 'raidHub' ? route.mode : undefined;
  const requestedCode = route.name === 'raidHub' ? route.code : undefined;
  const openChatRoom = (room: ChatRoom) => {
    openTab('chat', { name: 'chat', key: `chat:${room.id}`, roomCode: room.inviteCode });
  };
  const available = useMemo(
    () => bundle.bosses.filter((boss) => boss.endsAt >= now).sort((a, b) => a.startsAt - b.startsAt),
    [bundle.bosses, now],
  );
  const [mode, setMode] = useState<HubMode>(requestedMode ?? 'host');
  const [bossId, setBossId] = useState(requestedBossId ?? available[0]?.id ?? '');
  const [trainerCode, setTrainerCode] = useState(settings.profile.trainerCode);
  const [slots, setSlots] = useState(5);
  const [startIn, setStartIn] = useState(0);
  const [note, setNote] = useState('');
  const [joinText, setJoinText] = useState('');
  const [joinError, setJoinError] = useState('');
  const [busy, setBusy] = useState(false);
  const [hosted, setHosted] = useState<HostedLobby | null>(null);
  const [flareBusy, setFlareBusy] = useState(false);
  const [flareClockNow, setFlareClockNow] = useState<number | null>(null);
  const [publishBoard, setPublishBoard] = useState(false);
  const [boardRoom, setBoardRoom] = useState<ChatRoom | null>(null);
  const [moderation, setModeration] = useState<ModerationState>(emptyModeration);

  const boss = available.find((entry) => entry.id === bossId) ?? available[0];
  const form = boss ? forms.get(boss.formId) : undefined;
  const normalizedCode = trainerCode.replace(/\D/g, '').slice(0, 12);
  const parsedInvite = useMemo(() => parseInvite(joinText), [joinText]);
  const friends = settings.social.friends;
  const lobbies = useMemo(
    // Read more than the six shown so blocked hosts cannot empty the board
    // when the newest listings belong to them.
    () => (boardRoom ? openTeamUpLobbies(messages, boardRoom.id, now, 30) : []),
    [boardRoom, messages, now],
  );
  const visibleLobbies = useMemo(
    () => filterLobbiesByBlocked(lobbies, moderation).slice(0, 6),
    [lobbies, moderation],
  );
  const myListings = useMemo(
    () => (boardRoom ? ownedTeamUpListings(messages, boardRoom.id, identity.id) : []),
    [boardRoom, identity.id, messages],
  );
  const activeRooms = useMemo(
    () =>
      rooms
        .filter(
          (room) =>
            room.kind === 'raid' &&
            !room.archived &&
            room.inviteCode.toUpperCase() !== TEAM_UP_CODE,
        )
        .sort((a, b) => b.updatedAt - a.updatedAt)
        .slice(0, 6),
    [rooms],
  );
  const flare = settings.flare;
  const flareNow = Math.max(now, flareClockNow ?? 0, flare?.litAt ?? 0);
  const flareLive = flareIsLive(flare, flareNow);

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
    if (!flare || !flareLive) return;
    setFlareClockNow(Date.now());
    const id = setInterval(() => setFlareClockNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [flare?.id, flareLive]);

  const reportLobby = async (lobby: TeamUpLobby) => {
    const report = createReport({
      kind: 'lobby',
      roomName: 'Team Up board',
      roomCode: lobby.roomCode,
      authorName: lobby.card.hostName ?? '',
      trainerCode: lobby.card.trainerCode ?? '',
      excerpt: `${lobby.card.bossName} · ${raidMembers(lobby.card).length}/${lobby.card.slots} slots`,
      detail: 'Reported from the Team Up board.',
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
  };

  const blockLobbyHost = async (lobby: TeamUpLobby) => {
    const code = normalizeCode(lobby.card.trainerCode ?? '');
    const handle = normalizeHandle(lobby.card.hostName ?? '');
    const displayName = (lobby.card.hostName ?? '').trim() || handle;
    const useCode = code.length === 12;
    if (!useCode && !handle) {
      showNotice(
        tr('This listing has no host name or trainer code to block.', 'この掲載にはブロックできるホスト名もトレーナーコードもありません。'),
        'warning',
      );
      return;
    }
    const ok = await confirmAction(
      tr('Block this host?', 'このホストをブロック？'),
      useCode
        ? tr(
            'Their listings and raid cards will be hidden on this device. The listing stays on the public relay, and other devices still show it.',
            'このホストの掲載とレイドカードはこの端末で非表示になります。掲載は公開リレーに残り、他の端末では表示されます。',
          )
        : tr(
            `This listing has no trainer code, so the host name “${displayName}” is blocked. Other hosts with that name are hidden too. The listing stays on the relay.`,
            `この掲載にはトレーナーコードがないため、ホスト名「${displayName}」をブロックします。同じ名前の他のホストも非表示になります。掲載はリレーに残ります。`,
          ),
      tr('Block host', 'ホストをブロック'),
    );
    if (!ok) return;
    const next = useCode ? blockCode(moderation, code) : blockHandle(moderation, handle);
    setModeration(next);
    await writeModeration(next);
    showNotice(
      tr(
        'Host hidden on this device. Their listing stays on the relay; manage blocks in Chat → Safety.',
        'この端末でホストを非表示にしました。掲載はリレーに残ります。チャット → 安全 で管理できます。',
      ),
      'success',
    );
  };

  const lightFlare = async () => {
    if (!boss || !form) {
      showNotice(tr('Pick a raid boss first.', '先にレイドボスを選択してください。'), 'warning');
      return;
    }
    if (flareLive) {
      showNotice(
        tr(
          'One flare is already lit. Put it out before you light another.',
          '点灯中のフレアが1つあります。消してから次を点灯してください。',
        ),
        'warning',
      );
      return;
    }
    setFlareBusy(true);
    try {
      const bossName = language === 'ja' ? form.nameJa : form.nameEn;
      const room = await createRoom({
        name: `Flare · ${bossName}`,
        topic: '15-minute raid flare chat',
        kind: 'raid',
        accent: 'gold',
      });
      if (!room) {
        showNotice(tr('Could not open the flare chat.', 'フレアチャットを開けませんでした。'), 'danger');
        return;
      }
      const litAt = Date.now();
      setSetting(
        'flare',
        createFlare({
          bossId: boss.id,
          bossName,
          formId: boss.formId,
          roomCode: room.inviteCode,
          now: litAt,
        }),
      );
      setFlareClockNow(litAt);
      showNotice(
        tr(
          'Flare lit for 15 minutes. Open the flare chat to share its room code.',
          '15分間フレアを点灯しました。フレアチャットを開いてルームコードを共有してください。',
        ),
        'success',
      );
    } finally {
      setFlareBusy(false);
    }
  };

  const putOutFlare = () => {
    setSetting('flare', null);
    showNotice(tr('Flare put out.', 'フレアを消しました。'), 'success');
  };

  const openFlareChat = () => {
    if (!flare) return;
    openTab('chat', { name: 'chat', key: `chat:flare:${flare.roomCode}`, roomCode: flare.roomCode });
  };

  const copyFlareCode = async () => {
    if (!flare) return;
    const copied = await copyText(flare.roomCode);
    showNotice(
      copied
        ? tr('Room code copied.', 'ルームコードをコピーしました。')
        : tr('Could not copy the room code.', 'ルームコードをコピーできませんでした。'),
      copied ? 'success' : 'warning',
    );
  };

  const ensureBoard = async (): Promise<ChatRoom | null> => {
    if (boardRoom) return boardRoom;
    const room = await openRoomByCode(TEAM_UP_CODE, {
      select: false,
      name: 'Team Up board',
      topic: 'Open raid lobbies shared on this relay. No queue, no archive.',
      kind: 'raid',
    });
    if (room) setBoardRoom(room);
    return room;
  };

  useEffect(() => {
    // Do not create a public room for someone who only hosts privately. It is
    // created when they open Join, or when they explicitly publish a lobby.
    if (mode !== 'join' || boardRoom) return;
    void ensureBoard();
    // The board is a fixed code room: create it once, then let ChatProvider
    // merge relay messages like any other room.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [boardRoom, mode]);

  const buildInvite = (room: ChatRoom) => {
    const name = form ? (language === 'ja' ? form.nameJa : form.nameEn) : 'Raid';
    const host = settings.profile.displayName.trim() || tr('Local Trainer', 'ローカルトレーナー');
    const joinLink =
      Platform.OS === 'web' && typeof window !== 'undefined'
        ? `${window.location.origin}/join/${room.inviteCode}`
        : '';
    return [
      `${name} · ${tr('remote raid lobby', 'リモートレイドロビー')}`,
      `${tr('Host', 'ホスト')}: ${host}`,
      normalizedCode.length === 12
        ? `${tr('Trainer code', 'トレーナーコード')}: ${formatTrainerCode(normalizedCode)}`
        : `${tr('Trainer code', 'トレーナーコード')}: ${tr('ask the host in the room', 'ルーム内でホストに確認')}`,
      `${slots} ${tr('slots', '枠')} · ${startIn === 0 ? tr('now', '今') : `${startIn}m`}`,
      `${tr('Room code', 'ルームコード')}: ${room.inviteCode}`,
      joinLink ? `${tr('Join link', '参加リンク')}: ${joinLink}` : '',
      '',
      tr(
        'Open Trainer Companion → Raids → Raid Hub → Join, then paste this invite. The room opens and your trainer code is copied.',
        'Trainer Companionを開く → レイド → Raid Hub → 参加 → この招待を貼り付け。ルームが開き、トレーナーコードがコピーされます。',
      ),
      relayReady
        ? ''
        : relayConfigured
          ? tr('The relay is configured but not connected; until it does, the code stays on this device. Check More → Cross-device relay.', 'リレーは設定済みですが未接続です。接続まではコードはこの端末内だけです。More → 端末間リレーを確認してください。')
          : tr('No relay is configured: set one up under More → Cross-device relay to reach another device.', 'リレー未設定です。別端末に届けるには More → 端末間リレーで設定してください。'),
    ].filter(Boolean).join('\n');
  };

  const shareInvite = async (room: ChatRoom) => {
    const invite = buildInvite(room);
    const copied = await copyText(invite);
    await shareText(invite);
    showNotice(
      copied
        ? tr('Invite copied. Send it to your raid group.', '招待をコピーしました。レイドグループへ送ってください。')
        : tr('Share sheet opened.', '共有シートを開きました。'),
      copied ? 'success' : 'info',
    );
  };

  const host = async () => {
    if (!boss || !form) {
      showNotice(tr('Pick a raid boss first.', '先にレイドボスを選択してください。'), 'warning');
      return;
    }
    // Hosting is one tap: a missing code no longer blocks the lobby, it only
    // means the invite points joiners at the room for the code instead.
    if (normalizedCode.length > 0 && normalizedCode.length !== 12) {
      showNotice(tr('Trainer codes are 12 digits. Finish it, or clear it to host without one.', 'トレーナーコードは12桁です。入力を完了するか、空にしてコードなしでホストしてください。'), 'warning');
      return;
    }
    setBusy(true);
    setHosted(null);
    try {
      setSetting('profile', { ...settings.profile, trainerCode: normalizedCode });
      const card = createRaidCard({
        bossName: language === 'ja' ? form.nameJa : form.nameEn,
        bossFormId: boss.formId,
        slots,
        startInMinutes: startIn,
        note,
        hostName: settings.profile.displayName.trim() || tr('Local Trainer', 'ローカルトレーナー'),
        trainerCode: normalizedCode,
        remote: true,
      });
      const room = await createRoom({
        name: `${form.nameEn} · Raid Hub`,
        topic: `${slots} slots · ${startIn === 0 ? 'now' : `${startIn}m`} · trainer code in the card`,
        kind: 'raid',
        accent: settings.chat.accent,
        initialCard: card,
      });
      if (!room) {
        showNotice(tr('Could not create the lobby.', 'ロビーを作成できませんでした。'), 'danger');
        return;
      }
      const lobby = { room, invite: buildInvite(room) };
      let listed = false;
      if (publishBoard) {
        const board = await ensureBoard();
        listed = Boolean(
          board &&
              (await postToRoom(board, { body: '', card: teamUpCard(card, room.inviteCode) })),
        );
      }
      setHosted({ ...lobby, listed });
      const copied = await copyText(lobby.invite);
      const missingCode = normalizedCode.length !== 12;
      showNotice(
        missingCode
          ? tr('Lobby created. Add your trainer code so joiners can add you.', 'ロビーを作成しました。参加者が追加できるようトレーナーコードを設定してください。')
          : copied
            ? tr('Lobby created · invite copied.', 'ロビー作成 · 招待をコピーしました。')
            : tr('Lobby created. Open it to share the code.', 'ロビーを作成しました。コードを共有してください。'),
        missingCode ? 'warning' : copied ? 'success' : 'info',
      );
      if (publishBoard) {
        showNotice(
          listed
            ? tr('Lobby listed on the Team Up board.', 'ロビーをTeam Upボードに掲載しました。')
            : tr('Lobby created, but the Team Up board could not be updated.', 'ロビーは作成しましたが、Team Upボードを更新できませんでした。'),
          listed ? 'success' : 'warning',
        );
      }
    } finally {
      setBusy(false);
    }
  };

  const withdrawBoard = async (roomCode: string) => {
    if (!boardRoom || !roomCode) return;
    setBusy(true);
    try {
      const listings = messages
        .filter(
          (message) =>
            message.roomId === boardRoom.id &&
            message.deletedAt === null &&
            message.card?.kind === 'raid' &&
            message.authorId === identity.id &&
            (message.card.roomCode ?? '').toUpperCase() === roomCode.toUpperCase(),
        );
      // Every republish is a new message. Remove them all, or an older copy
      // reappears as soon as the newest one is tombstoned.
      for (const listing of listings) await deleteMessage(listing.id);
      setHosted((current) =>
        current && current.room.inviteCode === roomCode ? { ...current, listed: false } : current,
      );
      showNotice(
        listings.length > 0
          ? tr('Lobby removed from the Team Up board.', 'Team Upボードからロビーを削除しました。')
          : tr('That listing was already gone.', 'その掲載はすでにありません。'),
        'info',
      );
    } finally {
      setBusy(false);
    }
  };

  const joinWith = async (code: string, hostCodeHint?: string | null) => {
    const normalized = normalizeRoomCode(code);
    if (!isRoomCode(normalized)) {
      setJoinError(tr('Enter the six-character room code or paste the invite.', '6文字のルームコードを入力するか、招待を貼り付けてください。'));
      return;
    }
    setBusy(true);
    setJoinError('');
    try {
      const room = await openRoomByCode(normalized);
      if (!room) {
        setJoinError(tr('That room could not be opened.', 'そのルームを開けませんでした。'));
        return;
      }
      // Open the room before copying: the host's code is a convenience, and a
      // clipboard call must never keep a join from finishing.
      openChatRoom(room);
      const latest = latestRaidForRoom(messages, room.id);
      const hostCode = (
        hostCodeHint ??
        (latest?.card?.kind === 'raid' ? latest.card.trainerCode ?? '' : '')
      ).replace(/\D/g, '');
      const copied = hostCode.length === 12 ? await copyText(hostCode) : false;
      showNotice(
        copied
          ? tr(`Joined ${room.name} · host trainer code copied.`, `${room.name}に参加 · ホストのトレーナーコードをコピーしました。`)
          : relayReady
            ? tr(`Joined ${room.name}. The host’s code is on their raid card, one tap to copy.`, `${room.name}に参加しました。ホストのコードはレイドカードにあり、タップでコピーできます。`)
            : relayConfigured
              ? tr('Room opened locally. Sign in under More to receive a host from another device.', 'ルームをローカルで開きました。他の端末のホストを受けるにはMoreでサインインしてください。')
              : tr('Room opened locally. Add a relay to receive a host from another device.', 'ルームをローカルで開きました。他の端末のホストにはリレー設定が必要です。'),
        copied || relayReady ? 'success' : 'warning',
      );
    } finally {
      setBusy(false);
    }
  };

  const autoJoined = useRef<string | null>(null);
  useEffect(() => {
    if (!requestedCode || autoJoined.current === requestedCode) return;
    autoJoined.current = requestedCode;
    setMode('join');
    setJoinText(requestedCode);
    void joinWith(requestedCode);
    // A join link should fire once, not again when relay state changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requestedCode]);

  const recentRaids = useMemo(() => {
    const candidates = messages
      .filter(
        (message) =>
          message.card?.kind === 'raid' &&
          message.deletedAt === null &&
          !isMessageHidden(moderation, message, identity.id) &&
          rooms.some(
            (room) =>
              room.id === message.roomId &&
              room.kind === 'raid' &&
              room.inviteCode.toUpperCase() !== TEAM_UP_CODE,
          ),
      )
      .sort((a, b) => b.createdAt - a.createdAt);
    const seen = new Set<string>();
    const out: ChatMessage[] = [];
    for (const message of candidates) {
      if (seen.has(message.roomId)) continue;
      seen.add(message.roomId);
      out.push(message);
    }
    return out.slice(0, 6);
  }, [identity.id, messages, moderation, rooms]);

  if (available.length === 0) {
    return (
      <Screen title={tr('Raid Hub', 'レイドハブ')} onBack={back}>
        <EmptyState
          icon="◈"
          title={tr('No raid to host', 'ホストできるレイドなし')}
          body={tr('The rotation is empty. Open the boss list when the next rotation is available.', 'ローテーションが空です。次のローテーションでボス一覧を開いてください。')}
          action={<Button label={tr('Boss list', 'ボス一覧')} onPress={() => push({ name: 'bosses', key: `bosses:${Date.now()}` })} />}
        />
      </Screen>
    );
  }

  return (
    <Screen
      title={tr('Raid Hub', 'レイドハブ')}
      subtitle={tr('Host once, share one code', '1回ホストして、1つのコードを共有')}
      onBack={back}
      right={
        <Pressable accessibilityRole="button" onPress={() => selectTab('chat')} style={{ padding: 6 }}>
          <Text variant="small" color={colors.accent} style={{ fontWeight: '800' }}>{tr('Chat', 'チャット')}</Text>
        </Pressable>
      }
    >
      <Card style={{ backgroundColor: colors.night, borderColor: colors.nightBorder, overflow: 'hidden' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <Text variant="caption" color={colors.neonSoft} style={{ flex: 1 }}>{tr('REMOTE RAID HUB', 'リモートレイドハブ')}</Text>
          <LivePill status={status} peers={peers.length} tr={tr} />
        </View>
        <Text variant="title" color={colors.nightText}>{tr('One friend code. One room code.', 'フレンドコード1つ、ルームコード1つ。')}</Text>
        <Text variant="small" color={colors.nightMuted}>
          {tr(
            'Host a live boss as a room, or join with a code. Your trainer code travels in the raid card, so nobody has to retype it.',
            '開催中のボスをルームとしてホストし、コードで参加。トレーナーコードはレイドカードに載るので、入力し直す必要はありません。',
          )}
        </Text>
      </Card>

      <Segmented
        options={[
          { value: 'host', label: tr('Host', 'ホスト') },
          { value: 'join', label: tr('Join', '参加') },
        ]}
        value={mode}
        onChange={(value) => setMode(value as HubMode)}
      />

      {!relayReady ? (
        <>
          <Callout
            tone="warning"
            title={
              relayConfigured
                ? tr('Relay configured, not connected', 'リレー設定済み・未接続')
                : tr('Local-only until the relay is set up', 'リレー設定まではローカルのみ')
            }
          >
            {relayConfigured
              ? tr(
                  'The project relay is configured but not connected. Check the URL and key under More → Cross-device relay, or prepare a lobby locally and copy the invite into any group chat.',
                  'プロジェクトリレーは設定済みですが未接続です。More → 端末間リレーでURLとキーを確認するか、ローカルでロビーを準備して招待を任意のグループチャットへコピーしてください。',
                )
              : tr(
                  'Room codes reach another device only when the optional relay is set up. Add your own free Supabase project in one screen; no account is needed. You can still prepare a lobby and copy the invite into any group chat.',
                  'ルームコードが別端末に届くのは任意のリレー設定時だけです。無料のSupabaseプロジェクトを1画面で設定でき、アカウントは不要です。ロビーを準備して招待を任意のグループチャットへコピーすることもできます。',
                )}
          </Callout>
          <Button
            label={relayConfigured ? tr('Open relay settings', 'リレー設定を開く') : tr('Set up cross-device relay', '端末間リレーを設定')}
            onPress={() => push({ name: 'relay', key: `relay:${Date.now()}` })}
            variant="secondary"
          />
        </>
      ) : null}

      {relayConfigured ? (
        <Callout tone="warning" title={tr(RELAY_PUBLIC_WARNING.title.en, RELAY_PUBLIC_WARNING.title.ja)}>
          {tr(
            RELAY_PUBLIC_WARNING.body.en,
            RELAY_PUBLIC_WARNING.body.ja,
          )}
        </Callout>
      ) : null}

      <Card style={{ borderColor: flareLive ? colors.accent : colors.border, borderWidth: flareLive ? 1.5 : 1 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <Text variant="caption" color={flareLive ? colors.accent : colors.muted} style={{ flex: 1 }}>
            {tr('RAID FLARE · 15 MINUTES', 'レイドフレア・15分')}
          </Text>
          {flareLive && flare ? (
            <Text variant="mono" color={colors.accent}>{flareClock(flareRemainingSeconds(flare, flareNow))}</Text>
          ) : null}
        </View>
        {flare ? (
          <>
            <Text variant="heading">{flare.bossName}</Text>
            <Text variant="small" color={flareLive ? colors.muted : colors.faint}>
              {flareLive
                ? tr(`Lit. Room code ${flare.roomCode}.`, `点灯中。ルームコード ${flare.roomCode}。`)
                : tr(
                    `This flare ended. Room code ${flare.roomCode} still opens its chat.`,
                    `このフレアは終了しました。ルームコード ${flare.roomCode} でチャットは開けます。`,
                  )}
            </Text>
            <View style={{ flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' }}>
              <Button
                label={tr('Open flare chat', 'フレアチャットを開く')}
                onPress={openFlareChat}
                variant="secondary"
                style={{ flex: 1 }}
              />
              <Button
                label={tr('Copy code', 'コードをコピー')}
                onPress={() => void copyFlareCode()}
                variant="secondary"
                style={{ flex: 1 }}
              />
            </View>
            {flareLive ? (
              <Button
                label={tr('Put out flare', 'フレアを消す')}
                onPress={putOutFlare}
                variant="ghost"
              />
            ) : (
              <Button
                label={flareBusy ? tr('Lighting flare…', 'フレア点灯中…') : tr('Light a new flare', '新しいフレアを点灯')}
                onPress={() => void lightFlare()}
                loading={flareBusy}
              />
            )}
          </>
        ) : (
          <>
            <Text variant="small" color={colors.muted}>
              {tr(
                'Light a 15-minute flare on the selected boss. It opens a flare chat room; other trainers join with the room code.',
                '選択中のボスに15分間のフレアを点灯します。フレアチャットルームが開き、他のトレーナーはルームコードで参加できます。',
              )}
            </Text>
            <Button
              label={
                flareBusy
                  ? tr('Lighting flare…', 'フレア点灯中…')
                  : boss && form
                    ? tr(
                        `Light a flare · ${language === 'ja' ? form.nameJa : form.nameEn}`,
                        `フレア点灯・${language === 'ja' ? form.nameJa : form.nameEn}`,
                      )
                    : tr('Light a flare', 'フレアを点灯')
              }
              onPress={() => void lightFlare()}
              loading={flareBusy}
              disabled={!boss || !form}
            />
          </>
        )}
        <Text variant="caption" color={colors.faint} style={{ textTransform: 'none' }}>
          {tr(
            'One flare at a time. A flare is local unless the optional relay is set up; there is no map or nearby search.',
            'フレアは同時に1つまで。任意のリレーを設定しない限り端末内のみで、地図や近くの検索はありません。',
          )}
        </Text>
      </Card>

      {mode === 'host' ? (
        <>
          <SectionTitle>{tr('Raid boss', 'レイドボス')}</SectionTitle>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
            {available.map((entry) => {
              const entryForm = forms.get(entry.formId);
              return (
                <Chip
                  key={entry.id}
                  label={`${entryForm ? (language === 'ja' ? entryForm.nameJa : entryForm.nameEn) : entry.formId}${entry.startsAt > now ? ` · ${countdown(Math.max(0, Math.floor((entry.startsAt - now) / 1000)), language)}` : ''}`}
                  selected={entry.id === boss?.id}
                  onPress={() => setBossId(entry.id)}
                />
              );
            })}
          </ScrollView>
          {boss && form ? (
            <Card>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                <PokemonAvatar form={form} size={48} />
                <View style={{ flex: 1 }}>
                  <Text variant="heading">{language === 'ja' ? form.nameJa : form.nameEn}</Text>
                  <Text variant="caption" color={colors.muted} style={{ textTransform: 'none' }}>
                    Tier {boss.tier} · CP {boss.bossCp} · HP {boss.bossHp}
                  </Text>
                </View>
                <Text variant="caption" color={colors.accent} style={{ textTransform: 'none' }}>
                  {tr('remote', 'リモート')}
                </Text>
              </View>
              <Divider />
              <Button
                label={busy ? tr('Creating lobby…', 'ロビー作成中…') : tr(`Host now · ${slots} slots`, `${slots}枠で今すぐホスト`)}
                onPress={() => void host()}
                loading={busy}
              />
              <Text variant="caption" color={colors.faint} style={{ textTransform: 'none' }}>
                {tr(
                  'Creates the lobby and copies an invite with the room code. The fields below are optional.',
                  'ロビーを作成し、ルームコード入りの招待をコピーします。下の項目は任意です。',
                )}
              </Text>
            </Card>
          ) : null}

          <Card>
            <Text variant="caption" color={colors.muted}>{tr('TRAINER CODE', 'トレーナーコード')}</Text>
            <Input
              value={normalizedCode}
              onChangeText={(value) => setTrainerCode(value.replace(/\D/g, '').slice(0, 12))}
              keyboardType="number-pad"
              maxLength={12}
              placeholder="1234 5678 9012"
            />
            <Text variant="caption" color={colors.faint} style={{ textTransform: 'none' }}>
              {tr('Saved to your local profile and shared only in this raid card.', 'ローカルプロフィールに保存され、このレイドカードだけに共有されます。')}
            </Text>
            {normalizedCode.length === 12 ? (
              <Chip
                label={`${tr('Copy my code', '自分のコードをコピー')} · ${formatTrainerCode(normalizedCode)}`}
                onPress={() => {
                  void copyText(normalizedCode).then((ok) => {
                    showNotice(
                      ok ? tr('Your trainer code is copied.', 'トレーナーコードをコピーしました。') : tr('Clipboard unavailable.', 'クリップボードを使えません。'),
                      ok ? 'success' : 'warning',
                    );
                  });
                }}
              />
            ) : null}
          </Card>

          <Card>
            <Text variant="caption" color={colors.muted}>{tr('SLOTS', '枠')}</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {[3, 5, 6, 10].map((value) => (
                <Chip key={value} label={String(value)} selected={slots === value} onPress={() => setSlots(value)} />
              ))}
            </View>
            <Text variant="caption" color={colors.muted}>{tr('STARTS', '開始')}</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {[0, 5, 10, 15].map((value) => (
                <Chip key={value} label={value === 0 ? tr('Now', '今') : `${value}m`} selected={startIn === value} onPress={() => setStartIn(value)} />
              ))}
            </View>
            <Input
              label={tr('Note (optional)', 'メモ（任意）')}
              value={note}
              onChangeText={setNote}
              maxLength={90}
              placeholder={tr('Please be online and ready', 'オンラインで待機してください')}
            />
            <Chip
              label={tr('List on Team Up board', 'Team Upボードに掲載')}
              selected={publishBoard}
              onPress={() => setPublishBoard((value) => !value)}
            />
            <Text variant="caption" color={colors.faint} style={{ textTransform: 'none' }}>
              {tr(
                'Opt in to publish this lobby to the shared board. No queue or archive.',
                'このロビーを共有ボードに掲載します。キューや保管庫はありません。',
              )}
            </Text>
            <Button
              label={busy ? tr('Creating lobby…', 'ロビー作成中…') : tr('Create lobby & copy invite', 'ロビー作成＆招待コピー')}
              onPress={() => void host()}
              loading={busy}
            />
          </Card>

          {hosted ? (
            <Card style={{ borderColor: colors.accent, borderWidth: 1.5 }}>
              <Text variant="caption" color={colors.accent}>{tr('LOBBY READY', 'ロビー準備完了')}</Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                <Text variant="title" style={{ flex: 1 }}>{hosted.room.inviteCode}</Text>
                <Text variant="caption" color={colors.muted}>{tr('ROOM CODE', 'ルームコード')}</Text>
              </View>
              <Text variant="small" color={colors.muted}>
                {tr('The invite includes the boss, your trainer code, start time and this code. Send it before the egg opens.', '招待にはボス・トレーナーコード・開始時刻・このコードが含まれます。孵化前に送ってください。')}
              </Text>
              <View style={{ flexDirection: 'row', gap: spacing.sm }}>
                <Button label={tr('Copy invite again', '招待を再コピー')} onPress={() => void shareInvite(hosted.room)} variant="secondary" style={{ flex: 1 }} />
                <Button
                  label={tr('Open room', 'ルームを開く')}
                  onPress={() => {
                    selectRoom(hosted.room.id);
                    openChatRoom(hosted.room);
                  }}
                  style={{ flex: 1 }}
                />
              </View>
              {hosted.listed ? (
                <Button
                  label={busy ? tr('Removing…', '削除中…') : tr('Remove from Team Up board', 'Team Upボードから削除')}
                  onPress={() => void withdrawBoard(hosted.room.inviteCode)}
                  variant="ghost"
                  disabled={busy}
                />
              ) : null}
              <Text variant="caption" color={colors.faint} style={{ textTransform: 'none' }}>
                {hosted.invite.split('\n').slice(0, 4).join(' · ')}
              </Text>
            </Card>
          ) : null}
        </>
      ) : (
        <>
          <Card>
            <Text variant="caption" color={colors.muted}>{tr('JOIN WITH ROOM CODE', 'ルームコードで参加')}</Text>
            <Input
              value={joinText}
              onChangeText={(value) => {
                setJoinText(value);
                setJoinError('');
              }}
              autoCapitalize="none"
              autoCorrect={false}
              maxLength={400}
              placeholder={tr('ABC123, or paste the whole invite', 'ABC123、または招待をそのまま貼り付け')}
            />
            {parsedInvite.code || parsedInvite.trainerCode ? (
              <View style={{ flexDirection: 'row', gap: 4, flexWrap: 'wrap' }}>
                {parsedInvite.code ? (
                  <Chip label={`${tr('Room', 'ルーム')} ${parsedInvite.code}`} selected color={colors.accent} />
                ) : null}
                {parsedInvite.trainerCode ? (
                  <Chip label={`${tr('Host code', 'ホストコード')} ${formatTrainerCode(parsedInvite.trainerCode)}`} selected color={colors.accent} />
                ) : null}
              </View>
            ) : null}
            {joinError ? <Text variant="caption" color={colors.danger} style={{ textTransform: 'none' }}>{joinError}</Text> : null}
            <Button
              label={tr('Join lobby', 'ロビーに参加')}
              onPress={() => void joinWith(parsedInvite.code ?? '', parsedInvite.trainerCode)}
              loading={busy}
              disabled={!parsedInvite.code}
            />
            <Text variant="caption" color={colors.faint} style={{ textTransform: 'none' }}>
              {tr(
                'The host’s raid card is pinned inside the room. Copy their trainer code, add them in Pokémon GO, then wait for the invite.',
                'ルーム内にホストのレイドカードがあります。トレーナーコードをコピーしてPokémon GOで追加し、招待を待ちます。',
              )}
            </Text>
          </Card>

          <SectionTitle action={<Text variant="caption" color={colors.faint}>{activeRooms.length}</Text>}>
            {tr('Your raid rooms', 'あなたのレイドルーム')}
          </SectionTitle>
          {activeRooms.length === 0 ? (
            <Card>
              <Text variant="small" color={colors.muted}>
                {tr('No raid rooms yet. Host one above, or enter a code from your group.', 'レイドルームはまだありません。上でホストするか、グループのコードを入力してください。')}
              </Text>
            </Card>
          ) : (
            activeRooms.map((room) => {
              const latest = latestRaidForRoom(messages, room.id);
              const card = latest?.card?.kind === 'raid' ? latest.card : null;
              return (
                <Card
                  key={room.id}
                  onPress={() => {
                    selectRoom(room.id);
                    openChatRoom(room);
                  }}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                    <RoomGlyph icon={room.icon} accent={room.accent} size={38} />
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text variant="small" style={{ fontWeight: '800' }} numberOfLines={1}>{room.name}</Text>
                      <Text variant="caption" color={colors.muted} style={{ textTransform: 'none' }} numberOfLines={1}>
                        {card
                          ? `${card.bossName} · ${raidMembers(card).length}/${card.slots} ${tr('joined', '参加')} · ${statusLabelFor(raidStatusOf(card), tr)}`
                          : room.topic}
                      </Text>
                    </View>
                    <View style={{ alignItems: 'flex-end', gap: 2 }}>
                      <Text variant="mono" color={colors.accent}>{room.inviteCode}</Text>
                      <Text variant="caption" color={colors.faint}>{status === 'cloud' ? tr('live', 'ライブ') : tr('local', 'ローカル')}</Text>
                    </View>
                  </View>
                </Card>
              );
            })
          )}
          <Text variant="caption" color={colors.faint} style={{ textTransform: 'none' }}>
            {tr('Raid rooms are normal chat rooms: they keep the card, party plan and conversation together.', 'レイドルームは通常のチャットルームです。カード・パーティ計画・会話をひとつに保ちます。')}
          </Text>

          <SectionTitle action={<Text variant="caption" color={colors.faint}>{visibleLobbies.length}</Text>}>
            {tr('Team Up board', 'Team Upボード')}
          </SectionTitle>
          <Card>
            <Text variant="caption" color={colors.muted} style={{ textTransform: 'none' }}>
              {relayReady
                ? tr('Open lobbies shared on this relay. Join takes you to the host room and copies their code.', 'このリレーで共有されているロビー。参加するとホストのルームを開き、コードをコピーします。')
                : tr('Local board only: the optional relay is not connected, so other devices cannot publish here yet.', 'ローカルボードのみ：任意のリレーが未接続のため、他の端末はまだ掲載できません。')}
            </Text>
            <Text variant="caption" color={colors.faint} style={{ textTransform: 'none' }}>
              {tr(
                'Blocking a host hides their rows on this device only; it does not remove the listing.',
                'ホストをブロックするとこの端末で行を隠すだけで、掲載は削除されません。',
              )}
            </Text>
            {visibleLobbies.length === 0 ? (
              <Text variant="small" color={colors.muted}>
                {lobbies.length > 0
                  ? tr('All open lobbies are hidden by your blocks on this device.', '募集中のロビーはすべて、この端末のブロックで非表示です。')
                  : tr('No open lobbies yet. Host one above with “List on Team Up board”.', 'まだロビーはありません。上でボード掲載をオンにしてホストしてください。')}
              </Text>
            ) : (
              visibleLobbies.map((lobby) => {
                const startsIn = Math.max(0, Math.floor((lobby.card.startsAt - now) / 60_000));
                return (
                  <View key={lobby.messageId} style={{ gap: 4, paddingVertical: 4 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                      <View style={{ flex: 1, gap: 1 }}>
                        <Text variant="small" style={{ fontWeight: '800' }} numberOfLines={1}>{lobby.card.bossName}</Text>
                        <Text variant="caption" color={colors.muted} style={{ textTransform: 'none' }} numberOfLines={1}>
                          {lobby.card.hostName || tr('Raid host', 'レイドホスト')} · {raidMembers(lobby.card).length}/{lobby.card.slots} · {startsIn === 0 ? tr('now', '今') : `${startsIn}m`}
                        </Text>
                      </View>
                      <Chip label={tr('Join', '参加')} onPress={() => void joinWith(lobby.roomCode, lobby.card.trainerCode)} />
                    </View>
                    <View style={{ flexDirection: 'row', gap: spacing.sm }}>
                      <Button
                        label={tr('Report', '通報')}
                        onPress={() => void reportLobby(lobby)}
                        variant="ghost"
                        style={{ flex: 1 }}
                      />
                      <Button
                        label={tr('Block host', 'ホストをブロック')}
                        onPress={() => void blockLobbyHost(lobby)}
                        variant="secondary"
                        style={{ flex: 1 }}
                      />
                    </View>
                  </View>
                );
              })
            )}
          </Card>
          {myListings.length > 0 ? (
            <Card>
              <Text variant="caption" color={colors.muted}>{tr('YOUR BOARD LISTINGS', 'あなたの掲載')}</Text>
              {myListings.map((listing) => {
                const card = listing.card?.kind === 'raid' ? listing.card : null;
                const roomCode = (card?.roomCode ?? '').toUpperCase();
                if (!card) return null;
                return (
                  <View key={listing.messageId} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                    <View style={{ flex: 1, gap: 1 }}>
                      <Text variant="small" style={{ fontWeight: '800' }} numberOfLines={1}>{card.bossName}</Text>
                      <Text variant="caption" color={colors.muted} style={{ textTransform: 'none' }} numberOfLines={1}>
                        {roomCode} · {raidMembers(card).length}/{card.slots}
                      </Text>
                    </View>
                    <Chip
                      label={busy ? tr('Removing…', '削除中…') : tr('Remove', '取り下げ')}
                      onPress={() => void withdrawBoard(roomCode)}
                    />
                  </View>
                );
              })}
              <Text variant="caption" color={colors.faint} style={{ textTransform: 'none' }}>
                {tr('These stay manageable after a reload. Withdrawing clears every copy of the listing.', '再読み込み後も管理できます。取り下げると同じ掲載のコピーをすべて削除します。')}
              </Text>
            </Card>
          ) : null}
        </>
      )}

      <SectionTitle
        action={
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
            <Text variant="caption" color={colors.faint}>{friends.length}</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={tr('Manage trainer network', 'トレーナーネットワークを管理')}
              onPress={() => openTab('more', { name: 'friends', key: `friends:${Date.now()}` })}
              style={{ minHeight: 44, justifyContent: 'center' }}
            >
              <Text variant="caption" color={colors.accent}>{tr('MANAGE', '管理')}</Text>
            </Pressable>
          </View>
        }
      >
        {tr('Raid circle', 'レイド仲間')}
      </SectionTitle>
      <Card>
        <Text variant="small" color={colors.muted}>
          {tr(
            'Trainer codes you keep after a raid live in the Trainer Network. Share your card, add a trainer and reopen a room from one place; nothing here is uploaded.',
            'レイド後に残すトレーナーコードはトレーナーネットワークにあります。カードの共有・追加・ルームを開く操作をひとつにまとめ、どこにもアップロードしません。',
          )}
        </Text>
        <Button
          label={tr('Open Trainer Network', 'トレーナーネットワークを開く')}
          onPress={() => openTab('more', { name: 'friends', key: `friends:${Date.now()}` })}
          variant="secondary"
        />
      </Card>

      <SectionTitle action={<Text variant="caption" color={colors.faint}>{recentRaids.length}</Text>}>
        {tr('Recent raids', '最近のレイド')}
      </SectionTitle>
      {recentRaids.length === 0 ? (
        <Card>
          <Text variant="small" color={colors.muted}>
            {tr('No raid cards yet. Host or join one above and it stays here as history.', 'レイドカードはまだありません。上でホスト・参加すると履歴として残ります。')}
          </Text>
        </Card>
      ) : (
        recentRaids.map((message) => {
          const card = message.card?.kind === 'raid' ? message.card : null;
          const room = rooms.find((entry) => entry.id === message.roomId);
          if (!card || !room) return null;
          return (
            <Card
              key={message.id}
              onPress={() => {
                selectRoom(room.id);
                openChatRoom(room);
              }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                <View style={{ flex: 1 }}>
                  <Text variant="small" style={{ fontWeight: '800' }} numberOfLines={1}>{card.bossName}</Text>
                  <Text variant="caption" color={colors.muted} style={{ textTransform: 'none' }} numberOfLines={1}>
                    {statusLabelFor(raidStatusOf(card), tr)} · {raidMembers(card).length}/{card.slots} · {room.name}
                  </Text>
                </View>
                <Text variant="mono" color={colors.accent}>{room.inviteCode}</Text>
              </View>
            </Card>
          );
        })
      )}

      <Callout tone="info" title={tr('No matchmaking queue', '自動マッチングなし')}>
        {tr(
          'This is a private lobby, not a public queue. Share the code with people you trust.',
          '公開キューではなくプライベートロビーです。信頼できる相手にコードを共有してください。',
        )}
      </Callout>
    </Screen>
  );
}
