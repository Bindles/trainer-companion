import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import {
  DEFAULT_LOBBY,
  FRIENDSHIP_LABEL,
  WEATHER_BOOSTED_TYPES,
  WEATHER_LABEL,
  buildParty,
  encodeParty,
  formatLevel,
  modeLabel,
  partyToText,
  presetConfig,
  teamCoverage,
  topCounters,
  presetDefinition,
  PRESETS,
  type FriendshipLevel,
  type LobbyConfig,
  type PartyConfig,
  type PartyResult,
  type PartySlot,
  type RaidBoss,
  type Weather,
} from '@pt/engine';
import { useApp } from '../store';
import { useNav } from '../navigation';
import {
  Button,
  Callout,
  Card,
  Chip,
  Divider,
  EmptyState,
  Input,
  Metric,
  Screen,
  SectionTitle,
  StaleBanner,
  SwitchControl,
  Text,
  TypePill,
} from '../components/ui';
import { PokemonAvatar } from '../components/pokemon';
import { CatchCpCard, MaxBattleIntelCard, TeamCoverageCard, TopCountersCard } from '../components/raid-intel';
import { SearchAction } from '../components/search-action';
import { countdown, formatDate } from '../format';
import { colors, radius, spacing } from '../theme';
import { copyText } from '../platform/clipboard';
import { shareText } from '../platform/share';
import { confirmAction } from '../platform/confirm';
import { newId } from '../ids';
import { partyShareUrl } from '../party-share';

type BossFilter = 'all' | 'beatable' | 'boosted' | 'missing';

const KIND_LABEL: Record<RaidBoss['kind'], { en: string; ja: string }> = {
  normal: { en: 'Normal', ja: '通常' },
  mega: { en: 'Mega', ja: 'メガ' },
  primal: { en: 'Primal', ja: 'ゲンシ' },
  elite: { en: 'Elite', ja: 'エリート' },
  shadow: { en: 'Shadow', ja: 'シャドウ' },
  max: { en: 'Max', ja: 'ダイマックス' },
};

/** The verdict colour, shared by its badge and the card border. */
function verdictTone(result: PartyResult): string {
  const { label } = result.verdict;
  if (label === 'comfortable') return colors.accent;
  if (label === 'tight' || label === 'short') return colors.warn;
  return colors.danger;
}

