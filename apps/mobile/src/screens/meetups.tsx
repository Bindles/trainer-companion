import React, { useMemo, useState } from 'react';
import { Platform, Pressable, View } from 'react-native';
import { useApp } from '../store';
import { useChat } from '../chat/ChatProvider';
import { createPollCard } from '../chat/flows';
import { RELAY_PUBLIC_WARNING } from '../chat/relay-copy';
import { useNav } from '../navigation';
import {
  meetupDateParts,
  meetupInvite,
  meetupState,
  nextMeetup,
  parseMeetupStart,
  pastMeetups,
  upcomingMeetups,
  updateMeetup,
  withMeetup,
  type Meetup,
  type MeetupRsvp,
} from '../meetups';
import { formatDate, countdown } from '../format';
import {
  Button,
  Callout,
  Card,
  Chip,
  EmptyState,
  Screen,
  SectionTitle,
  Text,
  Input,
} from '../components/ui';
import { RaidGroupsCard } from '../components/raid-groups';
import { colors, radius, spacing } from '../theme';
import { copyText } from '../platform/clipboard';
import { shareText } from '../platform/share';
import { shareFile } from '../platform/share-file';
import { SHARE_FILE_TYPES } from '../platform/file-types';
import { downloadText } from '../platform/download';
import { meetupCardSvg, meetupIcs } from '../share-card';
import { confirmAction } from '../platform/confirm';
import { scheduleReminder, cancelReminder } from '../platform/notifications';

const RSVPS: Array<{ id: MeetupRsvp; en: string; ja: string; color: string }> = [
  { id: 'yes', en: 'Going', ja: '参加', color: colors.accent },
  { id: 'maybe', en: 'Maybe', ja: '未定', color: colors.warn },
  { id: 'no', en: "Can't", ja: '不参加', color: colors.muted },
];

function meetupId(): string {
  return `meetup:${Date.now().toString(36)}:${Math.random().toString(36).slice(2, 6)}`;
}

function defaultDraft(): { date: string; time: string } {
  const when = new Date(Date.now() + 24 * 60 * 60_000);
  when.setMinutes(0, 0, 0);
  return meetupDateParts(when.getTime());
}

