import React, { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import {
  FlatList,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import {
  DEFAULT_LOBBY,
  attackAtLevel,
  breakpointPlan,
  buildDex,
  buildTrashReport,
  cpAtLevel,
  evaluateTriage,
  formatLevel,
  formatUsesPvp,
  GAME_NICKNAME_MAX,
  ivPercent,
  ivStars,
  moveCycle,
  NAMING_PRESETS,
  NAMING_TOKENS,
  namingPresetFor,
  normalizeNamingFormat,
  renderPokemonName,
  parseSearch,
  matchesSearch,
  powerUpCostBetween,
  solveLevels,
  type DexEntry,
  type Form,
  type Ivs,
  type LeagueId,
  type Move,
  type OwnedPokemon,
  type PvpRank,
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
  IvBar,
  Metric,
  ProgressBar,
  Screen,
  SearchField,
  SectionTitle,
  Segmented,
  SwitchControl,
  Text,
  TypePill,
} from '../components/ui';
import { MiniIv, PokemonAvatar, PokemonRow, RankChip } from '../components/pokemon';
import { PurificationCard } from '../components/purification-card';
import { EvolutionPreviewCard } from '../components/evolution';
import { CatchCardPanel } from '../components/catch-card-panel';
import { CompareCard } from '../components/compare-card';
import { BoxHistoryCard } from '../components/box-history';
import { FAVOURITE_MARKS, favouriteMarkInfo, withFavouriteMark } from '../favourite-marks';
import { SearchAction } from '../components/search-action';
import { colors, radius, spacing, typeColors } from '../theme';
import { confirmAction } from '../platform/confirm';
import { copyText } from '../platform/clipboard';
import { levelLabel, triageSummary, verdictColor, verdictLabel } from '../format';
import { huntsForDex } from '../hunts';

type BoxFacet = 'all' | 'lucky' | 'shiny' | 'shadow' | 'pvp' | 'hundo' | 'tagged' | 'marked';
type BoxSort = 'recent' | 'cp' | 'iv' | 'rank';

export function BoxScreen() {
  const { box, forms, moves, tr, language, settings, setSetting, bestRankFor, ranksFor, renamePokemonMany, triageFor, transferPokemons, savePokemons, showNotice } = useApp();
  const { push, openScan, selectTab } = useNav();
  const listRef = useRef<FlatList>(null);
  const [comparePair, setComparePair] = useState<[OwnedPokemon, OwnedPokemon] | null>(null);
  const [query, setQuery] = useState('');
  const [facet, setFacet] = useState<BoxFacet>('all');
  const [sort, setSort] = useState<BoxSort>('recent');
  const [selectMode, setSelectMode] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [bulkTag, setBulkTag] = useState('');
  const [renaming, setRenaming] = useState(false);
  const [renameScope, setRenameScope] = useState<'all' | 'selected'>('all');
  const [formatDraft, setFormatDraft] = useState(settings.naming.format);
  const [renamingBusy, setRenamingBusy] = useState(false);

  // Keep typing responsive while a large box filters. The search text updates
  // immediately; the list catches up at a lower priority.
  const deferredQuery = useDeferredValue(query);
  const rows = useMemo(() => {
    const parsed = parseSearch(deferredQuery);
    // Ranking 4,096 spreads per form is the expensive part. Only force it when
    // a facet, sort or query actually depends on the rank; the visible row can
    // compute its own chip lazily in renderItem.
    const needsRank =
      facet === 'pvp' || sort === 'rank' || parsed.terms.some((term) => term.field === 'rank');
    const filtered: Array<{ mon: OwnedPokemon; form: Form; rank?: PvpRank | null }> = [];
    for (const mon of box) {
      if (mon.deletedAt !== null) continue;
      const form = forms.get(mon.formId);
      if (!form) continue;
      const rank = needsRank ? bestRankFor(mon) : undefined;
      if (!matchesSearch(mon, form, parsed, { rank: rank?.rank ?? null })) continue;
      if (facet === 'lucky' && !mon.flags.lucky) continue;
      if (facet === 'shiny' && !mon.flags.shiny) continue;
      if (facet === 'shadow' && !mon.flags.shadow) continue;
      if (facet === 'tagged' && mon.tags.length === 0) continue;
      if (facet === 'marked' && !settings.favouriteMarks?.[mon.id]) continue;
      if (facet === 'hundo' && !(mon.ivAtk === 15 && mon.ivDef === 15 && mon.ivSta === 15)) continue;
      if (facet === 'pvp' && !(rank && rank.rank <= 100)) continue;
      filtered.push({ mon, form, rank });
    }

    filtered.sort((a, b) => {
      if (sort === 'cp') return b.mon.cp - a.mon.cp;
      if (sort === 'iv') {
        const ai = a.mon.ivAtk + a.mon.ivDef + a.mon.ivSta;
        const bi = b.mon.ivAtk + b.mon.ivDef + b.mon.ivSta;
        return bi - ai;
      }
      if (sort === 'rank') return (a.rank?.rank ?? 99999) - (b.rank?.rank ?? 99999);
      return b.mon.createdAt - a.mon.createdAt;
    });
    return filtered;
  }, [bestRankFor, box, deferredQuery, facet, forms, settings.favouriteMarks, sort]);

  const toggleSelected = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectedMons = useMemo(
    () => (selected.size === 0 ? [] : box.filter((m) => selected.has(m.id))),
    [box, selected],
  );

  const effectiveScope = selected.size > 0 ? renameScope : 'all';
  const renameTargets = useMemo(
    () => (effectiveScope === 'selected' ? selectedMons : box),
    [box, effectiveScope, selectedMons],
  );
  const renamePreview = useMemo(() => {
    const format = normalizeNamingFormat(formatDraft);
    const needsPvp = formatUsesPvp(format);
    return renameTargets.slice(0, 3).map((mon) => {
      const form = forms.get(mon.formId);
      return {
        mon,
        form,
        name: form
          ? renderPokemonName({ mon, form, ranks: needsPvp ? ranksFor(mon) : undefined, language, format })
          : '',
      };
    });
  }, [formatDraft, forms, language, ranksFor, renameTargets]);
  const longestPreview = renamePreview.reduce((max, row) => Math.max(max, row.name.length), 0);

  const openRename = () => {
    setFormatDraft(settings.naming.format);
    setRenameScope(selected.size > 0 ? 'selected' : 'all');
    setRenaming(true);
  };

  const applyRename = async () => {
    if (renamingBusy) return;
    const format = normalizeNamingFormat(formatDraft);
    setRenamingBusy(true);
    try {
      const renamed = await renamePokemonMany(renameTargets, format);
      setSetting('naming', { ...settings.naming, format });
      setFormatDraft(format);
      setRenaming(false);
      showNotice(
        renamed > 0
          ? tr(`Named ${renamed} Pokémon.`, `${renamed}匹の名前を変更しました。`)
          : tr('Every name already matches that format.', 'すべての名前がその形式と一致しています。'),
        renamed > 0 ? 'success' : 'info',
      );
    } finally {
      setRenamingBusy(false);
    }
  };

  const applyBulkTag = async () => {
    const tag = bulkTag.trim();
    if (!tag || selectedMons.length === 0) return;
    const changed = selectedMons
      .filter((mon) => !mon.tags.includes(tag))
      .map((mon) => ({ ...mon, tags: [...mon.tags, tag] }));
    if (changed.length > 0) await savePokemons(changed);
    setBulkTag('');
    setSelected(new Set());
    showNotice(
      changed.length > 0
        ? tr(`Tagged ${changed.length}.`, `${changed.length}匹にタグを付けました。`)
        : tr('Already tagged.', 'すでにタグ付きです。'),
      changed.length > 0 ? 'success' : 'info',
    );
  };

  const bulkTransfer = async () => {
    const safe = selectedMons.filter((mon) => (triageFor(mon)?.guardrails.length ?? 0) === 0);
    const skipped = selectedMons.length - safe.length;
    if (safe.length === 0) {
      showNotice(tr('Every selected Pokémon is protected by a guardrail.', '選択した全員がガードレールで保護されています。'), 'warning');
      return;
    }
    const ok = await confirmAction(
      tr('Transfer selected?', '選択したポケモンを送りますか？'),
      tr(
        `${safe.length} will be removed from this device.${skipped ? ` ${skipped} protected will stay.` : ''} This cannot be undone unless you have a backup or Pro box history.`,
        `${safe.length}匹を端末から削除します。${skipped ? `保護対象の${skipped}匹は残ります。` : ''}バックアップまたはProのボックス履歴がない場合は元に戻せません。`,
      ),
      tr('Transfer', '送る'),
    );
    if (!ok) return;
    await transferPokemons(safe.map((mon) => mon.id));
    setSelected(new Set());
    setSelectMode(false);
    showNotice(tr(`Transferred ${safe.length}.`, `${safe.length}匹を送りました。`), 'success');
  };

  const startCompare = () => {
    if (selectedMons.length !== 2) return;
    setComparePair([selectedMons[0]!, selectedMons[1]!]);
    setSelectMode(false);
    setSelected(new Set());
    listRef.current?.scrollToOffset({ offset: 0, animated: true });
  };

  const header = (
    <View style={{ gap: spacing.md, paddingTop: spacing.xs }}>
      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        <Button label={tr('Triage', '整理')} onPress={() => push({ name: 'triage', key: `triage:${Date.now()}` })} variant="secondary" style={{ flex: 1 }} />
        <Button label={tr('Trash report', '整理レポート')} onPress={() => push({ name: 'trash', key: `trash:${Date.now()}` })} variant="secondary" style={{ flex: 1 }} />
        <Button label={tr('Dex', '図鑑')} onPress={() => push({ name: 'dex', key: `dex:${Date.now()}` })} variant="secondary" style={{ flex: 1 }} />
        <Button label={tr('Scans', '履歴')} onPress={() => push({ name: 'scans', key: `scans:${Date.now()}` })} variant="secondary" style={{ flex: 1 }} />
      </View>
      <BoxHistoryCard />
      {comparePair ? (
        <CompareCard
          left={comparePair[0]}
          right={comparePair[1]}
          forms={forms}
          moves={moves}
          ranksFor={ranksFor}
          marks={settings.favouriteMarks ?? {}}
          language={language}
          tr={tr}
          onClose={() => setComparePair(null)}
        />
      ) : null}
      {renaming ? (
        <RenameCard
          format={formatDraft}
          onFormatChange={setFormatDraft}
          preset={namingPresetFor(formatDraft)}
          preview={renamePreview}
          targetCount={renameTargets.length}
          allCount={box.length}
          selectedCount={selected.size}
          scope={effectiveScope}
          onScopeChange={setRenameScope}
          auto={settings.naming.auto}
          onAutoChange={(value) => setSetting('naming', { ...settings.naming, auto: value })}
          busy={renamingBusy}
          onApply={() => void applyRename()}
          onClose={() => setRenaming(false)}
          longest={longestPreview}
          tr={tr}
          language={language}
        />
      ) : null}
      <SearchField value={query} onChangeText={setQuery} placeholder={tr('iv>90  tag:trade  !lucky  #150', 'iv>90  tag:trade  !lucky  #150')} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
        {([
          ['all', tr('All', 'すべて')],
          ['pvp', tr('Top PvP', 'PvP上位')],
          ['hundo', 'Hundo'],
          ['lucky', tr('Lucky', 'キラ')],
          ['shiny', tr('Shiny', '色違い')],
          ['shadow', tr('Shadow', 'シャドウ')],
          ['tagged', tr('Tagged', 'タグ付き')],
          ['marked', tr('Marked', 'マーク')],
        ] as Array<[BoxFacet, string]>).map(([value, label]) => (
          <Chip key={value} label={label} selected={facet === value} onPress={() => setFacet(value)} />
        ))}
      </ScrollView>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <Text variant="caption" color={colors.muted}>
          {rows.length} {tr('shown', '件')}
        </Text>
        <View style={{ flex: 1 }} />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
          {([
            ['recent', tr('Recent', '新しい順')],
            ['cp', 'CP'],
            ['iv', 'IV'],
            ['rank', tr('PvP rank', 'PvP順位')],
          ] as Array<[BoxSort, string]>).map(([value, label]) => (
            <Chip key={value} label={label} selected={sort === value} onPress={() => setSort(value)} color={colors.info} />
          ))}
        </ScrollView>
      </View>
    </View>
  );

  if (box.length === 0) {
    return (
      <Screen title={tr('Box', 'ボックス')} right={<Button label={tr('Auto IV', '自動IV')} onPress={openScan} variant="ghost" />}>
        <EmptyState
          icon="▦"
          title={tr('Your box is empty', 'ボックスは空です')}
          body={tr('Auto IV is the app’s AI scan. It reads the appraisal screen without a screenshot, or you can add a Pokémon by hand. Everything stays on this device.', '自動IVはこのアプリのAIスキャンです。スクリーンショットなしでアセスメント画面を読み取り、手入力でも追加できます。データは端末内に保存されます。')}
          action={<Button label={tr('Start Auto IV', '自動IVを開始')} onPress={openScan} />}
        />
        <BoxHistoryCard />
      </Screen>
    );
  }

  return (
    <Screen
      title={tr('Box', 'ボックス')}
      subtitle={`${box.length} ${tr('Pokémon', '匹')}`}
      scroll={false}
      right={
        <>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={tr('Auto IV AI scan', '自動IV AIスキャン')}
            onPress={openScan}
            style={{ padding: 6, flexDirection: 'row', alignItems: 'center', gap: 4 }}
          >
            <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: colors.accent }} />
            <Text variant="caption" color={colors.accent} style={{ textTransform: 'none', fontWeight: '800' }}>
              {tr('Auto IV', '自動IV')}
            </Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={tr('Batch rename', '一括名前変更')}
            onPress={openRename}
            style={{ padding: 6 }}
          >
            <Text variant="small" color={colors.accent} style={{ fontWeight: '800' }}>
              {tr('Name', '名前')}
            </Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={tr('Select', '選択')}
            onPress={() => {
              setSelectMode((v) => !v);
              setSelected(new Set());
            }}
            style={{ padding: 6 }}
          >
            <Text variant="small" color={colors.accent} style={{ fontWeight: '800' }}>
              {selectMode ? tr('Done', '完了') : tr('Select', '選択')}
            </Text>
          </Pressable>
        </>
      }
    >
      <FlatList
        ref={listRef}
        data={rows}
        keyExtractor={(row) => row.mon.id}
        ListHeaderComponent={header}
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingBottom: selectMode ? 180 : spacing.xxl, gap: spacing.sm }}
        ItemSeparatorComponent={() => <View style={{ height: 6 }} />}
        keyboardShouldPersistTaps="handled"
        initialNumToRender={10}
        maxToRenderPerBatch={8}
        windowSize={7}
        removeClippedSubviews={Platform.OS === 'android'}
        ListEmptyComponent={
          <EmptyState
            icon="⌕"
            title={tr('No matches', '該当なし')}
            body={tr('Try a broader search or clear the facet filters.', '検索を広げるかフィルターを解除してください。')}
            action={<Button label={tr('Clear search', '検索をクリア')} onPress={() => { setQuery(''); setFacet('all'); }} variant="secondary" />}
          />
        }
        renderItem={({ item }) => {
          const mark = favouriteMarkInfo(settings.favouriteMarks?.[item.mon.id]);
          return (
            <PokemonRow
              mon={item.mon}
              form={item.form}
              rank={item.rank === undefined ? bestRankFor(item.mon) : item.rank}
              lang={language}
              markColor={mark?.color ?? null}
              markLabel={mark ? (language === 'ja' ? mark.ja : mark.en) : null}
              selectMode={selectMode}
              selected={selected.has(item.mon.id)}
              onPress={() => {
                if (selectMode) toggleSelected(item.mon.id);
                else push({ name: 'pokemon', key: `pokemon:${item.mon.id}`, pokemonId: item.mon.id });
              }}
            />
          );
        }}
      />
      {selectMode ? (
        <View style={styles.bulkBar}>
          <Text variant="small" color={colors.muted}>
            {selected.size} {tr('selected', '匹選択')}
            {selected.size > 0 ? ` · ${selectedMons.filter((m) => (triageFor(m)?.guardrails.length ?? 0) === 0).length} ${tr('safe to transfer', '送信可能')}` : ''}
          </Text>
          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            <TextInput
              value={bulkTag}
              onChangeText={setBulkTag}
              placeholder={tr('tag name', 'タグ名')}
              placeholderTextColor={colors.faint}
              style={styles.bulkInput}
            />
            <Button label={tr('Tag', 'タグ')} onPress={applyBulkTag} disabled={!bulkTag.trim() || selected.size === 0} variant="secondary" />
            <Button label={tr('Transfer', '送る')} onPress={bulkTransfer} disabled={selected.size === 0} variant="danger" />
          </View>
          <View style={{ flexDirection: 'row', gap: spacing.md, alignItems: 'center', flexWrap: 'wrap' }}>
            <Button
              label={tr('Compare 2', '2匹を比較')}
              onPress={startCompare}
              disabled={selectedMons.length !== 2}
              variant="secondary"
            />
            <Pressable
              accessibilityRole="button"
              onPress={openRename}
              disabled={selected.size === 0}
              style={{ minWidth: 44, minHeight: 44, justifyContent: 'center', alignItems: 'center' }}
            >
              <Text variant="caption" color={selected.size > 0 ? colors.accent : colors.faint}>{tr('NAME SELECTED', '選択した名前を変更')}</Text>
            </Pressable>
            {selected.size === 0 ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => setSelected(new Set(rows.map((r) => r.mon.id)))}
                style={{ minWidth: 44, minHeight: 44, justifyContent: 'center', alignItems: 'center' }}
              >
                <Text variant="caption" color={colors.accent}>{tr('SELECT ALL SHOWN', '表示中をすべて選択')}</Text>
              </Pressable>
            ) : null}
          </View>
        </View>
      ) : null}
    </Screen>
  );
}