export function BossListScreen() {
  const { bundle, forms, moves, box, settings, tr, language, now, stale, staleReason } = useApp();
  const { openBoss, push } = useNav();
  const [filter, setFilter] = useState<BossFilter>('all');
  const [kind, setKind] = useState<'all' | RaidBoss['kind']>('all');

  const live = useMemo(
    () => bundle.bosses.filter((boss) => boss.startsAt <= now && boss.endsAt >= now),
    [bundle.bosses, now],
  );
  const upcoming = useMemo(
    () => bundle.bosses.filter((boss) => boss.startsAt > now),
    [bundle.bosses, now],
  );
  const caughtDex = useMemo(() => new Set(box.map((mon) => forms.get(mon.formId)?.dex).filter(Boolean)), [box, forms]);
  const boostedTypes = WEATHER_BOOSTED_TYPES[settings.weather] ?? [];
  const catalogue = useMemo(() => ({ forms, moves }), [forms, moves]);

  const beatable = useMemo(() => {
    const set = new Set<string>();
    // Badges are suppressed on stale data, and the filter is the only other
    // consumer. Skip five full party builds until one is actually visible.
    if (box.length === 0 || (stale && filter !== 'beatable')) return set;
    const config = presetConfig(settings.defaultPreset, { weather: settings.weather }, settings.weather);
    for (const boss of live) {
      const result = buildParty({ box, boss, config, catalogue, now });
      if (result.verdict.label !== 'will_faint' && result.slots.length > 0) set.add(boss.id);
    }
    return set;
  }, [box, catalogue, filter, live, now, settings.defaultPreset, settings.weather, stale]);

  const filtered = live.filter((boss) => {
    if (kind !== 'all' && boss.kind !== kind) return false;
    const form = forms.get(boss.formId);
    if (filter === 'missing') return Boolean(form && !caughtDex.has(form.dex));
    if (filter === 'boosted') {
      if (!form) return false;
      return boostedTypes.includes(form.type1) || Boolean(form.type2 && boostedTypes.includes(form.type2));
    }
    if (filter === 'beatable') return beatable.has(boss.id);
    return true;
  });

  const groups = new Map<number, RaidBoss[]>();
  for (const boss of filtered) {
    const list = groups.get(boss.tier) ?? [];
    list.push(boss);
    groups.set(boss.tier, list);
  }
  const tiers = [...groups.keys()].sort((a, b) => a - b);

  return (
    <Screen
      title={tr('Raids', 'レイド')}
      subtitle={`${stale ? tr('Live paused', 'ライブ停止中') : `${live.length} ${tr('in rotation', '開催中')}`} · ${upcoming.length} ${tr('upcoming', '予定')}${bundle.meta.sampleRotation ? ` · ${tr('sample', 'サンプル')}` : ''}`}
      right={
        <>
          <SearchAction />
          <Pressable accessibilityRole="button" onPress={() => push({ name: 'parties', key: `parties:${Date.now()}` })} style={{ padding: 6 }}>
            <Text variant="small" color={colors.accent} style={{ fontWeight: '800' }}>{tr('Saved', '保存済み')}</Text>
          </Pressable>
        </>
      }
    >
      <StaleBanner reason={staleReason} />
      <Card style={{ backgroundColor: colors.night, borderColor: colors.nightBorder, overflow: 'hidden' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <Text variant="caption" color={colors.neonSoft} style={{ flex: 1 }}>{tr('RAID HUB', 'レイドハブ')}</Text>
          <Text variant="caption" color={colors.neonSoft} style={{ textTransform: 'none' }}>
            {box.length > 0 && !stale ? `${beatable.size} ${tr('in reach', 'クリア可能')}` : tr('one code', 'コード1つ')}
          </Text>
        </View>
        <Text variant="title" color={colors.nightText}>{tr('Host or join a lobby.', 'ロビーをホスト・参加。')}</Text>
        <Text variant="small" color={colors.nightMuted}>
          {tr(
            'Your trainer code and start time travel in one card. No queue, no retyping.',
            'トレーナーコードと開始時刻を1枚のカードに。キューなし、入力し直しなし。',
          )}
        </Text>
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          <Button
            label={tr('Host a raid', 'レイドをホスト')}
            onPress={() => push({ name: 'raidHub', key: `raidHub:${Date.now()}`, bossId: live[0]?.id, mode: 'host' })}
            style={{ flex: 1 }}
          />
          <Button
            label={tr('Join with code', 'コードで参加')}
            onPress={() => push({ name: 'raidHub', key: `raidHub:${Date.now()}`, mode: 'join' })}
            variant="secondary"
            style={{ flex: 1 }}
          />
        </View>
      </Card>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {([
          ['all', tr('All', 'すべて')],
          ['beatable', tr('Beatable', 'クリア可能')],
          ['boosted', tr('Weather boosted', '天候ブースト')],
          ['missing', tr('Missing dex', '図鑑未登録')],
        ] as Array<[BossFilter, string]>).map(([value, label]) => (
          <Chip key={value} label={label} selected={filter === value} onPress={() => setFilter(value)} />
        ))}
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
        <Chip label={tr('All kinds', 'すべて')} selected={kind === 'all'} onPress={() => setKind('all')} color={colors.info} />
        {(Object.keys(KIND_LABEL) as RaidBoss['kind'][]).map((value) => (
          <Chip key={value} label={language === 'ja' ? KIND_LABEL[value].ja : KIND_LABEL[value].en} selected={kind === value} onPress={() => setKind(value)} color={colors.info} />
        ))}
      </ScrollView>

      {filtered.length === 0 ? (
        <EmptyState
          icon="◈"
          title={tr('No bosses match', '該当するボスなし')}
          body={tr('This rotation is empty for these filters. The bundled sample rotation does not fetch a newer one in this build.', 'このフィルターに合うボスがいません。このビルドの同梱サンプルは新しいローテーションを取得しません。')}
          action={<Button label={tr('Clear filters', 'フィルター解除')} onPress={() => { setFilter('all'); setKind('all'); }} variant="secondary" />}
        />
      ) : (
        tiers.map((tier) => (
          <View key={tier} style={{ gap: spacing.sm }}>
            <SectionTitle>{tr('TIER', 'ティア')} {tier} · {groups.get(tier)!.length}</SectionTitle>
            {groups.get(tier)!.map((boss) => {
              const form = forms.get(boss.formId);
              const boosted = form ? boostedTypes.includes(form.type1) || Boolean(form.type2 && boostedTypes.includes(form.type2)) : false;
              const missing = form ? !caughtDex.has(form.dex) : false;
              const hasCounters = beatable.has(boss.id);
              return (
                <Card key={boss.id} onPress={() => openBoss(boss.id)}>
                  <View style={{ flexDirection: 'row', gap: spacing.md, alignItems: 'center' }}>
                    <PokemonAvatar form={form} size={52} />
                    <View style={{ flex: 1, gap: 2 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        <Text variant="heading">{form ? (language === 'ja' ? form.nameJa : form.nameEn) : boss.formId}</Text>
                        <Text variant="caption" color={colors.muted} style={{ textTransform: 'none' }}>{language === 'ja' ? KIND_LABEL[boss.kind].ja : KIND_LABEL[boss.kind].en}</Text>
                      </View>
                      <Text variant="small" color={colors.muted}>CP {boss.bossCp} · HP {boss.bossHp} · {boss.movesets.length} {tr('movesets', '技構成')}</Text>
                      <View style={{ flexDirection: 'row', gap: 4, flexWrap: 'wrap' }}>
                        {form ? <TypePill type={form.type1} lang={language} /> : null}
                        {form?.type2 ? <TypePill type={form.type2} lang={language} /> : null}
                        {boosted ? <Text variant="caption" color={colors.warn} style={{ textTransform: 'none' }}>{tr('weather boosted', '天候ブースト')}</Text> : null}
                        {missing ? <Text variant="caption" color={colors.accent} style={{ textTransform: 'none' }}>{tr('missing', '未登録')}</Text> : null}
                      </View>
                    </View>
                    <View style={{ alignItems: 'flex-end', gap: 4 }}>
                      <Text variant="small" color={stale ? colors.warn : colors.accent}>{stale ? tr('cached', 'キャッシュ') : countdown(Math.max(0, Math.floor((boss.endsAt - now) / 1000)), language)}</Text>
                      {hasCounters && !stale ? <Text variant="caption" color={colors.accent} style={{ textTransform: 'none' }}>{tr('you can beat it', 'クリア可能')}</Text> : null}
                    </View>
                  </View>
                </Card>
              );
            })}
          </View>
        ))
      )}

      {filter !== 'beatable' && upcoming.filter((boss) => kind === 'all' || boss.kind === kind).length > 0 ? (
        <View style={{ gap: spacing.sm }}>
          <SectionTitle>{tr('UPCOMING', '予定')} · {upcoming.filter((boss) => kind === 'all' || boss.kind === kind).length}</SectionTitle>
          {upcoming.filter((boss) => kind === 'all' || boss.kind === kind).map((boss) => {
            const form = forms.get(boss.formId);
            return (
              <Card key={boss.id} onPress={() => openBoss(boss.id)}>
                <View style={{ flexDirection: 'row', gap: spacing.md, alignItems: 'center' }}>
                  <PokemonAvatar form={form} size={42} />
                  <View style={{ flex: 1 }}>
                    <Text variant="heading">{form ? (language === 'ja' ? form.nameJa : form.nameEn) : boss.formId}</Text>
                    <Text variant="small" color={colors.muted}>{tr('Tier', 'ティア')} {boss.tier} · {tr('starts in', '開始まで')} {countdown(Math.max(0, Math.floor((boss.startsAt - now) / 1000)), language)}</Text>
                  </View>
                  <Text variant="caption" color={colors.warn}>{tr('UPCOMING', '予定')}</Text>
                </View>
              </Card>
            );
          })}
        </View>
      ) : null}

      <Card style={{ backgroundColor: colors.surfaceAlt }}>
        <Text variant="caption" color={colors.muted}>{tr('TOOLS', 'ツール')}</Text>
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          <Button label={tr('Party presets', 'パーティプリセット')} onPress={() => push({ name: 'parties', key: `parties:${Date.now()}` })} variant="secondary" style={{ flex: 1 }} />
          <Button label={tr('Breakpoints', 'ブレイクポイント')} onPress={() => push({ name: 'breakpoints', key: `bp:${Date.now()}` })} variant="secondary" style={{ flex: 1 }} />
          <Button label={tr('Type Lab', 'タイプラボ')} onPress={() => push({ name: 'types', key: `types:${Date.now()}` })} variant="secondary" style={{ flex: 1 }} />
        </View>
      </Card>
    </Screen>
  );
}

export function BossScreen() {
  const app = useApp();
  const { bundle, box, forms, moves, settings, tr, language, now, saveParty, showNotice, pro, staleReason } = app;
  const { route, back, openBoss, push } = useNav();
  const param = route.name === 'boss' ? route.bossIdOrFormId : '';
  const partyId = route.name === 'boss' ? route.partyId : undefined;
  const saved = partyId ? app.parties.find((p) => p.id === partyId) : undefined;

  const boss = useMemo(() => {
    const direct = bundle.bosses.find((b) => b.id === param);
    if (direct) return direct;
    const live = bundle.bosses.filter((b) => b.endsAt >= now);
    return live.find((b) => b.formId === param) ?? bundle.bosses.find((b) => b.formId === param);
  }, [bundle.bosses, now, param]);

  const [currentPartyId, setCurrentPartyId] = useState(partyId);
  const [config, setConfig] = useState<PartyConfig>(() =>
    saved?.config ?? presetConfig(settings.defaultPreset, { weather: settings.weather }, settings.weather),
  );
  const [excluded, setExcluded] = useState<Set<string>>(() => {
    // A local saved party is a named query over these exact Pokémon. Start from
    // its members so editing it does not silently become a different party.
    if (!saved || saved.frozenAt !== null || saved.pokemonIds.length === 0) return new Set();
    const members = new Set(saved.pokemonIds);
    return new Set(box.filter((mon) => !members.has(mon.id)).map((mon) => mon.id));
  });
  const [advanced, setAdvanced] = useState(false);
  const [saveName, setSaveName] = useState(saved?.name ?? '');
  const [shared, setShared] = useState(false);

  const form = boss ? forms.get(boss.formId) : undefined;
  const isMax = boss?.kind === 'max';
  const filteredBox = useMemo(() => box.filter((m) => !excluded.has(m.id)), [box, excluded]);
  const catalogue = useMemo(() => ({ forms, moves }), [forms, moves]);

  // A frozen shared snapshot never shows the live-box build or its coverage,
  // so it gets the same skip as a Max Battle.
  const frozenSnapshot = Boolean(saved?.frozenAt);

  const result = useMemo(() => {
    // Max Battles have no party model in this bundle, and their page shows no
    // party, counters or coverage. Skip the build entirely: nothing could show
    // its output, so a failure here would only break an intel-only page.
    if (!boss || isMax || frozenSnapshot) return null;
    return buildParty({ box: filteredBox, boss, config, catalogue, now });
  }, [boss, catalogue, config, filteredBox, frozenSnapshot, isMax, now]);

  const counters = useMemo(
    () =>
      boss && form && !isMax && !frozenSnapshot
        ? topCounters({ forms, moves, boss, bossForm: form, lobby: config.lobby, limit: 12 })
        : [],
    [boss, config.lobby, form, forms, frozenSnapshot, isMax, moves],
  );
  const coverage = useMemo(
    () => (result ? teamCoverage(result.slots, forms, moves) : null),
    [forms, moves, result],
  );

  const megaOptions = useMemo(
    () =>
      [...new Set(box.map((m) => m.formId))]
        .map((id) => ({ id, form: forms.get(id) }))
        .filter((x): x is { id: string; form: NonNullable<ReturnType<typeof forms.get>> } => Boolean(x.form && (x.form.isMega || x.form.isPrimal))),
    [box, forms],
  );

  if (!boss || !form) {
    return (
      <Screen title={tr('Raid boss', 'レイドボス')} onBack={back}>
        <EmptyState title={tr('Boss not found', 'ボスが見つかりません')} body={tr('This boss is not in the current bundle.', '現在のデータにこのボスはいません。')} action={<Button label={tr('Back', '戻る')} onPress={back} />} />
      </Screen>
    );
  }

  if (saved && frozenSnapshot) {
    // An imported party is a plan someone shared. It must never be silently
    // re-ranked against this device's box, which would show a different party.
    return (
      <Screen title={saved.name} subtitle={tr('Shared snapshot · read-only', '共有スナップショット · 読み取り専用')} onBack={back}>
        <StaleBanner reason={staleReason} />
        <Callout tone="info" title={tr('Shared party snapshot', '共有パーティのスナップショット')}>
          {tr('These are the exact slots in the shared code, even for Pokémon you do not own. Build a fresh party from your box to re-rank it.', '共有コードの枠をそのまま表示しています。持っていないポケモンも含まれます。自分のボックスで作り直すと再計算されます。')}
        </Callout>
        {saved.slots.map((slot, index) => {
          const slotForm = forms.get(slot.formId);
          return (
            <Card key={`${slot.pokemonId}-${index}`}>
              <View style={{ flexDirection: 'row', gap: spacing.md, alignItems: 'center' }}>
                <Text variant="heading" color={colors.faint} style={{ width: 18 }}>{index + 1}</Text>
                <PokemonAvatar form={slotForm} size={44} />
                <View style={{ flex: 1 }}>
                  <Text variant="heading">{slotForm ? (language === 'ja' ? slotForm.nameJa : slotForm.nameEn) : slot.formId}</Text>
                  <Text variant="small" color={colors.muted}>L{formatLevel(slot.levelX2)} · CP {slot.cp} · {slot.ivs.atk}/{slot.ivs.def}/{slot.ivs.sta}</Text>
                  <Text variant="small" color={colors.muted}>{moves.get(slot.fastMove)?.name ?? slot.fastMove} / {moves.get(slot.chargedMove)?.name ?? slot.chargedMove}</Text>
                </View>
              </View>
            </Card>
          );
        })}
        <Text variant="caption" color={colors.faint} style={{ textTransform: 'none' }}>
          {tr('Lobby', 'ロビー')}: {saved.config.lobby.players} {tr('players', '人')} · {saved.config.lobby.remote ? tr('remote', 'リモート') : tr('in person', '対面')}
        </Text>
        {isMax ? (
          <Text variant="small" color={colors.muted}>
            {tr('Max Battles have no party builder in this bundle.', 'このデータではダイマックスバトルのパーティ編成に対応していません。')}
          </Text>
        ) : (
          <Button label={tr('Build from my box', '自分のボックスで作る')} onPress={() => openBoss(boss.id)} />
        )}
      </Screen>
    );
  }

  const choosePreset = (preset: PartyConfig['preset']) => {
    setConfig(presetConfig(preset, { weather: settings.weather }, settings.weather));
    setExcluded(new Set());
  };

  const patchLobby = (patch: Partial<LobbyConfig>) => {
    setConfig((prev) => ({ ...prev, lobby: { ...prev.lobby, ...patch }, preset: 'custom' }));
  };

  const share = async (party: PartyResult) => {
    const encoded = encodeParty(party);
    const text = [
      `${language === 'ja' ? form.nameJa : form.nameEn} — ${party.verdict.headline}`,
      partyToText(party, catalogue, language),
      '',
      encoded.code,
    ].join('\n');
    const ok = await copyText(text);
    await shareText(text);
    setShared(true);
    showNotice(
      ok
        ? tr(`Party copied (${encoded.length} chars).`, `パーティをコピーしました（${encoded.length}文字）。`)
        : tr('Share sheet opened.', '共有シートを開きました。'),
      'success',
    );
  };

  const copyList = async (party: PartyResult) => {
    const ok = await copyText(partyToText(party, catalogue, language));
    showNotice(ok ? tr('In-game list copied.', 'ゲーム用リストをコピーしました。') : tr('Clipboard unavailable.', 'クリップボードを使えません。'), ok ? 'success' : 'warning');
  };

  const sharePageLink = async (party: PartyResult) => {
    const link = partyShareUrl(encodeParty(party).code);
    const ok = await copyText(link);
    await shareText(link);
    setShared(true);
    showNotice(
      ok
        ? tr('Party page link copied. Anyone can open it in a browser.', 'パーティページのリンクをコピーしました。ブラウザで誰でも開けます。')
        : tr('Share sheet opened.', '共有シートを開きました。'),
      'success',
    );
  };

  const save = async (party: PartyResult) => {
    const preset = presetDefinition(party.config.preset);
    const fallbackName = `${language === 'ja' ? form.nameJa : form.nameEn} · ${language === 'ja' ? preset.labelJa : preset.labelEn}`;
    const name = saveName.trim() || fallbackName;
    const stored = await saveParty(party, name, currentPartyId);
    setCurrentPartyId(stored.id);
    setSaveName(name);
    showNotice(
      currentPartyId ? tr('Party updated.', 'パーティを更新しました。') : tr('Party saved.', 'パーティを保存しました。'),
      'success',
    );
  };

  const swap = (slot: PartySlot) => {
    setExcluded((prev) => new Set([...prev, slot.pokemonId]));
  };

  const fastMoves = [...new Set(boss.movesets.map((set) => set.fast))];
  const chargedMoves = [...new Set(boss.movesets.map((set) => set.charged))];

  return (
    <Screen
      title={language === 'ja' ? form.nameJa : form.nameEn}
      subtitle={`${KIND_LABEL[boss.kind][language]} · CP ${boss.bossCp} · HP ${boss.bossHp}`}
      onBack={back}
      right={
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={tr('Host this raid', 'このレイドをホスト')}
            onPress={() => push({ name: 'raidHub', key: `raidHub:${Date.now()}`, bossId: boss.id, mode: 'host' })}
            style={{ padding: 6 }}
          >
            <Text variant="small" color={colors.accent} style={{ fontWeight: '800' }}>{tr('Host', 'ホスト')}</Text>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={() => openBoss(boss.id)} style={{ padding: 6 }}>
            <Text variant="small" color={colors.accent} style={{ fontWeight: '800' }}>{tr('Reload', '再計算')}</Text>
          </Pressable>
        </View>
      }
    >
      <StaleBanner reason={staleReason} />
      {boss.startsAt > now ? (
        <Callout tone="warning" title={tr('Upcoming boss', '予定のボス')}>
          {isMax
            ? tr('This Max boss has not hatched yet.', 'このダイマックスボスはまだ出現していません。')
            : tr('This boss has not hatched yet. The party below is a preview.', 'このボスはまだ孵化していません。下のパーティはプレビューです。')}
        </Callout>
      ) : null}
      <Card>
        <View style={{ flexDirection: 'row', gap: 4 }}>
          <TypePill type={form.type1} lang={language} />
          {form.type2 ? <TypePill type={form.type2} lang={language} /> : null}
        </View>
        <View style={{ gap: spacing.xs }}>
          <Text variant="caption" color={colors.muted}>{tr('FAST MOVES', 'ノーマルアタック')}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4 }}>
            {fastMoves.map((moveId) => (
              <View key={moveId} style={{ backgroundColor: colors.accentSoft, borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 3 }}>
                <Text variant="caption" color={colors.accent} style={{ textTransform: 'none', fontSize: 10 }}>
                  {moves.get(moveId)?.name ?? moveId}
                </Text>
              </View>
            ))}
          </View>
          <Text variant="caption" color={colors.muted} style={{ marginTop: 2 }}>{tr('CHARGED MOVES', 'スペシャルアタック')}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4 }}>
            {chargedMoves.map((moveId) => (
              <View key={moveId} style={{ backgroundColor: colors.surfaceAlt, borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 3 }}>
                <Text variant="caption" color={colors.ink} style={{ textTransform: 'none', fontSize: 10 }}>
                  {moves.get(moveId)?.name ?? moveId}
                </Text>
              </View>
            ))}
          </View>
        </View>
        {isMax ? null : (
          <Text variant="caption" color={colors.faint}>{tr('Party is ranked against the worst moveset.', '最も厳しい技構成で計算しています。')}</Text>
        )}
      </Card>

      {isMax ? (
        <MaxBattleIntelCard />
      ) : result ? (
        <>
      <SectionTitle>{tr('Lobby', 'ロビー')}</SectionTitle>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
        {PRESETS.map((preset) => (
          <Chip
            key={preset.id}
            label={language === 'ja' ? preset.labelJa : preset.labelEn}
            selected={config.preset === preset.id}
            onPress={() => choosePreset(preset.id)}
          />
        ))}
      </ScrollView>
      <Text variant="small" color={colors.muted}>{language === 'ja' ? presetDefinition(config.preset).descriptionJa : presetDefinition(config.preset).descriptionEn}</Text>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={
          advanced
            ? tr('Hide advanced options', '詳細設定を閉じる')
            : tr('Advanced options', '詳細設定を開く')
        }
        accessibilityState={{ expanded: advanced }}
        // react-native-web drops accessibilityState; mirror the disclosure for the DOM.
        aria-expanded={advanced}
        onPress={() => setAdvanced((v) => !v)}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44 }}
      >
        <Text variant="caption" color={colors.accent}>{advanced ? tr('HIDE ADVANCED', '詳細を閉じる') : tr('ADVANCED', '詳細設定')}</Text>
        <Text variant="caption" color={colors.accent}>{advanced ? '▾' : '›'}</Text>
      </Pressable>

      {advanced ? (
        <AdvancedPanel
          config={config}
          patchLobby={patchLobby}
          setConfig={setConfig}
          megaOptions={megaOptions}
        />
      ) : null}

      <Card style={{ borderColor: verdictTone(result), borderWidth: 1.5 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <View style={{ backgroundColor: verdictTone(result), borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3 }}>
            <Text variant="caption" color="#FFFFFF" style={{ textTransform: 'none' }}>{result.verdict.label.replace('_', ' ')}</Text>
          </View>
          <Text variant="small" color={colors.muted} style={{ flex: 1 }}>{result.verdict.headline}</Text>
        </View>
        <View style={{ flexDirection: 'row', gap: spacing.md }}>
          <Metric label={tr('TTW', '撃破時間')} value={`${Math.round(result.verdict.ttwSeconds)}s`} />
          <Metric label={tr('Coverage', 'カバー率')} value={`${result.verdict.firstPartyCoverage}%`} />
          <Metric label={tr('Players', '人数')} value={`${result.config.lobby.players}`} note={`${result.verdict.playersNeeded} ${tr('needed', '必要')}`} />
        </View>
        <Text variant="small" color={colors.muted}>{result.verdict.advice}</Text>
        <Text variant="caption" color={colors.faint} style={{ textTransform: 'none' }}>{result.configSentence}</Text>
      </Card>

      <TopCountersCard counters={counters} />
      <CatchCpCard boss={boss} form={form} forms={forms} weather={config.lobby.weather} />
      {coverage ? <TeamCoverageCard coverage={coverage} /> : null}

      <SectionTitle action={<Text variant="caption" color={colors.faint}>{result.partyDps.toFixed(1)} DPS</Text>}>
        {tr('Your six', '6匹のパーティ')}
      </SectionTitle>
      {result.slots.length === 0 ? (
        <Card>
          <Text variant="body" color={colors.muted}>{tr('No usable counters in this box. Auto IV an attacker or relax the filters.', '使える対策ポケモンがいません。自動IVで対策を追加するか、フィルターを緩めてください。')}</Text>
        </Card>
      ) : (
        result.slots.map((slot, index) => {
          const slotForm = forms.get(slot.formId);
          const fast = moves.get(slot.fastMove);
          const charged = moves.get(slot.chargedMove);
          return (
            <Card key={`${slot.pokemonId}-${index}`}>
              <View style={{ flexDirection: 'row', gap: spacing.md, alignItems: 'center' }}>
                <Text variant="heading" color={colors.faint} style={{ width: 18 }}>{index + 1}</Text>
                <PokemonAvatar form={slotForm} size={44} />
                <View style={{ flex: 1 }}>
                  <Text variant="heading">{slotForm ? (language === 'ja' ? slotForm.nameJa : slotForm.nameEn) : slot.formId}</Text>
                  <Text variant="small" color={colors.muted}>L{formatLevel(slot.levelX2)} · CP {slot.cp} · {slot.ivs.atk}/{slot.ivs.def}/{slot.ivs.sta}</Text>
                  <Text variant="small" color={colors.muted}>{fast?.name ?? slot.fastMove} / {charged?.name ?? slot.chargedMove}</Text>
                </View>
                <View style={{ alignItems: 'flex-end', gap: 2 }}>
                  <Text variant="mono" color={colors.accent}>{slot.dps.toFixed(1)} DPS</Text>
                  <Text variant="caption" color={colors.muted}>{slot.damageShare}% · TDO {Math.round(slot.tdo).toLocaleString('en-US')}</Text>
                </View>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                <Text variant="caption" color={colors.faint} style={{ flex: 1, textTransform: 'none' }}>{slot.reasons.join(' · ')}</Text>
                <Button label={tr('Swap out', '交代')} onPress={() => swap(slot)} variant="ghost" />
              </View>
            </Card>
          );
        })
      )}
      {excluded.size > 0 ? (
        <Button label={tr('Reset swaps', '交代をリセット')} onPress={() => setExcluded(new Set())} variant="secondary" />
      ) : null}

      {result.warnings.length > 0 ? (
        <Callout tone="warning" title={tr('Assumptions', '前提')}>
          {result.warnings.join(' ')}
        </Callout>
      ) : null}

      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        <Button label={tr('Copy in-game list', 'ゲーム用リストをコピー')} onPress={() => copyList(result)} variant="secondary" style={{ flex: 1 }} />
        <Button label={tr('Share', '共有')} onPress={() => share(result)} style={{ flex: 1 }} />
      </View>
      {pro ? (
        <Button label={tr('Share page link', 'ページリンクを共有')} onPress={() => sharePageLink(result)} variant="secondary" />
      ) : null}
      {shared ? (
        <Card>
          <Text variant="caption" color={colors.muted}>{tr('PARTY CODE', 'パーティコード')}</Text>
          <Text variant="mono" selectable style={{ backgroundColor: colors.surfaceAlt, padding: spacing.sm, borderRadius: 8 }}>{encodeParty(result).code}</Text>
          <Text variant="small" color={colors.muted}>
            {encodeParty(result).length} / 400 {tr('characters', '文字')}
            {encodeParty(result).overLimit ? ` · ${tr('too long for one message', '1通には長すぎます')}` : ''}
          </Text>
          {pro ? (
            <>
              <Text variant="caption" color={colors.muted}>{tr('PARTY PAGE LINK', 'パーティページリンク')}</Text>
              <Text variant="mono" selectable style={{ backgroundColor: colors.surfaceAlt, padding: spacing.sm, borderRadius: 8 }}>
                {partyShareUrl(encodeParty(result).code)}
              </Text>
              <Text variant="small" color={colors.muted}>
                {tr('A friend can read this static page in a browser without the app. No account is needed, and only the party code is in the link.', 'アプリなしでブラウザから読める静的ページです。アカウント不要で、リンクにはパーティコードだけが含まれます。')}
              </Text>
            </>
          ) : (
            <Text variant="caption" color={colors.faint} style={{ textTransform: 'none' }}>
              {tr('Static party page links are Pro. The party code stays free and works offline for anyone with the app.', '静的パーティページのリンクはPro機能です。パーティコードは無料で、アプリがあればオフラインでも使えます。')}
            </Text>
          )}
        </Card>
      ) : null}

      <Card>
        <Text variant="caption" color={colors.muted}>{tr('SAVE AS PRESET', 'プリセットとして保存')}</Text>
        <View style={{ flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-end' }}>
          <View style={{ flex: 1 }}>
            <Input value={saveName} onChangeText={setSaveName} placeholder={`${form.nameEn} party`} />
          </View>
          <Button label={currentPartyId ? tr('Update party', 'パーティを更新') : tr('Save', '保存')} onPress={() => save(result)} />
        </View>
        {result.slots.some((slot) => slot.powerUpDust > 0) ? (
          <Text variant="caption" color={colors.faint} style={{ textTransform: 'none' }}>
            {tr('Power-up costs shown are from the current level to the level used; no candy is spent by this plan.', '表示される強化コストは現在レベルから使用レベルまでです。この計画でアメは消費しません。')}
          </Text>
        ) : null}
      </Card>
        </>
      ) : null}
    </Screen>
  );
}

function AdvancedPanel({
  config,
  patchLobby,
  setConfig,
  megaOptions,
}: {
  config: PartyConfig;
  patchLobby: (patch: Partial<LobbyConfig>) => void;
  setConfig: React.Dispatch<React.SetStateAction<PartyConfig>>;
  megaOptions: Array<{ id: string; form: import('@pt/engine').Form | undefined }>;
}) {
  const { tr, language } = useApp();
  const lobby = config.lobby;
  return (
    <Card>
      <Text variant="caption" color={colors.muted}>{tr('PLAYERS', '人数')}</Text>
      <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
        {[1, 2, 3, 4, 6, 10, 20].map((n) => (
          <Chip key={n} label={String(n)} selected={lobby.players === n} onPress={() => patchLobby({ players: n, remote: false })} />
        ))}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <Text variant="small" style={{ flex: 1 }}>{tr('Remote raid', 'リモートレイド')}</Text>
        <SwitchControl
          value={lobby.remote}
          onValueChange={(v) => patchLobby({ remote: v })}
          accessibilityLabel={tr('Remote raid', 'リモートレイド')}
          trackColor={{ true: colors.accent, false: colors.border }}
        />
      </View>
      <Text variant="caption" color={colors.muted}>{tr('FRIENDSHIP', 'フレンドレベル')}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {(['none', 'good', 'great', 'ultra', 'best', 'forever'] as FriendshipLevel[]).map((level) => (
          <Chip key={level} label={FRIENDSHIP_LABEL[level][language]} selected={lobby.friendship === level} onPress={() => patchLobby({ friendship: level })} />
        ))}
      </View>
      <Text variant="caption" color={colors.muted}>{tr('PARTY PLAY', 'パーティプレイ')}</Text>
      <View style={{ flexDirection: 'row', gap: 6 }}>
        {[1, 2, 3, 4].map((size) => (
          <Chip key={size} label={`${size}`} selected={lobby.partySize === size} onPress={() => patchLobby({ partySize: size, partyPower: size > 1 ? lobby.partyPower : false })} />
        ))}
        <Chip label={tr('Party Power', 'パーティパワー')} selected={lobby.partyPower} onPress={() => patchLobby({ partyPower: !lobby.partyPower })} color={colors.info} />
      </View>
      <Text variant="caption" color={colors.muted}>{tr('WEATHER', '天候')}</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
        {(Object.keys(WEATHER_LABEL) as Weather[]).map((weather) => (
          <Chip key={weather} label={WEATHER_LABEL[weather][language]} selected={lobby.weather === weather} onPress={() => patchLobby({ weather })} color={colors.info} />
        ))}
      </ScrollView>
      <Text variant="caption" color={colors.muted}>{tr('DODGE', '回避')}</Text>
      <View style={{ flexDirection: 'row', gap: 6 }}>
        {(['none', 'realistic', 'perfect'] as const).map((dodge) => (
          <Chip key={dodge} label={dodge === 'none' ? tr('None', 'なし') : dodge === 'realistic' ? tr('Realistic', '現実的') : tr('Perfect', '完璧')} selected={lobby.dodge === dodge} onPress={() => patchLobby({ dodge })} />
        ))}
      </View>
      <Text variant="caption" color={colors.muted}>{tr('MEGA', 'メガ')}</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
        <Chip label={tr('None', 'なし')} selected={lobby.megaFormId === null} onPress={() => patchLobby({ megaFormId: null, megaLevel: 0 })} />
        {megaOptions.map(({ id, form }) => (
          <Chip key={id} label={form!.nameEn.replace(/\s*\(.+\)$/, '')} selected={lobby.megaFormId === id} onPress={() => patchLobby({ megaFormId: id, megaLevel: 2 })} />
        ))}
      </ScrollView>
      {lobby.megaFormId ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <Text variant="small" style={{ flex: 1 }}>{tr('A mega was already used this lobby', 'このロビーでメガを使用済み')}</Text>
          <SwitchControl
            value={Boolean(lobby.megaAlreadyUsed)}
            onValueChange={(v) => patchLobby({ megaAlreadyUsed: v })}
            accessibilityLabel={tr('A mega was already used this lobby', 'このロビーでメガを使用済み')}
            trackColor={{ true: colors.accent, false: colors.border }}
          />
        </View>
      ) : null}
      <Divider />
      <Text variant="caption" color={colors.muted}>{tr('MODE', 'モード')}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {(['max_dps', 'max_tdo', 'survive_clock', 'cheapest', 'keep_one_each'] as const).map((mode) => (
          <Chip key={mode} label={modeLabel(mode)[language]} selected={config.mode === mode} onPress={() => setConfig((prev) => ({ ...prev, mode }))} />
        ))}
      </View>
      <Divider />
      <Text variant="caption" color={colors.muted}>{tr('FILTERS', 'フィルター')}</Text>
      <SwitchRow label={tr('Allow shadow attackers', 'シャドウを許可')} value={config.filters.allowShadow} onChange={(v) => setConfig((prev) => ({ ...prev, filters: { ...prev.filters, allowShadow: v } }))} />
      <SwitchRow label={tr('Only recorded moves', '記録済みの技のみ')} value={config.filters.requireOwnedMoves} onChange={(v) => setConfig((prev) => ({ ...prev, filters: { ...prev.filters, requireOwnedMoves: v } }))} />
      <SwitchRow label={tr('Keep one of each species', '各種1匹まで')} value={config.filters.keepOneEach} onChange={(v) => setConfig((prev) => ({ ...prev, filters: { ...prev.filters, keepOneEach: v } }))} />
      <Text variant="caption" color={colors.faint} style={{ textTransform: 'none' }}>
        {tr('Advanced values are remembered per boss only when you save the party.', '詳細設定は保存したパーティにのみ記録されます。')}
      </Text>
    </Card>
  );
}

function SwitchRow({ label, value, onChange }: { label: string; value: boolean; onChange: (value: boolean) => void }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
      <Text variant="small" style={{ flex: 1 }}>{label}</Text>
      <SwitchControl
        value={value}
        onValueChange={onChange}
        accessibilityLabel={label}
        trackColor={{ true: colors.accent, false: colors.border }}
      />
    </View>
  );
}

