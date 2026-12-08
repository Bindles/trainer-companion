import React, { useEffect, useMemo, useState } from 'react';
import { Platform, Pressable, RefreshControl, ScrollView, Switch, View } from 'react-native';
import { WEATHER_BOOSTED_TYPES, type GameEvent } from '@pt/engine';
import { useApp } from '../store';
import { useAuth } from '../auth/AuthProvider';
import { AccountAvatar } from '../components/account';
import { AutoIvHero } from '../components/auto-iv';
import { SearchAction } from '../components/search-action';
import { useNav } from '../navigation';
import { Button, Callout, Card, Chip, Divider, EmptyState, ProgressBar, Screen, SectionTitle, StaleBanner, Text, TypePill } from '../components/ui';
import { countdown, formatDate, formatDay, freshness } from '../format';
import { colors, spacing } from '../theme';
import { scheduleReminder, cancelReminder } from '../platform/notifications';
import { eventPhase, eventPhaseInk, eventPhaseLabel } from '../event-phase';
import { useEventChecklists } from '../use-event-checklists';
import { nextMeetup } from '../meetups';
import {
  gettingStartedComplete,
  gettingStartedDoneCount,
  gettingStartedSteps,
  gettingStartedTarget,
  trainerPersonalised,
  type GettingStartedStepId,
} from '../onboarding/gettingStarted';
import { openGettingStartedTarget } from '../onboarding/openTarget';

