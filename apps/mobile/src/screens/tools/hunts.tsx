import React, { useMemo, useState } from 'react';
import {
  FlatList,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import {
  buildDex,
  type DexEntry,
  type Form,
} from '@pt/engine';
import { useApp } from '../../store';
import { useNav } from '../../navigation';
import { PokemonAvatar } from '../../components/pokemon';
import {
  Button,
  Callout,
  Card,
  Chip,
  EmptyState,
  Metric,
  Screen,
  SearchField,
  SectionTitle,
  Segmented,
  Text,
  TypePill,
} from '../../components/ui';
import { colors, radius, spacing } from '../../theme';
import {
  HUNT_VARIANTS,
  HUNT_TARGET_LIMIT,
  cycleHunt,
  findHunt,
  huntBoardRank,
  huntSummary,
  huntSearchMatches,
  huntsForDex,
  huntVariantLabel,
  setHuntFound,
  type HuntTarget,
  type HuntVariant,
} from '../../hunts';

type HuntScope = 'all' | 'wanted' | 'found';
type VariantFilter = 'all' | HuntVariant;

interface HuntIdea {
  form: Form;
  eventName: string;
}

function variantCountLabel(count: number): string {
  return count.toLocaleString('en-US');
}

export function HuntBoardScreen() {
  const {
    bundle,
    box,
    forms,
    language,
    now,
    settings,
    setSetting,
    showNotice,
    tr,
  } = useApp();
  const { back } = useNav();
  const [query, setQuery] = useState('');
  const [scope, setScope] = useState<HuntScope>('all');
  const [variantFilter, setVariantFilter] = useState<VariantFilter>('all');
  const [expandedDex, setExpandedDex] = useState<number | null>(null);

  const live = useMemo(
    () =>
      new Set(
        bundle.bosses
          .filter((boss) => boss.startsAt <= now && boss.endsAt >= now)
          .map((boss) => boss.formId),
      ),
    [bundle.bosses, now],
  );
  const entries = useMemo(
    () => buildDex(bundle, box, [...live]),
    [box, bundle, live],
  );
  const summary = useMemo(() => huntSummary(settings.hunts), [settings.hunts]);
  const shinyDexes = useMemo(() => {
    const dexes = new Set<number>();
    for (const mon of box) {
      if (!mon.flags.shiny) continue;
      const form = forms.get(mon.formId);
      if (form) dexes.add(form.dex);
    }
    return dexes;
    // The box is the source; forms is stable for one catalogue.
  }, [box, forms]);

  // A small, bounded set of event ideas. It deliberately ignores species the
  // trainer already owns as a shiny, and deduplicates forms that share a dex
  // number. Owning the normal form does not satisfy a shiny hunt.
  const ideas = useMemo<HuntIdea[]>(() => {
    const out: HuntIdea[] = [];
    const seenDexes = new Set<number>();
    const events = [...bundle.events]
      .filter((event) => event.endsAt >= now)
      .sort((a, b) => a.startsAt - b.startsAt);
    for (const event of events) {
      for (const formId of event.featuredFormIds) {
        const form = forms.get(formId);
        if (!form || !form.released || shinyDexes.has(form.dex) || seenDexes.has(form.dex)) continue;
        seenDexes.add(form.dex);
        out.push({
          form,
          eventName: language === 'ja' ? event.nameJa : event.nameEn,
        });
        if (out.length >= 4) return out;
      }
    }
    return out;
  }, [shinyDexes, bundle.events, forms, language, now]);

  const filtered = useMemo(() => {
    return entries
      .filter((entry) => {
        if (!huntSearchMatches(entry, query)) return false;
        const targets = huntsForDex(settings.hunts, entry.dex);
        if (scope === 'wanted' && !targets.some((target) => !target.found)) return false;
        if (scope === 'found' && !targets.some((target) => target.found)) return false;
        if (variantFilter !== 'all' && !targets.some((target) => target.variant === variantFilter)) {
          return false;
        }
        return true;
      })
      // Active hunts belong at the top of the board; within a group the dex
      // stays in its familiar order. Searching still narrows the whole list.
      .sort(
        (a, b) =>
          huntBoardRank(huntsForDex(settings.hunts, b.dex)) -
            huntBoardRank(huntsForDex(settings.hunts, a.dex)) || a.dex - b.dex,
      );
  }, [entries, query, scope, settings.hunts, variantFilter]);

  const commit = (next: HuntTarget[], message: string, tone: 'success' | 'info' = 'success') => {
    setSetting('hunts', next);
    showNotice(message, tone);
  };

  const cycleTarget = (dex: number, variant: HuntVariant) => {
    if (!findHunt(settings.hunts, dex, variant) && settings.hunts.length >= HUNT_TARGET_LIMIT) {
      showNotice(
        tr('The Hunt Board is full. Remove a target before adding another.', 'ハントボードがいっぱいです。追加する前に目標を削除してください。'),
        'warning',
      );
      return;
    }
    const next = cycleHunt(settings.hunts, dex, variant);
    const after = findHunt(next, dex, variant);
    const label = huntVariantLabel(variant, language);
    if (!after) {
      commit(
        next,
        tr(`Removed ${label} target.`, `${label}の目標を削除しました。`),
        'info',
      );
    } else if (after.found) {
      commit(
        next,
        tr(`${label} marked found.`, `${label}を発見済みにしました。`),
        'success',
      );
    } else {
      commit(
        next,
        tr(`${label} added to your hunt board.`, `${label}をハントボードに追加しました。`),
        'success',
      );
    }
  };

  const markFound = (dex: number, variant: HuntVariant) => {
    const next = setHuntFound(settings.hunts, dex, variant, true);
    commit(
      next,
      tr(
        `${huntVariantLabel(variant, language)} marked found.`,
        `${huntVariantLabel(variant, language)}を発見済みにしました。`,
      ),
    );
  };

  const addIdea = (form: Form) => {
    if (findHunt(settings.hunts, form.dex, 'shiny')) {
      showNotice(
        tr(
          `${language === 'ja' ? form.nameJa : form.nameEn} is already on your hunt board.`,
          `${language === 'ja' ? form.nameJa : form.nameEn}はすでにハントボードにあります。`,
        ),
        'info',
      );
      return;
    }
    const next = cycleHunt(settings.hunts, form.dex, 'shiny');
    commit(
      next,
      tr(
        `Shiny ${language === 'ja' ? form.nameJa : form.nameEn} added.`,
        `色違い${language === 'ja' ? form.nameJa : form.nameEn}を追加しました。`,
      ),
    );
  };

  const clearFilters = () => {
    setQuery('');
    setScope('all');
    setVariantFilter('all');
  };

  const header = (
    <View style={styles.headerContent}>
      <Card style={styles.summaryCard}>
        <View style={styles.metricRow}>
          <Metric
            label={tr('Targets', '目標')}
            value={variantCountLabel(summary.targets)}
            note={tr('local only', '端末内のみ')}
          />
          <Metric
            label={tr('Wanted', '探している')}
            value={variantCountLabel(summary.wanted)}
            note={tr('still hunting', '探索中')}
          />
          <Metric
            label={tr('Found', '発見済み')}
            value={variantCountLabel(summary.found)}
            note={tr('marked by you', '手動記録')}
          />
        </View>
        <View style={styles.variantSummary}>
          {HUNT_VARIANTS.map((variant) => (
            <View key={variant.id} style={styles.variantSummaryItem}>
              <Text variant="caption" color={colors.faint} style={styles.noTransform}>
                {variant.icon} {huntVariantLabel(variant.id, language)}
              </Text>
              <Text variant="small" color={summary.byVariant[variant.id] > 0 ? colors.ink : colors.faint}>
                {summary.byVariant[variant.id]}
              </Text>
            </View>
          ))}
        </View>
        <Text variant="caption" color={colors.faint} style={styles.noTransform}>
          {tr(
            'A private wishlist on this device. Tap a variant to cycle wanted → found → removed.',
            'この端末だけのウィッシュリスト。タップで「探している→発見済み→削除」を切り替えます。',
          )}
        </Text>
      </Card>

      {settings.hunts.length === 0 ? (
        <Card style={styles.startCard}>
          <Text variant="heading">{tr('Start a hunt', 'ハントを始める')}</Text>
          <Text variant="small" color={colors.muted}>
            {tr(
              'No targets yet. Search the dex below, or add a featured species from a current event. Nothing is uploaded.',
              'まだ目標がありません。下の図鑑から探すか、開催中のイベントの注目種を追加してください。アップロードはしません。',
            )}
          </Text>
          <Button
            label={tr('Browse species', 'ポケモンを探す')}
            onPress={clearFilters}
            variant="secondary"
          />
        </Card>
      ) : null}

      <View style={styles.ideasHeader}>
        <SectionTitle
          action={
            <Text variant="caption" color={colors.faint}>
              {ideas.length > 0 ? tr('FROM EVENTS', 'イベントから') : ''}
            </Text>
          }
        >
          {tr('Hunt ideas', 'ハントのヒント')}
        </SectionTitle>
      </View>
      {ideas.length === 0 ? (
        <Callout tone="info" title={tr('No event targets right now', '今はイベント対象なし')}>
          {tr(
            'There are no missing featured species in the current or upcoming events. The full dex below still works.',
            '開催中・予定のイベントに未所持の注目種はありません。下の図鑑はすべて使えます。',
          )}
        </Callout>
      ) : (
        <Card style={styles.ideasCard}>
          {ideas.map((idea) => {
            const name = language === 'ja' ? idea.form.nameJa : idea.form.nameEn;
            const tracked = Boolean(findHunt(settings.hunts, idea.form.dex, 'shiny'));
            return (
              <View key={idea.form.id} style={styles.ideaRow}>
                <PokemonAvatar form={idea.form} size={36} />
                <View style={styles.ideaText}>
                  <Text variant="small" style={styles.bold}>{name}</Text>
                  <Text variant="caption" color={colors.faint} style={styles.noTransform} numberOfLines={1}>
                    {idea.eventName}
                  </Text>
                </View>
                <Button
                  label={
                    tracked
                      ? tr('Tracked', '登録済み')
                      : tr('Add shiny', '色違いを追加')
                  }
                  onPress={() => addIdea(idea.form)}
                  variant={tracked ? 'ghost' : 'secondary'}
                  disabled={tracked}
                />
              </View>
            );
          })}
        </Card>
      )}

      <SearchField
        value={query}
        onChangeText={setQuery}
        placeholder={tr('Species, #025 or type', 'ポケモン・#025・タイプ')}
      />
      <Segmented
        options={[
          { value: 'all', label: tr('All', 'すべて') },
          { value: 'wanted', label: tr('Wanted', '探索中') },
          { value: 'found', label: tr('Found', '発見済み') },
        ]}
        value={scope}
        onChange={(value) => setScope(value as HuntScope)}
      />
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.filterRow}
      >
        <Chip
          label={tr('All variants', '全バリエーション')}
          selected={variantFilter === 'all'}
          onPress={() => setVariantFilter('all')}
        />
        {HUNT_VARIANTS.map((variant) => (
          <Chip
            key={variant.id}
            label={`${variant.icon} ${huntVariantLabel(variant.id, language)}`}
            selected={variantFilter === variant.id}
            onPress={() => setVariantFilter(variant.id)}
            color={colors.info}
          />
        ))}
      </ScrollView>

      <View style={styles.boardHeader}>
        <Text variant="caption" color={colors.muted}>
          {tr('HUNT BOARD', 'ハントボード')}
        </Text>
        <Text variant="caption" color={colors.faint}>
          {filtered.length} {tr('species', '種')}
        </Text>
      </View>
    </View>
  );

  return (
    <Screen
      title={tr('Hunt board', 'ハントボード')}
      subtitle={
        summary.targets > 0
          ? tr(
              `${summary.wanted} wanted · ${summary.found} found`,
              `${summary.wanted}件探索中・${summary.found}件発見済み`,
            )
          : tr('A local wishlist for every variant', '全バリエーションのローカルウィッシュリスト')
      }
      onBack={back}
      scroll={false}
      right={
        <Text variant="caption" color={colors.faint}>
          {summary.targets} / {entries.length}
        </Text>
      }
    >
      <FlatList
        data={filtered}
        keyExtractor={(entry) => String(entry.dex)}
        ListHeaderComponent={header}
        initialNumToRender={12}
        maxToRenderPerBatch={10}
        windowSize={7}
        removeClippedSubviews={Platform.OS === 'android'}
        keyboardShouldPersistTaps="handled"
        style={styles.list}
        contentContainerStyle={styles.listContent}
        ListEmptyComponent={
          <EmptyState
            icon="✦"
            title={tr('No species match', '該当するポケモンなし')}
            body={tr(
              'Try a broader name, dex number or variant filter. Every released species is here.',
              '名前・図鑑番号・バリエーションの条件を広げてください。全リリース種を掲載しています。',
            )}
            action={
              <Button
                label={tr('Clear filters', 'フィルターを解除')}
                onPress={clearFilters}
                variant="secondary"
              />
            }
          />
        }
        ListFooterComponent={
          <Text variant="caption" color={colors.faint} align="center" style={styles.footer}>
            {tr(
              'Manual marks stay on this device. They are independent of scans and never change your box.',
              '手動の記録は端末内に保存されます。スキャンとは独立し、ボックスを変更しません。',
            )}
          </Text>
        }
        renderItem={({ item }) => (
          <HuntEntryRow
            entry={item}
            targets={huntsForDex(settings.hunts, item.dex)}
            expanded={expandedDex === item.dex}
            language={language}
            tr={tr}
            onToggleExpanded={() =>
              setExpandedDex((current) => (current === item.dex ? null : item.dex))
            }
            onCycle={(variant) => cycleTarget(item.dex, variant)}
            onMarkFound={(variant) => markFound(item.dex, variant)}
          />
        )}
      />
    </Screen>
  );
}

