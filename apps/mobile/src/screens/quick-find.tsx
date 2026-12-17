import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BackHandler,
  Platform,
  Pressable,
  SafeAreaView,
  ScrollView,
  TextInput,
  View,
  type ScrollViewInstance,
  type TextStyle,
} from 'react-native';
import { useApp } from '../store';
import { useNav } from '../navigation';
import { Button, SectionTitle, Text } from '../components/ui';
import { colors, radius, spacing } from '../theme';
import {
  buildQuickFindIndex,
  searchQuickFind,
  type QuickFindItem,
  type QuickFindKind,
} from '../search/quickFind';
import { quickFindAction } from '../search/quickFindTargets';
import {
  clearQuickFindRecents,
  readQuickFindRecents,
  rememberQuickFindQuery,
} from '../search/quickFindRecents';

/**
 * Quick Find: one field over species, raids, events, pages and the one action
 * that starts the core loop. Tapping a result navigates; on web, ⌘K / Ctrl+K
 * opens it and the arrow keys move without leaving the field.
 */
export function QuickFindModal() {
  const { bundle, tr, language } = useApp();
  const nav = useNav();
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const [recents, setRecents] = useState<string[]>([]);
  const scroll = useRef<ScrollViewInstance | null>(null);
  const dialog = useRef<React.ComponentRef<typeof View> | null>(null);
  // The trigger can be a header button or the ⌘K shortcut; remember whichever
  // element had focus so closing the modal returns the caret there.
  const returnFocus = useRef<HTMLElement | null>(
    Platform.OS === 'web' && typeof document !== 'undefined'
      ? (document.activeElement as HTMLElement | null)
      : null,
  );

  const items = useMemo(
    () =>
      buildQuickFindIndex({
        forms: bundle.forms,
        bosses: bundle.bosses,
        events: bundle.events,
        language,
      }),
    [bundle, language],
  );
  const results = useMemo(() => searchQuickFind(items, query, 30), [items, query]);
  const groups = useMemo(() => groupResults(results, language), [results, language]);
  // The rows are drawn grouped, so the keyboard must follow the drawn order,
  // not the raw score order.
  const visible = useMemo(() => groups.flatMap((group) => group.items), [groups]);

  useEffect(() => {
    let alive = true;
    void readQuickFindRecents().then((next) => {
      if (alive) setRecents(next);
    });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    setActive(0);
    scroll.current?.scrollTo({ y: 0, animated: false });
  }, [query]);

  const choose = (item: QuickFindItem) => {
    const action = quickFindAction(item, Date.now());
    if (!action) return;
    // Remember only a successful choice, never each keystroke.
    if (query.trim()) void rememberQuickFindQuery(query);
    nav.closeModal();
    switch (action.type) {
      case 'scan':
        nav.openScan();
        return;
      case 'account':
        nav.openAccount();
        return;
      case 'tab':
        nav.openTab(action.tab);
        return;
      case 'route':
        nav.openTab(action.tab, action.route);
        return;
      case 'boss':
        nav.openBoss(action.bossId);
        return;
      case 'event':
        nav.openEvent(action.eventId);
        return;
    }
  };

  const clearRecents = async () => {
    await clearQuickFindRecents();
    setRecents([]);
  };

  // On web the whole modal listens for keys, so arrows work even while the
  // caret is in the field and no result row has DOM focus.
  const chooseRef = useRef(choose);
  chooseRef.current = choose;
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const onKey = (event: KeyboardEvent) => {
      // Japanese/Chinese input: Enter selects a candidate and Escape cancels
      // composition. Do not navigate while the IME owns the key.
      if (event.isComposing) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        nav.closeModal();
      } else if (event.key === 'ArrowDown') {
        event.preventDefault();
        setActive((current) => Math.min(visible.length - 1, current + 1));
      } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        setActive((current) => Math.max(0, current - 1));
      } else if (event.key === 'Enter') {
        event.preventDefault();
        const item = visible[active];
        if (item) chooseRef.current(item);
      }
    };
    // Capture phase: the focused TextInput handles arrow keys itself and would
    // otherwise swallow them before they reach the modal.
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [active, nav, visible]);

  // A web dialog must keep Tab inside itself; without this the next tab stop is
  // a header button behind the overlay, which screen readers cannot see.
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    const node = dialog.current as unknown as HTMLElement | null;
    if (!node) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Tab') return;
      const focusable = Array.from(
        node.querySelectorAll<HTMLElement>(
          'input:not([disabled]), button:not([disabled]), [href], [tabindex]:not([tabindex="-1"])',
        ),
      ).filter((element) => element.getAttribute('aria-hidden') !== 'true');
      if (focusable.length === 0) return;
      const first = focusable[0]!;
      const last = focusable[focusable.length - 1]!;
      const activeElement = document.activeElement as HTMLElement | null;
      if (event.shiftKey && (activeElement === first || !node.contains(activeElement))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (activeElement === last || !node.contains(activeElement))) {
        event.preventDefault();
        first.focus();
      }
    };
    node.addEventListener('keydown', onKeyDown);
    return () => {
      node.removeEventListener('keydown', onKeyDown);
      returnFocus.current?.focus?.();
    };
  }, []);

  // Android hardware back closes the overlay instead of leaving the app.
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      nav.closeModal();
      return true;
    });
    return () => sub.remove();
  }, [nav]);

  let rowIndex = 0;

  return (
    <SafeAreaView
      ref={dialog}
      accessibilityViewIsModal
      accessibilityLabel={tr('Quick Find', 'クイック検索')}
      style={{ flex: 1, backgroundColor: colors.bg }}
      {...(Platform.OS === 'web'
        ? ({
            role: 'dialog',
            'aria-modal': true,
            'aria-label': tr('Quick Find', 'クイック検索'),
          } as object)
        : {})}
    >
      <View style={{ paddingHorizontal: spacing.lg, paddingTop: spacing.md, gap: spacing.sm }}>
        <View style={styles.field}>
          <Text variant="body" color={colors.muted}>⌕</Text>
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder={tr('Species, dex number, raid, event or page…', 'ポケモン・図鑑番号・レイド・イベント・画面…')}
            placeholderTextColor={colors.faint}
            autoFocus
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="search"
            accessibilityLabel={tr('Search everything', 'すべて検索')}
            style={[styles.input, webInputReset]}
            onSubmitEditing={
              // Web already handles Enter in the capture listener; submitting
              // here too could open the highlighted row twice.
              Platform.OS === 'web'
                ? undefined
                : () => {
                    const item = visible[active];
                    if (item) chooseRef.current(item);
                  }
            }
          />
          {query ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={tr('Clear search', '検索をクリア')}
              onPress={() => setQuery('')}
              hitSlop={10}
              style={styles.clear}
            >
              <Text variant="small" color={colors.muted}>✕</Text>
            </Pressable>
          ) : null}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={tr('Close search', '検索を閉じる')}
            onPress={() => nav.closeModal()}
            hitSlop={10}
            style={styles.close}
          >
            <Text variant="small" color={colors.muted}>{tr('Close', '閉じる')}</Text>
          </Pressable>
        </View>
        <Text variant="caption" color={colors.faint} style={{ textTransform: 'none' }}>
          {Platform.OS === 'web'
            ? tr('↑ ↓ to move · Enter to open · Esc to close', '↑↓で移動 · Enterで開く · Escで閉じる')
            : tr('Search stays on this device. Nothing is uploaded.', '検索は端末内で完結し、アップロードはありません。')}
        </Text>
      </View>

      <ScrollView
        ref={scroll}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingBottom: spacing.xxl, gap: spacing.xs }}
      >
        {query.trim() === '' && recents.length > 0 ? (
          <View style={{ gap: spacing.xs, marginTop: spacing.sm }}>
            <View style={styles.recentsHead}>
              <Text variant="caption" color={colors.muted}>
                {tr('Recent searches', '最近の検索')}
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={tr('Clear recent searches', '最近の検索を消去')}
                onPress={() => void clearRecents()}
                hitSlop={10}
                style={styles.recentClear}
              >
                <Text variant="caption" color={colors.accent}>
                  {tr('Clear', '消去')}
                </Text>
              </Pressable>
            </View>
            {recents.map((recent) => (
              <Pressable
                key={recent}
                accessibilityRole="button"
                accessibilityLabel={tr(`Search again for ${recent}`, `${recent}をもう一度検索`)}
                onPress={() => setQuery(recent)}
                style={({ pressed }) => [styles.recentRow, pressed && { opacity: 0.75 }]}
              >
                <Text variant="body" color={colors.muted}>
                  ↺
                </Text>
                <Text variant="small" style={{ flex: 1 }} numberOfLines={1}>
                  {recent}
                </Text>
              </Pressable>
            ))}
          </View>
        ) : null}
        {results.length === 0 ? (
          <View style={{ alignItems: 'center', paddingVertical: spacing.xxl, gap: spacing.sm }}>
            <Text variant="heading">{tr('No matches', '該当なし')}</Text>
            <Text variant="body" color={colors.muted} align="center">
              {tr(
                'Try a species name, a dex number such as 25, a raid boss, or a page such as “Settings”.',
                'ポケモン名、25のような図鑑番号、レイドボス、「設定」などの画面名で試してください。',
              )}
            </Text>
            <View style={{ alignSelf: 'stretch', gap: spacing.sm, marginTop: spacing.md }}>
              <Button
                label={tr('Search the Dex', '図鑑を検索')}
                onPress={() =>
                  nav.openTab('box', { name: 'dex', key: `quick-find:dex:${Date.now()}` })
                }
                variant="secondary"
              />
              <Button
                label={tr('Browse raid bosses', 'レイドボスを見る')}
                onPress={() => nav.openTab('raids')}
                variant="secondary"
              />
              <Button
                label={tr('Clear search', '検索をクリア')}
                onPress={() => setQuery('')}
                variant="ghost"
              />
            </View>
          </View>
        ) : (
          groups.map((group) => (
            <View key={group.kind} style={{ gap: spacing.xs }}>
              <SectionTitle>{group.title}</SectionTitle>
              {group.items.map((item) => {
                const index = rowIndex++;
                const selected = index === active;
                return (
                  <Pressable
                    key={item.id}
                    accessibilityRole="button"
                    accessibilityLabel={`${item.label}${item.detail ? `, ${item.detail}` : ''}`}
                    accessibilityState={{ selected }}
                    aria-pressed={selected}
                    onPress={() => choose(item)}
                    style={({ pressed }) => [
                      styles.row,
                      selected && { backgroundColor: colors.accentSoft, borderColor: colors.accentSoft },
                      pressed && { opacity: 0.75 },
                    ]}
                  >
                    <View style={styles.icon}>
                      <Text variant="small" color={colors.accent} style={{ fontWeight: '800' }}>
                        {iconFor(item.kind)}
                      </Text>
                    </View>
                    <View style={{ flex: 1, gap: 1 }}>
                      <Text variant="small" style={{ fontWeight: '700' }} numberOfLines={1}>
                        {item.label}
                      </Text>
                      {item.detail ? (
                        <Text variant="caption" color={colors.muted} style={{ textTransform: 'none' }} numberOfLines={1}>
                          {item.detail}
                        </Text>
                      ) : null}
                    </View>
                    <Text variant="heading" color={colors.faint}>›</Text>
                  </Pressable>
                );
              })}
            </View>
          ))
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const GROUP_ORDER: QuickFindKind[] = ['action', 'page', 'pokemon', 'boss', 'event'];

function groupResults(results: QuickFindItem[], language: 'en' | 'ja') {
  const titles: Record<QuickFindKind, { en: string; ja: string }> = {
    action: { en: 'Action', ja: 'アクション' },
    page: { en: 'Go to', ja: '移動' },
    pokemon: { en: 'Pokémon', ja: 'ポケモン' },
    boss: { en: 'Raids', ja: 'レイド' },
    event: { en: 'Events', ja: 'イベント' },
  };
  return GROUP_ORDER.map((kind) => ({
    kind,
    title: language === 'ja' ? titles[kind].ja : titles[kind].en,
    items: results.filter((item) => item.kind === kind),
  })).filter((group) => group.items.length > 0);
}

function iconFor(kind: QuickFindKind): string {
  switch (kind) {
    case 'action':
      return '⌗';
    case 'page':
      return '→';
    case 'pokemon':
      return '◉';
    case 'boss':
      return '◈';
    case 'event':
      return '▣';
  }
}

// The field border already marks focus; the browser's inner outline draws a
// second black rectangle around the text area on web.
const webInputReset = Platform.OS === 'web' ? ({ outlineStyle: 'none' } as unknown as TextStyle) : null;

const styles = {
  field: {
    minHeight: 48,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.accent,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.md,
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: spacing.sm,
  },
  input: { flex: 1, fontSize: 15, color: colors.ink, paddingVertical: 8 },
  clear: {
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  },
  close: {
    minWidth: 44,
    minHeight: 44,
    paddingLeft: spacing.sm,
    borderLeftWidth: 1,
    borderLeftColor: colors.border,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  },
  row: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: spacing.sm,
    minHeight: 52,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  icon: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: colors.accentSoft,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  },
  recentsHead: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    justifyContent: 'space-between' as const,
    minHeight: 44,
  },
  recentClear: {
    minHeight: 44,
    minWidth: 44,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  },
  recentRow: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: spacing.sm,
    minHeight: 44,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.md,
  },
};
