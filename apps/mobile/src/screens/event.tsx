import React, { useMemo, useState } from 'react';
import { View } from 'react-native';
import type { GameEvent } from '@pt/engine';
import { useApp } from '../store';
import { useNav } from '../navigation';
import {
  Button,
  Callout,
  Card,
  Divider,
  EmptyState,
  Screen,
  SectionTitle,
  StaleBanner,
  SwitchControl,
  Text,
  TypePill,
} from '../components/ui';
import { countdown, formatDate } from '../format';
import { colors, spacing } from '../theme';
import { scheduleReminder, cancelReminder } from '../platform/notifications';
import { eventPhase, eventPhaseInk, eventPhaseLabel } from '../event-phase';

export function EventScreen() {
  const { bundle, forms, box, tr, language } = useApp();
  const { route, back, openBoss } = useNav();
  const eventId = route.name === 'event' ? route.eventId : '';
  const event = bundle.events.find((e) => e.id === eventId);
  const [reminder, setReminder] = useState(false);

  if (!event) {
    return (
      <Screen title={tr('Event', 'イベント')} onBack={back}>
        <EmptyState title={tr('Event not found', 'イベントが見つかりません')} body={tr('This event is not in the current bundle.', '現在のデータにこのイベントはありません。')} action={<Button label={tr('Back', '戻る')} onPress={back} />} />
      </Screen>
    );
  }

  return <EventBody event={event} reminder={reminder} setReminder={setReminder} />;
}