function HuntEntryRow({
  entry,
  targets,
  expanded,
  language,
  tr,
  onToggleExpanded,
  onCycle,
  onMarkFound,
}: {
  entry: DexEntry;
  targets: HuntTarget[];
  expanded: boolean;
  language: 'en' | 'ja';
  tr: (en: string, ja: string) => string;
  onToggleExpanded: () => void;
  onCycle: (variant: HuntVariant) => void;
  onMarkFound: (variant: HuntVariant) => void;
}) {
  const primary = entry.forms[0]?.form;
  const name = language === 'ja' ? entry.nameJa : entry.nameEn;
  const wanted = targets.filter((target) => !target.found);
  const found = targets.filter((target) => target.found);
  const stateLabel =
    targets.length === 0
      ? tr('not tracked', '未登録')
      : wanted.length > 0
        ? tr(`${wanted.length} wanted`, `${wanted.length}件探索中`)
        : tr(`${found.length} found`, `${found.length}件発見済み`);

  return (
    <Card style={styles.rowCard}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${name}, #${String(entry.dex).padStart(3, '0')}, ${stateLabel}`}
        accessibilityState={{ expanded }}
        // react-native-web drops accessibilityState; mirror the disclosure for the DOM.
        aria-expanded={expanded}
        onPress={onToggleExpanded}
        style={({ pressed }) => [styles.rowHeader, pressed && styles.pressed]}
      >
        <PokemonAvatar form={primary} size={44} />
        <View style={styles.rowText}>
          <View style={styles.nameLine}>
            <Text variant="heading" numberOfLines={1} style={styles.name}>
              {name}
            </Text>
            {entry.inRaids ? (
              <Text variant="caption" color={colors.accent} style={styles.noTransform}>
                ◈ {tr('raids', 'レイド')}
              </Text>
            ) : null}
          </View>
          <View style={styles.metaLine}>
            <Text variant="caption" color={colors.faint} style={styles.noTransform}>
              #{String(entry.dex).padStart(3, '0')} ·{' '}
              {entry.caught > 0
                ? tr(`${entry.caught} caught`, `${entry.caught}匹所持`)
                : tr('not caught', '未捕獲')}
            </Text>
            {primary ? <TypePill type={primary.type1} lang={language} /> : null}
          </View>
          <View style={styles.targetDots}>
            {targets.length === 0 ? (
              <Text variant="caption" color={colors.faint} style={styles.noTransform}>
                {tr('Tap to choose variants', 'タップして目標を選ぶ')}
              </Text>
            ) : (
              HUNT_VARIANTS.map((variant) => {
                const target = targets.find((row) => row.variant === variant.id);
                if (!target) return null;
                return (
                  <View
                    key={variant.id}
                    style={[
                      styles.targetDot,
                      target.found ? styles.targetDotFound : styles.targetDotWanted,
                    ]}
                  >
                    <Text
                      variant="caption"
                      color={target.found ? colors.accentInk : colors.accent}
                      style={styles.noTransform}
                    >
                      {variant.icon} {target.found ? tr('found', '発見') : tr('wanted', '探索')}
                    </Text>
                  </View>
                );
              })
            )}
          </View>
        </View>
        <Text variant="heading" color={colors.faint}>
          {expanded ? '▾' : '›'}
        </Text>
      </Pressable>

      {expanded ? (
        <View style={styles.expanded}>
          {entry.flags.shiny || entry.flags.lucky || entry.flags.shadow ? (
            <Text variant="caption" color={colors.muted} style={styles.noTransform}>
              {[
                entry.flags.shiny ? tr('shiny in box', '色違い所持') : null,
                entry.flags.lucky ? tr('lucky in box', 'キラ所持') : null,
                entry.flags.shadow ? tr('shadow in box', 'シャドウ所持') : null,
              ]
                .filter(Boolean)
                .join(' · ')}
            </Text>
          ) : null}
          <View style={styles.variantChips}>
            {HUNT_VARIANTS.map((variant) => {
              const target = targets.find((row) => row.variant === variant.id);
              const selected = Boolean(target);
              const label = target
                ? `${variant.icon} ${huntVariantLabel(variant.id, language)} · ${
                    target.found ? tr('found', '発見') : tr('wanted', '探索')
                  }`
                : `${variant.icon} ${huntVariantLabel(variant.id, language)}`;
              return (
                <Chip
                  key={variant.id}
                  label={label}
                  selected={selected}
                  color={target?.found ? colors.gold : colors.accent}
                  onPress={() => onCycle(variant.id)}
                />
              );
            })}
          </View>
          {wanted.length > 0 ? (
            <View style={styles.foundActions}>
              {wanted.map((target) => (
                <Button
                  key={target.variant}
                  label={tr(
                    `Mark ${huntVariantLabel(target.variant, language)} found`,
                    `${huntVariantLabel(target.variant, language)}を発見済みにする`,
                  )}
                  onPress={() => onMarkFound(target.variant)}
                  variant="ghost"
                  style={styles.foundButton}
                />
              ))}
            </View>
          ) : null}
          <Text variant="caption" color={colors.faint} style={styles.noTransform}>
            {tr(
              'Wanted and found are manual. The box still tracks caught forms separately.',
              '「探索中」「発見済み」は手動記録です。ボックスの捕獲状況とは別に管理されます。',
            )}
          </Text>
        </View>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  list: { flex: 1 },
  listContent: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xxl,
    gap: spacing.sm,
  },
  headerContent: { gap: spacing.md, paddingTop: spacing.xs },
  summaryCard: { borderColor: colors.accent, borderWidth: 1.5 },
  metricRow: { flexDirection: 'row', gap: spacing.md },
  variantSummary: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    paddingVertical: spacing.xs,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  variantSummaryItem: { minWidth: 82, gap: 1 },
  startCard: { backgroundColor: colors.accentSoft, borderColor: colors.accent },
  ideasHeader: { marginTop: spacing.xs },
  ideasCard: { gap: spacing.sm },
  ideaRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  ideaText: { flex: 1, gap: 1 },
  filterRow: { gap: 6, paddingRight: spacing.lg },
  boardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing.xs,
  },
  rowCard: { padding: 0, overflow: 'hidden' },
  rowHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
    padding: spacing.md,
    minHeight: 64,
  },
  pressed: { opacity: 0.8 },
  rowText: { flex: 1, gap: 4, minWidth: 0 },
  nameLine: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  name: { flexShrink: 1 },
  metaLine: { flexDirection: 'row', alignItems: 'center', gap: 5, flexWrap: 'wrap' },
  targetDots: { flexDirection: 'row', flexWrap: 'wrap', gap: 4, marginTop: 2 },
  targetDot: { borderRadius: radius.pill, paddingHorizontal: 7, paddingVertical: 2 },
  targetDotWanted: { backgroundColor: colors.accentSoft },
  targetDotFound: { backgroundColor: colors.accent },
  expanded: {
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: spacing.sm,
  },
  variantChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  foundActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 4 },
  foundButton: { paddingHorizontal: spacing.sm, minHeight: 34 },
  footer: { paddingVertical: spacing.xl, paddingHorizontal: spacing.lg },
  bold: { fontWeight: '700' },
  noTransform: { textTransform: 'none' },
});
