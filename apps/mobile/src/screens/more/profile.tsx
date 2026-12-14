import React, { useEffect } from 'react';
import { Platform, Pressable, View } from 'react-native';
import type { TypeName } from '@pt/engine';
import { useApp } from '../../store';
import { useAuth } from '../../auth/AuthProvider';
import { accountHandle, providerLabel } from '../../auth/helpers';
import { AuroraField } from '../../components/account';
import { Button, Card, Chip, Input, SectionTitle, Text } from '../../components/ui';
import { copyText } from '../../platform/clipboard';
import { downloadText } from '../../platform/download';
import { shareText } from '../../platform/share';
import { shareFile } from '../../platform/share-file';
import { SHARE_FILE_TYPES } from '../../platform/file-types';
import { trainerCardText } from '../../friends';
import { trainerCardSvg } from '../../share-card';
import { CHAT_ACCENTS } from '../../chat/types';
import { chatPalette } from '../../chat/palette';
import { useNav } from '../../navigation';
import { formatDate } from '../../format';
import { nextMeetup } from '../../meetups';
import { colors, spacing, typeColors, typeName } from '../../theme';
import { ChatAvatar } from '../chat/parts';

const TYPES: TypeName[] = [
  'normal', 'fire', 'water', 'electric', 'grass', 'ice', 'fighting', 'poison',
  'ground', 'flying', 'psychic', 'bug', 'rock', 'ghost', 'dragon', 'dark',
  'steel', 'fairy',
];

const TEAMS = [
  { id: 'mystic', en: 'Mystic', ja: 'ミスティック', color: '#2C5C8A' },
  { id: 'valor', en: 'Valor', ja: 'ヴァーラー', color: '#B23A2E' },
  { id: 'instinct', en: 'Instinct', ja: 'インスティンクト', color: '#9A6B00' },
  { id: 'none', en: 'No team', ja: 'チームなし', color: colors.muted },
] as const;

