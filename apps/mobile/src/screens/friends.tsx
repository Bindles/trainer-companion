import React, { useMemo, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import { useApp } from '../store';
import { useChat } from '../chat/ChatProvider';
import { useNav } from '../navigation';
import type { FriendEntry, TeamId } from '../settings';
import { formatTrainerCode, makeFriendEntry, TEAM_INFO, teamInfo, trainerCardText, withFriendEntry } from '../friends';
import { ChatAvatar } from './chat/parts';
import { CatchFeed } from '../components/catch-feed';
import {
  Button,
  Callout,
  Card,
  Chip,
  EmptyState,
  Input,
  Screen,
  SearchField,
  SectionTitle,
  Text,
} from '../components/ui';
import { colors, radius, spacing } from '../theme';
import { copyText } from '../platform/clipboard';
import { shareText } from '../platform/share';
import { confirmAction } from '../platform/confirm';

type CircleFilter = 'all' | 'favorites' | TeamId;

function normalizeCode(value: string): string {
  return value.replace(/\D/g, '').slice(0, 12);
}

export function FriendsScreen() {
  const { settings, setSetting, tr, language, showNotice } = useApp();
  const { messages, rooms, selectRoom, createRoom } = useChat();
  const { back, openTab, selectTab } = useNav();
  const friends = settings.social.friends;
  const profile = settings.profile;
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<CircleFilter>('all');
  const [showAdd, setShowAdd] = useState(friends.length === 0);
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [team, setTeam] = useState<TeamId>('none');
  const [note, setNote] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState('');
  const [draftTeam, setDraftTeam] = useState<TeamId>('none');
  const [draftNote, setDraftNote] = useState('');
  const [busyFriendId, setBusyFriendId] = useState<string | null>(null);
  const dmBusy = useRef(false);

  const favoriteCount = friends.filter((friend) => friend.favorite).length;
  const teamCount = new Set(friends.filter((friend) => friend.team !== 'none').map((friend) => friend.team)).size;

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return [...friends]
      .filter((friend) => {
        if (filter === 'favorites' && !friend.favorite) return false;
        if (filter !== 'all' && filter !== 'favorites' && friend.team !== filter) return false;
        if (!needle) return true;
        return `${friend.name} ${friend.trainerCode} ${friend.note}`.toLowerCase().includes(needle);
      })
      .sort((a, b) => {
        if (Boolean(a.favorite) !== Boolean(b.favorite)) return a.favorite ? -1 : 1;
        return a.name.localeCompare(b.name);
      });
  }, [filter, friends, query]);

  const suggestions = useMemo(() => {
    const known = new Set(friends.map((friend) => friend.trainerCode));
    const seen = new Set<string>();
    const out: Array<{ name: string; code: string; roomId: string | null }> = [];
    const ordered = [...messages].sort((a, b) => b.createdAt - a.createdAt);
    for (const message of ordered) {
      if (message.card?.kind !== 'raid' || message.deletedAt !== null) continue;
      const trainerCode = normalizeCode(message.card.trainerCode ?? '');
      if (trainerCode.length !== 12 || known.has(trainerCode) || seen.has(trainerCode)) continue;
      seen.add(trainerCode);
      out.push({
        name: message.card.hostName?.trim() || tr('Raid host', 'レイドホスト'),
        code: trainerCode,
        roomId: message.roomId,
      });
      if (out.length >= 3) break;
    }
    return out;
  }, [friends, messages, tr]);

  const saveFriends = (next: FriendEntry[]) => setSetting('social', { ...settings.social, friends: next });

  const add = (entry: { name: string; code: string; team: TeamId; note: string; roomId?: string | null }) => {
    const friend = makeFriendEntry({
      name: entry.name,
      trainerCode: entry.code,
      team: entry.team,
      note: entry.note,
      lastRoomId: entry.roomId,
    });
    if (!friend) {
      showNotice(tr('A name and a 12-digit trainer code are needed.', '名前と12桁のトレーナーコードが必要です。'), 'warning');
      return false;
    }
    if (friends.some((existing) => existing.trainerCode === friend.trainerCode)) {
      showNotice(tr('That trainer is already in your circle.', 'そのトレーナーはすでにレイド仲間にいます。'), 'info');
      return false;
    }
    saveFriends(withFriendEntry(friends, friend));
    showNotice(tr(`${friend.name} added to your circle.`, `${friend.name}をレイド仲間に追加しました。`), 'success');
    return true;
  };

  const addFromForm = () => {
    if (add({ name, code, team, note })) {
      setName('');
      setCode('');
      setTeam('none');
      setNote('');
      setShowAdd(false);
    }
  };

  const toggleFavorite = (friend: FriendEntry) => {
    saveFriends(friends.map((entry) => (entry.id === friend.id ? { ...entry, favorite: !entry.favorite } : entry)));
  };

  const startEdit = (friend: FriendEntry) => {
    setEditingId(friend.id);
    setDraftName(friend.name);
    setDraftTeam(friend.team);
    setDraftNote(friend.note);
  };

  const saveEdit = (friend: FriendEntry) => {
    const trainerName = draftName.trim().slice(0, 28);
    if (!trainerName) {
      showNotice(tr('A trainer name is needed.', 'トレーナー名が必要です。'), 'warning');
      return;
    }
    saveFriends(friends.map((entry) => (
      entry.id === friend.id
        ? { ...entry, name: trainerName, team: draftTeam, note: draftNote.trim().slice(0, 60) }
        : entry
    )));
    setEditingId(null);
    showNotice(tr('Trainer updated.', 'トレーナーを更新しました。'), 'success');
  };

  const remove = async (friend: FriendEntry) => {
    const ok = await confirmAction(
      tr(`Remove ${friend.name}?`, `${friend.name}を削除？`),
      tr('Their trainer code leaves this device. Shared rooms in Chat stay where they are.', 'トレーナーコードをこの端末から削除します。チャットの共有ルームは残ります。'),
      tr('Remove', '削除'),
    );
    if (!ok) return;
    saveFriends(friends.filter((entry) => entry.id !== friend.id));
    if (editingId === friend.id) setEditingId(null);
    showNotice(tr('Removed from your circle.', 'レイド仲間から削除しました。'), 'success');
  };

  const copyCode = async (value: string, who: string) => {
    const ok = await copyText(value);
    showNotice(
      ok
        ? tr(`${who}’s trainer code copied.`, `${who}のトレーナーコードをコピーしました。`)
        : tr('Clipboard unavailable.', 'クリップボードを使えません。'),
      ok ? 'success' : 'warning',
    );
  };

  const shareCard = async () => {
    const text = trainerCardText(profile, language);
    const ok = await copyText(text);
    await shareText(text);
    showNotice(
      ok
        ? tr('Trainer card copied. Paste it into any chat.', 'トレーナーカードをコピーしました。チャットに貼れます。')
        : tr('Share sheet opened.', '共有シートを開きました。'),
      ok ? 'success' : 'info',
    );
  };

  const openRoom = (roomId: string | null) => {
    if (!roomId || !rooms.some((room) => room.id === roomId)) {
      showNotice(tr('No shared room saved for this trainer yet.', 'このトレーナーとの共有ルームはまだありません。'), 'info');
      return;
    }
    selectRoom(roomId);
    selectTab('chat');
  };

  const messageFriend = async (friend: FriendEntry) => {
    if (dmBusy.current) return;
    dmBusy.current = true;
    setBusyFriendId(friend.id);
    try {
      const formattedCode = formatTrainerCode(friend.trainerCode);
      let room = friend.lastRoomId
        ? rooms.find((entry) => entry.id === friend.lastRoomId && entry.kind === 'dm')
        : undefined;
      if (!room) {
        // The topic carries the trainer code, so two friends with the same
        // display name never land in one DM room.
        room = rooms.find((entry) => {
          if (entry.kind !== 'dm') return false;
          const topic = entry.topic ?? '';
          return topic.includes(formattedCode) || topic.includes(friend.trainerCode);
        });
      }
      if (!room) {
        const prefix = language === 'ja' ? 'DM・' : 'DM · ';
        const created = await createRoom({
          name: `${prefix}${friend.name}`,
          topic: tr(
            `Direct room with ${friend.name} (${formattedCode}). Public rooms are not private.`,
            `${friend.name}（${formattedCode}）との直接ルーム。公開ルームは非公開ではありません。`,
          ),
          kind: 'dm',
          accent: settings.chat.accent,
        });
        if (!created) {
          showNotice(tr('Could not open a direct room.', '直接ルームを開けませんでした。'), 'danger');
          return;
        }
        room = created;
      }
      if (friend.lastRoomId !== room.id) {
        saveFriends(friends.map((entry) => (entry.id === friend.id ? { ...entry, lastRoomId: room!.id } : entry)));
      }
      selectRoom(room.id);
      openTab('chat', { name: 'chat', key: `chat:${room.id}`, roomCode: room.inviteCode });
    } finally {
      dmBusy.current = false;
      setBusyFriendId(null);
    }
  };

  return (
    <Screen
      title={tr('Trainer Network', 'トレーナーネットワーク')}
      subtitle={tr('Your card, your circle, one code away', 'カード・仲間・コードをひとつに')}
      onBack={back}
    >
      <Card style={{ backgroundColor: colors.night, borderColor: colors.nightBorder, overflow: 'hidden' }}>
        <Text variant="caption" color={colors.neonSoft}>{tr('YOUR TRAINER CARD', 'あなたのトレーナーカード')}</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
          <ChatAvatar name={profile.displayName} accent={profile.avatarAccent} size={54} />
          <View style={{ flex: 1, gap: 2 }}>
            <Text variant="title" color={colors.nightText} numberOfLines={1}>
              {profile.displayName || tr('Local Trainer', 'ローカルトレーナー')}
            </Text>
            <Text variant="small" color={colors.nightMuted} numberOfLines={2}>
              @{profile.handle || 'local.trainer'} · L{profile.level} · {teamInfo(profile.team)[language]}
            </Text>
          </View>
        </View>
        <Text variant="small" color={colors.nightMuted} numberOfLines={2}>
          {profile.bio || tr('Add a line about your raids, trades or favourite hunt.', 'レイド・交換・お気に入りの狩りについて一言。')}
        </Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <Text variant="mono" color={colors.neon}>{profile.trainerCode.length === 12 ? formatTrainerCode(profile.trainerCode) : '•••• •••• ••••'}</Text>
          <View style={{ flex: 1 }} />
          <Text variant="caption" color={colors.neonSoft}>
            {friends.length} {tr('IN CIRCLE', '仲間')}
          </Text>
        </View>
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          <Button
            label={tr('Copy card', 'カードをコピー')}
            onPress={() => void shareCard()}
            variant="secondary"
            style={{ flex: 1 }}
          />
          <Button
            label={tr('Copy code', 'コードをコピー')}
            onPress={() => void copyCode(profile.trainerCode, tr('Your', 'あなた'))}
            disabled={profile.trainerCode.length !== 12}
            style={{ flex: 1 }}
          />
        </View>
        <Button label={tr('Edit card in More', 'その他でカードを編集')} onPress={() => openTab('more')} variant="ghost" />
      </Card>

      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        <Stat label={tr('CIRCLE', '仲間')} value={String(friends.length)} />
        <Stat label={tr('FAVOURITES', 'お気に入り')} value={String(favoriteCount)} />
        <Stat label={tr('TEAMS', 'チーム')} value={String(teamCount)} />
      </View>

      <SectionTitle action={<Text variant="caption" color={colors.faint}>{friends.length}/100</Text>}>
        {tr('Your circle', 'レイド仲間')}
      </SectionTitle>
      {friends.length > 0 ? (
        <>
          <SearchField value={query} onChangeText={setQuery} placeholder={tr('Search name, code or note', '名前・コード・メモを検索')} />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {([
              { value: 'all' as const, label: tr('All', 'すべて') },
              { value: 'favorites' as const, label: tr('★ Favourites', '★ お気に入り') },
              ...TEAM_INFO.filter((entry) => entry.id !== 'none').map((entry) => ({
                value: entry.id,
                label: language === 'ja' ? entry.ja : entry.en,
              })),
            ]).map((option) => (
              <Chip
                key={option.value}
                label={option.label}
                selected={filter === option.value}
                onPress={() => setFilter(option.value)}
              />
            ))}
          </View>
        </>
      ) : null}

      {friends.length === 0 ? (
        <EmptyState
          icon="◎"
          title={tr('Build your raid circle', 'レイド仲間を作る')}
          body={tr('Save the trainers you raid with so the next invite is one tap. Codes stay on this device.', '一緒にレイドしたトレーナーを保存すると、次の招待がワンタップになります。コードは端末内に残ります。')}
          action={!showAdd ? <Button label={tr('Add a trainer', 'トレーナーを追加')} onPress={() => setShowAdd(true)} /> : undefined}
        />
      ) : visible.length === 0 ? (
        <Card>
          <Text variant="body" color={colors.muted}>{tr('No trainer matches that filter.', 'その条件に合うトレーナーはいません。')}</Text>
        </Card>
      ) : (
        visible.map((friend) => {
          const info = teamInfo(friend.team);
          const editing = editingId === friend.id;
          return (
            <Card key={friend.id} style={friend.favorite ? { borderColor: colors.gold } : undefined}>
              {editing ? (
                <>
                  <Input label={tr('Name', '名前')} value={draftName} onChangeText={setDraftName} maxLength={28} />
                  <Text variant="caption" color={colors.muted}>{tr('TEAM', 'チーム')}</Text>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                    {TEAM_INFO.map((entry) => (
                      <Chip
                        key={entry.id}
                        label={language === 'ja' ? entry.ja : entry.en}
                        selected={draftTeam === entry.id}
                        onPress={() => setDraftTeam(entry.id)}
                        color={entry.color}
                      />
                    ))}
                  </View>
                  <Input label={tr('Note', 'メモ')} value={draftNote} onChangeText={setDraftNote} maxLength={60} placeholder={tr('Raid hour regular', 'レイドアワーの常連')} />
                  <View style={{ flexDirection: 'row', gap: spacing.sm }}>
                    <Button label={tr('Save', '保存')} onPress={() => saveEdit(friend)} style={{ flex: 1 }} />
                    <Button label={tr('Cancel', 'キャンセル')} onPress={() => setEditingId(null)} variant="secondary" style={{ flex: 1 }} />
                  </View>
                </>
              ) : (
                <>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                    <ChatAvatar name={friend.name} accent={friend.team === 'mystic' ? 'ocean' : friend.team === 'valor' ? 'rose' : friend.team === 'instinct' ? 'gold' : 'moss'} size={42} />
                    <View style={{ flex: 1, gap: 1 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        <Text variant="heading" numberOfLines={1}>{friend.name}</Text>
                        {friend.favorite ? <Text variant="caption" color={colors.gold}>★</Text> : null}
                      </View>
                      <Text variant="caption" color={info.color} style={{ textTransform: 'none' }}>
                        {language === 'ja' ? info.ja : info.en}
                        {friend.note ? ` · ${friend.note}` : ''}
                      </Text>
                    </View>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={friend.favorite ? tr('Unpin trainer', 'お気に入りから外す') : tr('Pin trainer', 'お気に入りに追加')}
                      onPress={() => toggleFavorite(friend)}
                      hitSlop={6}
                      style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}
                    >
                      <Text variant="heading" color={friend.favorite ? colors.gold : colors.faint}>{friend.favorite ? '★' : '☆'}</Text>
                    </Pressable>
                  </View>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={tr(`Copy ${friend.name}'s trainer code`, `${friend.name}のトレーナーコードをコピー`)}
                    onPress={() => void copyCode(friend.trainerCode, friend.name)}
                    style={{ minHeight: 44, justifyContent: 'center' }}
                  >
                    <Text variant="mono" color={colors.accent}>{formatTrainerCode(friend.trainerCode)}</Text>
                  </Pressable>
                  <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
                    <Chip
                      label={busyFriendId === friend.id ? tr('Opening…', '作成中…') : tr('Message', 'メッセージ')}
                      onPress={() => void messageFriend(friend)}
                      disabled={busyFriendId === friend.id}
                      color={colors.accent}
                    />
                    <Chip label={tr('Edit', '編集')} onPress={() => startEdit(friend)} />
                    {friend.lastRoomId ? (
                      <Chip label={tr('Open room', 'ルームを開く')} onPress={() => openRoom(friend.lastRoomId)} />
                    ) : null}
                    <Chip label={tr('Remove', '削除')} onPress={() => void remove(friend)} />
                  </View>
                </>
              )}
            </Card>
          );
        })
      )}

      {friends.length > 0 ? (
        <Button
          label={showAdd ? tr('Close add form', '追加フォームを閉じる') : tr('Add a trainer', 'トレーナーを追加')}
          onPress={() => setShowAdd((value) => !value)}
          variant="secondary"
        />
      ) : null}
      {showAdd ? (
        <Card>
          <Text variant="caption" color={colors.accent}>{tr('NEW TRAINER', '新しいトレーナー')}</Text>
          <Input label={tr('Name', '名前')} value={name} onChangeText={setName} maxLength={28} placeholder={tr('Rosa', 'ローザ')} />
          <Input
            label={tr('Trainer code', 'トレーナーコード')}
            value={code}
            onChangeText={(value) => setCode(normalizeCode(value))}
            keyboardType="number-pad"
            maxLength={12}
            placeholder="1234 5678 9012"
          />
          <Text variant="caption" color={colors.muted}>{tr('TEAM', 'チーム')}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {TEAM_INFO.map((entry) => (
              <Chip
                key={entry.id}
                label={language === 'ja' ? entry.ja : entry.en}
                selected={team === entry.id}
                onPress={() => setTeam(entry.id)}
                color={entry.color}
              />
            ))}
          </View>
          <Input label={tr('Note (optional)', 'メモ（任意）')} value={note} onChangeText={setNote} maxLength={60} placeholder={tr('Met at the Saturday raid', '土曜レイドで一緒')} />
          <Button
            label={tr('Add to circle', '仲間に追加')}
            onPress={addFromForm}
            disabled={code.length !== 12 || !name.trim()}
          />
          <Text variant="caption" color={colors.faint} style={{ textTransform: 'none' }}>
            {tr('Paste a code from a raid card. Nothing here is uploaded.', 'レイドカードのコードを貼り付け。ここから何もアップロードされません。')}
          </Text>
        </Card>
      ) : null}

      {suggestions.length > 0 ? (
        <>
          <SectionTitle action={<Text variant="caption" color={colors.faint}>{suggestions.length}</Text>}>
            {tr('Recently raided with', '最近のレイド相手')}
          </SectionTitle>
          <Card>
            <Text variant="caption" color={colors.faint} style={{ textTransform: 'none' }}>
              {tr('Hosts from your raid cards who are not in the circle yet.', 'レイドカードのホストで、まだ仲間にいない人。')}
            </Text>
            {suggestions.map((suggestion) => (
              <View key={suggestion.code} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                <View style={{ flex: 1 }}>
                  <Text variant="small" style={{ fontWeight: '700' }} numberOfLines={1}>{suggestion.name}</Text>
                  <Text variant="mono" color={colors.muted}>{formatTrainerCode(suggestion.code)}</Text>
                </View>
                <Chip
                  label={tr('Add', '追加')}
                  onPress={() => add({ name: suggestion.name, code: suggestion.code, team: 'none', note: '', roomId: suggestion.roomId })}
                />
              </View>
            ))}
          </Card>
        </>
      ) : null}

      <Callout tone="info" title={tr('Local by design', '端末内保存')}>
        {tr(
          'Names, codes and notes stay in this browser or app unless you copy the card yourself. Cloud backup deliberately leaves the circle out.',
          '名前・コード・メモは、自分でカードをコピーしない限りこのブラウザまたはアプリ内に残ります。クラウドバックアップには含まれません。',
        )}
      </Callout>
      <CatchFeed />
    </Screen>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ flex: 1, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, padding: spacing.sm, gap: 2 }}>
      <Text variant="caption" color={colors.muted}>{label}</Text>
      <Text variant="heading">{value}</Text>
    </View>
  );
}
