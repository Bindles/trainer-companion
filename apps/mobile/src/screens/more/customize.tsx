import React from 'react';
import { View } from 'react-native';
import { useApp } from '../../store';
import { Card, Chip, SectionTitle, Segmented, SwitchControl, Text } from '../../components/ui';
import { CHAT_ACCENTS, CHAT_ROOM_KINDS, QUICK_REACTIONS, quickReactionLabel, type ChatBubble, type ChatDensity, type ChatRoomKind } from '../../chat/types';
import { chatPalette } from '../../chat/palette';
import { colors, radius, spacing } from '../../theme';

export function CustomizeTab() {
  const { settings, setSetting, tr, language } = useApp();
  const chat = settings.chat;
  const palette = chatPalette(chat.accent);
  const patch = (value: Partial<typeof chat>) => setSetting('chat', { ...chat, ...value });

  const toggleReaction = (emoji: string) => {
    const has = chat.quickReactions.includes(emoji);
    if (has && chat.quickReactions.length <= 1) return;
    patch({
      quickReactions: has
        ? chat.quickReactions.filter((entry) => entry !== emoji)
        : [...chat.quickReactions, emoji].slice(0, 6),
    });
  };

  return (
    <>
      <Card style={{ gap: spacing.sm }}>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <View style={{ flex: 1 }}>
            <Text variant="caption" color={palette.accent}>{tr('LIVE PREVIEW', 'ライブプレビュー')}</Text>
            <Text variant="heading">{tr('Your chat, your room.', 'あなたのチャット、あなたのルーム。')}</Text>
          </View>
          <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: palette.accent }} />
        </View>
        <View
          style={{
            backgroundColor: colors.surfaceAlt,
            borderRadius: radius.lg,
            padding: spacing.sm,
            gap: chat.density === 'compact' ? 5 : 9,
          }}
        >
          <View style={{ flexDirection: 'row', gap: 6, alignItems: 'flex-end' }}>
            {chat.showAvatars ? (
              <View
                style={{
                  width: 24,
                  height: 24,
                  borderRadius: 12,
                  backgroundColor: palette.soft,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Text variant="caption" color={palette.accent} style={{ textTransform: 'none', fontSize: 9 }}>RK</Text>
              </View>
            ) : (
              <View style={{ width: 24 }} />
            )}
            <View
              style={{
                maxWidth: '78%',
                backgroundColor: chat.bubble === 'glass' ? palette.soft : colors.surface,
                borderRadius: 13,
                borderTopLeftRadius: 4,
                borderWidth: 1,
                borderColor: chat.bubble === 'outline' ? palette.accent : colors.border,
                paddingHorizontal: spacing.sm,
                paddingVertical: chat.density === 'compact' ? 5 : 7,
              }}
            >
              <Text variant="caption" color={colors.muted} style={{ textTransform: 'none', fontSize: 9 }}>Rosa</Text>
              <Text variant="small">Two spots for the next lobby.</Text>
            </View>
          </View>
          <View style={{ flexDirection: 'row-reverse', gap: 6, alignItems: 'flex-end' }}>
            <View
              style={{
                maxWidth: '82%',
                backgroundColor: chat.bubble === 'outline' ? colors.surface : palette.soft,
                borderRadius: 13,
                borderTopRightRadius: 4,
                borderWidth: 1,
                borderColor: palette.accent,
                paddingHorizontal: spacing.sm,
                paddingVertical: chat.density === 'compact' ? 5 : 7,
                gap: 3,
              }}
            >
              <Text variant="caption" color={chat.bubble === 'glass' ? palette.accent : colors.ink} style={{ textTransform: 'none', fontSize: 9 }}>
                {tr('YOU', 'あなた')}
              </Text>
              <Text variant="small" color={chat.bubble === 'glass' ? palette.accent : colors.ink}>
                {tr('Joining from the team card.', 'チームカードから参加します。')}
              </Text>
              <View style={{ flexDirection: 'row', gap: 3 }}>
                {chat.quickReactions.slice(0, 3).map((emoji) => (
                  <Text key={emoji} variant="caption" style={{ textTransform: 'none', fontSize: 9 }}>{emoji}</Text>
                ))}
              </View>
            </View>
          </View>
          {chat.showPresence || chat.typingIndicators ? (
            <Text variant="caption" color={colors.faint} style={{ textTransform: 'none', fontSize: 9 }}>
              {chat.showPresence ? tr('3 here', '3人') : ''}
              {chat.showPresence && chat.typingIndicators ? ' · ' : ''}
              {chat.typingIndicators ? tr('Rosa is typing…', 'Rosaが入力中…') : ''}
            </Text>
          ) : null}
        </View>
        <Text variant="caption" color={colors.faint} style={{ textTransform: 'none' }}>
          {tr('This preview uses the same colours and spacing as the real rooms.', 'このプレビューは実際のルームと同じ色と間隔を使います。')}
        </Text>
      </Card>

      <SectionTitle>{tr('Chat accent', 'チャットアクセント')}</SectionTitle>
      <Card>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {CHAT_ACCENTS.map((entry) => (
            <Chip
              key={entry.id}
              label={language === 'ja' ? entry.ja : entry.en}
              selected={chat.accent === entry.id}
              onPress={() => patch({ accent: entry.id })}
              color={chatPalette(entry.id).accent}
            />
          ))}
        </View>
        <Text variant="small" color={colors.muted}>
          {tr('The accent colours your own messages, send button and presence dots. Room cards keep their own team, trade and poll colours.', 'アクセントは自分のメッセージ・送信ボタン・プレゼンスに使われます。ルームカードはチーム・交換・投票それぞれの色を使います。')}
        </Text>
      </Card>

      <SectionTitle>{tr('Bubble style', 'バブルスタイル')}</SectionTitle>
      <Segmented
        options={[
          { value: 'soft', label: tr('Soft', 'ソフト') },
          { value: 'glass', label: tr('Glass', 'グラス') },
          { value: 'outline', label: tr('Outline', 'アウトライン') },
        ]}
        value={chat.bubble}
        onChange={(value) => patch({ bubble: value as ChatBubble })}
      />

      <SectionTitle>{tr('Room density', 'ルームの密度')}</SectionTitle>
      <Segmented
        options={[
          { value: 'cozy', label: tr('Cozy', 'ゆったり') },
          { value: 'compact', label: tr('Compact', 'コンパクト') },
        ]}
        value={chat.density}
        onChange={(value) => patch({ density: value as ChatDensity })}
      />

      <SectionTitle>{tr('Chat behaviour', 'チャット動作')}</SectionTitle>
      <Card>
        <ToggleRow label={tr('Show avatars', 'アバターを表示')} value={chat.showAvatars} onChange={(value) => patch({ showAvatars: value })} />
        <ToggleRow label={tr('Show presence', 'プレゼンスを表示')} value={chat.showPresence} onChange={(value) => patch({ showPresence: value })} />
        <ToggleRow label={tr('Typing indicators', '入力中を表示')} value={chat.typingIndicators} onChange={(value) => patch({ typingIndicators: value })} />
        <ToggleRow label={tr('Delivery status line', '配信ステータス行')} value={chat.readReceipts} onChange={(value) => patch({ readReceipts: value })} />
        <ToggleRow label={tr('Enter sends on web', 'WebでEnter送信')} value={chat.sendOnEnter} onChange={(value) => patch({ sendOnEnter: value })} />
        <ToggleRow label={tr('Subtle haptics on send', '送信時に軽い振動')} value={chat.haptics} onChange={(value) => patch({ haptics: value })} />
        <Text variant="caption" color={colors.faint} style={{ textTransform: 'none' }}>
          {tr('The delivery line shows whether a message is saved locally or relayed live; it is not a remote read receipt. Haptics only fire on native devices.', '配信行はローカル保存かライブ配信かを示すもので、相手の既読表示ではありません。振動はネイティブ端末のみです。')}
        </Text>
      </Card>

      <SectionTitle>{tr('Quick reactions', 'クイックリアクション')}</SectionTitle>
      <Card>
        <Text variant="small" color={colors.muted}>
          {tr('Choose up to six. These appear on every message action sheet.', '最大6つまで。すべてのメッセージ操作に表示されます。')}
        </Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 5 }}>
          {QUICK_REACTIONS.map((emoji) => (
            <Chip
              key={emoji}
              label={emoji}
              accessibilityLabel={quickReactionLabel(emoji, tr)}
              selected={chat.quickReactions.includes(emoji)}
              onPress={() => toggleReaction(emoji)}
              color={palette.accent}
            />
          ))}
        </View>
      </Card>

      <SectionTitle>{tr('New room defaults', '新しいルームの既定値')}</SectionTitle>
      <Card>
        <Text variant="caption" color={colors.muted}>{tr('ROOM TYPE', 'ルーム種類')}</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 5 }}>
          {CHAT_ROOM_KINDS.map((entry) => (
            <Chip
              key={entry.id}
              label={`${entry.icon} ${language === 'ja' ? entry.ja : entry.en}`}
              selected={chat.defaultRoomKind === entry.id}
              onPress={() => patch({ defaultRoomKind: entry.id as ChatRoomKind })}
              color={palette.accent}
            />
          ))}
        </View>
        <Text variant="caption" color={colors.muted}>{tr('RAID TEAM SLOTS', 'レイドチーム枠')}</Text>
        <View style={{ flexDirection: 'row', gap: 5 }}>
          {[3, 5, 6].map((value) => (
            <Chip
              key={value}
              label={String(value)}
              selected={chat.defaultRaidSlots === value}
              onPress={() => patch({ defaultRaidSlots: value })}
              color={palette.accent}
            />
          ))}
        </View>
        <Text variant="caption" color={colors.muted}>{tr('RAID START', 'レイド開始')}</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 5 }}>
          {[0, 15, 30, 60].map((value) => (
            <Chip
              key={value}
              label={value === 0 ? tr('Now', '今') : `${value}m`}
              selected={chat.defaultStartMinutes === value}
              onPress={() => patch({ defaultStartMinutes: value })}
              color={palette.accent}
            />
          ))}
        </View>
        <Text variant="caption" color={colors.faint} style={{ textTransform: 'none' }}>
          {tr('The room composer starts with these values. You can still change each card before sending.', 'ルーム作成時はこの値で始まり、送信前に各カードを変更できます。')}
        </Text>
      </Card>
    </>
  );
}

function ToggleRow({
  label,
  value,
  onChange,
}: {
  label: string;
  value: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 38 }}>
      <Text variant="small" style={{ flex: 1 }}>{label}</Text>
      <SwitchControl
        value={value}
        onValueChange={onChange}
        accessibilityLabel={label}
        trackColor={{ true: colors.accent, false: colors.border }}
        thumbColor="#FFFFFF"
      />
    </View>
  );
}
