import React, { Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Linking, Platform, Pressable, StatusBar, StyleSheet, View } from 'react-native';
import { AppProvider, useApp } from './store';
import { AuthProvider, useAuth } from './auth/AuthProvider';
import { accountProfilePatch, shouldSeedAccountProfile } from './auth/helpers';
import { NavProvider, useNav, type Route, type TabKey } from './navigation';
import { Button, Card, NoticeBar, Screen, Text } from './components/ui';
import { AppErrorBoundary } from './components/error-boundary';
import { colors, spacing } from './theme';
import { isDemoPath, parsePath } from './navigation/paths';
import { ChatProvider, useChat } from './chat/ChatProvider';
import { RelayProvider } from './chat/RelayProvider';
import { unreadTotal as sumUnread } from './chat/flows';
import { downloadText } from './platform/download';
import { copyText } from './platform/clipboard';
import { shareText } from './platform/share';
import type { StorageFailure } from './store';
// Today is the first screen: keep it in the startup chunk so the default route
// does not wait on a second request.
import { TodayScreen } from './screens/today';
// Screens come from the platform registry: web fetches the two lazy chunks,
// native imports the same barrels eagerly because a Metro bundle is one file.
import {
  AccountScreen,
  BlogScreen,
  BoxScreen,
  BossListScreen,
  BossScreen,
  BreakpointScreen,
  ChatScreen,
  CupCandidateScreen,
  CupsScreen,
  CatchCheckScreen,
  FieldKitScreen,
  HuntBoardScreen,
  DataScreen,
  DexEntryScreen,
  DexScreen,
  EventScreen,
  EventChecklistsScreen,
  FriendsScreen,
  MeetupsScreen,
  MoveScreen,
  InboundPartyModal,
  OnboardingModal,
  PokemonScreen,
  ProScreen,
  QuickFindModal,
  RaidHubScreen,
  RelayScreen,
  SearchBuilderScreen,
  SavedPartiesScreen,
  ScanModal,
  ScanVaultScreen,
  SettingsScreen,
  TradeShelfScreen,
  TrashScreen,
  TriageScreen,
  TypeLabScreen,
  preloadScreenChunk,
  warmScreenChunks,
  type ScreenChunk,
} from './screens/registry';

function RouteView({ route }: { route: Route }) {
  switch (route.name) {
    case 'today':
      return <TodayScreen />;
    case 'event':
      return <EventScreen />;
    case 'box':
      return <BoxScreen />;
    case 'pokemon':
      return <PokemonScreen />;
    case 'triage':
      return <TriageScreen />;
    case 'trash':
      return <TrashScreen />;
    case 'dex':
      return <DexScreen />;
    case 'dexEntry':
      return <DexEntryScreen />;
    case 'types':
      return <TypeLabScreen />;
    case 'scans':
      return <ScanVaultScreen />;
    case 'raidHub':
      return <RaidHubScreen />;
    case 'bosses':
      return <BossListScreen />;
    case 'boss':
      return <BossScreen />;
    case 'blog':
      return <BlogScreen />;
    case 'parties':
      return <SavedPartiesScreen />;
    case 'breakpoints':
      return <BreakpointScreen />;
    case 'cups':
      // Keyed by route so opening the IV Lab for a specific species re-seeds it.
      return <CupsScreen key={route.key} />;
    case 'cupCandidate':
      return <CupCandidateScreen />;
    case 'chat':
      return <ChatScreen route={route} />;
    case 'settings':
      return <SettingsScreen />;
    case 'account':
      return <AccountScreen />;
    case 'data':
      return <DataScreen />;
    case 'pro':
      return <ProScreen />;
    case 'tools':
      return <FieldKitScreen />;
    case 'catchCheck':
      return <CatchCheckScreen />;
    case 'huntBoard':
      return <HuntBoardScreen />;
    case 'tradeShelf':
      return <TradeShelfScreen />;
    case 'searchBuilder':
      return <SearchBuilderScreen />;
    case 'eventChecklists':
      return <EventChecklistsScreen />;
    case 'friends':
      return <FriendsScreen />;
    case 'meetups':
      return <MeetupsScreen />;
    case 'relay':
      return <RelayScreen />;
    case 'move':
      return <MoveScreen />;
  }
}