export function MeetupsScreen() {
  const { settings, setSetting, tr, language, now, showNotice } = useApp();
  const { rooms, messages, identity, relayConfigured, relayReady, createRoom, selectRoom, updateRoom, updateCard } = useChat();
  const { back, selectTab } = useNav();
  const meetups = settings.meetups;
  const next = nextMeetup(meetups, now);
  const upcoming = upcomingMeetups(meetups, now);
  const past = pastMeetups(meetups, now);
  const initial = useMemo(defaultDraft, []);
  const [showForm, setShowForm] = useState(meetups.length === 0);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [place, setPlace] = useState('');
  const [date, setDate] = useState(initial.date);
  const [time, setTime] = useState(initial.time);
  const [duration, setDuration] = useState(60);
  const [capacity, setCapacity] = useState('20');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [showPast, setShowPast] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const resetDraft = () => {
    setEditingId(null);
    setTitle('');
    setPlace('');
    setDate(initial.date);
    setTime(initial.time);
    setDuration(60);
    setCapacity('20');
    setNote('');
    setError('');
  };

  const closeForm = () => {
    setShowForm(false);
    resetDraft();
  };

  const startEdit = (meetup: Meetup) => {
    const parts = meetupDateParts(meetup.startsAt);
    setEditingId(meetup.id);
    setTitle(meetup.title);
    setPlace(meetup.place);
    setDate(parts.date);
    setTime(parts.time);
    setDuration(meetup.durationMinutes);
    setCapacity(String(meetup.capacity));
    setNote(meetup.note);
    setError('');
    setShowForm(true);
  };

  const save = async () => {
    const startsAt = parseMeetupStart(date, time);
    const cleanTitle = title.trim().slice(0, 60);
    const cleanPlace = place.trim().slice(0, 80);
    if (!cleanTitle || !cleanPlace) {
      setError(tr('A title and a place are needed.', 'タイトルと場所が必要です。'));
      return;
    }
    if (startsAt === null) {
      setError(tr('Use a real date (YYYY-MM-DD) and time (HH:MM).', '実在する日付（YYYY-MM-DD）と時刻（HH:MM）を入力してください。'));
      return;
    }
    if (startsAt < now - 60_000) {
      setError(tr('That time has already passed.', 'その時刻は過ぎています。'));
      return;
    }
    const existing = editingId ? meetups.find((entry) => entry.id === editingId) : null;
    if (editingId && !existing) {
      setError(tr('That meetup no longer exists.', 'そのミートアップはすでにありません。'));
      return;
    }
    if (existing) {
      const reminderCleared = Boolean(existing.reminderAt);
      if (reminderCleared) await cancelReminder(`meetup:${existing.id}`);
      setSetting(
        'meetups',
        updateMeetup(meetups, existing.id, {
          title: cleanTitle,
          place: cleanPlace,
          startsAt,
          durationMinutes: duration,
          capacity: Math.min(200, Math.max(0, Number(capacity) || 0)),
          note: note.trim().slice(0, 160),
          ...(reminderCleared ? { reminderAt: null } : {}),
        }),
      );
      const room = existing.roomId ? rooms.find((entry) => entry.id === existing.roomId) : null;
      if (room) {
        await updateRoom(room, {
          name: `Meetup · ${cleanTitle}`,
          topic: `${formatDate(startsAt, language)} · ${cleanPlace}`,
        });
        const poll = messages
          .filter(
            (message) =>
              message.roomId === room.id &&
              message.deletedAt === null &&
              message.card?.kind === 'poll',
          )
          .sort((a, b) => b.createdAt - a.createdAt)[0];
        if (poll?.card?.kind === 'poll') {
          await updateCard(poll, {
            ...poll.card,
            question: tr(`Coming to ${cleanTitle}?`, `${cleanTitle}に参加しますか？`),
          });
        }
      }
      showNotice(
        reminderCleared
          ? tr('Meetup updated. The reminder was cleared because the plan changed.', 'ミートアップを更新しました。予定が変わったためリマインダーは解除されました。')
          : tr('Meetup updated.', 'ミートアップを更新しました。'),
        reminderCleared ? 'info' : 'success',
      );
      closeForm();
      return;
    }
    const meetup: Meetup = {
      id: meetupId(),
      title: cleanTitle,
      place: cleanPlace,
      startsAt,
      durationMinutes: duration,
      capacity: Math.min(200, Math.max(0, Number(capacity) || 0)),
      note: note.trim().slice(0, 160),
      hostName: settings.profile.displayName.trim() || tr('Local Trainer', 'ローカルトレーナー'),
      rsvp: 'yes',
      roomId: null,
      roomCode: null,
      createdAt: Date.now(),
      reminderAt: null,
    };
    setSetting('meetups', withMeetup(meetups, meetup));
    closeForm();
    showNotice(tr('Meetup planned. Open a room when you are ready to share it.', 'ミートアップを計画しました。共有するときにルームを開いてください。'), 'success');
  };

  const persist = (id: string, patch: Partial<Meetup>) => {
    setSetting('meetups', updateMeetup(meetups, id, patch));
  };

  const setRsvp = (meetup: Meetup, rsvp: MeetupRsvp) => {
    persist(meetup.id, { rsvp });
    if (!meetup.roomId) return;
    const poll = messages
      .filter(
        (message) =>
          message.roomId === meetup.roomId &&
          message.deletedAt === null &&
          message.card?.kind === 'poll',
      )
      .sort((a, b) => b.createdAt - a.createdAt)[0];
    if (poll?.card?.kind !== 'poll') return;
    const optionIndex = RSVPS.findIndex((entry) => entry.id === rsvp);
    const optionId = poll.card.options[optionIndex]?.id;
    if (!optionId) return;
    void updateCard(poll, {
      ...poll.card,
      options: poll.card.options.map((option) => ({
        ...option,
        votes:
          option.id === optionId
            ? option.votes.includes(identity.id)
              ? option.votes
              : [...option.votes, identity.id]
            : option.votes.filter((id) => id !== identity.id),
      })),
    });
  };

  const inviteFor = (meetup: Meetup) =>
    meetupInvite(meetup, formatDate(meetup.startsAt, language), {
      title: tr('Meetup', 'ミートアップ'),
      host: tr('Host', 'ホスト'),
      room: tr('Room code', 'ルームコード'),
      note: tr('Note', 'メモ'),
      join: tr('Open Chat in Trainer Companion and enter this room code.', 'Trainer Companionのチャットでこのルームコードを入力してください。'),
      rsvp: tr('RSVP in Trainer Companion.', 'Trainer Companionで参加表明してください。'),
    });

  const fileDate = (meetup: Meetup) => new Date(meetup.startsAt).toISOString().slice(0, 10);

  const share = async (meetup: Meetup) => {
    const text = inviteFor(meetup);
    const ok = await copyText(text);
    await shareText(text);
    showNotice(
      ok
        ? tr('Meetup invite copied.', 'ミートアップ招待をコピーしました。')
        : tr('Share sheet opened.', '共有シートを開きました。'),
      ok ? 'success' : 'info',
    );
  };

  const addToCalendar = async (meetup: Meetup) => {
    const ics = meetupIcs(meetup, Date.now());
    if (Platform.OS === 'web' && downloadText(`meetup-${fileDate(meetup)}.ics`, ics, SHARE_FILE_TYPES.ics.mimeType)) {
      showNotice(tr('Calendar file downloaded. Open it to add the meetup.', 'カレンダーファイルを書き出しました。開いて予定を追加してください。'), 'success');
      return;
    }
    const sharedFile = await shareFile(`meetup-${fileDate(meetup)}.ics`, ics, 'ics');
    if (sharedFile) {
      showNotice(
        tr('Calendar file opened in the share sheet. Pick a calendar app to import it.', 'カレンダーファイルを共有シートで開きました。カレンダーアプリを選んで読み込んでください。'),
        'success',
      );
      return;
    }
    const copied = await copyText(ics);
    const shared = await shareText(ics);
    showNotice(
      copied
        ? tr('Calendar file copied. Paste it into a calendar import.', 'カレンダーファイルをコピーしました。カレンダーの読み込みに貼り付けてください。')
        : shared
          ? tr('Calendar text opened in the share sheet.', 'カレンダーのテキストを共有シートで開きました。')
          : tr('Copy the calendar file from a browser to import it.', 'カレンダーへの読み込みはブラウザからファイルをコピーしてください。'),
      copied || shared ? 'info' : 'warning',
    );
  };

  const shareCard = async (meetup: Meetup) => {
    const svg = meetupCardSvg(meetup, formatDate(meetup.startsAt, language), language);
    if (Platform.OS === 'web' && downloadText(`meetup-${fileDate(meetup)}.svg`, svg, SHARE_FILE_TYPES.svg.mimeType)) {
      showNotice(tr('Meetup card downloaded as an SVG.', 'ミートアップカードをSVGで書き出しました。'), 'success');
      return;
    }
    const sharedFile = await shareFile(`meetup-${fileDate(meetup)}.svg`, svg, 'svg');
    if (sharedFile) {
      showNotice(
        tr('Meetup card file opened in the share sheet.', 'ミートアップカードのファイルを共有シートで開きました。'),
        'success',
      );
      return;
    }
    const text = inviteFor(meetup);
    const copied = await copyText(text);
    const shared = await shareText(text);
    showNotice(
      copied
        ? tr('Meetup card shared as text; file sharing is unavailable here.', 'ミートアップカードをテキストで共有しました。この環境ではファイル共有を利用できません。')
        : shared
          ? tr('Meetup card text opened in the share sheet.', 'ミートアップカードのテキストを共有シートで開きました。')
          : tr('Sharing is unavailable on this device.', 'この端末では共有できません。'),
      copied || shared ? 'info' : 'warning',
    );
  };

  const openRoom = async (meetup: Meetup) => {
    const existing = meetup.roomId ? rooms.find((room) => room.id === meetup.roomId) : null;
    if (existing) {
      const poll = messages
        .filter(
          (message) =>
            message.roomId === existing.id &&
            message.deletedAt === null &&
            message.card?.kind === 'poll',
        )
        .sort((a, b) => b.createdAt - a.createdAt)[0];
      if (poll?.card?.kind === 'poll') {
        const question = tr(`Coming to ${meetup.title}?`, `${meetup.title}に参加しますか？`);
        if (poll.card.question !== question) {
          void updateCard(poll, { ...poll.card, question });
        }
      }
      selectRoom(existing.id);
      selectTab('chat');
      return;
    }
    setBusyId(meetup.id);
    try {
      const poll = createPollCard(
        tr(`Coming to ${meetup.title}?`, `${meetup.title}に参加しますか？`),
        [tr('Going', '参加'), tr('Maybe', '未定'), tr("Can't make it", '不参加')],
      );
      const rsvpIndex = RSVPS.findIndex((entry) => entry.id === meetup.rsvp);
      if (poll.options[rsvpIndex]) poll.options[rsvpIndex]!.votes = [identity.id];
      const room = await createRoom({
        name: `Meetup · ${meetup.title}`,
        topic: `${formatDate(meetup.startsAt, language)} · ${meetup.place}`,
        kind: 'general',
        accent: settings.chat.accent,
        initialCard: poll,
      });
      if (!room) {
        showNotice(tr('Could not open a room.', 'ルームを開けませんでした。'), 'danger');
        return;
      }
      persist(meetup.id, { roomId: room.id, roomCode: room.inviteCode });
      selectRoom(room.id);
      selectTab('chat');
      showNotice(tr('Meetup room opened. The room code is in the invite.', 'ミートアップルームを開きました。コードは招待にあります。'), 'success');
    } finally {
      setBusyId(null);
    }
  };

  const remind = async (meetup: Meetup) => {
    if (meetup.reminderAt) {
      await cancelReminder(`meetup:${meetup.id}`);
      persist(meetup.id, { reminderAt: null });
      showNotice(tr('Reminder cancelled.', 'リマインダーを解除しました。'), 'info');
      return;
    }
    const target = meetup.startsAt - 30 * 60_000;
    if (target <= Date.now()) {
      showNotice(tr('This meetup starts too soon for a 30-minute reminder.', '30分前リマインダーには開始が近すぎます。'), 'warning');
      return;
    }
    const ok = await scheduleReminder({
      id: `meetup:${meetup.id}`,
      title: meetup.title,
      body: tr('Your meetup starts in 30 minutes.', 'ミートアップ開始30分前です。'),
      triggerAt: target,
    });
    if (ok) persist(meetup.id, { reminderAt: target });
    showNotice(
      ok
        ? tr('Reminder set for 30 minutes before.', '開始30分前にリマインダーを設定しました。')
        : tr('Notifications are unavailable on this device.', 'この端末では通知を使えません。'),
      ok ? 'success' : 'warning',
    );
  };

  const remove = async (meetup: Meetup) => {
    const ok = await confirmAction(
      tr(`Delete ${meetup.title}?`, `${meetup.title}を削除？`),
      tr('The plan leaves this device. Any chat room you opened stays in Chat.', '予定をこの端末から削除します。開いたチャットルームは残ります。'),
      tr('Delete', '削除'),
    );
    if (!ok) return;
    await cancelReminder(`meetup:${meetup.id}`);
    setSetting('meetups', meetups.filter((entry) => entry.id !== meetup.id));
    showNotice(tr('Meetup deleted.', 'ミートアップを削除しました。'), 'success');
  };

  return (
    <Screen
      title={tr('Meetups', 'ミートアップ')}
      subtitle={tr('Plan local play, invite the circle', '地域の集まりを計画して仲間を招待')}
      onBack={back}
    >
      {relayConfigured ? (
        <Callout tone="warning" title={tr(RELAY_PUBLIC_WARNING.title.en, RELAY_PUBLIC_WARNING.title.ja)}>
          {tr(
            RELAY_PUBLIC_WARNING.body.en,
            RELAY_PUBLIC_WARNING.body.ja,
          )}
        </Callout>
      ) : null}
      <Card style={{ backgroundColor: colors.night, borderColor: colors.nightBorder, overflow: 'hidden' }}>
        <Text variant="caption" color={colors.neonSoft}>{tr('COMMUNITY BOARD', 'コミュニティボード')}</Text>
        {next ? (
          <>
            <Text variant="title" color={colors.nightText} numberOfLines={2}>{next.title}</Text>
            <Text variant="small" color={colors.nightMuted} numberOfLines={2}>{formatDate(next.startsAt, language)} · {next.place}</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
              <Text variant="caption" color={colors.neon}>
                {meetupState(next, now) === 'live' ? tr('HAPPENING NOW', '開催中') : countdown(Math.max(0, Math.floor((next.startsAt - now) / 1000)), language)}
              </Text>
              <View style={{ flex: 1 }} />
              <Text variant="caption" color={colors.neonSoft}>
                {upcoming.length} {tr('UPCOMING', '予定')}
              </Text>
            </View>
          </>
        ) : (
          <>
            <Text variant="title" color={colors.nightText}>{tr('No meetup on the board.', '予定されたミートアップはありません。')}</Text>
            <Text variant="small" color={colors.nightMuted}>
              {tr('Pick a time and place, then share the invite with your circle.', '日時と場所を決めて、仲間に招待を共有しましょう。')}
            </Text>
          </>
        )}
        <Button
          label={showForm ? tr('Close planner', 'プランナーを閉じる') : tr('Plan a meetup', 'ミートアップを計画')}
          onPress={() => {
            if (showForm) {
              closeForm();
            } else {
              setEditingId(null);
              setShowForm(true);
            }
          }}
          variant="secondary"
        />
      </Card>

      {showForm ? (
        <Card>
          <Text variant="caption" color={colors.accent}>{editingId ? tr('EDIT MEETUP', 'ミートアップを編集') : tr('NEW MEETUP', '新しいミートアップ')}</Text>
          <Input label={tr('Title', 'タイトル')} value={title} onChangeText={setTitle} maxLength={60} placeholder={tr('Saturday Safari', '土曜サファリ')} />
          <Input label={tr('Place', '場所')} value={place} onChangeText={setPlace} maxLength={80} placeholder={tr('City Park, north gate', '中央公園 北門')} />
          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            <View style={{ flex: 1 }}>
              <Input label={tr('Date', '日付')} value={date} onChangeText={setDate} maxLength={10} placeholder="2026-12-13" autoCapitalize="none" />
            </View>
            <View style={{ width: 100 }}>
              <Input label={tr('Time', '時刻')} value={time} onChangeText={setTime} maxLength={5} placeholder="18:00" autoCapitalize="none" />
            </View>
          </View>
          <Text variant="caption" color={colors.muted}>{tr('DURATION', '所要時間')}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {[60, 120, 180].map((value) => (
              <Chip
                key={value}
                label={value === 60 ? tr('1 hour', '1時間') : `${value / 60} ${tr('hours', '時間')}`}
                selected={duration === value}
                onPress={() => setDuration(value)}
              />
            ))}
          </View>
          <Input
            label={tr('Capacity (0 = open)', '定員（0 = 制限なし）')}
            value={capacity}
            onChangeText={(value) => setCapacity(value.replace(/\D/g, '').slice(0, 3))}
            keyboardType="number-pad"
            maxLength={3}
          />
          <Input
            label={tr('Note (optional)', 'メモ（任意）')}
            value={note}
            onChangeText={setNote}
            maxLength={160}
            placeholder={tr('Bring a charged phone and water', '充電と水分を忘れずに')}
          />
          {error ? <Text variant="caption" color={colors.danger} style={{ textTransform: 'none' }}>{error}</Text> : null}
          <Button
            label={editingId ? tr('Save changes', '変更を保存') : tr('Add to the board', 'ボードに追加')}
            onPress={() => void save()}
            disabled={!title.trim() || !place.trim()}
          />
          <Text variant="caption" color={colors.faint} style={{ textTransform: 'none' }}>
            {tr('Local plan first. Open its room to bring other trainers in.', 'まずは端末内の予定。ルームを開くと他のトレーナーを招待できます。')}
          </Text>
        </Card>
      ) : null}

      <SectionTitle action={<Text variant="caption" color={colors.faint}>{upcoming.length}</Text>}>
        {tr('Upcoming', '予定')}
      </SectionTitle>
      {upcoming.length === 0 ? (
        <EmptyState
          icon="✦"
          title={tr('Nothing planned yet', 'まだ予定はありません')}
          body={tr('A meetup is a title, a place and a time. Share it as an invite, or open a room for a live RSVP poll.', 'ミートアップはタイトル・場所・時間だけ。招待として共有するか、ルームでライブ投票を開けます。')}
          action={!showForm ? <Button label={tr('Plan the first one', '最初の予定を作る')} onPress={() => { setEditingId(null); setShowForm(true); }} /> : undefined}
        />
      ) : (
        upcoming.map((meetup) => (
          <MeetupCard
            key={meetup.id}
            meetup={meetup}
            now={now}
            busy={busyId === meetup.id}
            language={language}
            tr={tr}
            onRsvp={(rsvp) => setRsvp(meetup, rsvp)}
            onShare={() => void share(meetup)}
            onCalendar={() => void addToCalendar(meetup)}
            onCard={() => void shareCard(meetup)}
            onEdit={() => startEdit(meetup)}
            onRoom={() => void openRoom(meetup)}
            onRemind={() => void remind(meetup)}
            onDelete={() => void remove(meetup)}
          />
        ))
      )}

      {past.length > 0 ? (
        <>
          <SectionTitle
            action={
              <Pressable accessibilityRole="button" onPress={() => setShowPast((value) => !value)} style={{ minHeight: 44, justifyContent: 'center' }}>
                <Text variant="caption" color={colors.accent}>{showPast ? tr('HIDE', '隠す') : tr('SHOW', '表示')}</Text>
              </Pressable>
            }
          >
            {tr('Past', '過去')}
          </SectionTitle>
          {showPast
            ? past.slice(0, 6).map((meetup) => (
                <MeetupCard
                  key={meetup.id}
                  meetup={meetup}
                  now={now}
                  busy={false}
                  language={language}
                  tr={tr}
                  past
                  onRsvp={() => undefined}
                  onShare={() => void share(meetup)}
                  onCard={() => void shareCard(meetup)}
                  onRoom={() => void openRoom(meetup)}
                  onRemind={() => undefined}
                  onDelete={() => void remove(meetup)}
                />
              ))
            : null}
        </>
      ) : null}

      <Callout tone="info" title={tr('Your plan, your device', '予定は端末内')}>
        {tr(
          'Meetups and your RSVP are local. The invite and the room are how other trainers see them; the room is a normal chat room with a shared poll.',
          'ミートアップと参加表明は端末内です。他の人には招待とルームで共有され、ルームは投票付きの通常チャットルームです。',
        )}
      </Callout>
      <RaidGroupsCard />
    </Screen>
  );
}

