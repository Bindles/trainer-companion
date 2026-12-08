import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import { useApp } from '../../store';
import { useNav } from '../../navigation';
import {
  Button,
  Callout,
  Card,
  Divider,
  EmptyState,
  ProgressBar,
  Screen,
  SectionTitle,
  Segmented,
  Text,
} from '../../components/ui';
import { colors, spacing } from '../../theme';
import { countdown, formatDate } from '../../format';
import { checklistKey, toggleChecklistDone, type EventChecklist, type EventChecklistItem } from '../../event-checklist';
import type { EventPhase } from '../../event-phase';
import { useEventChecklists } from '../../use-event-checklists';

type ChecklistFilter = 'all' | 'live' | 'upcoming';

const PHASE = {
  live: { ink: colors.accent, soft: colors.accentSoft },
  paused: { ink: colors.warn, soft: colors.warnSoft },
  upcoming: { ink: colors.info, soft: colors.infoSoft },
  ended: { ink: colors.faint, soft: colors.surfaceAlt },
} satisfies Record<EventPhase, { ink: string; soft: string }>;

const KIND = {
  catch: colors.accent,
  hunt: colors.info,
  raid: colors.violet,
  bonus: colors.warn,
} as const;

const KIND_NAME = {
  catch: ['CATCH', '捕獲'],
  hunt: ['HUNT', 'ハント'],
  raid: ['RAID', 'レイド'],
  bonus: ['BONUS', 'ボーナス'],
} as const;

const PILL = { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 4, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 };
const ORDER: Record<EventPhase, number> = { live: 0, paused: 0, upcoming: 1, ended: 2 };

/**
 * Per-event checklists made from Today's events, the local box and the Hunt
 * Board. Catches and hunts are derived; raid and bonus tasks are manual. Only
 * manual checks are written to settings, and nothing leaves the device.
 */