function ScreenFallback() {
  const { tr } = useApp();
  return (
    <View style={styles.fallback}>
      <Text variant="small" color={colors.muted}>{tr('Loading…', '読み込み中…')}</Text>
    </View>
  );
}

const TAB_ITEMS: Array<{ key: TabKey; icon: string; en: string; ja: string; chunk?: ScreenChunk }> = [
  { key: 'today', icon: '◎', en: 'Today', ja: '今日' },
  { key: 'box', icon: '▦', en: 'Box', ja: 'ボックス', chunk: 'collection' },
  { key: 'raids', icon: '◈', en: 'Raids', ja: 'レイド', chunk: 'rest' },
  { key: 'battle', icon: '⚔', en: 'Battle', ja: 'バトル', chunk: 'collection' },
  { key: 'chat', icon: '✦', en: 'Chat', ja: 'チャット', chunk: 'rest' },
  { key: 'more', icon: '⋯', en: 'More', ja: 'その他', chunk: 'rest' },
];

function TabBar() {
  const { tab, selectTab } = useNav();
  const { tr } = useApp();
  const { unread } = useChat();
  const unreadTotal = sumUnread(unread);
  return (
    <View style={styles.tabBar} accessibilityRole="tablist">
      {TAB_ITEMS.map((item) => {
        const active = tab === item.key;
        const chunk = item.chunk;
        return (
          <Pressable
            key={item.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            // react-native-web ignores accessibilityState; the DOM tab needs the
            // attribute to announce which tab is current.
            aria-selected={active}
            accessibilityLabel={
              item.key === 'chat' && unreadTotal > 0
                ? tr(`${item.en}, ${unreadTotal} unread`, `${item.ja}、未読${unreadTotal}件`)
                : tr(item.en, item.ja)
            }
            // Start the chunk on touch-down, not on the release: the parse
            // overlaps the press itself instead of following it.
            onPressIn={chunk ? () => preloadScreenChunk(chunk) : undefined}
            onPress={() => selectTab(item.key)}
            style={styles.tab}
          >
            <Text variant="body" color={active ? colors.accent : colors.faint} style={{ fontSize: 20, lineHeight: 24 }}>
              {item.icon}
            </Text>
            <Text variant="caption" color={active ? colors.accent : colors.faint} style={{ textTransform: 'none', fontSize: 10 }}>
              {tr(item.en, item.ja)}
            </Text>
            {item.key === 'chat' && unreadTotal > 0 ? (
              <View style={styles.tabBadge}>
                <Text variant="caption" color={colors.accentInk} style={{ textTransform: 'none', fontSize: 8, fontWeight: '800' }}>
                  {unreadTotal > 9 ? '9+' : unreadTotal}
                </Text>
              </View>
            ) : null}
          </Pressable>
        );
      })}
    </View>
  );
}

function handleDeepLink(url: string, nav: ReturnType<typeof useNav>) {
  const path = url.replace(/^[a-z]+:\/\/[^/]+/i, '').split(/[?#]/)[0] ?? url;
  // One parser for browser reload and native links: a link opens the same tab
  // and route the URL would open after a reload.
  const parsed = parsePath(path, (name) => `deeplink:${name}:${Date.now()}`);
  if (parsed.inviteCode) nav.openParty(parsed.inviteCode);
  else if (parsed.modal === 'scan') nav.openScan();
  else if (parsed.route) nav.openTab(parsed.tab, parsed.route);
  else nav.selectTab(parsed.tab);
}

function StorageRecoveryScreen({
  failure,
  error,
  retry,
  getRecoveryText,
}: {
  failure: StorageFailure | null;
  error: string | null;
  retry: () => Promise<boolean>;
  getRecoveryText: () => Promise<string>;
}) {
  const { tr } = useApp();
  const [busy, setBusy] = useState<'retry' | 'export' | null>(null);
  const [status, setStatus] = useState<string | null>(null);

  const retryNow = async () => {
    setBusy('retry');
    setStatus(null);
    try {
      const ok = await retry();
      if (!ok) {
        setStatus(
          tr(
            'The latest change is still not saved. Export a recovery file before closing this tab.',
            '最新の変更はまだ保存されていません。このタブを閉じる前に復旧ファイルを書き出してください。',
          ),
        );
      }
    } finally {
      setBusy(null);
    }
  };

  const exportRecovery = async () => {
    setBusy('export');
    setStatus(null);
    try {
      const text = await getRecoveryText();
      const filename = `trainer-companion-recovery-${new Date().toISOString().slice(0, 10)}.json`;
      if (Platform.OS === 'web' && downloadText(filename, text, 'application/json')) {
        setStatus(tr('Recovery file downloaded.', '復旧ファイルを書き出しました。'));
      } else {
        const copied = await copyText(text);
        if (!copied) await shareText(text);
        setStatus(
          copied
            ? tr('Recovery data copied to the clipboard.', '復旧データをクリップボードにコピーしました。')
            : tr('Recovery data exported.', '復旧データを書き出しました。'),
        );
      }
    } catch (reason) {
      setStatus(
        reason instanceof Error
          ? reason.message
          : tr('Recovery export failed.', '復旧ファイルの書き出しに失敗しました。'),
      );
    } finally {
      setBusy(null);
    }
  };

  return (
    <Screen title={tr('Local storage needs attention', 'ローカルストレージを確認してください')}>
      <Card>
        <Text variant="heading">
          {failure
            ? tr('The latest change has not reached this device.', '最新の変更はまだ端末に保存されていません。')
            : tr('The local database could not be opened.', 'ローカルデータベースを開けませんでした。')}
        </Text>
        <Text variant="body" color={colors.muted}>
          {failure
            ? tr(
                'Your existing data has not been deleted. Retry saving, or export a recovery file before closing this tab.',
                '既存のデータは削除されていません。再試行するか、このタブを閉じる前に復旧ファイルを書き出してください。',
              )
            : tr(
                'Your existing data has not been deleted. Retry opening it, or export whatever is readable before closing this tab.',
                '既存のデータは削除されていません。再試行するか、このタブを閉じる前に読み取れる範囲を書き出してください。',
              )}
        </Text>
        <Text variant="small" color={colors.danger} selectable>
          {failure?.message ?? error ?? tr('Local storage is unavailable.', 'ローカルストレージを利用できません。')}
        </Text>
        <Text variant="small" color={colors.muted}>
          {tr(
            'Keep the recovery file. If it contains a snapshot, import it from Data and storage after storage works again. Diagnostics-only files are never imported over your collection.',
            '復旧ファイルは保管してください。スナップショットが含まれている場合は、ストレージが復旧したら「データとストレージ」からインポートできます。診断のみのファイルがコレクションへ上書きされることはありません。',
          )}
        </Text>
        <Button
          label={tr('Retry', '再試行')}
          onPress={() => void retryNow()}
          loading={busy === 'retry'}
          disabled={busy !== null}
        />
        <Button
          label={tr('Export recovery file', '復旧ファイルを書き出す')}
          onPress={() => void exportRecovery()}
          loading={busy === 'export'}
          disabled={busy !== null}
          variant="secondary"
        />
        {status ? (
          <Text variant="small" color={colors.muted} selectable>
            {status}
          </Text>
        ) : null}
      </Card>
    </Screen>
  );
}

/** `/demo` is the portfolio demo entry: it skips the first-run tour. */
function isDemoEntry(): boolean {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return false;
  return isDemoPath(window.location.pathname);
}

function Shell() {
  const {
    loading,
    error,
    settings,
    setSetting,
    notice,
    dismissNotice,
    tr,
    reload,
    storageFailure,
    retryStorage,
    getRecoveryText,
    pendingAutoScan,
  } = useApp();
  const { profile } = useAuth();
  const nav = useNav();
  const autoOpened = useRef(false);

  // The document language is the screen reader's first cue. The setting lives
  // in the local store; keep the DOM in sync when it changes or a backup is
  // restored on web.
  useEffect(() => {
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      document.documentElement.lang = settings.language;
    }
  }, [settings.language]);
  const seededAccount = useRef<string | null>(null);

  // The static boot shell in index.html is replaced by this tree. This marker is
  // the honest "usable" point for the startup lab: it fires only after the
  // catalogue and repository have loaded, not when the pre-React skeleton paints.
  useLayoutEffect(() => {
    if (Platform.OS !== 'web' || loading || error) return;
    // Two frames: the first callback still runs before the frame is painted.
    // The second runs after that paint, so the marker means the committed tree
    // is actually on screen, not merely that React committed it.
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => {
        document.documentElement.dataset.appReady = '1';
        performance.mark?.('tc:app-ready');
        window.dispatchEvent(new Event('trainer-app-ready'));
      });
    });
    return () => {
      cancelAnimationFrame(frame);
      delete document.documentElement.dataset.appReady;
    };
  }, [error, loading]);

  useEffect(() => {
    // The account page is often the whole point of a shared or bookmarked link,
    // and the blog is public too. Do not cover either with the first-run tour;
    // show the tour after the trainer moves on to a normal tab.
    if (loading || error) return;
    // The portfolio demo opens straight onto the seeded sample collection.
    if (!settings.onboardingDone && isDemoEntry()) {
      autoOpened.current = true;
      setSetting('onboardingDone', true);
      return;
    }
    if (
      settings.onboardingDone ||
      nav.modal ||
      nav.route.name === 'account' ||
      nav.route.name === 'blog' ||
      autoOpened.current
    ) return;
    autoOpened.current = true;
    nav.openModal({ name: 'onboarding', key: 'onboarding:first' });
    // A first launch that lands on /scan (or an invite) shows that modal first;
    // once it closes, first run still gets its onboarding instead of silently
    // losing it for the rest of the session.
  }, [error, loading, nav.modal, nav.openModal, nav.route.name, setSetting, settings.onboardingDone]);

  // A one-tap provider sign-in should also name the trainer: fill the local
  // profile from the account once, and leave any edited name/handle alone.
  // The seed waits for the saved settings: a session can resolve while the
  // splash is still up, and patching the defaults would be overwritten by the
  // snapshot that arrives a moment later.
  useEffect(() => {
    if (
      !shouldSeedAccountProfile({
        settingsLoading: loading,
        settingsFailed: error !== null,
        profileId: profile?.id ?? null,
        seededProfileId: seededAccount.current,
      })
    ) {
      return;
    }
    if (!profile) return;
    const patch = accountProfilePatch(settings.profile, profile);
    seededAccount.current = profile.id;
    if (patch) setSetting('profile', { ...settings.profile, ...patch });
  }, [error, loading, profile, setSetting, settings.profile]);

  useEffect(() => {
    if (!pendingAutoScan || nav.modal?.name === 'scan') return;
    nav.openModal({ name: 'scan', key: `scan:auto:${Date.now()}` });
  }, [nav.modal?.name, nav.openModal, pendingAutoScan]);

  // Both tab chunks are already in the service-worker precache, so warming them
  // during idle moves their parse and evaluation off the first tab press. The
  // timeout bounds the wait when the browser never reports idle.
  useEffect(() => {
    if (loading || error || Platform.OS !== 'web') return;
    const idle = window as Window & {
      requestIdleCallback?: (callback: () => void, options?: { timeout: number }) => number;
      cancelIdleCallback?: (handle: number) => void;
    };
    if (typeof idle.requestIdleCallback === 'function') {
      const handle = idle.requestIdleCallback(() => warmScreenChunks(), { timeout: 4_000 });
      return () => idle.cancelIdleCallback?.(handle);
    }
    const timer = setTimeout(warmScreenChunks, 1_000);
    return () => clearTimeout(timer);
  }, [error, loading]);

  // ⌘K / Ctrl+K is the one shortcut worth teaching: it reaches every screen,
  // species, raid and event without leaving the keyboard.
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        // Never replace a live scan, onboarding or invite with the search modal:
        // the shortcut is a convenience, not a way to discard work.
        if (nav.modal && nav.modal.name !== 'quickFind') return;
        if (nav.modal?.name === 'quickFind') nav.closeModal();
        else nav.openModal({ name: 'quickFind', key: `quickFind:${Date.now()}` });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [nav.closeModal, nav.modal?.name, nav.openModal]);

  useEffect(() => {
    if (Platform.OS === 'web') return;
    const sub = Linking.addEventListener('url', ({ url }) => handleDeepLink(url, nav));
    void Linking.getInitialURL()
      .then((url) => {
        if (url) handleDeepLink(url, nav);
      })
      .catch(() => undefined);
    return () => sub.remove();
  }, [nav.openParty, nav.openTab, nav.selectTab]);

  if (loading) {
    return (
      <View style={styles.splash}>
        <View style={styles.logo}>
          <Text variant="display" color={colors.accentInk}>TC</Text>
        </View>
        <Text variant="heading" style={{ marginTop: spacing.md }}>Trainer Companion</Text>
        <Text variant="small" color={colors.muted} style={{ marginTop: 4 }}>{tr('Opening the local catalogue…', 'ローカルカタログを開いています…')}</Text>
      </View>
    );
  }

  if (error || storageFailure) {
    return (
      <StorageRecoveryScreen
        failure={storageFailure}
        error={error}
        retry={storageFailure ? retryStorage : reload}
        getRecoveryText={getRecoveryText}
      />
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <StatusBar barStyle="dark-content" />
      <View style={{ flex: 1 }} aria-hidden={nav.modal ? true : undefined}>
        <Suspense fallback={<ScreenFallback />}>
          <RouteView route={nav.route} />
        </Suspense>
        {!nav.modal ? <TabBar /> : null}
      </View>
      {nav.modal?.name === 'onboarding' ? <ModalLayer><OnboardingModal /></ModalLayer> : null}
      {nav.modal?.name === 'quickFind' ? <ModalLayer><QuickFindModal /></ModalLayer> : null}
      {nav.modal?.name === 'scan' ? <ModalLayer><ScanModal /></ModalLayer> : null}
      {nav.modal?.name === 'inbound' ? <ModalLayer><InboundPartyModal /></ModalLayer> : null}
      {notice ? (
        <NoticeBar
          message={notice.message}
          tone={notice.tone}
          onDismiss={dismissNotice}
          dismissLabel={tr('Dismiss notice', '通知を閉じる')}
          bottomOffset={nav.modal ? spacing.lg : 82}
        />
      ) : null}
    </View>
  );
}

function ModalLayer({ children }: { children: React.ReactNode }) {
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.bg }]}>
      <Suspense fallback={<ScreenFallback />}>{children}</Suspense>
    </View>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <RelayProvider>
        <AppProvider>
          <NavProvider>
            <ChatProvider>
              <AppErrorBoundary>
                <Shell />
              </AppErrorBoundary>
            </ChatProvider>
          </NavProvider>
        </AppProvider>
      </RelayProvider>
    </AuthProvider>
  );
}

const styles = StyleSheet.create({
  tabBar: {
    flexDirection: 'row',
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.surface,
    paddingBottom: 8,
    paddingTop: 6,
  },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 1, paddingVertical: 4, minHeight: 44 },
  tabBadge: {
    position: 'absolute',
    top: 0,
    right: '22%',
    minWidth: 15,
    height: 15,
    borderRadius: 8,
    paddingHorizontal: 3,
    backgroundColor: colors.gold,
    alignItems: 'center',
    justifyContent: 'center',
  },
  splash: { flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' },
  fallback: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: spacing.xl },
  logo: {
    width: 78,
    height: 78,
    borderRadius: 22,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