function MeetupCard({
  meetup,
  now,
  busy,
  language,
  tr,
  past,
  onRsvp,
  onShare,
  onCalendar,
  onCard,
  onEdit,
  onRoom,
  onRemind,
  onDelete,
}: {
  meetup: Meetup;
  now: number;
  busy: boolean;
  language: 'en' | 'ja';
  tr: (en: string, ja: string) => string;
  past?: boolean;
  onRsvp: (rsvp: MeetupRsvp) => void;
  onShare: () => void;
  onCalendar?: () => void;
  onCard: () => void;
  onEdit?: () => void;
  onRoom: () => void;
  onRemind: () => void;
  onDelete: () => void;
}) {
  const state = meetupState(meetup, now);
  const rsvp = RSVPS.find((entry) => entry.id === meetup.rsvp) ?? RSVPS[0]!;
  const when = formatDate(meetup.startsAt, language);
  return (
    <Card style={past ? { opacity: 0.78 } : undefined}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <View style={{ width: 52, alignItems: 'center', backgroundColor: colors.surfaceAlt, borderRadius: radius.md, paddingVertical: 6 }}>
          <Text variant="caption" color={colors.muted}>
            {new Intl.DateTimeFormat(language === 'ja' ? 'ja-JP' : 'en-GB', { month: 'short' }).format(new Date(meetup.startsAt))}
          </Text>
          <Text variant="heading">{new Date(meetup.startsAt).getDate()}</Text>
        </View>
        <View style={{ flex: 1, gap: 1 }}>
          <Text variant="heading" numberOfLines={2}>{meetup.title}</Text>
          <Text variant="caption" color={colors.muted} style={{ textTransform: 'none' }} numberOfLines={2}>
            {when} · {meetup.place}
          </Text>
        </View>
        <Text variant="caption" color={state === 'live' ? colors.accent : state === 'past' ? colors.faint : colors.info}>
          {state === 'live' ? tr('LIVE', '開催中') : state === 'past' ? tr('DONE', '終了') : countdown(Math.max(0, Math.floor((meetup.startsAt - now) / 1000)), language)}
        </Text>
      </View>
      {meetup.note ? <Text variant="small" color={colors.muted}>{meetup.note}</Text> : null}
      <Text variant="caption" color={colors.faint} style={{ textTransform: 'none' }}>
        {meetup.capacity > 0
          ? tr(`Plan for up to ${meetup.capacity} trainers`, `最大${meetup.capacity}人を想定`)
          : tr('Open capacity', '人数制限なし')}
        {' · '}
        {meetup.durationMinutes === 60
          ? tr('1 hour', '1時間')
          : `${meetup.durationMinutes / 60} ${tr('hours', '時間')}`}
        {meetup.roomCode ? ` · ${tr('room', 'ルーム')} ${meetup.roomCode}` : ''}
      </Text>
      {!past ? (
        <>
          <Text variant="caption" color={colors.muted}>{tr('YOUR RSVP', 'あなたの参加表明')}</Text>
          <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
            {RSVPS.map((entry) => (
              <Chip
                key={entry.id}
                label={language === 'ja' ? entry.ja : entry.en}
                selected={meetup.rsvp === entry.id}
                onPress={() => onRsvp(entry.id)}
                color={entry.color}
              />
            ))}
          </View>
        </>
      ) : null}
      <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
        <Chip label={tr('Share invite', '招待を共有')} onPress={onShare} />
        {!past && onEdit ? <Chip label={tr('Edit', '編集')} onPress={onEdit} /> : null}
        <Chip label={busy ? tr('Opening…', '開いています…') : meetup.roomId ? tr('Open room', 'ルームを開く') : tr('Open room & poll', 'ルームと投票を開く')} onPress={onRoom} />
        {!past ? (
          <Chip label={meetup.reminderAt ? tr('Reminder on', 'リマインダーON') : tr('Remind me', 'リマインダー')} selected={Boolean(meetup.reminderAt)} onPress={onRemind} />
        ) : null}
        <Chip label={tr('Delete', '削除')} onPress={onDelete} />
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
        {!past && onCalendar ? (
          <Button
            label={tr('Add to calendar', 'カレンダーに追加')}
            variant="secondary"
            onPress={onCalendar}
            style={{ flexGrow: 1, minWidth: 150 }}
          />
        ) : null}
        <Button
          label={tr('Share card', 'カードを共有')}
          variant="secondary"
          onPress={onCard}
          style={{ flexGrow: 1, minWidth: 150 }}
        />
      </View>
      <Text variant="caption" color={rsvp.id === 'yes' ? colors.accent : colors.faint} style={{ textTransform: 'none' }}>
        {rsvp.id === 'yes' ? tr('You are going.', '参加予定です。') : rsvp.id === 'maybe' ? tr('You are a maybe.', '未定にしています。') : tr('You are not going.', '不参加にしています。')}
      </Text>
    </Card>
  );
}