function EventBody({
  event,
  reminder,
  setReminder,
}: {
  event: GameEvent;
  reminder: boolean;
  setReminder: (value: boolean) => void;
}) {
  const { bundle, forms, box, tr, language, now, online, stale, staleReason } = useApp();
  const { back, openBoss } = useNav();
  const phase = eventPhase(event, now, stale || !online);
  const startsIn = Math.max(0, Math.floor((event.startsAt - now) / 1000));
  const endsIn = Math.max(0, Math.floor((event.endsAt - now) / 1000));
  const sample = bundle.meta.sampleRotation === true;

  const featured = useMemo(() => {
    const list = event.featuredFormIds.map((id) => forms.get(id)).filter(Boolean);
    const caught = new Set(box.map((m) => m.formId));
    const caughtDex = new Set(box.map((m) => forms.get(m.formId)?.dex).filter(Boolean));
    return {
      caught: list.filter((f) => f && (caught.has(f.id) || caughtDex.has(f.dex))),
      missing: list.filter((f) => f && !caught.has(f.id) && !caughtDex.has(f.dex)),
    };
  }, [box, event.featuredFormIds, forms]);

  const bossIds = event.featuredBossIds
    .map((id) => bundle.bosses.find((b) => b.id === id))
    .filter((b): b is NonNullable<typeof b> => Boolean(b));

  const toggleReminder = async (value: boolean) => {
    if (!value) {
      await cancelReminder(`event:${event.id}`);
      setReminder(false);
      return;
    }
    if (event.startsAt < now || stale || sample) return;
    const ok = await scheduleReminder({
      id: `event:${event.id}`,
      title: language === 'ja' ? event.nameJa : event.nameEn,
      body: language === 'ja' ? 'まもなく開始します。' : 'Starting soon.',
      triggerAt: Math.max(Date.now() + 5000, event.startsAt - 10 * 60_000),
    });
    setReminder(ok);
  };

  return (
    <Screen title={language === 'ja' ? event.nameJa : event.nameEn} subtitle={phase === 'paused' ? tr('Live paused', 'ライブ停止中') : phase === 'live' ? tr('Live now', '開催中') : phase === 'upcoming' ? countdown(startsIn, language) : tr('Ended', '終了')} onBack={back}>
      <StaleBanner reason={staleReason} />
      {sample ? (
        <Callout tone="info" title={tr('Sample rotation', 'サンプルローテーション')}>
          {tr('This event is curated sample content, not a live game feed.', 'このイベントはサンプルデータで、ゲームのライブ配信ではありません。')}
        </Callout>
      ) : null}
      <Card>
        <View style={{ flexDirection: 'row', gap: spacing.sm, alignItems: 'center' }}>
          <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: eventPhaseInk(phase) }} />
          <Text variant="caption" color={eventPhaseInk(phase)}>{eventPhaseLabel(phase, tr)}</Text>
          <View style={{ flex: 1 }} />
          <Text variant="small" color={colors.muted}>
            {phase === 'paused' ? formatDate(event.startsAt, language) : phase === 'live' ? countdown(endsIn, language) : phase === 'upcoming' ? countdown(startsIn, language) : formatDate(event.endsAt, language)}
          </Text>
        </View>
        <Text variant="body">{formatDate(event.startsAt, language)} — {formatDate(event.endsAt, language)}</Text>
        <Divider />
        <Text variant="caption" color={colors.muted}>{tr('BONUSES', 'ボーナス')}</Text>
        {event.bonuses.map((bonus) => (
          <View key={bonus} style={{ flexDirection: 'row', gap: spacing.sm }}>
            <Text variant="small" color={colors.accent}>•</Text>
            <Text variant="body" style={{ flex: 1 }}>{bonus}</Text>
          </View>
        ))}
        {event.notesEn ? (
          <Text variant="small" color={colors.muted}>{language === 'ja' ? event.notesJa ?? event.notesEn : event.notesEn}</Text>
        ) : null}
      </Card>

      <SectionTitle>{tr('What this changes for you', 'あなたへの影響')}</SectionTitle>
      <Card>
        <Text variant="small" color={colors.muted}>
          {tr('Feature spawns', '出現種')}: {featured.caught.length + featured.missing.length}
        </Text>
        <Text variant="small" color={colors.accent}>
          {featured.caught.length} {tr('already in your box', '匹は所持済み')}
        </Text>
        <Text variant="small" color={featured.missing.length ? colors.warn : colors.muted}>
          {featured.missing.length} {tr('missing from your dex', '匹は図鑑未登録')}
        </Text>
        {featured.missing.slice(0, 8).map((form) => (
          <View key={form!.id} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
            <Text variant="body" style={{ flex: 1 }}>{language === 'ja' ? form!.nameJa : form!.nameEn}</Text>
            <TypePill type={form!.type1} lang={language} />
          </View>
        ))}
        {featured.missing.length === 0 ? (
          <Callout tone="success">{tr('You already have every featured species.', '出現する種はすべて所持しています。')}</Callout>
        ) : null}
      </Card>

      {bossIds.length > 0 ? (
        <>
          <SectionTitle>{tr('Featured raids', '注目レイド')}</SectionTitle>
          {bossIds.map((boss) => {
            const form = forms.get(boss.formId);
            return (
              <Card key={boss.id} onPress={() => openBoss(boss.id)}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                  <Text variant="heading" style={{ flex: 1 }}>{form ? (language === 'ja' ? form.nameJa : form.nameEn) : boss.formId}</Text>
                  <Text variant="caption" color={colors.muted}>{tr('TIER', 'ティア')} {boss.tier}</Text>
                </View>
                <Text variant="small" color={colors.muted}>
                  CP {boss.bossCp} · {stale ? formatDate(boss.endsAt, language) : countdown(Math.max(0, Math.floor((boss.endsAt - now) / 1000)), language)}
                </Text>
              </Card>
            );
          })}
        </>
      ) : null}

      <Card>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
          <View style={{ flex: 1 }}>
            <Text variant="body" style={{ fontWeight: '700' }}>{tr('Remind me 10 minutes before', '10分前に通知')}</Text>
            <Text variant="small" color={colors.muted}>
              {sample
                ? tr('Reminders are disabled for sample events.', 'サンプルイベントでは通知を予約できません。')
                : event.startsAt < now
                  ? tr('This event has already started.', 'このイベントは開始済みです。')
                  : stale
                    ? tr('Refresh the catalogue before scheduling.', '通知を予約する前にデータを更新してください。')
                    : tr('One local notification. No server involved.', '端末内のローカル通知のみ。サーバーは使いません。')}
            </Text>
          </View>
          <SwitchControl
            value={reminder}
            onValueChange={toggleReminder}
            disabled={event.startsAt < now || stale || sample}
            accessibilityLabel={tr('Remind me 10 minutes before', '10分前に通知')}
            trackColor={{ true: colors.accent, false: colors.border }}
            thumbColor="#FFFFFF"
          />
        </View>
      </Card>
    </Screen>
  );
}
