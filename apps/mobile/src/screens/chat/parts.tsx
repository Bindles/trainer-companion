import React from 'react';
import { Pressable, View } from 'react-native';
import { Card, Chip, Text } from '../../components/ui';
import { colors, radius, spacing } from '../../theme';
import {
  chatWhen,
  messagePreview,
  raidMembers,
  raidReadyCount,
  raidStatusOf,
  type ChatBubble,
  type ChatCard,
  type ChatDensity,
  type ChatMessage,
  type ChatRoom,
  type RaidStatus,
} from '../../chat/types';
import { roomPreview } from '../../chat/flows';
import { chatPalette, initialsForName } from '../../chat/palette';
import type { ChatPalette } from '../../chat/types';
import { copyText } from '../../platform/clipboard';
import { useApp } from '../../store';

export function ChatAvatar({
  name,
  accent,
  size = 34,
}: {
  name: string;
  accent: ChatRoom['accent'];
  size?: number;
}) {
  const palette = chatPalette(accent);
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: palette.soft,
        borderWidth: 1,
        borderColor: palette.accent,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Text
        variant="caption"
        color={palette.accent}
        style={{ textTransform: 'none', fontWeight: '800', fontSize: Math.max(9, size * 0.3) }}
      >
        {initialsForName(name)}
      </Text>
    </View>
  );
}

export function RoomGlyph({
  icon,
  accent,
  size = 42,
}: {
  icon: string;
  accent: ChatRoom['accent'];
  size?: number;
}) {
  const palette = chatPalette(accent);
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: 14,
        backgroundColor: palette.soft,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Text variant="heading" color={palette.accent} style={{ fontSize: size * 0.42 }}>
        {icon}
      </Text>
    </View>
  );
}

export function RoomRow({
  room,
  latest,
  unread,
  now,
  onPress,
  tr,
}: {
  room: ChatRoom;
  latest: ChatMessage | null;
  unread: number;
  now: number;
  onPress: () => void;
  tr: (en: string, ja: string) => string;
}) {
  const palette = chatPalette(room.accent);
  const preview = roomPreview(latest, {
    removed: tr('Message removed', 'メッセージ削除済み'),
    empty: tr('Open the room and start the conversation.', 'ルームを開いて会話を始めましょう。'),
  });
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={tr(
        `${room.name}, ${unread} unread, ${preview}`,
        `${room.name}、未読${unread}件、${preview}`,
      )}
      onPress={onPress}
      style={({ pressed }) => [
        {
          flexDirection: 'row',
          gap: spacing.sm,
          alignItems: 'center',
          paddingVertical: spacing.sm,
          opacity: pressed ? 0.72 : 1,
        },
      ]}
    >
      <RoomGlyph icon={room.icon} accent={room.accent} />
      <View style={{ flex: 1, gap: 2 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
          <Text variant="small" numberOfLines={1} style={{ fontWeight: '800', flex: 1 }}>
            {room.name}
          </Text>
          {room.pinned ? (
            <Text variant="caption" color={palette.accent} style={{ textTransform: 'none' }}>
              PIN
            </Text>
          ) : null}
          {room.muted ? (
            <Text variant="caption" color={colors.faint} style={{ textTransform: 'none' }}>
              MUTE
            </Text>
          ) : null}
        </View>
        <Text variant="caption" color={colors.muted} numberOfLines={1} style={{ textTransform: 'none' }}>
          {latest?.kind === 'system' ? latest.body : preview}
        </Text>
      </View>
      <View style={{ alignItems: 'flex-end', gap: 5 }}>
        <Text variant="caption" color={unread > 0 ? palette.accent : colors.faint} style={{ textTransform: 'none' }}>
          {latest ? chatWhen(latest.createdAt, now) : ''}
        </Text>
        {unread > 0 && !room.muted ? (
          <View
            style={{
              minWidth: 20,
              height: 20,
              borderRadius: 10,
              paddingHorizontal: 5,
              backgroundColor: palette.accent,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Text variant="caption" color="#FFFFFF" style={{ textTransform: 'none', fontWeight: '800' }}>
              {unread > 9 ? '9+' : unread}
            </Text>
          </View>
        ) : null}
      </View>
    </Pressable>
  );
}

export function LivePill({
  status,
  peers,
  tr,
  dark = true,
}: {
  status: 'off' | 'local' | 'connecting' | 'cloud';
  peers: number;
  tr: (en: string, ja: string) => string;
  dark?: boolean;
}) {
  const online = status === 'cloud' || status === 'local';
  const color = status === 'cloud'
    ? dark ? colors.neon : colors.accent
    : status === 'local'
      ? colors.gold
      : dark ? colors.nightMuted : colors.muted;
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        backgroundColor: dark ? colors.glass : colors.surfaceAlt,
        borderWidth: 1,
        borderColor: dark ? colors.nightBorder : colors.border,
        borderRadius: radius.pill,
        paddingHorizontal: 9,
        paddingVertical: 4,
      }}
    >
      <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: color }} />
      <Text variant="caption" color={dark ? colors.nightText : colors.ink} style={{ textTransform: 'none', fontSize: 10 }}>
        {online
          ? tr(`LIVE · ${peers + 1}`, `ライブ · ${peers + 1}`)
          : status === 'connecting'
            ? tr('CONNECTING', '接続中')
            : tr('LOCAL ONLY', 'ローカルのみ')}
      </Text>
    </View>
  );
}