export function ProfileTab() {
  const { settings, setSetting, tr, language, now, showNotice } = useApp();
  const { profile } = useAuth();
  const { openAccount, push } = useNav();
  const nextPlan = nextMeetup(settings.meetups, now);
  const local = settings.profile;
  const palette = chatPalette(local.avatarAccent);
  const team = TEAMS.find((entry) => entry.id === local.team) ?? TEAMS[3];
  const patch = (value: Partial<typeof local>) => setSetting('profile', { ...local, ...value });

  const shareTrainerCard = async () => {
    const svg = trainerCardSvg(local, language);
    if (Platform.OS === 'web' && downloadText('trainer-card.svg', svg, SHARE_FILE_TYPES.svg.mimeType)) {
      showNotice(tr('Trainer card downloaded as an SVG.', 'トレーナーカードをSVGで書き出しました。'), 'success');
      return;
    }
    const sharedFile = await shareFile('trainer-card.svg', svg, 'svg');
    if (sharedFile) {
      showNotice(
        tr('Trainer card file opened in the share sheet.', 'トレーナーカードのファイルを共有シートで開きました。'),
        'success',
      );
      return;
    }
    const shared = await shareText(trainerCardText(local, language));
    showNotice(
      shared
        ? tr('Trainer card shared as text; file sharing is unavailable here.', 'トレーナーカードをテキストで共有しました。この環境ではファイル共有を利用できません。')
        : tr('Sharing is unavailable on this device.', 'この端末では共有できません。'),
      shared ? 'info' : 'warning',
    );
  };

  useEffect(() => {
    if (!profile) return;
    const next = { ...local };
    if (!next.displayName.trim() || next.displayName.trim() === 'Local Trainer') {
      if (profile.name.trim()) next.displayName = profile.name.trim();
    }
    if (!next.handle.trim() || next.handle.trim() === 'local.trainer') {
      next.handle = accountHandle(profile);
    }
    if (next.displayName !== local.displayName || next.handle !== local.handle) {
      setSetting('profile', next);
    }
    // Only adopt account defaults; any local edit after that stays put.
  }, [local, profile, setSetting]);

  return (
    <>
      <Card style={{ backgroundColor: colors.night, borderColor: colors.nightBorder, overflow: 'hidden', padding: spacing.lg }}>
        <AuroraField muted />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
          <ChatAvatar name={local.displayName} accent={local.avatarAccent} size={58} />
          <View style={{ flex: 1, gap: 2 }}>
            <Text variant="caption" color={colors.neonSoft} style={{ textTransform: 'none', letterSpacing: 1 }}>
              {tr('TRAINER PROFILE', 'トレーナープロフィール')}
            </Text>
            <Text variant="title" color={colors.nightText} numberOfLines={1}>
              {local.displayName || tr('Local Trainer', 'ローカルトレーナー')}
            </Text>
            <Text variant="small" color={colors.nightMuted} numberOfLines={1}>
              @{local.handle || 'local.trainer'} · L{local.level} · {language === 'ja' ? team.ja : team.en}
            </Text>
          </View>
          <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: palette.accent }} />
        </View>
        <Text variant="small" color={colors.nightMuted} numberOfLines={2}>
          {local.bio || tr('Add a line about your raids, trades or favourite hunt.', 'レイド・交換・お気に入りの狩りについて一言。')}
        </Text>
        <View style={{ flexDirection: 'row', gap: 5, flexWrap: 'wrap' }}>
          <Text variant="caption" color={colors.neonSoft} style={{ textTransform: 'none' }}>
            {typeName(language, local.favouriteType)}
          </Text>
          <Text variant="caption" color={colors.neonSoft} style={{ textTransform: 'none' }}>
            · {tr('saved locally', 'ローカル保存')}
          </Text>
          {profile ? (
            <Text variant="caption" color={colors.neonSoft} style={{ textTransform: 'none' }}>
              · {tr('account linked', 'アカウント連携済み')}
            </Text>
          ) : null}
        </View>
      </Card>

      <Card
        onPress={openAccount}
        accessibilityLabel={tr('Account and dashboard', 'アカウントとダッシュボード')}
        style={{ borderColor: profile ? colors.accent : colors.border }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: profile ? colors.accent : colors.faint }} />
          <View style={{ flex: 1 }}>
            <Text variant="small" style={{ fontWeight: '700' }}>
              {profile ? tr('Optional account connected', '任意アカウント連携済み') : tr('Optional account', '任意アカウント')}
            </Text>
            <Text variant="caption" color={colors.muted} style={{ textTransform: 'none' }}>
              {profile
                ? `${providerLabel(profile.provider)} · ${profile.email ?? accountHandle(profile)}`
                : tr('Google, Apple or GitHub. Your local profile works without it.', 'Google・Apple・GitHub。ローカルプロフィールはアカウントなしで使えます。')}
            </Text>
          </View>
          <Text variant="heading" color={colors.faint}>›</Text>
        </View>
      </Card>

      <SectionTitle>{tr('Trainer card', 'トレーナーカード')}</SectionTitle>
      <Card>
        <Input
          label={tr('Display name', '表示名')}
          value={local.displayName}
          onChangeText={(value) => patch({ displayName: value })}
          maxLength={28}
          placeholder={tr('Local Trainer', 'ローカルトレーナー')}
        />
        <Input
          label={tr('Handle', 'ハンドル')}
          value={local.handle}
          onChangeText={(value) => patch({ handle: value.replace(/^@/, '').replace(/\s+/g, '') })}
          maxLength={24}
          autoCapitalize="none"
          placeholder="local.trainer"
        />
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          <View style={{ flex: 1 }}>
            <Input
              label={tr('Trainer code', 'トレーナーコード')}
              value={local.trainerCode}
              onChangeText={(value) => patch({ trainerCode: value.replace(/\D/g, '') })}
              keyboardType="number-pad"
              maxLength={12}
              placeholder="1234 5678 9012"
            />
          </View>
          <View style={{ width: 104, gap: 4 }}>
            <Text variant="caption" color={colors.muted}>{tr('Level', 'レベル')}</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: colors.border, borderRadius: 10 }}>
              <Pressable accessibilityRole="button" accessibilityLabel={tr('Lower level', 'レベルを下げる')} onPress={() => patch({ level: Math.max(1, local.level - 1) })} hitSlop={6} style={{ width: 28, minHeight: 24, alignItems: 'center', justifyContent: 'center' }}>
                <Text variant="heading" color={colors.accent}>−</Text>
              </Pressable>
              <Text variant="mono" style={{ flex: 1, textAlign: 'center' }}>{local.level}</Text>
              <Pressable accessibilityRole="button" accessibilityLabel={tr('Raise level', 'レベルを上げる')} onPress={() => patch({ level: Math.min(80, local.level + 1) })} hitSlop={6} style={{ width: 28, minHeight: 24, alignItems: 'center', justifyContent: 'center' }}>
                <Text variant="heading" color={colors.accent}>+</Text>
              </Pressable>
            </View>
          </View>
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
          <Button
            label={tr('Copy trainer code', 'トレーナーコードをコピー')}
            variant="secondary"
            disabled={local.trainerCode.length !== 12}
            style={{ flexGrow: 1, minWidth: 150 }}
            onPress={() => {
              void copyText(local.trainerCode).then((ok) => {
                showNotice(
                  ok
                    ? tr('Trainer code copied. Paste it in Pokémon GO or a raid invite.', 'トレーナーコードをコピーしました。Pokémon GOやレイド招待に貼り付けられます。')
                    : tr('Clipboard unavailable.', 'クリップボードを使えません。'),
                  ok ? 'success' : 'warning',
                );
              });
            }}
          />
          <Button
            label={tr('Share trainer card', 'トレーナーカードを共有')}
            variant="secondary"
            style={{ flexGrow: 1, minWidth: 150 }}
            onPress={() => void shareTrainerCard()}
          />
        </View>
        <Input
          label={tr('Bio', '自己紹介')}
          value={local.bio}
          onChangeText={(value) => patch({ bio: value })}
          maxLength={140}
          multiline
          numberOfLines={3}
          style={{ minHeight: 72, textAlignVertical: 'top' }}
          placeholder={tr('Raiding, trading and collecting one good story at a time.', 'レイド・交換・物語を少しずつ。')}
        />
      </Card>

      <SectionTitle>{tr('Community', 'コミュニティ')}</SectionTitle>
      <Card>
        <CommunityRow
          label={tr('Trainer Network', 'トレーナーネットワーク')}
          value={`${settings.social.friends.length} ${tr('saved', '人')}`}
          onPress={() => push({ name: 'friends', key: `friends:${Date.now()}` })}
        />
        <CommunityRow
          label={tr('Meetups', 'ミートアップ')}
          value={nextPlan ? formatDate(nextPlan.startsAt, language) : tr('none planned', '予定なし')}
          onPress={() => push({ name: 'meetups', key: `meetups:${Date.now()}` })}
        />
        <Text variant="caption" color={colors.faint} style={{ textTransform: 'none' }}>
          {tr('Both stay on this device until you copy an invite.', 'どちらも招待をコピーするまで端末内に残ります。')}
        </Text>
      </Card>

      <SectionTitle>{tr('Team and favourite', 'チームとお気に入り')}</SectionTitle>
      <Card>
        <Text variant="caption" color={colors.muted}>{tr('TEAM', 'チーム')}</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 5 }}>
          {TEAMS.map((entry) => (
            <Chip
              key={entry.id}
              label={language === 'ja' ? entry.ja : entry.en}
              selected={local.team === entry.id}
              onPress={() => patch({ team: entry.id })}
              color={entry.color}
            />
          ))}
        </View>
        <Text variant="caption" color={colors.muted}>{tr('FAVOURITE TYPE', 'お気に入りタイプ')}</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4 }}>
          {TYPES.map((type) => (
            <Chip
              key={type}
              label={typeName(language, type)}
              selected={local.favouriteType === type}
              onPress={() => patch({ favouriteType: type })}
              color={typeColors[type]}
            />
          ))}
        </View>
      </Card>

      <SectionTitle>{tr('Profile accent', 'プロフィールアクセント')}</SectionTitle>
      <Card>
        <Text variant="small" color={colors.muted}>
          {tr('The accent colours your trainer avatar, profile hero and new chat identity.', 'アクセントはトレーナーアバター・プロフィールヒーロー・新しいチャット身元に使われます。')}
        </Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {CHAT_ACCENTS.map((entry) => (
            <Chip
              key={entry.id}
              label={language === 'ja' ? entry.ja : entry.en}
              selected={local.avatarAccent === entry.id}
              onPress={() => patch({ avatarAccent: entry.id })}
              color={chatPalette(entry.id).accent}
            />
          ))}
        </View>
      </Card>

      <Card style={{ backgroundColor: colors.surfaceAlt }}>
        <Text variant="caption" color={colors.muted}>{tr('WHAT CHANGES', '変わるもの')}</Text>
        <Text variant="small" color={colors.ink}>
          {tr(
            'Your profile name, accent and handle are used for new chat messages and your trainer card. Existing messages keep the identity they were sent with. Nothing here is uploaded by default.',
            'プロフィール名・アクセント・ハンドルは新しいチャットメッセージとトレーナーカードに使われます。既存メッセージは送信時の身元を保持します。既定では何もアップロードされません。',
          )}
        </Text>
        <Button label={tr('Open account dashboard', 'アカウントダッシュボードを開く')} onPress={openAccount} variant="secondary" />
      </Card>
    </>
  );
}

function CommunityRow({ label, value, onPress }: { label: string; value: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}, ${value}`}
      onPress={onPress}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.sm,
        minHeight: 44,
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <Text variant="body" style={{ flex: 1 }}>{label}</Text>
      <Text variant="small" color={colors.muted} numberOfLines={1}>{value}</Text>
      <Text variant="heading" color={colors.faint}>›</Text>
    </Pressable>
  );
}