export function TodayScreen() {
  const { bundle, today, box, parties, settings, setSetting, now, stale, staleReason, freshnessSeconds, tr, language, online, showNotice, refreshBundle } = useApp();
  const { summary: checklist } = useEventChecklists();
  const nextPlan = nextMeetup(settings.meetups, now);
  const { profile } = useAuth();
  const nav = useNav();
  const { openScan, openBoss, openEvent, openAccount, openTab, push } = nav;
  const [refreshing, setRefreshing] = useState(false);
  // On the web, paint the top of Today first and let the event/privacy cards
  // arrive on the next idle turn. The app-ready marker is after the first
  // commit, so this is the difference between a fast screen and a long first
  // render on a slow phone. Native keeps the full screen eagerly.
  const [showRest, setShowRest] = useState(Platform.OS !== 'web');

  useEffect(() => {
    if (showRest || Platform.OS !== 'web' || typeof window === 'undefined') return;
    const idle = window as Window & {
      requestIdleCallback?: (callback: () => void, options?: { timeout: number }) => number;
      cancelIdleCallback?: (handle: number) => void;
    };
    if (typeof idle.requestIdleCallback === 'function') {
      const handle = idle.requestIdleCallback(() => setShowRest(true), { timeout: 800 });
      return () => idle.cancelIdleCallback?.(handle);
    }
    const timer = window.setTimeout(() => setShowRest(true), 50);
    return () => window.clearTimeout(timer);
  }, [showRest]);

  const suggestions = today.suggestions.slice(0, 3);
  const weather = settings.weather;
  const boostedTypes = WEATHER_BOOSTED_TYPES[weather] ?? [];
  const started = {
    boxCount: box.length,
    partyCount: parties.length,
    trainerNamed: trainerPersonalised(settings.profile),
  };
  const startSteps = gettingStartedSteps(started);
  const startDone = gettingStartedDoneCount(started);
  const showStart = !settings.gettingStartedDismissed && !gettingStartedComplete(started);
  const runStartStep = (id: GettingStartedStepId) => {
    // Same resolver as the first-run modal: one destination per step, with a
    // real URL behind it.
    openGettingStartedTarget(
      nav,
      gettingStartedTarget(id, { topBossId: today.bosses[0]?.boss.id ?? null }),
    );
  };

  const refresh = async () => {
    setRefreshing(true);
    await refreshBundle();
    setRefreshing(false);
  };

  return (
    <Screen
      title={tr('Today', '今日')}
      subtitle={formatDay(Date.now(), language)}
      scroll
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.accent} />}
      right={
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={tr('Account and dashboard', 'アカウントとダッシュボード')}
            onPress={openAccount}
            hitSlop={6}
            style={{ padding: 2 }}
          >
            <AccountAvatar profile={profile} size={25} />
          </Pressable>
          <SearchAction />
          <Pressable accessibilityRole="button" accessibilityLabel={tr('Auto IV AI scan', '自動IV AIスキャン')} onPress={openScan} style={{ padding: 6 }}>
            <Text variant="heading" color={colors.accent}>
              ⌗
            </Text>
          </Pressable>
        </View>
      }
    >
      {!online ? <Callout tone="info" title={tr('Offline', 'オフライン')}>{tr('Everything on this screen comes from the last bundle on this device. Live claims are paused.', 'この画面は端末内の最後のデータで表示しています。ライブ情報は停止中です。')}</Callout> : null}
      <StaleBanner reason={staleReason} onRefresh={refresh} />
      {bundle.meta.sampleRotation ? (
        <Callout tone="info" title={tr('Sample rotation', 'サンプルローテーション')}>
          {tr('Boss, event and cup dates in this build are curated sample content, not a live game feed. Forms, moves and stats are upstream data.', 'このビルドのボス・イベント・カップの日付はサンプルです。ゲームのライブ配信ではありません。フォルム・技・種族値は上流データです。')}
        </Callout>
      ) : null}

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: stale ? colors.warn : colors.accent }} />
        <Text variant="small" color={stale ? colors.warn : colors.muted}>
          {stale ? tr('Data needs a refresh', 'データ更新が必要') : bundle.meta.sampleRotation ? tr('Sample data', 'サンプルデータ') : tr('Data fresh', 'データは最新')} · {freshness(freshnessSeconds, language)}
        </Text>
        <View style={{ flex: 1 }} />
        <Text variant="caption" color={colors.faint}>
          {tr('NEXT 3 HOURS', '今後3時間')}
        </Text>
      </View>

      <AutoIvHero onStart={openScan} />

      {showStart ? (
        <Card style={{ borderColor: colors.accent, borderWidth: 1.5 }} accessibilityLabel={tr('Start here checklist', 'はじめにチェックリスト')}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
            <Text variant="caption" color={colors.accent}>{tr('START HERE', 'はじめに')}</Text>
            <View style={{ flex: 1 }} />
            <Text variant="caption" color={colors.muted} style={{ textTransform: 'none' }}>
              {startDone}/{startSteps.length}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={tr('Hide checklist', 'チェックリストを隠す')}
              onPress={() => setSetting('gettingStartedDismissed', true)}
              hitSlop={6}
              style={{ minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' }}
            >
              <Text variant="caption" color={colors.faint} style={{ textTransform: 'none' }}>{tr('Hide', '隠す')}</Text>
            </Pressable>
          </View>
          <ProgressBar percent={(startDone / startSteps.length) * 100} />
          {startSteps.map((step) => (
            <Pressable
              key={step.id}
              accessibilityRole="button"
              accessibilityLabel={`${language === 'ja' ? step.labelJa : step.labelEn}. ${step.done ? tr('Done', '完了') : tr('Open', '開く')}`}
              onPress={() => runStartStep(step.id)}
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
                  width: 22,
                  height: 22,
                  borderRadius: 11,
                  borderWidth: 1,
                  borderColor: step.done ? colors.accent : colors.border,
                  backgroundColor: step.done ? colors.accentSoft : 'transparent',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Text variant="caption" color={colors.accent} style={{ textTransform: 'none', fontSize: 11 }}>
                  {step.done ? '✓' : ''}
                </Text>
              </View>
              <View style={{ flex: 1, gap: 1 }}>
                <Text
                  variant="small"
                  color={step.done ? colors.muted : colors.ink}
                  style={[step.done && { textDecorationLine: 'line-through' }]}
                >
                  {language === 'ja' ? step.labelJa : step.labelEn}
                </Text>
                <Text variant="caption" color={colors.faint} style={{ textTransform: 'none' }}>
                  {language === 'ja' ? step.detailJa : step.detailEn}
                </Text>
              </View>
              {step.done ? null : <Text variant="heading" color={colors.faint}>›</Text>}
            </Pressable>
          ))}
        </Card>
      ) : null}

      <SectionTitle>{tr('Worth doing', 'おすすめ')}</SectionTitle>
      {suggestions.length === 0 ? (
        <Card>
          <Text variant="body" color={colors.muted}>
            {tr('Nothing urgent in the next three hours.', '3時間以内に急ぐことはありません。')}
          </Text>
        </Card>
      ) : (
        suggestions.map((suggestion, index) => (
          <Pressable
            key={`${suggestion.kind}-${index}`}
            accessibilityRole="button"
            onPress={() => {
              if (suggestion.bossId) openBoss(suggestion.bossId);
              else if (suggestion.eventId) openEvent(suggestion.eventId);
              else if (suggestion.formId) {
                const mon = box.find((m) => m.formId === suggestion.formId);
                if (mon) push({ name: 'pokemon', key: `pokemon:${mon.id}`, pokemonId: mon.id });
                else {
                  const boss = today.bosses.find((b) => b.boss.formId === suggestion.formId);
                  if (boss) openBoss(boss.boss.id);
                }
              } else refresh();
            }}
            style={({ pressed }) => [
              {
                backgroundColor: colors.surface,
                borderRadius: 18,
                borderWidth: 1,
                borderColor: colors.border,
                padding: spacing.md,
                flexDirection: 'row',
                gap: spacing.md,
                alignItems: 'center',
              },
              pressed && { opacity: 0.8 },
            ]}
          >
            <View
              style={{
                width: 36,
                height: 36,
                borderRadius: 18,
                backgroundColor: suggestion.kind === 'chase' ? colors.accentSoft : suggestion.kind === 'raid' ? colors.infoSoft : colors.warnSoft,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Text variant="heading" color={suggestion.kind === 'chase' ? colors.accent : suggestion.kind === 'raid' ? colors.info : colors.warn}>
                {suggestion.kind === 'chase' ? '◎' : suggestion.kind === 'raid' ? '◈' : '↑'}
              </Text>
            </View>
            <Text variant="body" style={{ flex: 1 }}>
              {language === 'ja' ? suggestion.textJa : suggestion.textEn}
            </Text>
            <Text variant="heading" color={colors.faint}>
              ›
            </Text>
          </Pressable>
        ))
      )}

      <SectionTitle
        action={
          today.bosses.length > 0 ? (
            <Pressable accessibilityRole="button" onPress={() => openBoss(today.bosses[0]!.boss.id)}>
              <Text variant="caption" color={colors.accent}>
                {tr('ALL RAIDS', 'すべて')}
              </Text>
            </Pressable>
          ) : null
        }
      >
        {stale ? tr('Cached raids', 'キャッシュ済みレイド') : tr('In raids now', 'レイド開催中')}
      </SectionTitle>

      {today.bosses.length === 0 ? (
        <Card>
          <Text variant="body" color={colors.muted}>
            {tr('No raid rotation in this bundle.', 'このデータにはレイドローテーションがありません。')}
          </Text>
        </Card>
      ) : (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm, paddingRight: spacing.lg }}>
          {today.bosses.map(({ boss, form, endsInSeconds, hasCounters, live }) => (
            <Pressable
              key={boss.id}
              accessibilityRole="button"
              accessibilityLabel={`${form?.nameEn ?? boss.formId} raid`}
              onPress={() => openBoss(boss.id)}
              style={({ pressed }) => [
                {
                  width: 176,
                  backgroundColor: colors.surface,
                  borderRadius: 16,
                  borderWidth: 1,
                  borderColor: colors.border,
                  padding: spacing.md,
                  gap: 6,
                },
                pressed && { opacity: 0.8 },
              ]}
            >
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text variant="caption" color={colors.muted}>
                  {tr('TIER', 'ティア')} {boss.tier}
                </Text>
                {hasCounters ? (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
                    <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: colors.accent }} />
                    <Text variant="caption" color={colors.accent} style={{ textTransform: 'none', fontSize: 9 }}>
                      {tr('counters', '対策あり')}
                    </Text>
                  </View>
                ) : null}
              </View>
              <Text variant="heading" numberOfLines={1}>
                {form ? (language === 'ja' ? form.nameJa : form.nameEn) : boss.formId}
              </Text>
              <Text variant="small" color={colors.muted}>
                CP {boss.bossCp} · HP {boss.bossHp}
              </Text>
              <Text variant="small" color={live ? colors.accent : colors.warn}>
                {live ? countdown(endsInSeconds, language) : tr('live paused', 'ライブ停止中')}
              </Text>
              {form ? (
                <View style={{ flexDirection: 'row', gap: 4 }}>
                  <TypePill type={form.type1} lang={language} />
                  {form.type2 ? <TypePill type={form.type2} lang={language} /> : null}
                  {boostedTypes.includes(form.type1) || (form.type2 && boostedTypes.includes(form.type2)) ? (
                    <Text variant="caption" color={colors.warn} style={{ textTransform: 'none', fontSize: 9 }}>
                      {tr('boosted', 'ブースト')}
                    </Text>
                  ) : null}
                </View>
              ) : null}
            </Pressable>
          ))}
        </ScrollView>
      )}

      {showRest ? (
        <>
      <SectionTitle
        action={
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${tr('Event checklists', 'イベントチェックリスト')} ${checklist.done}/${checklist.items}`}
              onPress={() => push({ name: 'eventChecklists', key: `eventChecklists:${Date.now()}` })}
              style={{ minHeight: 44, justifyContent: 'center' }}
            >
              <Text variant="caption" color={colors.accent}>
                {checklist.done}/{checklist.items} {tr('CHECKLISTS', 'チェックリスト')}
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() => openTab('raids')}
              style={{ minHeight: 44, justifyContent: 'center' }}
            >
              <Text variant="caption" color={colors.accent}>
                {tr('BOSS LIST', 'ボス一覧')}
              </Text>
            </Pressable>
          </View>
        }
      >
        {tr('Events', 'イベント')}
      </SectionTitle>

      {today.events.length === 0 ? (
        <Card>
          <Text variant="body" color={colors.muted}>
            {tr('No events in this bundle.', 'このデータにはイベントがありません。')}
          </Text>
        </Card>
      ) : (
        today.events.slice(0, 4).map(({ event, endsInSeconds, startsInSeconds }) => {
          const phase = eventPhase(event, now, stale || !online);
          return (
            <Card key={event.id} onPress={() => openEvent(event.id)} accessibilityLabel={event.nameEn}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: eventPhaseInk(phase) }} />
                <Text variant="caption" color={eventPhaseInk(phase)}>{eventPhaseLabel(phase, tr)}</Text>
                <View style={{ flex: 1 }} />
                <Text variant="caption" color={colors.faint}>
                  {phase === 'live' ? countdown(endsInSeconds, language) : phase === 'upcoming' ? countdown(startsInSeconds, language) : formatDate(event.endsAt, language)}
                </Text>
              </View>
              <Text variant="heading">{language === 'ja' ? event.nameJa : event.nameEn}</Text>
              <Text variant="small" color={colors.muted} numberOfLines={2}>
                {event.bonuses.slice(0, 2).join(' · ')}
              </Text>
              <Text variant="small" color={colors.muted}>
                {formatDate(event.startsAt, language)} — {formatDate(event.endsAt, language)}
              </Text>
            </Card>
          );
        })
      )}

      {nextPlan ? (
        <Card
          onPress={() => openTab('more', { name: 'meetups', key: `meetups:${Date.now()}` })}
          accessibilityLabel={`${tr('Next meetup', '次のミートアップ')}: ${nextPlan.title}`}
          style={{ borderColor: colors.accent, borderWidth: 1.5 }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
            <Text variant="caption" color={colors.accent}>{tr('NEXT MEETUP', '次のミートアップ')}</Text>
            <View style={{ flex: 1 }} />
            <Text variant="caption" color={colors.faint}>{countdown(Math.max(0, Math.floor((nextPlan.startsAt - now) / 1000)), language)}</Text>
          </View>
          <Text variant="heading" numberOfLines={1}>{nextPlan.title}</Text>
          <Text variant="small" color={colors.muted} numberOfLines={1}>{formatDate(nextPlan.startsAt, language)} · {nextPlan.place}</Text>
          <Text variant="caption" color={colors.accent}>
            {nextPlan.rsvp === 'yes' ? tr('YOU ARE GOING', '参加予定') : nextPlan.rsvp === 'maybe' ? tr('MAYBE', '未定') : tr('NOT GOING', '不参加')} · {tr('OPEN MEETUPS', 'ミートアップを開く')}
          </Text>
        </Card>
      ) : null}

      <Card style={{ backgroundColor: colors.surfaceAlt }}>
        <Text variant="caption" color={colors.muted}>
          {tr('PRIVACY', 'プライバシー')}
        </Text>
        <Text variant="small" color={colors.ink}>
          {tr('Your collection never leaves this device unless you export it. No account is needed for anything on this screen.', 'エクスポートしない限り、コレクションが端末外に出ることはありません。この画面の機能にアカウントは不要です。')}
        </Text>
      </Card>
        </>
      ) : null}
    </Screen>
  );
}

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
          <Switch
            value={reminder}
            onValueChange={toggleReminder}
            disabled={event.startsAt < now || stale || sample}
            trackColor={{ true: colors.accent, false: colors.border }}
            thumbColor="#FFFFFF"
          />
        </View>
      </Card>
    </Screen>
  );
}