function formatTrainerCode(code: string): string {
  return code.replace(/(\d{4})(?=\d)/g, '$1 ');
}

function CardFrame({ children, palette }: { children: React.ReactNode; palette: ChatPalette }) {
  return (
    <View
      style={{
        borderRadius: radius.md,
        borderWidth: 1,
        borderColor: palette.accent,
        backgroundColor: colors.surface,
        padding: spacing.sm,
        gap: 6,
        marginTop: 4,
      }}
    >
      {children}
    </View>
  );
}

export function ChatCardView({
  card,
  now,
  tr,
  authorId,
  viewerId,
  onJoin,
  onVote,
  onTradeStatus,
  onReady,
  onRaidStatus,
  onSaveHost,
  onThank,
}: {
  card: ChatCard;
  now: number;
  tr: (en: string, ja: string) => string;
  authorId: string;
  viewerId: string;
  onJoin?: () => void;
  onVote?: (optionId: string) => void;
  onTradeStatus?: (status: 'open' | 'reserved' | 'done') => void;
  onReady?: () => void;
  onRaidStatus?: (status: RaidStatus) => void;
  onSaveHost?: () => void;
  onThank?: () => void;
}) {
  const { showNotice } = useApp();
  if (card.kind === 'raid') {
    const palette = chatPalette('moss');
    const members = raidMembers(card);
    const joined = members.some((member) => member.id === viewerId) || card.joined.includes(viewerId);
    const self = members.find((member) => member.id === viewerId) ?? null;
    const readyCount = raidReadyCount(card);
    const slots = Math.max(0, card.slots - members.length);
    const full = slots === 0;
    const status = raidStatusOf(card);
    const isHost = authorId === viewerId;
    const start = new Date(card.startsAt);
    const statusLabel =
      status === 'open' ? tr('OPEN', '募集中') : status === 'started' ? tr('RAIDING', 'レイド中') : tr('COMPLETE', '完了');
    const statusColor = status === 'open' ? palette.accent : status === 'started' ? colors.warn : colors.muted;
    return (
      <CardFrame palette={palette}>
        <View style={{ flexDirection: 'row', gap: 4, alignItems: 'center' }}>
          <Text variant="caption" color={palette.accent} style={{ flex: 1 }}>
            {tr('RAID TEAM', 'レイドチーム')}
          </Text>
          <Text variant="caption" color={statusColor} style={{ textTransform: 'none' }}>
            {statusLabel}
          </Text>
          {status === 'open' ? (
            <Text variant="caption" color={full ? colors.warn : colors.muted} style={{ textTransform: 'none' }}>
              {full ? tr('FULL', '満員') : `${slots} ${tr('spots left', '枠')}`}
            </Text>
          ) : null}
        </View>
        <Text variant="heading" color={colors.ink}>{card.bossName}</Text>
        {card.partyId ? (
          <Text variant="caption" color={palette.accent} style={{ textTransform: 'none' }}>
            {card.partyName
              ? tr(`Saved party · ${card.partyName}`, `保存パーティ · ${card.partyName}`)
              : tr('Saved party linked', '保存パーティをリンク済み')}
          </Text>
        ) : null}
        <Text variant="caption" color={colors.muted} style={{ textTransform: 'none' }}>
          {start.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} · {card.slots} {tr('slots', '枠')}
          {card.remote ? ` · ${tr('remote', 'リモート')}` : ''}
          {card.note ? ` · ${card.note}` : ''}
        </Text>
        {card.hostName || card.trainerCode ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            {card.hostName ? (
              <Text variant="caption" color={colors.muted} style={{ textTransform: 'none' }}>
                {tr('HOST', 'ホスト')} {card.hostName}
              </Text>
            ) : null}
            {card.trainerCode ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={tr('Copy trainer code', 'トレーナーコードをコピー')}
                onPress={() => {
                  void copyText(card.trainerCode!).then((ok) => {
                    showNotice(
                      ok
                        ? tr(`Trainer code ${formatTrainerCode(card.trainerCode!)} copied.`, `トレーナーコード ${formatTrainerCode(card.trainerCode!)} をコピーしました。`)
                        : tr('Clipboard unavailable.', 'クリップボードを使えません。'),
                      ok ? 'success' : 'warning',
                    );
                  });
                }}
                style={{ backgroundColor: palette.soft, borderRadius: radius.sm, paddingHorizontal: 6, paddingVertical: 3 }}
              >
                <Text variant="mono" color={palette.accent} style={{ fontSize: 11 }}>
                  {formatTrainerCode(card.trainerCode)} · {tr('copy', 'コピー')}
                </Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}
        {members.length > 0 ? (
          <View style={{ flexDirection: 'row', gap: 3, flexWrap: 'wrap' }}>
            {members.slice(0, 8).map((member) => (
              <View
                key={member.id}
                style={{
                  backgroundColor: member.ready ? palette.accent : palette.soft,
                  borderRadius: radius.sm,
                  paddingHorizontal: 6,
                  paddingVertical: 3,
                }}
              >
                <Text
                  variant="caption"
                  color={member.ready ? palette.ink : palette.accent}
                  style={{ textTransform: 'none', fontSize: 10 }}
                >
                  {member.id === viewerId ? tr('You', 'あなた') : member.name || tr('Trainer', 'トレーナー')}
                  {member.ready ? ' ✓' : ''}
                </Text>
              </View>
            ))}
            {members.length > 8 ? (
              <Text variant="caption" color={colors.muted} style={{ textTransform: 'none', fontSize: 10 }}>
                +{members.length - 8}
              </Text>
            ) : null}
          </View>
        ) : null}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
          {Array.from({ length: card.slots }, (_, index) => (
            <View
              key={index}
              style={{
                width: 9,
                height: 9,
                borderRadius: 5,
                backgroundColor: index < members.length ? palette.accent : colors.border,
              }}
            />
          ))}
          <Text variant="caption" color={colors.muted} style={{ textTransform: 'none', marginLeft: 4 }}>
            {members.length}/{card.slots}
            {readyCount > 0 ? ` · ${readyCount} ✓` : ''}
          </Text>
        </View>
        {onJoin ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              joined
                ? tr('Leave raid team', 'レイドチームを退出')
                : full
                  ? tr('Raid team is full', 'レイドチームは満員です')
                  : tr('Join raid team', 'レイドチームに参加')
            }
            accessibilityState={{ disabled: full && !joined }}
            disabled={full && !joined}
            onPress={onJoin}
            style={({ pressed }) => ({
              borderRadius: radius.sm,
              backgroundColor: joined ? palette.soft : full ? colors.surfaceAlt : palette.accent,
              paddingVertical: 7,
              alignItems: 'center',
              opacity: full && !joined ? 0.75 : pressed ? 0.75 : 1,
            })}
          >
            <Text
              variant="small"
              color={joined ? palette.accent : full ? colors.muted : palette.ink}
              style={{ fontWeight: '800' }}
            >
              {joined ? tr('Leave team', 'チームを退出') : full ? tr('Team full', '満員') : tr('Join team', 'チームに参加')}
            </Text>
          </Pressable>
        ) : null}
        {joined && status !== 'done' ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={self?.ready ? tr('Not ready', '準備できていない') : tr('Mark ready', '準備OKにする')}
            onPress={onReady}
            style={({ pressed }) => ({
              borderRadius: radius.sm,
              backgroundColor: self?.ready ? palette.accent : colors.surfaceAlt,
              paddingVertical: 7,
              alignItems: 'center',
              opacity: pressed ? 0.75 : 1,
            })}
          >
            <Text variant="small" color={self?.ready ? palette.ink : colors.ink} style={{ fontWeight: '800' }}>
              {self?.ready ? tr('Ready ✓', '準備 ✓') : tr('I’m ready', '準備OK')}
            </Text>
          </Pressable>
        ) : null}
        {isHost && status !== 'done' ? (
          <View style={{ flexDirection: 'row', gap: 4 }}>
            <Chip
              label={status === 'open' ? tr('Start the raid', 'レイド開始') : tr('Mark complete', '完了にする')}
              onPress={() => onRaidStatus?.(status === 'open' ? 'started' : 'done')}
              color={palette.accent}
            />
          </View>
        ) : null}
        {status === 'done' ? (
          <View style={{ flexDirection: 'row', gap: 4, flexWrap: 'wrap' }}>
            <Chip label={tr('Thanks, all', 'みんなありがとう')} onPress={onThank} color={palette.accent} />
            {card.trainerCode && !isHost ? (
              <Chip label={tr('Save host', 'ホストを保存')} onPress={onSaveHost} />
            ) : null}
          </View>
        ) : null}
      </CardFrame>
    );
  }

  if (card.kind === 'trade') {
    const palette = chatPalette('gold');
    const statusColor = card.status === 'open' ? palette.accent : card.status === 'reserved' ? colors.warn : colors.muted;
    return (
      <CardFrame palette={palette}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
          <Text variant="caption" color={palette.accent} style={{ flex: 1 }}>
            {tr('TRADE BOARD', '交換ボード')}
          </Text>
          <Text variant="caption" color={statusColor} style={{ textTransform: 'uppercase' }}>
            {card.status}
          </Text>
        </View>
        <View style={{ flexDirection: 'row', gap: spacing.xs, flexWrap: 'wrap' }}>
          {card.offering.map((item) => (
            <View key={`offer-${item}`} style={{ backgroundColor: palette.soft, borderRadius: radius.sm, paddingHorizontal: 6, paddingVertical: 3 }}>
              <Text variant="caption" color={palette.accent} style={{ textTransform: 'none' }}>{item}</Text>
            </View>
          ))}
          <Text variant="caption" color={colors.muted}>→</Text>
          {card.seeking.map((item) => (
            <View key={`seek-${item}`} style={{ backgroundColor: colors.surfaceAlt, borderRadius: radius.sm, paddingHorizontal: 6, paddingVertical: 3 }}>
              <Text variant="caption" color={colors.ink} style={{ textTransform: 'none' }}>{item}</Text>
            </View>
          ))}
        </View>
        {card.note ? <Text variant="small" color={colors.muted}>{card.note}</Text> : null}
        {onTradeStatus && authorId === viewerId ? (
          <View style={{ flexDirection: 'row', gap: 4 }}>
            {(['open', 'reserved', 'done'] as const).map((status) => (
              <Chip
                key={status}
                label={status}
                selected={card.status === status}
                onPress={() => onTradeStatus(status)}
                color={palette.accent}
              />
            ))}
          </View>
        ) : null}
      </CardFrame>
    );
  }

  const palette = chatPalette('violet');
  const total = Math.max(1, card.options.reduce((sum, option) => sum + option.votes.length, 0));
  return (
    <CardFrame palette={palette}>
      <Text variant="caption" color={palette.accent}>{tr('POLL', '投票')}</Text>
      <Text variant="heading">{card.question}</Text>
      {card.options.map((option) => {
        const percent = Math.round((option.votes.length / total) * 100);
        const voted = option.votes.includes(viewerId);
        return (
          <Pressable
            key={option.id}
            accessibilityRole="button"
            accessibilityLabel={`${option.label}, ${percent}%`}
            onPress={() => onVote?.(option.id)}
            style={({ pressed }) => ({
              borderRadius: radius.sm,
              backgroundColor: voted ? palette.soft : colors.surfaceAlt,
              padding: 6,
              gap: 4,
              opacity: pressed ? 0.72 : 1,
            })}
          >
            <View style={{ flexDirection: 'row', gap: 4 }}>
              <Text variant="small" style={{ flex: 1, fontWeight: voted ? '800' : '500' }}>{option.label}</Text>
              <Text variant="caption" color={palette.accent} style={{ textTransform: 'none' }}>{percent}%</Text>
            </View>
            <View style={{ height: 4, borderRadius: 2, backgroundColor: colors.border, overflow: 'hidden' }}>
              <View style={{ width: `${percent}%`, height: '100%', backgroundColor: palette.accent }} />
            </View>
          </Pressable>
        );
      })}
    </CardFrame>
  );
}

