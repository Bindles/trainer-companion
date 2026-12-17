import React, { useRef, useState } from 'react';
import { View } from 'react-native';
import { useApp } from '../store';
import { useChat } from '../chat/ChatProvider';
import { useNav } from '../navigation';
import { copyText } from '../platform/clipboard';
import { confirmAction } from '../platform/confirm';
import {
  MAX_GROUPS,
  MAX_GROUP_MEMBERS,
  groupInvite,
  groupMemberNames,
  updateGroup,
  withGroup,
  type RaidGroup,
} from '../groups';
import { Button, Card, Chip, EmptyState, Input, SectionTitle, Text } from './ui';
import { colors, spacing } from '../theme';

function newGroupId(): string {
  return `group:${Date.now().toString(36)}:${Math.random().toString(36).slice(2, 6)}`;
}

/** Local-first raid groups on the Meetups screen. */
export function RaidGroupsCard() {
  const { settings, setSetting, tr, language, showNotice } = useApp();
  const { rooms, createRoom, selectRoom } = useChat();
  const { selectTab } = useNav();
  const friends = settings.social.friends;
  const groups = settings.groups ?? [];
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [homeBase, setHomeBase] = useState('');
  const [note, setNote] = useState('');
  const [selectedCodes, setSelectedCodes] = useState<Set<string>>(new Set());
  const [busyId, setBusyId] = useState<string | null>(null);
  const actionBusy = useRef(false);

  const resetDraft = () => {
    setEditingId(null);
    setName('');
    setHomeBase('');
    setNote('');
    setSelectedCodes(new Set());
  };

  const startEdit = (group: RaidGroup) => {
    setEditingId(group.id);
    setName(group.name);
    setHomeBase(group.homeBase);
    setNote(group.note);
    setSelectedCodes(new Set(group.memberCodes));
    setShowForm(true);
  };

  const toggleMember = (code: string) => {
    setSelectedCodes((current) => {
      const next = new Set(current);
      if (next.has(code)) next.delete(code);
      else if (next.size < MAX_GROUP_MEMBERS) next.add(code);
      return next;
    });
  };

  const save = () => {
    const cleanName = name.trim().slice(0, 40);
    const cleanBase = homeBase.trim().slice(0, 60);
    if (!cleanName || !cleanBase) return;
    const now = Date.now();
    const memberCodes = friends
      .filter((friend) => selectedCodes.has(friend.trainerCode))
      .map((friend) => friend.trainerCode)
      .slice(0, MAX_GROUP_MEMBERS);
    const existing = editingId ? groups.find((entry) => entry.id === editingId) : undefined;
    if (existing) {
      setSetting(
        'groups',
        updateGroup(groups, existing.id, {
          name: cleanName,
          homeBase: cleanBase,
          note: note.trim().slice(0, 120),
          memberCodes,
          updatedAt: now,
        }),
      );
      showNotice(tr('Group updated.', 'グループを更新しました。'), 'success');
    } else {
      const group: RaidGroup = {
        id: newGroupId(),
        name: cleanName,
        homeBase: cleanBase,
        note: note.trim().slice(0, 120),
        memberCodes,
        roomId: null,
        roomCode: null,
        createdAt: now,
        updatedAt: now,
      };
      setSetting('groups', withGroup(groups, group));
      showNotice(tr('Group created on this device.', 'この端末にグループを作成しました。'), 'success');
    }
    resetDraft();
    setShowForm(false);
  };

  const ensureRoom = async (group: RaidGroup): Promise<{ id: string; inviteCode: string } | null> => {
    const existing = group.roomId ? rooms.find((room) => room.id === group.roomId) : null;
    if (existing) return existing;
    const room = await createRoom({
      name: language === 'ja' ? `グループ・${group.name}` : `Group · ${group.name}`,
      topic: group.homeBase,
      kind: 'general',
      accent: settings.chat.accent,
    });
    if (!room) return null;
    setSetting('groups', updateGroup(groups, group.id, { roomId: room.id, roomCode: room.inviteCode }));
    return room;
  };

  const openRoom = async (group: RaidGroup) => {
    if (actionBusy.current) return;
    actionBusy.current = true;
    setBusyId(group.id);
    try {
      const room = await ensureRoom(group);
      if (!room) {
        showNotice(tr('Could not open a group room.', 'グループルームを開けませんでした。'), 'danger');
        return;
      }
      selectRoom(room.id);
      selectTab('chat');
    } finally {
      actionBusy.current = false;
      setBusyId(null);
    }
  };

  const copyInvite = async (group: RaidGroup) => {
    if (actionBusy.current) return;
    actionBusy.current = true;
    setBusyId(group.id);
    try {
      const room = await ensureRoom(group);
      if (!room) {
        showNotice(tr('Could not open a group room for the invite.', '招待用のグループルームを開けませんでした。'), 'danger');
        return;
      }
      const linked = { ...group, roomId: room.id, roomCode: room.inviteCode };
      const text = groupInvite(linked, settings.profile.displayName.trim() || tr('Local Trainer', 'ローカルトレーナー'), groupMemberNames(linked, friends), {
        group: tr('Group', 'グループ'),
        base: tr('Home base', '拠点'),
        host: tr('Host', 'ホスト'),
        note: tr('Note', 'メモ'),
        members: tr('Members', 'メンバー'),
        room: tr('Room code', 'ルームコード'),
        join: tr('Join in Chat with this room code.', 'チャットでこのルームコードを入力して参加できます。'),
      });
      const copied = await copyText(text);
      showNotice(
        copied
          ? tr('Group invite copied. It includes the room code.', 'グループ招待をコピーしました。ルームコード付きです。')
          : tr('Could not copy the invite on this device.', 'この端末では招待をコピーできませんでした。'),
        copied ? 'success' : 'warning',
      );
    } finally {
      actionBusy.current = false;
      setBusyId(null);
    }
  };

  const remove = async (group: RaidGroup) => {
    const ok = await confirmAction(
      tr(`Delete ${group.name}?`, `${group.name}を削除？`),
      tr('The group leaves this device. Its chat room stays in Chat.', 'グループをこの端末から削除します。チャットルームは残ります。'),
      tr('Delete', '削除'),
    );
    if (!ok) return;
    setSetting('groups', groups.filter((entry) => entry.id !== group.id));
    if (editingId === group.id) {
      resetDraft();
      setShowForm(false);
    }
    showNotice(tr('Group deleted.', 'グループを削除しました。'), 'success');
  };

  return (
    <>
      <SectionTitle action={<Text variant="caption" color={colors.faint}>{groups.length}/{MAX_GROUPS}</Text>}>
        {tr('Raid groups', 'レイドグループ')}
      </SectionTitle>
      <Card>
        <Text variant="caption" color={colors.accent}>
          {tr('LOCAL-FIRST GROUPS', 'ローカル優先グループ')}
        </Text>
        <Text variant="small" color={colors.muted}>
          {tr(
            'Keep a home base, the circle members who play there and one shared room. Groups start on this device and become shared when you copy the invite.',
            '拠点、そこで遊ぶ仲間、共有ルームをまとめて管理できます。グループはこの端末で始まり、招待をコピーすると共有されます。',
          )}
        </Text>
        <Button
          label={showForm ? tr('Close group form', 'グループ入力を閉じる') : tr('New group', '新しいグループ')}
          onPress={() => {
            if (showForm) {
              resetDraft();
              setShowForm(false);
            } else {
              resetDraft();
              setShowForm(true);
            }
          }}
          variant="secondary"
        />
      </Card>

      {showForm ? (
        <Card>
          <Text variant="caption" color={colors.accent}>
            {editingId ? tr('EDIT GROUP', 'グループを編集') : tr('NEW GROUP', '新しいグループ')}
          </Text>
          <Input
            label={tr('Group name', 'グループ名')}
            value={name}
            onChangeText={setName}
            maxLength={40}
            placeholder={tr('Northside Raiders', '北側レイダーズ')}
          />
          <Input
            label={tr('Home base', '拠点')}
            value={homeBase}
            onChangeText={setHomeBase}
            maxLength={60}
            placeholder={tr('Riverside Gym, west entrance', '川沿いジム 西口')}
          />
          <Input
            label={tr('Note (optional)', 'メモ（任意）')}
            value={note}
            onChangeText={setNote}
            maxLength={120}
            placeholder={tr('Raid hour on Wednesdays', '水曜はレイドアワー')}
          />
          <Text variant="caption" color={colors.muted}>
            {tr('MEMBERS FROM YOUR CIRCLE', '仲間から選ぶメンバー')}
          </Text>
          {friends.length === 0 ? (
            <Text variant="small" color={colors.muted}>
              {tr('Add trainers in Trainer Network first.', '先にトレーナーネットワークでトレーナーを追加してください。')}
            </Text>
          ) : (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {friends.map((friend) => (
                <Chip
                  key={friend.id}
                  label={friend.name}
                  selected={selectedCodes.has(friend.trainerCode)}
                  onPress={() => toggleMember(friend.trainerCode)}
                />
              ))}
            </View>
          )}
          <Button
            label={editingId ? tr('Save group', 'グループを保存') : tr('Create group', 'グループを作成')}
            onPress={save}
            disabled={!name.trim() || !homeBase.trim()}
          />
        </Card>
      ) : null}

      {groups.length === 0 ? (
        <EmptyState
          icon="◎"
          title={tr('No raid groups yet', 'レイドグループはまだありません')}
          body={tr(
            'A group is your home base and your raid circle. Open its room when you want to play together.',
            'グループは拠点とレイド仲間のまとまりです。一緒に遊ぶときにルームを開けます。',
          )}
          action={
            !showForm ? (
              <Button
                label={tr('Create the first group', '最初のグループを作成')}
                onPress={() => {
                  resetDraft();
                  setShowForm(true);
                }}
              />
            ) : undefined
          }
        />
      ) : (
        groups.map((group) => {
          const names = groupMemberNames(group, friends);
          const busy = busyId === group.id;
          return (
            <Card key={group.id}>
              <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: spacing.sm }}>
                <Text variant="body" style={{ flex: 1, fontWeight: '700' }} numberOfLines={1}>
                  {group.name}
                </Text>
                <Text variant="caption" color={colors.faint}>
                  {group.memberCodes.length}/{MAX_GROUP_MEMBERS}
                </Text>
              </View>
              <Text variant="small" color={colors.muted}>{group.homeBase}</Text>
              {group.note ? <Text variant="small" color={colors.muted}>{group.note}</Text> : null}
              <Text variant="caption" color={colors.muted}>
                {names.length > 0
                  ? `${tr('Members', 'メンバー')}: ${names.join(', ')}`
                  : tr('No circle members yet.', '仲間のメンバーはまだいません。')}
              </Text>
              <Text variant="caption" color={colors.accent}>
                {group.roomCode
                  ? `${tr('Room code', 'ルームコード')}: ${group.roomCode}`
                  : tr('No room opened yet.', 'ルームはまだ開いていません。')}
              </Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                <Chip
                  label={busy ? tr('Working…', '処理中…') : tr('Open room', 'ルームを開く')}
                  onPress={() => void openRoom(group)}
                  color={colors.accent}
                />
                <Chip label={tr('Copy invite', '招待をコピー')} onPress={() => void copyInvite(group)} />
                <Chip label={tr('Edit', '編集')} onPress={() => startEdit(group)} />
                <Chip label={tr('Delete', '削除')} onPress={() => void remove(group)} color={colors.danger} />
              </View>
            </Card>
          );
        })
      )}
      <Text variant="caption" color={colors.faint} style={{ textTransform: 'none' }}>
        {tr(
          'Groups stay on this device and are not in cloud backups. The linked room is a normal chat room and can use the public relay.',
          'グループはこの端末に保存され、クラウドバックアップには入りません。リンクしたルームは通常のチャットルームで、公開リレーを使えます。',
        )}
      </Text>
    </>
  );
}