export function SavedPartiesScreen() {
  const { parties, box, forms, moves, today, bundle, tr, language, deleteParty, importParty, showNotice } = useApp();
  const { back, push, openBoss } = useNav();
  const topBossId = today.bosses[0]?.boss.id;

  const groups = new Map<string, typeof parties>();
  for (const party of parties) {
    const key = party.bossFormId ?? 'generic';
    const list = groups.get(key) ?? [];
    list.push(party);
    groups.set(key, list);
  }

  const duplicate = async (party: (typeof parties)[number]) => {
    const now = Date.now();
    const isShared = party.frozenAt !== null;
    await importParty({
      ...party,
      id: newId(now),
      name: `${party.name} copy`,
      slots: isShared ? party.slots : [],
      createdAt: now,
      updatedAt: now,
      frozenAt: isShared ? party.frozenAt : null,
    });
    showNotice(tr('Duplicated.', '複製しました。'), 'success');
  };

  const remove = async (party: (typeof parties)[number]) => {
    const ok = await confirmAction(tr('Delete party?', 'パーティを削除？'), party.name, tr('Delete', '削除'));
    if (ok) await deleteParty(party.id);
  };

  const exportText = async (party: (typeof parties)[number]) => {
    const current = party.pokemonIds.map((id) => box.find((mon) => mon.id === id)).filter((mon): mon is NonNullable<typeof mon> => Boolean(mon));
    const lines = party.frozenAt
      ? party.slots.map((slot, index) => {
          const form = forms.get(slot.formId);
          const fast = moves.get(slot.fastMove)?.name ?? slot.fastMove;
          const charged = moves.get(slot.chargedMove)?.name ?? slot.chargedMove;
          return `${index + 1}. ${form ? (language === 'ja' ? form.nameJa : form.nameEn) : slot.formId} L${formatLevel(slot.levelX2)} — ${fast} / ${charged}`;
        })
      : current.map((mon, index) => {
          const form = forms.get(mon.formId);
          const fast = mon.fastMove ? moves.get(mon.fastMove)?.name ?? mon.fastMove : tr('best fast move', '最適なノーマルアタック');
          const charged = mon.chargedMove ? moves.get(mon.chargedMove)?.name ?? mon.chargedMove : tr('best charged move', '最適なスペシャルアタック');
          return `${index + 1}. ${form ? (language === 'ja' ? form.nameJa : form.nameEn) : mon.formId} L${formatLevel(mon.levelX2)} — ${fast} / ${charged}`;
        });
    const ok = await copyText([party.name, ...lines].join('\n'));
    showNotice(ok ? tr('Party text copied.', 'パーティ文をコピーしました。') : tr('Clipboard unavailable.', 'クリップボードを使えません。'), ok ? 'success' : 'warning');
  };

  return (
    <Screen title={tr('Saved parties', '保存パーティ')} onBack={back}>
      {parties.length === 0 ? (
        <EmptyState
          icon="◇"
          title={tr('No saved parties', '保存パーティなし')}
          body={tr('Build a party for a boss and save it. Parties are stored locally and are free forever.', 'ボス用のパーティを作って保存します。端末内に保存され、永久無料です。')}
          action={
            <Button
              label={topBossId ? tr('Build a party', 'パーティを組む') : tr('Boss list', 'ボス一覧')}
              onPress={() => {
                // Go straight to the builder when the rotation has a boss; the
                // boss list is the honest fallback when it does not.
                if (topBossId) openBoss(topBossId);
                else push({ name: 'bosses', key: `bosses:${Date.now()}` });
              }}
            />
          }
        />
      ) : (
        [...groups.entries()].map(([key, list]) => {
          const form = key === 'generic' ? undefined : forms.get(key);
          return (
            <View key={key} style={{ gap: spacing.sm }}>
              <SectionTitle>{form ? (language === 'ja' ? form.nameJa : form.nameEn) : tr('Generic', '汎用')}</SectionTitle>
              {list.map((party) => (
                <Card key={party.id}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                    <Text variant="heading" style={{ flex: 1 }}>{party.name}</Text>
                    {party.frozenAt ? (
                      <Text variant="caption" color={colors.warn} style={{ textTransform: 'none' }}>{tr('frozen', '凍結')} {formatDate(party.frozenAt, language)}</Text>
                    ) : null}
                  </View>
                  <Text variant="small" color={colors.muted}>
                    {party.frozenAt ? party.slots.length : party.pokemonIds.filter((id) => box.some((mon) => mon.id === id)).length} {tr('slots', '枠')} · {formatDate(party.createdAt, language)}
                    {party.frozenAt ? ` · ${tr('frozen snapshot', '凍結スナップショット')}` : ` · ${tr('live box', '現在のボックス')}`}
                  </Text>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4 }}>
                    {(party.frozenAt ? party.slots : party.pokemonIds.map((id) => {
                      const mon = box.find((m) => m.id === id);
                      return mon ? { pokemonId: mon.id, formId: mon.formId } : null;
                    }).filter(Boolean)).map((slot) => {
                      if (!slot) return null;
                      const slotForm = forms.get(slot.formId);
                      return (
                        <View key={slot.pokemonId} style={{ backgroundColor: colors.surfaceAlt, borderRadius: 6, paddingHorizontal: 6, paddingVertical: 3 }}>
                          <Text variant="caption" color={colors.muted} style={{ textTransform: 'none' }}>{slotForm ? (language === 'ja' ? slotForm.nameJa : slotForm.nameEn) : slot.formId}</Text>
                        </View>
                      );
                    })}
                  </View>
                  {!party.frozenAt && party.bossFormId && bundle.bosses.find((boss) => boss.formId === party.bossFormId)?.kind === 'max' ? (
                    <Text variant="caption" color={colors.faint} style={{ textTransform: 'none' }}>
                      {tr('Max Battles have no party builder in this bundle.', 'このデータではダイマックスバトルのパーティ編成に対応していません。')}
                    </Text>
                  ) : null}
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
                    {party.bossFormId && (party.frozenAt || bundle.bosses.find((boss) => boss.formId === party.bossFormId)?.kind !== 'max') ? (
                      <Button
                        label={party.frozenAt ? tr('View', '表示') : tr('Edit', '編集')}
                        onPress={() => push({ name: 'boss', key: `boss:${Date.now()}`, bossIdOrFormId: party.bossFormId!, partyId: party.id })}
                        variant="secondary"
                      />
                    ) : null}
                    <Button label={tr('Duplicate', '複製')} onPress={() => duplicate(party)} variant="secondary" />
                    <Button label={tr('Copy text', '文をコピー')} onPress={() => exportText(party)} variant="secondary" />
                    <Button label={tr('Delete', '削除')} onPress={() => remove(party)} variant="danger" />
                  </View>
                </Card>
              ))}
            </View>
          );
        })
      )}
      <Text variant="caption" color={colors.faint} style={{ textTransform: 'none' }}>
        {tr('A shared party stores a snapshot of its slots. A saved local party reads your current box, so transferred Pokémon disappear from it.', '共有パーティは枠のスナップショットを保存します。ローカル保存は現在のボックスを参照するため、送ったポケモンは表示されません。')}
      </Text>
    </Screen>
  );
}