export const MessageBubble = React.memo(function MessageBubble({
  message,
  reply,
  own,
  viewerId,
  palette,
  bubble,
  density,
  now,
  tr,
  showAvatar,
  onOpenActions,
  onReact,
  onJoin,
  onVote,
  onTradeStatus,
  onReady,
  onRaidStatus,
  onSaveHost,
  onThank,
}: {
  message: ChatMessage;
  reply: ChatMessage | null;
  own: boolean;
  viewerId: string;
  palette: ChatPalette;
  bubble: ChatBubble;
  density: ChatDensity;
  now: number;
  tr: (en: string, ja: string) => string;
  showAvatar: boolean;
  onOpenActions: () => void;
  onReact: (emoji: string) => void;
  onJoin?: () => void;
  onVote?: (optionId: string) => void;
  onTradeStatus?: (status: 'open' | 'reserved' | 'done') => void;
  onReady?: () => void;
  onRaidStatus?: (status: RaidStatus) => void;
  onSaveHost?: () => void;
  onThank?: () => void;
}) {
  if (message.kind === 'system') {
    return (
      <View style={{ alignItems: 'center', paddingVertical: 4 }}>
        <View style={{ backgroundColor: colors.surfaceAlt, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 5 }}>
          <Text variant="caption" color={colors.muted} align="center" style={{ textTransform: 'none' }}>
            {message.body}
          </Text>
        </View>
      </View>
    );
  }

  const paletteSoft =
    bubble === 'glass'
      ? palette.soft
      : bubble === 'outline'
        ? colors.surface
        : own
          ? palette.soft
          : colors.surface;
  const border = bubble === 'outline' ? palette.accent : own ? palette.accent : colors.border;
  const bubbleText = bubble === 'glass' && own ? palette.accent : colors.ink;
  const sample = message.authorId.startsWith('sample:');
  const actionLabel = `${message.authorName}: ${
    message.deletedAt ? tr('message removed', '削除済みメッセージ') : messagePreview(message)
  }`;
  return (
    <View
      style={{
        flexDirection: own ? 'row-reverse' : 'row',
        gap: spacing.sm,
        alignItems: 'flex-end',
      }}
    >
      {showAvatar ? (
        <ChatAvatar name={message.authorName} accent={message.authorAccent} size={28} />
      ) : (
        <View style={{ width: 28 }} />
      )}
      <View style={{ flex: 1, maxWidth: '86%', alignItems: own ? 'flex-end' : 'flex-start', gap: 3 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, maxWidth: '100%' }}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={actionLabel}
            onLongPress={onOpenActions}
            onPress={onOpenActions}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 4, flexShrink: 1 }}
          >
            <Text variant="caption" color={own ? palette.accent : colors.muted} numberOfLines={1} style={{ textTransform: 'none', flexShrink: 1 }}>
              {own ? tr('You', 'あなた') : message.authorName}
            </Text>
            {sample ? (
              <Text variant="caption" color={colors.faint} style={{ textTransform: 'none', fontSize: 9 }}>
                {tr('sample', 'サンプル')}
              </Text>
            ) : null}
            <Text variant="caption" color={colors.faint} style={{ textTransform: 'none', fontSize: 9 }}>
              {chatWhen(message.createdAt, now)}
            </Text>
            {message.editedAt ? (
              <Text variant="caption" color={colors.faint} style={{ textTransform: 'none', fontSize: 9 }}>
                {tr('edited', '編集済み')}
              </Text>
            ) : null}
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={tr('Message actions', 'メッセージ操作')}
            onPress={onOpenActions}
            hitSlop={8}
            style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginVertical: -14 }}
          >
            <Text variant="caption" color={colors.faint} style={{ textTransform: 'none', fontSize: 14 }}>
              ⋯
            </Text>
          </Pressable>
        </View>
        {reply ? (
          <View style={{ borderLeftWidth: 2, borderLeftColor: palette.accent, paddingLeft: 6, maxWidth: '100%' }}>
            <Text variant="caption" color={colors.muted} numberOfLines={2} style={{ textTransform: 'none' }}>
              {reply.authorName}: {reply.deletedAt ? tr('message removed', '削除済み') : reply.body || tr('card', 'カード')}
            </Text>
          </View>
        ) : null}
        <View
          style={{
            backgroundColor: message.deletedAt ? colors.surfaceAlt : paletteSoft,
            borderWidth: 1,
            borderColor: border,
            borderRadius: 15,
            borderTopLeftRadius: own ? 15 : 5,
            borderTopRightRadius: own ? 5 : 15,
            paddingHorizontal: spacing.sm,
            paddingVertical: density === 'compact' ? 5 : 7,
            gap: density === 'compact' ? 2 : 4,
            maxWidth: '100%',
            opacity: message.deletedAt ? 0.65 : 1,
          }}
        >
          {message.deletedAt ? (
            <Text variant="small" color={colors.muted} style={{ fontStyle: 'italic' }}>
              {tr('Message removed', 'メッセージを削除しました')}
            </Text>
          ) : message.body ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={actionLabel}
              onLongPress={onOpenActions}
              onPress={onOpenActions}
            >
              <Text variant="body" color={bubbleText}>{message.body}</Text>
            </Pressable>
          ) : null}
          {message.card ? (
            <ChatCardView
              card={message.card}
              now={now}
              tr={tr}
              authorId={message.authorId}
              viewerId={viewerId}
              onJoin={onJoin}
              onVote={onVote}
              onTradeStatus={onTradeStatus}
              onReady={onReady}
              onRaidStatus={onRaidStatus}
              onSaveHost={onSaveHost}
              onThank={onThank}
            />
          ) : null}
        </View>
        {message.reactions.length > 0 ? (
          <View style={{ flexDirection: 'row', gap: 3, flexWrap: 'wrap' }}>
            {message.reactions.map((reaction) => (
              <Pressable
                key={reaction.emoji}
                accessibilityRole="button"
                accessibilityLabel={`${reaction.emoji} ${reaction.userIds.length}`}
                onPress={() => onReact(reaction.emoji)}
                style={{ backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.pill, paddingHorizontal: 6, paddingVertical: 2 }}
              >
                <Text variant="caption" style={{ textTransform: 'none', fontSize: 10 }}>
                  {reaction.emoji} {reaction.userIds.length}
                </Text>
              </Pressable>
            ))}
          </View>
        ) : null}
      </View>
    </View>
  );
});