export function EventChecklistsScreen() {
  const { language, now, settings, setSetting, tr } = useApp();
  const { back, openEvent, push, selectTab } = useNav();
  const openHuntBoard = () =>
    push({ name: 'huntBoard', key: `huntBoard:${Date.now()}` });
  const { checklists, summary, paused } = useEventChecklists();
  const doneKeys = useMemo(() => new Set(settings.eventChecklistDone), [settings.eventChecklistDone]);
  const doneRef = useRef(settings.eventChecklistDone);
  const [filter, setFilter] = useState<ChecklistFilter>('all');
  const [openCards, setOpenCards] = useState<Record<string, boolean>>({});
  useEffect(() => {
    doneRef.current = settings.eventChecklistDone;
  }, [settings.eventChecklistDone]);

  const ordered = [...checklists].sort(
    (a, b) => ORDER[a.status] - ORDER[b.status] || a.event.startsAt - b.event.startsAt,
  );
  const percent = summary.items > 0 ? (summary.done / summary.items) * 100 : 0;
  const liveCount = checklists.filter((row) => row.status === 'live' || row.status === 'paused').length;
  const next = ordered.find((row) => row.status === 'upcoming');
  const nextSeconds = next ? Math.max(0, Math.floor((next.event.startsAt - now) / 1000)) : 0;
  const allClear = summary.events > 0 && summary.complete === summary.events;
  const visible = ordered.filter((row) =>
    filter === 'all'
      ? true
      : filter === 'live'
        ? row.status === 'live' || row.status === 'paused'
        : row.status === 'upcoming',
  );

  const toggle = (eventId: string, item: EventChecklistItem) => {
    if (!item.manual) return;
    const next = toggleChecklistDone(doneRef.current, eventId, item.id);
    doneRef.current = next;
    setSetting('eventChecklistDone', next);
  };

  const phaseName = (status: EventPhase) =>
    status === 'live'
      ? tr('LIVE', '開催中')
      : status === 'paused'
        ? tr('LIVE PAUSED', '開催表示を一時停止')
        : status === 'upcoming'
          ? tr('UPCOMING', '予定')
          : tr('ENDED', '終了');
  const name = (row: EventChecklist) => (language === 'ja' ? row.event.nameJa : row.event.nameEn);
  const when = (row: EventChecklist) => {
    const seconds = Math.max(0, Math.floor(((row.status === 'upcoming' ? row.event.startsAt : row.event.endsAt) - now) / 1000));
    if (row.status === 'ended') return formatDate(row.event.endsAt, language);
    return `${tr(row.status === 'upcoming' ? 'starts in' : 'ends in', row.status === 'upcoming' ? '開始まで' : '終了まで')} ${countdown(seconds, language)}`;
  };

  return (
    <Screen
      title={tr('Event checklists', 'イベントチェックリスト')}
      subtitle={tr('Local progress from Today and your hunts', '今日とハントの端末内進捗')}
      onBack={back}
    >
      <Card style={{ backgroundColor: colors.night, borderColor: colors.nightBorder }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <Text variant="caption" color={colors.neonSoft}>{tr('EVENT COCKPIT', 'イベント管制')}</Text>
          <View style={{ flex: 1 }} />
          <Text variant="caption" color={colors.nightMuted}>{summary.events} {summary.events === 1 ? tr('EVENT', '件') : tr('EVENTS', '件')}</Text>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: spacing.md }}>
          <Text variant="display" color={colors.nightText} style={{ fontSize: 40, lineHeight: 42 }}>
            {Math.round(percent)}%
          </Text>
          <View style={{ flex: 1, gap: 2 }}>
            <Text variant="small" color={colors.nightText}>
              {summary.done}/{summary.items} {tr('tasks done', '項目完了')}
            </Text>
            <Text variant="caption" color={colors.nightMuted} style={{ textTransform: 'none' }}>
              {summary.complete} {tr('of', '／')} {summary.events} {tr('events cleared', 'イベント完了')}
            </Text>
          </View>
        </View>
        <ProgressBar percent={percent} />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: colors.neon }} />
          <Text variant="caption" color={colors.nightText}>{liveCount} {tr('ACTIVE', '進行中')}</Text>
          <Text variant="caption" color={colors.nightMuted}>·</Text>
          <Text variant="caption" color={colors.nightMuted} style={{ textTransform: 'none' }}>
            {next ? `${tr('NEXT', '次')} · ${countdown(nextSeconds, language)}` : tr('NO UPCOMING EVENTS', '予定なし')}
          </Text>
        </View>
        {paused ? (
          <Text variant="caption" color={colors.warnSoft} style={{ textTransform: 'none' }}>
            {tr(
              'Live status is paused while the catalogue is stale or the device is offline. Checklists still use your device data.',
              'カタログが古い、または端末がオフラインのため、開催表示は一時停止しています。チェックリストは端末データを使います。',
            )}
          </Text>
        ) : null}
      </Card>

      {allClear ? (
        <Callout tone="success" title={tr('Every event cleared', '全イベント完了')}>
          {tr('Nothing left on the board. Enjoy the shiny.', 'ボードは空です。色違いを楽しんで。')}
        </Callout>
      ) : null}

      <Segmented
        options={[
          { value: 'all', label: tr('All', 'すべて') },
          { value: 'live', label: tr('Active', '開催') },
          { value: 'upcoming', label: tr('Upcoming', '予定') },
        ]}
        value={filter}
        onChange={(value) => setFilter(value as ChecklistFilter)}
      />

      <SectionTitle action={<Text variant="caption" color={colors.faint}>{visible.length} {tr('SHOWN', '表示')}</Text>}>
        {tr('Your events', 'イベント一覧')}
      </SectionTitle>
      {checklists.length === 0 ? (
        <EmptyState
          icon="◎"
          title={tr('No events in this bundle', 'このデータにイベントはありません')}
          body={tr(
            'Checklists appear when an event is available on Today.',
            'Todayにイベントがあるとチェックリストが作られます。',
          )}
          action={<Button label={tr('Open Today', '今日を開く')} onPress={() => selectTab('today')} />}
        />
      ) : visible.length === 0 ? (
        <Card>
          <Text variant="small" color={colors.muted}>
            {tr('Nothing in this filter right now.', 'この絞り込みに表示するものはありません。')}
          </Text>
        </Card>
      ) : (
        visible.map((row) => {
          const { event, status, items, done, total } = row;
          const phase = PHASE[status];
          const expanded = openCards[event.id] ?? (status === 'live' || status === 'paused');
          const complete = total > 0 && done === total;
          return (
            <Card key={event.id} style={{ borderLeftWidth: 4, borderLeftColor: phase.ink }}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${name(row)} ${phaseName(status)} ${done}/${total} ${tr('done', '完了')}`}
                aria-expanded={expanded}
                onPress={() => setOpenCards((prev) => ({ ...prev, [event.id]: !expanded }))}
                style={{ gap: spacing.xs, minHeight: 44, justifyContent: 'center' }}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                  <View style={{ ...PILL, backgroundColor: phase.soft }}>
                    <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: phase.ink }} />
                    <Text variant="caption" color={phase.ink}>{phaseName(status)}</Text>
                  </View>
                  {complete ? (
                    <View style={{ ...PILL, backgroundColor: colors.accentSoft }}>
                      <Text variant="caption" color={colors.accent}>✓ {tr('CLEARED', '完了')}</Text>
                    </View>
                  ) : null}
                  <View style={{ flex: 1 }} />
                  <Text variant="caption" color={colors.faint} style={{ textTransform: 'none' }}>
                    {when(row)}
                  </Text>
                </View>
                <Text variant="heading">{name(row)}</Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                  <Text variant="caption" color={colors.faint} style={{ textTransform: 'none' }}>
                    {done}/{total} {tr('done', '完了')}
                  </Text>
                  <View style={{ flex: 1 }} />
                  <Text variant="caption" color={colors.accent}>
                    {expanded ? tr('HIDE TASKS', '閉じる') : tr('SHOW TASKS', '項目を見る')}
                  </Text>
                  <Text variant="small" color={colors.faint}>{expanded ? '▾' : '▸'}</Text>
                </View>
                <ProgressBar percent={total > 0 ? (done / total) * 100 : 0} color={complete ? colors.accent : phase.ink} />
              </Pressable>

              {expanded && items.length === 0 ? (
                <Text variant="small" color={colors.muted}>
                  {tr('No checklist items for this event.', 'このイベントの項目はありません。')}
                </Text>
              ) : null}

              {expanded
                ? items.map((item, index) => {
                    const rowDone = item.autoDone || doneKeys.has(checklistKey(event.id, item.id));
                    const action = item.manual
                      ? () => toggle(event.id, item)
                      : item.kind === 'hunt' && !rowDone
                        ? openHuntBoard
                        : undefined;
                    return (
                      <View key={item.id}>
                        {index > 0 ? <Divider /> : null}
                        <Pressable
                          accessibilityRole={item.manual ? 'checkbox' : action ? 'button' : undefined}
                          accessibilityState={item.manual ? { checked: rowDone, disabled: false } : undefined}
                          aria-checked={item.manual ? rowDone : undefined}
                          accessibilityLabel={
                            item.manual
                              ? language === 'ja'
                                ? item.labelJa
                                : item.labelEn
                              : action
                                ? `${language === 'ja' ? item.labelJa : item.labelEn} · ${tr('Hunt Board', 'ハントボード')}`
                                : undefined
                          }
                          onPress={action}
                          disabled={!action}
                          style={({ pressed }) => ({
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: spacing.sm,
                            minHeight: 44,
                            opacity: pressed ? 0.7 : 1,
                          })}
                        >
                          <View
                            style={{
                              width: 24,
                              height: 24,
                              borderRadius: 12,
                              borderWidth: 1.5,
                              borderColor: rowDone ? colors.accent : colors.border,
                              backgroundColor: rowDone ? colors.accentSoft : 'transparent',
                              alignItems: 'center',
                              justifyContent: 'center',
                            }}
                          >
                            <Text variant="caption" color={colors.accent} style={{ textTransform: 'none', fontSize: 12 }}>
                              {rowDone ? '✓' : ''}
                            </Text>
                          </View>
                          <View style={{ flex: 1, gap: 1 }}>
                            <Text
                              variant="small"
                              color={rowDone ? colors.muted : colors.ink}
                              style={rowDone ? { textDecorationLine: 'line-through' } : undefined}
                            >
                              {language === 'ja' ? item.labelJa : item.labelEn}
                            </Text>
                            <Text variant="caption" color={colors.faint} style={{ textTransform: 'none' }}>
                              {item.autoDone
                                ? tr('From your data', 'データから完了')
                                : item.kind === 'hunt'
                                  ? tr('Hunt Board', 'ハントボード')
                                  : rowDone
                                    ? tr('Tap to uncheck', 'タップで解除')
                                    : tr('Tap to check', 'タップで完了')}
                            </Text>
                          </View>
                          <Text variant="caption" color={KIND[item.kind]} style={{ textTransform: 'none', fontSize: 10 }}>
                            {tr(KIND_NAME[item.kind][0], KIND_NAME[item.kind][1])}
                          </Text>
                        </Pressable>
                      </View>
                    );
                  })
                : null}

              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${tr('Open event details', 'イベント詳細を開く')}: ${name(row)}`}
                onPress={() => openEvent(event.id)}
                style={({ pressed }) => ({ minHeight: 44, justifyContent: 'center', opacity: pressed ? 0.7 : 1 })}
              >
                <Text variant="caption" color={colors.accent}>{tr('EVENT DETAILS', 'イベント詳細')} ›</Text>
              </Pressable>
            </Card>
          );
        })
      )}

      <Text variant="caption" color={colors.faint} style={{ textTransform: 'none' }}>
        {tr(
          'Local only · no account or live game feed.',
          '端末内のみ · アカウント・ライブ配信なし。',
        )}
      </Text>
    </Screen>
  );
}