function appendNamingToken(format: string, token: string): string {
  const base = format.trimEnd();
  if (!base) return token;
  return `${base}${base.endsWith('}') ? '' : ' '}${token}`;
}

function RenameCard({
  format,
  onFormatChange,
  preset,
  preview,
  targetCount,
  allCount,
  selectedCount,
  scope,
  onScopeChange,
  auto,
  onAutoChange,
  busy,
  onApply,
  onClose,
  longest,
  tr,
  language,
}: {
  format: string;
  onFormatChange: (format: string) => void;
  preset: ReturnType<typeof namingPresetFor>;
  preview: Array<{ mon: OwnedPokemon; form: Form | undefined; name: string }>;
  targetCount: number;
  allCount: number;
  selectedCount: number;
  scope: 'all' | 'selected';
  onScopeChange: (scope: 'all' | 'selected') => void;
  auto: boolean;
  onAutoChange: (value: boolean) => void;
  busy: boolean;
  onApply: () => void;
  onClose: () => void;
  longest: number;
  tr: (en: string, ja: string) => string;
  language: 'en' | 'ja';
}) {
  return (
    <Card style={{ borderColor: colors.accent, borderWidth: 1.5 }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm }}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="heading">{tr('Auto naming', '自動名前変更')}</Text>
          <Text variant="small" color={colors.muted}>
            {tr(
              'Choose one format for the whole Box. The best PvP league and rank are inferred automatically.',
              'ボックス全体の形式をひとつ選びます。PvPリーグと順位は自動で判定されます。',
            )}
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={tr('Close naming', '名前変更を閉じる')}
          onPress={onClose}
          hitSlop={10}
          style={{ minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' }}
        >
          <Text variant="heading" color={colors.muted}>✕</Text>
        </Pressable>
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
        {NAMING_PRESETS.filter((item) => item.id !== 'custom').map((item) => (
          <Chip
            key={item.id}
            label={language === 'ja' ? item.labelJa : item.labelEn}
            selected={preset === item.id}
            onPress={() => onFormatChange(item.format)}
          />
        ))}
      </ScrollView>
      <Text variant="small" color={colors.muted}>
        {preset === 'custom'
          ? tr('Custom format', 'カスタム形式')
          : language === 'ja'
            ? NAMING_PRESETS.find((item) => item.id === preset)?.descriptionJa
            : NAMING_PRESETS.find((item) => item.id === preset)?.descriptionEn}
      </Text>

      <Input
        label={tr('Format', '形式')}
        value={format}
        onChangeText={onFormatChange}
        autoCapitalize="none"
        autoCorrect={false}
        placeholder="G12 15/14/13"
      />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
        {NAMING_TOKENS.map((token) => (
          <Chip
            key={token.token}
            label={token.token}
            onPress={() => onFormatChange(appendNamingToken(format, token.token))}
            color={colors.info}
          />
        ))}
      </ScrollView>
      <Text variant="caption" color={longest > GAME_NICKNAME_MAX ? colors.warn : colors.faint} style={{ textTransform: 'none' }}>
        {longest}/{GAME_NICKNAME_MAX} {tr('in-game characters', 'ゲーム内文字数')}
        {longest > GAME_NICKNAME_MAX
          ? ` · ${tr('shorten the format for a copy-paste name', 'コピー用には短くしてください')}`
          : ''}
      </Text>

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <View style={{ flex: 1 }}>
          <Text variant="small">{tr('Auto-name new captures', '新しい捕獲を自動で名前変更')}</Text>
          <Text variant="caption" color={colors.faint} style={{ textTransform: 'none' }}>
            {tr('Uses this format when Auto IV saves a read.', '自動IVの保存時にこの形式を使います。')}
          </Text>
        </View>
        <SwitchControl
          value={auto}
          onValueChange={onAutoChange}
          accessibilityLabel={tr('Auto-name new captures', '新しい捕獲を自動で名前変更')}
        />
      </View>

      <Segmented
        options={
          selectedCount > 0
            ? [
                { value: 'all', label: tr(`All ${allCount}`, `全${allCount}匹`) },
                { value: 'selected', label: tr(`Selected ${selectedCount}`, `選択${selectedCount}匹`) },
              ]
            : [{ value: 'all', label: tr(`All ${allCount}`, `全${allCount}匹`) }]
        }
        value={scope}
        onChange={(value) => onScopeChange(value as 'all' | 'selected')}
      />

      <View style={{ gap: 4 }}>
        <Text variant="caption" color={colors.muted}>{tr('PREVIEW', 'プレビュー')}</Text>
        {preview.length === 0 ? (
          <Text variant="small" color={colors.muted}>{tr('No Pokémon to name.', '名前を変更するポケモンがいません。')}</Text>
        ) : (
          preview.map((row) => (
            <View key={row.mon.id} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
              <Text variant="small" color={colors.muted} numberOfLines={1} style={{ flex: 1 }}>
                {row.form ? (language === 'ja' ? row.form.nameJa : row.form.nameEn) : row.mon.formId}
              </Text>
              <Text variant="mono" color={colors.ink} numberOfLines={1}>{row.name || '—'}</Text>
            </View>
          ))
        )}
      </View>

      <Text variant="caption" color={colors.faint} style={{ textTransform: 'none' }}>
        {tr('This replaces existing nicknames. Preview before you apply.', '既存のニックネームを置き換えます。適用前にプレビューで確認してください。')}
      </Text>
      <Button
        label={busy ? tr('Naming…', '変更中…') : tr(`Apply to ${targetCount}`, `${targetCount}匹に適用`)}
        onPress={onApply}
        disabled={targetCount === 0}
        loading={busy}
      />
    </Card>
  );
}

export function PokemonScreen() {
  const app = useApp();
  const { box, forms, moves, tr, language, settings, setSetting, savePokemon, renamePokemonMany, transferPokemon, triageFor, ranksFor, showNotice, speciesCountFor } = app;
  const evolutionForms = useMemo(() => app.bundle?.forms ?? [...forms.values()], [app.bundle, forms]);
  const { route, back, push, openIvLab } = useNav();
  const id = route.name === 'pokemon' ? route.pokemonId : '';
  const mon = box.find((m) => m.id === id);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<OwnedPokemon | null>(mon ?? null);
  const [tagInput, setTagInput] = useState('');

  // A store undo or another tab can replace mon while the form is closed.
  // Sync the draft so the next Edit opens the restored values, not old ones.
  useEffect(() => {
    if (!editing) setDraft(mon ?? null);
  }, [editing, mon]);

  if (!mon || !draft) {
    return (
      <Screen title={tr('Pokémon', 'ポケモン')} onBack={back}>
        <EmptyState title={tr('Not found', '見つかりません')} body={tr('This Pokémon is no longer in your box.', 'このポケモンはボックスにありません。')} action={<Button label={tr('Back to box', 'ボックスへ')} onPress={back} />} />
      </Screen>
    );
  }

  const source = editing ? draft : mon;
  const form = forms.get(source.formId);
  if (!form) {
    return (
      <Screen title={tr('Unknown form', '不明なフォルム')} onBack={back}>
        <EmptyState title={tr('Form missing', 'フォルム不明')} body={tr('The catalogue no longer has this form. Re-import a bundle.', 'カタログにこのフォルムがありません。データを再取得してください。')} />
      </Screen>
    );
  }

  const ivs = { atk: source.ivAtk, def: source.ivDef, sta: source.ivSta };
  const marks = settings.favouriteMarks ?? {};
  const mark = marks[mon.id] ?? null;
  const computedCp = cpAtLevel(form, ivs, source.levelX2);
  const ranks = ranksFor(source);
  const triage = triageFor(source) ?? evaluateTriage({ mon: source, form, ranks: { great: ranks.great, ultra: ranks.ultra, master: ranks.master }, speciesCount: speciesCountFor(source.formId) });
  const fastId = source.fastMove && form.fastMoves.includes(source.fastMove) ? source.fastMove : form.fastMoves[0];
  const chargedId = source.chargedMove && form.chargedMoves.includes(source.chargedMove) ? source.chargedMove : form.chargedMoves[0];
  const fast = fastId ? moves.get(fastId) : undefined;
  const breakpoint = fast
    ? breakpointPlan({
        form,
        ivs,
        fromLevelX2: source.levelX2,
        move: fast,
        bossDefence: 200,
        lobby: { ...DEFAULT_LOBBY },
        bossTypes: ['normal'],
        shadow: source.flags.shadow,
      })
    : null;

  const movesets = bestMovesets(form, source, moves).slice(0, 4);
  // The lab opens on the league where this Pokémon ranks best, so its own IVs
  // resolve to a rank instead of landing on an unreachable cap.
  const labLeague = (['great', 'ultra', 'master'] as LeagueId[])
    .filter((league) => ranks[league])
    .sort((a, b) => (ranks[a]!.rank) - (ranks[b]!.rank))[0];

  const updateDraft = (patch: Partial<OwnedPokemon>) => setDraft((prev) => (prev ? { ...prev, ...patch } : prev));

  const save = async () => {
    if (!draft) return;
    const levelSolutions = solveLevels(form, { atk: draft.ivAtk, def: draft.ivDef, sta: draft.ivSta }, computedCp);
    if (levelSolutions.length === 0) {
      showNotice(tr('That CP and IV combination is impossible.', 'そのCPと個体値の組み合わせは成立しません。'), 'danger');
      return;
    }
    await savePokemon({ ...draft, cp: computedCp });
    setEditing(false);
    showNotice(tr('Saved.', '保存しました。'), 'success');
  };

  const autoName = async () => {
    const format = normalizeNamingFormat(settings.naming.format);
    const name = renderPokemonName({
      mon: source,
      form,
      ranks: formatUsesPvp(format) ? ranks : undefined,
      language,
      format,
    });
    if (!name) return;
    if (editing) {
      updateDraft({ nickname: name });
      showNotice(tr('Auto-name applied to the draft. Save changes to keep it.', '自動名を下書きに適用しました。保存してください。'), 'info');
      return;
    }
    const renamed = await renamePokemonMany([mon], format);
    showNotice(
      renamed > 0
        ? tr(`Named ${name}.`, `「${name}」に変更しました。`)
        : tr('This Pokémon already uses that name.', 'このポケモンはすでにその名前です。'),
      renamed > 0 ? 'success' : 'info',
    );
  };

  const transfer = async () => {
    const ok = await confirmAction(
      tr('Transfer this Pokémon?', 'このポケモンを送りますか？'),
      tr('It will be removed from this device. Restore it from a backup, or undo it with Pro box history.', '端末から削除されます。バックアップから戻すか、Proのボックス履歴で元に戻せます。'),
      tr('Transfer', '送る'),
    );
    if (!ok) return;
    await transferPokemon(mon.id);
    back();
  };

  const addTag = () => {
    const tag = tagInput.trim();
    if (!tag) return;
    if (!source.tags.includes(tag)) updateDraft({ tags: [...source.tags, tag] });
    setTagInput('');
  };

  return (
    <Screen
      title={source.nickname || (language === 'ja' ? form.nameJa : form.nameEn)}
      subtitle={`CP ${computedCp} · L${levelLabel(source.levelX2)} · ${ivPercent(ivs).toFixed(1)}%`}
      onBack={back}
      right={
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
          <Pressable accessibilityRole="button" accessibilityLabel={tr('Auto-name', '自動名前変更')} onPress={() => void autoName()} style={{ padding: 6 }}>
            <Text variant="small" color={colors.accent} style={{ fontWeight: '800' }}>{tr('Name', '名前')}</Text>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={() => setEditing((v) => !v)} style={{ padding: 6 }}>
            <Text variant="small" color={colors.accent} style={{ fontWeight: '800' }}>{editing ? tr('Cancel', '取消') : tr('Edit', '編集')}</Text>
          </Pressable>
        </View>
      }
    >
      <Card>
        <View style={{ flexDirection: 'row', gap: spacing.md, alignItems: 'center' }}>
          <PokemonAvatar form={form} size={72} thumbnailUri={source.thumbnailUri} shadow={source.flags.shadow} />
          <View style={{ flex: 1, gap: 4 }}>
            <View style={{ flexDirection: 'row', gap: 4 }}>
              <TypePill type={form.type1} lang={language} />
              {form.type2 ? <TypePill type={form.type2} lang={language} /> : null}
            </View>
            <Text variant="heading">{language === 'ja' ? form.nameJa : form.nameEn}</Text>
            <Text variant="small" color={colors.muted}>{ivStars(ivs)}★ · {ivs.atk}/{ivs.def}/{ivs.sta} · #{form.dex}</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4 }}>
              {source.flags.shiny ? <MiniFlag label={tr('Shiny', '色違い')} tone={colors.gold} /> : null}
              {source.flags.shadow ? <MiniFlag label={tr('Shadow', 'シャドウ')} tone="#6B5A8A" /> : null}
              {source.flags.purified ? <MiniFlag label={tr('Purified', 'リトレーン')} tone={colors.info} /> : null}
              {source.flags.lucky ? <MiniFlag label={tr('Lucky', 'キラ')} tone={colors.gold} /> : null}
              {source.flags.bestBuddy ? <MiniFlag label={tr('Best Buddy', 'ベストバディ')} tone={colors.accent} /> : null}
              {source.flags.favourite ? <MiniFlag label={tr('Favourite', 'お気に入り')} tone={colors.danger} /> : null}
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 5, marginTop: 2 }}>
              <Text variant="caption" color={colors.muted}>{tr('MARK', 'マーク')}</Text>
              {FAVOURITE_MARKS.map((entry) => (
                <Chip
                  key={entry.id}
                  label={language === 'ja' ? entry.ja : entry.en}
                  selected={mark === entry.id}
                  onPress={() =>
                    setSetting(
                      'favouriteMarks',
                      withFavouriteMark(marks, mon.id, mark === entry.id ? null : entry.id),
                    )
                  }
                  color={entry.color}
                />
              ))}
            </View>
          </View>
        </View>
        <Divider />
        <View style={{ gap: 6 }}>
          <IvBar label="ATK" value={source.ivAtk} color={typeColors.fire} />
          <IvBar label="DEF" value={source.ivDef} color={typeColors.water} />
          <IvBar label="STA" value={source.ivSta} color={typeColors.grass} />
        </View>
      </Card>

      {!editing ? <CatchCardPanel mon={mon} form={form} /> : null}

      <Card style={{ borderColor: verdictColor(triage.verdict), borderWidth: 1.5 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <View style={{ backgroundColor: verdictColor(triage.verdict), borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3 }}>
            <Text variant="caption" color="#FFFFFF" style={{ textTransform: 'none' }}>{verdictLabel(triage.verdict, language)}</Text>
          </View>
          <Text variant="small" color={colors.muted} style={{ flex: 1 }}>
            {triageSummary(triage, language)}
          </Text>
        </View>
        {triage.reasons.map((reason) => (
          <View key={reason.ruleId} style={{ flexDirection: 'row', gap: spacing.sm }}>
            <Text variant="small" color={colors.accent}>•</Text>
            <Text variant="small" style={{ flex: 1 }}>{language === 'ja' ? reason.textJa : reason.textEn}</Text>
          </View>
        ))}
        {triage.guardrails.length > 0 ? (
          <Callout tone="warning" title={tr('Never suggested for transfer', '送信を提案しません')}>
            {triage.guardrails.join(' · ')}
          </Callout>
        ) : null}
      </Card>

      {editing ? (
        <Card>
          <SectionTitle>{tr('Edit', '編集')}</SectionTitle>
          <Input label={tr('Nickname', 'ニックネーム')} value={draft.nickname ?? ''} onChangeText={(text) => updateDraft({ nickname: text || null })} placeholder={tr('Optional', '任意')} />
          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            <Stepper label="ATK" value={draft.ivAtk} onChange={(v) => updateDraft({ ivAtk: v })} max={15} />
            <Stepper label="DEF" value={draft.ivDef} onChange={(v) => updateDraft({ ivDef: v })} max={15} />
            <Stepper label="STA" value={draft.ivSta} onChange={(v) => updateDraft({ ivSta: v })} max={15} />
          </View>
          <Stepper label={tr('Level', 'レベル')} value={draft.levelX2} onChange={(v) => updateDraft({ levelX2: v })} min={2} max={100} step={1} format={(v) => formatLevel(v)} />
          <Text variant="small" color={colors.muted}>CP {cpAtLevel(form, { atk: draft.ivAtk, def: draft.ivDef, sta: draft.ivSta }, draft.levelX2)}</Text>
          <Divider />
          <Text variant="caption" color={colors.muted}>{tr('FAST MOVE', 'ノーマルアタック')}</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
            {form.fastMoves.map((moveId) => (
              <Chip key={moveId} label={moves.get(moveId)?.name ?? moveId} selected={draft.fastMove === moveId} onPress={() => updateDraft({ fastMove: moveId })} />
            ))}
          </ScrollView>
          <Text variant="caption" color={colors.muted}>{tr('CHARGED MOVE', 'スペシャルアタック')}</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
            {form.chargedMoves.map((moveId) => (
              <Chip key={moveId} label={moves.get(moveId)?.name ?? moveId} selected={draft.chargedMove === moveId} onPress={() => updateDraft({ chargedMove: moveId })} />
            ))}
          </ScrollView>
          <Divider />
          <Text variant="caption" color={colors.muted}>{tr('FLAGS', 'フラグ')}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {([
              ['favourite', tr('Favourite', 'お気に入り')],
              ['lucky', tr('Lucky', 'キラ')],
              ['shiny', tr('Shiny', '色違い')],
              ['shadow', tr('Shadow', 'シャドウ')],
              ['purified', tr('Purified', 'リトレーン')],
              ['bestBuddy', tr('Best Buddy', 'ベストバディ')],
              ['legendary', tr('Legendary', '伝説')],
              ['mythical', tr('Mythical', '幻')],
            ] as Array<[keyof OwnedPokemon['flags'], string]>).map(([flag, label]) => (
              <Chip
                key={flag}
                label={label}
                selected={draft.flags[flag]}
                onPress={() => {
                  const flags = { ...draft.flags, [flag]: !draft.flags[flag] };
                  if (flag === 'shadow' && flags.shadow) flags.purified = false;
                  if (flag === 'purified' && flags.purified) flags.shadow = false;
                  updateDraft({ flags });
                }}
              />
            ))}
          </View>
          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            <Button label={tr('Save changes', '変更を保存')} onPress={save} style={{ flex: 1 }} />
          </View>
        </Card>
      ) : (
        <>
          <SectionTitle action={<Text variant="caption" color={colors.faint}>{tr('BASE + IV', '種族値+個体値')}</Text>}>
            {tr('Stats', 'ステータス')}
          </SectionTitle>
          <Card>
            <View style={{ flexDirection: 'row', gap: spacing.md }}>
              <Metric label="ATK" value={String(Math.round(attackAtLevel(form, ivs, source.levelX2)))} note={`${form.base.atk}+${ivs.atk}`} />
              <Metric label="DEF" value={String(Math.round((form.base.def + ivs.def) * (attackAtLevel(form, ivs, source.levelX2) / (form.base.atk + ivs.atk))))} note={`${form.base.def}+${ivs.def}`} />
              <Metric label="STA" value={String(Math.floor((form.base.sta + ivs.sta) * (attackAtLevel(form, ivs, source.levelX2) / (form.base.atk + ivs.atk))))} note={`${form.base.sta}+${ivs.sta}`} />
            </View>
            <Divider />
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Text variant="small" color={colors.muted}>{tr('Level', 'レベル')} L{levelLabel(source.levelX2)}</Text>
              <Text variant="small" color={colors.muted}>{tr('Power-up level cap', '強化上限')} L50</Text>
            </View>
            <Text variant="small" color={colors.muted}>
              {tr('Next breakpoint', '次のブレイクポイント')}: {breakpoint?.next ? `L${formatLevel(breakpoint.next.levelX2)} · +${breakpoint.next.damage - (breakpoint.rows.find((r) => r.levelX2 === source.levelX2)?.damage ?? 0)} damage · ${breakpoint.next.dust.toLocaleString('en-US')} dust` : tr('none before L50', 'L50までなし')}
            </Text>
            <Button
              label={tr('Open breakpoint planner', 'ブレイクポイント計画')}
              onPress={() => push({ name: 'breakpoints', key: `bp:${source.id}`, pokemonId: source.id })}
              variant="secondary"
            />
          </Card>

          <PowerUpBudget key={source.id} form={form} source={source} ivs={ivs} />

          {source.flags.shadow ? (
            <PurificationCard form={form} source={source} ivs={ivs} trainerLevel={settings.profile.level} />
          ) : null}

          <EvolutionPreviewCard forms={evolutionForms} form={form} ivs={ivs} levelX2={source.levelX2} />

          <SectionTitle>{tr('PvP ranks', 'PvP順位')}</SectionTitle>
          <Card>
            {(['great', 'ultra', 'master'] as LeagueId[]).map((league) => {
              const rank = ranks[league];
              return (
                <View key={league} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                  <Text variant="small" style={{ width: 64 }}>{league === 'great' ? 'Great' : league === 'ultra' ? 'Ultra' : 'Master'}</Text>
                  {rank ? (
                    <>
                      <RankChip rank={rank} />
                      <Text variant="small" color={colors.muted} style={{ flex: 1 }}>
                        L{formatLevel(rank.levelX2)} · CP {rank.cp} · {rank.percentile}%
                      </Text>
                    </>
                  ) : (
                    <Text variant="small" color={colors.muted}>{tr('not eligible', '対象外')}</Text>
                  )}
                </View>
              );
            })}
            <Divider />
            <Button
              label={tr('All spreads in IV Lab', '個体値ラボで全個体値を開く')}
              onPress={() => openIvLab(form.id, { ivs, league: labLeague })}
              variant="secondary"
            />
            <Text variant="caption" color={colors.faint} style={{ textTransform: 'none' }}>
              {tr(
                'Every legal spread for this species at the cap, with these IVs already ranked.',
                'この種族の全合法個体値と、この個体値の順位を開きます。',
              )}
            </Text>
          </Card>

          <SectionTitle>{tr('Best movesets (neutral)', 'おすすめ技構成（中立）')}</SectionTitle>
          <Card>
            {movesets.length === 0 ? (
              <Text variant="small" color={colors.muted}>{tr('No complete moveset in this bundle.', 'このデータに技構成がありません。')}</Text>
            ) : (
              movesets.map((set, index) => (
                <View key={`${set.fast.id}-${set.charged.id}`} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                  <Text variant="caption" color={index === 0 ? colors.accent : colors.faint}>{index + 1}</Text>
                  <Text variant="small" style={{ flex: 1 }}>{set.fast.name} / {set.charged.name}</Text>
                  <Text variant="mono" color={colors.accent}>{set.dps.toFixed(1)} DPS</Text>
                </View>
              ))
            )}
          </Card>
        </>
      )}

      <SectionTitle>{tr('Tags and notes', 'タグとメモ')}</SectionTitle>
      <Card>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {source.tags.length === 0 ? <Text variant="small" color={colors.muted}>{tr('No tags', 'タグなし')}</Text> : null}
          {source.tags.map((tag) => (
            <Chip
              key={tag}
              label={`${tag} ✕`}
              selected
              onPress={() => {
                const nextTags = source.tags.filter((t) => t !== tag);
                updateDraft({ tags: nextTags });
                if (!editing) void savePokemon({ ...mon, tags: nextTags });
              }}
            />
          ))}
        </View>
        <View style={{ flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-end' }}>
          <View style={{ flex: 1 }}>
            <Input value={tagInput} onChangeText={setTagInput} placeholder={tr('New tag', '新しいタグ')} />
          </View>
          <Button label={tr('Add', '追加')} onPress={() => { addTag(); if (!editing) void savePokemon({ ...mon, tags: [...new Set([...mon.tags, tagInput.trim()])] }); }} variant="secondary" />
        </View>
        <Input
          label={tr('Notes', 'メモ')}
          value={source.notes ?? ''}
          onChangeText={(text) => {
            updateDraft({ notes: text || null });
            if (!editing) void savePokemon({ ...mon, notes: text || null });
          }}
          multiline
          numberOfLines={3}
          placeholder={tr('IVs, trade plans, anything', '個体値、交換予定など')}
          style={{ minHeight: 70, textAlignVertical: 'top' }}
        />
      </Card>

      {!editing ? <BoxHistoryCard pokemonId={mon.id} /> : null}
      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        <Button label={tr('Transfer', '送る')} onPress={transfer} variant="danger" style={{ flex: 1 }} />
      </View>
      <Callout tone="info">
        {tr('PvP ranks are computed from this form and these IVs at the league cap. A transferred Pokémon can be restored from a backup or Pro box history.', 'PvP順位はこのフォルムと個体値からリーグ上限で計算しています。送ったポケモンはバックアップまたはProのボックス履歴から戻せます。')}
      </Callout>
    </Screen>
  );
}

/**
 * What an upgrade actually costs. Calcy-style planners answer this per target
 * level; the details live here so the main card stays about the caught Pokémon.
 */
function PowerUpBudget({ form, source, ivs }: { form: Form; source: OwnedPokemon; ivs: Ivs }) {
  const { tr } = useApp();
  // Only levels above the current one are plans; a passed milestone is not a
  // target and powerUpCostBetween would quote nothing for it.
  const targets = [80, 90, 100].filter((target) => target > source.levelX2);
  const [targetX2, setTargetX2] = useState(() => targets[0] ?? 100);
  // If the level is edited after this card mounts, a now-passed target must not
  // stay selected: fall back to the first milestone that is still ahead.
  const activeTarget = targets.includes(targetX2) ? targetX2 : targets[0];
  const cost =
    activeTarget === undefined
      ? { dust: 0, candy: 0, xl: 0 }
      : powerUpCostBetween(source.levelX2, activeTarget, {
          shadow: source.flags.shadow,
          purified: source.flags.purified,
        });
  const cp = cpAtLevel(form, ivs, activeTarget ?? source.levelX2);
  const steps = activeTarget === undefined ? 0 : activeTarget - source.levelX2;
  return (
    <Card>
      <Text variant="caption" color={colors.muted}>{tr('POWER-UP BUDGET', '強化予算')}</Text>
      {activeTarget === undefined ? (
        <Text variant="small" color={colors.muted}>{tr('Already at the level cap.', 'すでにレベル上限です。')}</Text>
      ) : (
        <>
          <View style={{ flexDirection: 'row', gap: 6 }}>
            {targets.map((target) => (
              <Chip
                key={target}
                label={`L${formatLevel(target)}`}
                selected={activeTarget === target}
                onPress={() => setTargetX2(target)}
              />
            ))}
          </View>
          <View style={{ flexDirection: 'row', gap: spacing.md }}>
            <Metric label={tr('Dust', 'ほしのすな')} value={cost.dust.toLocaleString('en-US')} />
            <Metric label={tr('Candy', 'アメ')} value={String(cost.candy)} />
            <Metric label="XL" value={String(cost.xl)} />
          </View>
          <Text variant="small" color={colors.muted}>
            {tr(
              `L${formatLevel(source.levelX2)} → L${formatLevel(activeTarget)} · CP ${cp} · ${steps} power-up${steps === 1 ? '' : 's'}`,
              `L${formatLevel(source.levelX2)} → L${formatLevel(activeTarget)}・CP ${cp}・強化${steps}回`,
            )}
          </Text>
          <Text variant="caption" color={colors.faint} style={{ textTransform: 'none' }}>
            {source.flags.shadow
              ? tr('Shadow power-ups cost 20% more dust and candy.', 'シャドウの強化はすなとアメが20%多く必要です。')
              : source.flags.purified
                ? tr('Purified power-ups cost 10% less dust and candy.', 'リトレーンの強化はすなとアメが10%安くなります。')
                : tr('Costs are from the current level; nothing is spent by this plan.', '現在レベルからのコストです。この計画で消費はしません。')}
          </Text>
        </>
      )}
    </Card>
  );
}

function Stepper({
  label,
  value,
  onChange,
  min = 0,
  max = 15,
  step = 1,
  format,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  format?: (value: number) => string;
}) {
  return (
    <View style={{ flex: 1, gap: 4 }}>
      <Text variant="caption" color={colors.muted}>{label}</Text>
      <View style={styles.stepper}>
        <Pressable accessibilityRole="button" accessibilityLabel={`Decrease ${label}`} onPress={() => onChange(Math.max(min, value - step))} style={styles.stepButton}>
          <Text variant="heading" color={colors.accent}>−</Text>
        </Pressable>
        <Text variant="mono" style={{ flex: 1, textAlign: 'center' }}>{format ? format(value) : value}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel={`Increase ${label}`} onPress={() => onChange(Math.min(max, value + step))} style={styles.stepButton}>
          <Text variant="heading" color={colors.accent}>+</Text>
        </Pressable>
      </View>
    </View>
  );
}

function MiniFlag({ label, tone }: { label: string; tone: string }) {
  return (
    <View style={{ borderWidth: 1, borderColor: tone, borderRadius: 4, paddingHorizontal: 4, paddingVertical: 1 }}>
      <Text variant="caption" color={tone} style={{ textTransform: 'none', fontSize: 9 }}>{label}</Text>
    </View>
  );
}

export function TriageScreen() {
  const { box, forms, tr, language, savePokemon, triageFor, showNotice } = useApp();
  const { back, push } = useNav();
  const [index, setIndex] = useState(0);
  const [expanded, setExpanded] = useState(true);
  const [history, setHistory] = useState<Array<{ id: string; tags: string[]; index: number }>>([]);
  // The queue is fixed when the screen opens. Tagging removes a card from the
  // live query, so indexing into the live query would skip the next card.
  const [queue] = useState(() => box.filter((m) => m.tags.length === 0 && m.deletedAt === null).map((m) => m.id));
  const mon = box.find((m) => m.id === queue[index] && m.deletedAt === null);

  const apply = async (tag: string) => {
    if (!mon) return;
    setHistory((prev) => [...prev, { id: mon.id, tags: mon.tags, index }]);
    await savePokemon({ ...mon, tags: [...new Set([...mon.tags, tag])] });
    setIndex((i) => i + 1);
    setExpanded(false);
  };

  const undo = async () => {
    const last = history[history.length - 1];
    if (!last) return;
    const target = box.find((m) => m.id === last.id);
    if (target) await savePokemon({ ...target, tags: last.tags });
    setHistory((prev) => prev.slice(0, -1));
    setIndex(last.index);
    setExpanded(true);
  };

  if (queue.length === 0 || !mon) {
    return (
      <Screen title={tr('Triage', '整理')} onBack={back}>
        <EmptyState
          icon="✓"
          title={tr('Everything is tagged', 'すべて分類済み')}
          body={tr('New scans appear here until you give them a keep, trade or trash tag.', '新しいスキャンは、キープ・交換・整理のタグを付けるまでここに表示されます。')}
          action={
            <View style={{ flexDirection: 'row', gap: spacing.sm }}>
              <Button label={tr('Trash report', '整理レポート')} onPress={() => push({ name: 'trash', key: `trash:${Date.now()}` })} />
              <Button label={tr('Back to box', 'ボックスへ')} onPress={back} variant="secondary" />
            </View>
          }
        />
      </Screen>
    );
  }

  const form = forms.get(mon.formId);
  const triage = triageFor(mon);
  const guarded = (triage?.guardrails.length ?? 0) > 0;

  return (
    <Screen title={tr('Triage', '整理')} subtitle={`${index + 1} / ${queue.length}`} onBack={back}>
      <ProgressBar percent={(index / Math.max(1, queue.length)) * 100} />
      <Card>
        <View style={{ flexDirection: 'row', gap: spacing.md, alignItems: 'center' }}>
          <PokemonAvatar form={form} size={56} thumbnailUri={mon.thumbnailUri} shadow={mon.flags.shadow} />
          <View style={{ flex: 1 }}>
            <Text variant="heading">{form ? (language === 'ja' ? form.nameJa : form.nameEn) : mon.formId}</Text>
            <Text variant="small" color={colors.muted}>CP {mon.cp} · L{levelLabel(mon.levelX2)} · {ivPercent({ atk: mon.ivAtk, def: mon.ivDef, sta: mon.ivSta }).toFixed(1)}%</Text>
          </View>
          <View style={{ backgroundColor: triage ? verdictColor(triage.verdict) : colors.muted, borderRadius: 6, paddingHorizontal: 7, paddingVertical: 3 }}>
            <Text variant="caption" color="#FFFFFF" style={{ textTransform: 'none' }}>{triage ? verdictLabel(triage.verdict, language) : '—'}</Text>
          </View>
        </View>
        <MiniIv mon={mon} />
        {triage ? (
          <>
            <Pressable accessibilityRole="button" onPress={() => setExpanded((v) => !v)} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <Text variant="caption" color={colors.accent}>{expanded ? tr('WHY THIS SUGGESTION', '提案の理由') : tr('WHY?', '理由を見る')}</Text>
              <Text variant="caption" color={colors.accent}>{expanded ? '▾' : '›'}</Text>
            </Pressable>
            {expanded ? (
              <View style={{ gap: 4 }}>
                {triage.reasons.map((reason) => (
                  <Text key={reason.ruleId} variant="small" color={colors.muted}>• {language === 'ja' ? reason.textJa : reason.textEn}</Text>
                ))}
              </View>
            ) : null}
            {guarded ? (
              <Callout tone="warning" title={tr('Protected', '保護対象')}>
                {triage.guardrails.join(' · ')} — {tr('Trash is disabled for this Pokémon.', 'このポケモンは整理できません。')}
              </Callout>
            ) : null}
          </>
        ) : null}
      </Card>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
        {([
          ['keep', tr('Keep', 'キープ')],
          ['pvp', 'PvP'],
          ['raid', tr('Raid', 'レイド')],
          ['trade', tr('Trade', '交換')],
          ['trash', tr('Trash', '整理')],
        ] as Array<[string, string]>).map(([tag, label]) => (
          <Button
            key={tag}
            label={label}
            onPress={() => apply(tag)}
            variant={tag === 'trash' ? 'danger' : tag === 'keep' ? 'primary' : 'secondary'}
            disabled={tag === 'trash' && guarded}
            style={{ flexBasis: tag === 'trash' ? '48%' : '31%', flexGrow: 1 }}
          />
        ))}
      </View>
      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        <Button label={tr('Undo', '元に戻す')} onPress={undo} disabled={history.length === 0} variant="secondary" style={{ flex: 1 }} />
        <Button label={tr('Skip', 'スキップ')} onPress={() => { setIndex((i) => i + 1); setExpanded(false); }} variant="ghost" style={{ flex: 1 }} />
      </View>
      <Text variant="caption" color={colors.faint} align="center">
        {tr('Tags are your decision. The app never transfers anything on its own.', 'タグはあなたの判断です。アプリが自動で送ることはありません。')}
      </Text>
    </Screen>
  );
}

export function TrashScreen() {
  const { box, forms, tr, language, transferPokemon, transferPokemons, triageFor, ranksFor, speciesCountFor, showNotice } = useApp();
  const { back } = useNav();
  const [copied, setCopied] = useState(false);

  const report = useMemo(() => {
    const rows = box
      .map((mon) => {
        const form = forms.get(mon.formId);
        if (!form) return null;
        return {
          mon,
          form,
          // Shared caches: every league is still evaluated, but the ranks and
          // species count are O(1) lookups after the first call.
          ranks: ranksFor(mon),
          speciesCount: speciesCountFor(mon.formId),
        };
      })
      .filter((row): row is NonNullable<typeof row> => Boolean(row));
    return buildTrashReport(rows);
  }, [box, forms, ranksFor, speciesCountFor]);

  const copySearch = async () => {
    const ok = await copyText(report.searchString);
    setCopied(ok);
    showNotice(ok ? tr('Search string copied.', '検索文字列をコピーしました。') : tr('Clipboard unavailable.', 'クリップボードを使えません。'), ok ? 'success' : 'warning');
    setTimeout(() => setCopied(false), 2000);
  };

  const transfer = async (id: string) => {
    const mon = box.find((m) => m.id === id);
    if (!mon) return;
    const triage = triageFor(mon);
    if (triage && triage.guardrails.length > 0) {
      showNotice(tr('This Pokémon is protected by a guardrail.', 'このポケモンはガードレールで保護されています。'), 'warning');
      return;
    }
    const ok = await confirmAction(tr('Transfer?', '送りますか？'), tr('This removes it from this device.', '端末から削除されます。'), tr('Transfer', '送る'));
    if (ok) await transferPokemon(id);
  };

  const transferAll = async () => {
    if (report.candidates.length === 0) return;
    const ok = await confirmAction(
      tr('Transfer every candidate?', '候補をすべて送りますか？'),
      tr(`${report.candidates.length} Pokémon will be removed. Protected Pokémon are not included.`, `${report.candidates.length}匹を削除します。保護対象は含まれません。`),
      tr('Transfer all', 'すべて送る'),
    );
    if (!ok) return;
    await transferPokemons(report.candidates.map((candidate) => candidate.mon.id));
    showNotice(tr('Candidates transferred.', '候補を送りました。'), 'success');
  };

  return (
    <Screen title={tr('Trash report', '整理レポート')} onBack={back}>
      <Card>
        <Text variant="display">{report.total}</Text>
        <Text variant="small" color={colors.muted}>{tr('candidates below the keep bar', 'キープ基準以下の候補')}</Text>
        <Text variant="small" color={colors.accent}>{report.keptForSafety} {tr('protected by guardrails', '匹がガードレールで保護')}</Text>
        <Divider />
        <Text variant="caption" color={colors.muted}>{tr('IN-GAME SEARCH STRING', 'ゲーム内検索文字列')}</Text>
        <Text variant="mono" selectable style={{ backgroundColor: colors.surfaceAlt, padding: spacing.sm, borderRadius: 8 }}>{report.searchString}</Text>
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          <Button label={copied ? tr('Copied', 'コピー済み') : tr('Copy search string', '検索文字列をコピー')} onPress={copySearch} style={{ flex: 1 }} />
          <Button label={tr('Transfer all', 'すべて送る')} onPress={transferAll} variant="danger" disabled={report.total === 0} />
        </View>
        <Text variant="caption" color={colors.faint} style={{ textTransform: 'none' }}>
          {tr('Never suggested: lucky, shiny, best buddy, favourite, your only copy of a species, or a top-100 PvP spread.', 'キラ・色違い・ベストバディ・お気に入り・種族唯一・PvP上位100位は提案しません。')}
        </Text>
      </Card>

      {report.candidates.length === 0 ? (
        <EmptyState icon="✓" title={tr('Nothing to transfer', '送る候補なし')} body={tr('No Pokémon falls below every keep rule without a guardrail.', 'ガードレールなしで全キープ基準を下回るポケモンはいません。')} />
      ) : (
        report.candidates.map(({ mon, form, verdict }) => (
          <Card key={mon.id}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
              <PokemonAvatar form={form} size={42} thumbnailUri={mon.thumbnailUri} shadow={mon.flags.shadow} />
              <View style={{ flex: 1 }}>
                <Text variant="heading">{mon.nickname || (language === 'ja' ? form.nameJa : form.nameEn)}</Text>
                <Text variant="small" color={colors.muted}>CP {mon.cp} · L{levelLabel(mon.levelX2)} · {ivPercent(verdict.bestPvpRank ? { atk: mon.ivAtk, def: mon.ivDef, sta: mon.ivSta } : { atk: mon.ivAtk, def: mon.ivDef, sta: mon.ivSta }).toFixed(1)}%</Text>
              </View>
              <Button label={tr('Transfer', '送る')} onPress={() => transfer(mon.id)} variant="danger" />
            </View>
            <Text variant="small" color={colors.muted}>{language === 'ja' ? verdict.reasons[0]?.textJa : verdict.reasons[0]?.textEn}</Text>
          </Card>
        ))
      )}
    </Screen>
  );
}

type DexFilter = 'all' | 'missing' | 'raids' | 'trade' | 'hunting';

export function DexScreen() {
  const { bundle, box, tr, language, now, settings } = useApp();
  const { back, push } = useNav();
  const [generation, setGeneration] = useState(0);
  const [filter, setFilter] = useState<DexFilter>('all');

  const live = useMemo(
    () =>
      new Set(
        bundle.bosses
          .filter((boss) => boss.startsAt <= now && boss.endsAt >= now)
          .map((boss) => boss.formId),
      ),
    [bundle.bosses, now],
  );
  const entries = useMemo(() => buildDex(bundle, box, [...live]), [box, bundle, live]);
  const huntByDex = useMemo(() => {
    const map = new Map<number, { wanted: number; found: number }>();
    for (const entry of entries) {
      const targets = huntsForDex(settings.hunts, entry.dex);
      if (targets.length > 0) {
        map.set(entry.dex, {
          wanted: targets.filter((target) => !target.found).length,
          found: targets.filter((target) => target.found).length,
        });
      }
    }
    return map;
  }, [entries, settings.hunts]);
  const wantedHunts = useMemo(
    () => settings.hunts.filter((target) => !target.found).length,
    [settings.hunts],
  );
  const progress = useMemo(() => {
    const caught = entries.filter((e) => e.caught > 0).length;
    return { caught, total: entries.length, percent: entries.length === 0 ? 0 : (caught / entries.length) * 100 };
  }, [entries]);

  const filtered = useMemo(() => {
    let rows = entries;
    if (generation > 0) {
      const bounds = [151, 251, 386, 493, 649, 721, 809, 905, 1025];
      const start = generation === 1 ? 0 : bounds[generation - 2]!;
      const end = bounds[generation - 1]!;
      rows = rows.filter((e) => e.dex > start && e.dex <= end);
    }
    if (filter === 'missing') rows = rows.filter((e) => e.caught === 0);
    if (filter === 'raids') rows = rows.filter((e) => e.caught === 0 && e.inRaids);
    if (filter === 'trade') rows = rows.filter((e) => e.spares > 0);
    if (filter === 'hunting') rows = rows.filter((e) => (huntByDex.get(e.dex)?.wanted ?? 0) > 0);
    return rows;
  }, [entries, filter, generation, huntByDex]);

  return (
    <Screen
      title={tr('Dex', '図鑑')}
      subtitle={`${progress.caught} / ${progress.total} ${tr('caught', '捕獲')}`}
      onBack={back}
      scroll={false}
      right={
        <>
          <SearchAction />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={tr('Open type lab', 'タイプラボを開く')}
            onPress={() => push({ name: 'types', key: `types:${Date.now()}` })}
            style={{ padding: 6 }}
          >
            <Text variant="small" color={colors.accent} style={{ fontWeight: '800' }}>{tr('Types', 'タイプ')}</Text>
          </Pressable>
        </>
      }
    >
      <FlatList
        data={filtered}
        keyExtractor={(entry) => String(entry.dex)}
        numColumns={3}
        style={{ flex: 1 }}
        initialNumToRender={18}
        maxToRenderPerBatch={12}
        windowSize={7}
        removeClippedSubviews={Platform.OS === 'android'}
        ListHeaderComponent={
          <View style={{ gap: spacing.md, paddingTop: spacing.sm }}>
            <ProgressBar percent={progress.percent} />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
              <Chip label={tr('All', 'すべて')} selected={generation === 0} onPress={() => setGeneration(0)} />
              {Array.from({ length: 9 }, (_, i) => i + 1).map((gen) => (
                <Chip key={gen} label={`Gen ${gen}`} selected={generation === gen} onPress={() => setGeneration(gen)} />
              ))}
            </ScrollView>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {([
                ['all', tr('All', 'すべて')],
                ['missing', tr('Missing', '未登録')],
                ['raids', tr('In raids now', 'レイド出現中')],
                ['trade', tr('Trade fodder', '交換用')],
                ['hunting', tr('Hunting', '探索中')],
              ] as Array<[DexFilter, string]>).map(([value, label]) => (
                <Chip key={value} label={label} selected={filter === value} onPress={() => setFilter(value)} color={colors.info} />
              ))}
            </View>
            <Button
              label={tr(`Open Hunt Board · ${wantedHunts} wanted`, `ハントボードを開く・探索中${wantedHunts}件`)}
              onPress={() => push({ name: 'huntBoard', key: `huntBoard:${Date.now()}` })}
              variant="secondary"
            />
          </View>
        }
        contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingBottom: spacing.xxl }}
        columnWrapperStyle={{ gap: spacing.sm }}
        ItemSeparatorComponent={() => <View style={{ height: spacing.sm }} />}
        ListEmptyComponent={<EmptyState icon="◌" title={tr('No entries', '該当なし')} body={tr('Change the filters.', 'フィルターを変更してください。')} />}
        renderItem={({ item }) => (
          <DexCell
            entry={item}
            hunt={huntByDex.get(item.dex)}
            onPress={() => push({ name: 'dexEntry', key: `dex:${item.dex}`, dex: item.dex })}
          />
        )}
      />
    </Screen>
  );
}

function DexCell({
  entry,
  hunt,
  onPress,
}: {
  entry: DexEntry;
  hunt?: { wanted: number; found: number };
  onPress: () => void;
}) {
  const { tr, language } = useApp();
  const huntLabel = hunt
    ? [
        hunt.wanted > 0 ? `${hunt.wanted} ${tr('wanted', '探索中')}` : null,
        hunt.found > 0 ? `${hunt.found} ${tr('found', '発見済み')}` : null,
      ]
        .filter(Boolean)
        .join(', ')
    : '';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${entry.nameEn} number ${entry.dex}${huntLabel ? `, ${huntLabel}` : ''}`}
      onPress={onPress}
      style={({ pressed }) => [
        {
          flex: 1,
          backgroundColor: entry.caught > 0 ? colors.surface : colors.surfaceAlt,
          borderRadius: radius.md,
          borderWidth: 1,
          borderColor: entry.inRaids && entry.caught === 0 ? colors.accent : colors.border,
          padding: spacing.sm,
          gap: 2,
          minHeight: 86,
          opacity: entry.caught > 0 ? 1 : 0.75,
        },
        pressed && entry.caught > 0 && { opacity: 0.75 },
      ]}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Text variant="caption" color={entry.caught > 0 ? colors.accent : colors.faint}>#{String(entry.dex).padStart(3, '0')}</Text>
        <View style={{ flex: 1 }} />
        {entry.inRaids ? <Text variant="caption" color={colors.accent} style={{ textTransform: 'none' }}>◈</Text> : null}
      </View>
      <Text variant="small" numberOfLines={1} color={entry.caught > 0 ? colors.ink : colors.muted} style={{ fontWeight: '700' }}>
        {language === 'ja' ? entry.nameJa : entry.nameEn}
      </Text>
      <View style={{ flexDirection: 'row', gap: 3, flexWrap: 'wrap' }}>
        {entry.flags.shiny ? <Text variant="caption" color={colors.gold} style={{ textTransform: 'none' }}>✦</Text> : null}
        {entry.flags.shadow ? <Text variant="caption" color="#6B5A8A" style={{ textTransform: 'none' }}>S</Text> : null}
        {entry.flags.purified ? <Text variant="caption" color={colors.info} style={{ textTransform: 'none' }}>P</Text> : null}
        {entry.flags.lucky ? <Text variant="caption" color={colors.gold} style={{ textTransform: 'none' }}>L</Text> : null}
        {entry.flags.mega ? <Text variant="caption" color={colors.accent} style={{ textTransform: 'none' }}>M</Text> : null}
        {hunt && hunt.wanted > 0 ? <Text variant="caption" color={colors.accent} style={{ textTransform: 'none' }}>◎</Text> : null}
        {hunt && hunt.found > 0 ? <Text variant="caption" color={colors.gold} style={{ textTransform: 'none' }}>✓</Text> : null}
      </View>
      <Text variant="caption" color={colors.faint} style={{ textTransform: 'none' }}>
        {entry.caught > 0 ? `${entry.caught} · ${entry.spares} ${tr('spare', '余剰')}` : entry.inRaids ? tr('in raids', '出現中') : tr('missing', '未登録')}
      </Text>
    </Pressable>
  );
}

function bestMovesets(form: Form, mon: OwnedPokemon, moves: Map<string, Move>) {
  const fasts = form.fastMoves.map((id) => moves.get(id)).filter((m): m is NonNullable<typeof m> => Boolean(m?.isFast));
  const chargeds = form.chargedMoves.map((id) => moves.get(id)).filter((m): m is NonNullable<typeof m> => Boolean(m && !m.isFast));
  const attack = attackAtLevel(form, { atk: mon.ivAtk, def: mon.ivDef, sta: mon.ivSta }, mon.levelX2);
  const out: Array<{ fast: NonNullable<(typeof fasts)[number]>; charged: NonNullable<(typeof chargeds)[number]>; dps: number }> = [];
  for (const fast of fasts) {
    for (const charged of chargeds) {
      const cycle = moveCycle(fast, charged, attack, 200, [1], [1]);
      out.push({ fast, charged, dps: cycle.dps });
    }
  }
  return out.sort((a, b) => b.dps - a.dps);
}

const styles = StyleSheet.create({
  bulkBar: {
    position: 'absolute',
    left: spacing.md,
    right: spacing.md,
    bottom: spacing.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    padding: spacing.md,
    gap: spacing.sm,
    shadowColor: '#000',
    shadowOpacity: 0.12,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 6 },
    elevation: 5,
  },
  bulkInput: {
    flex: 1,
    minHeight: 40,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.sm,
    color: colors.ink,
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    minHeight: 38,
  },
  stepButton: { width: 32, alignItems: 'center', justifyContent: 'center' },
});
