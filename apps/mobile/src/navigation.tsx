import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Platform } from 'react-native';
import { decodeShareCode, type LeagueId } from '@pt/engine';
import { parsePath, routePath, tabSwitchPath, SCAN_PATH, TAB_PATHS } from './navigation/paths';

export type TabKey = 'today' | 'box' | 'raids' | 'battle' | 'chat' | 'more';

export type Route =
  | { name: 'today'; key: string }
  | { name: 'event'; key: string; eventId: string }
  | { name: 'box'; key: string }
  | { name: 'pokemon'; key: string; pokemonId: string }
  | { name: 'triage'; key: string }
  | { name: 'trash'; key: string }
  | { name: 'dex'; key: string }
  | { name: 'dexEntry'; key: string; dex: number }
  | { name: 'types'; key: string }
  | { name: 'scans'; key: string }
  | { name: 'raidHub'; key: string; bossId?: string; mode?: 'host' | 'join'; code?: string }
  | { name: 'bosses'; key: string }
  | { name: 'boss'; key: string; bossIdOrFormId: string; partyId?: string }
  | { name: 'blog'; key: string }
  | { name: 'parties'; key: string }
  | { name: 'breakpoints'; key: string; pokemonId?: string }
  | {
      name: 'cups';
      key: string;
      tab?: 'team' | 'spreads' | 'candidates';
      formId?: string;
      ivs?: { atk: number; def: number; sta: number };
      league?: LeagueId;
    }
  | { name: 'cupCandidate'; key: string; cupId: string; pokemonId: string }
  | { name: 'chat'; key: string; roomCode?: string }
  | { name: 'settings'; key: string }
  | { name: 'account'; key: string; from?: TabKey }
  | { name: 'data'; key: string }
  | { name: 'pro'; key: string }
  | { name: 'tools'; key: string }
  | { name: 'catchCheck'; key: string }
  | { name: 'huntBoard'; key: string }
  | { name: 'tradeShelf'; key: string }
  | { name: 'searchBuilder'; key: string }
  | { name: 'eventChecklists'; key: string }
  | { name: 'friends'; key: string }
  | { name: 'meetups'; key: string }
  | { name: 'relay'; key: string }
  | { name: 'move'; key: string };

export type ModalRoute =
  | { name: 'scan'; key: string; batch?: boolean }
  | { name: 'onboarding'; key: string }
  | { name: 'quickFind'; key: string }
  | { name: 'inbound'; key: string; code: string };

const TAB_ROOTS: Record<TabKey, Route> = {
  today: { name: 'today', key: 'root:today' },
  box: { name: 'box', key: 'root:box' },
  raids: { name: 'bosses', key: 'root:raids' },
  battle: { name: 'cups', key: 'root:battle' },
  chat: { name: 'chat', key: 'root:chat' },
  more: { name: 'settings', key: 'root:more' },
};

export interface NavContextValue {
  tab: TabKey;
  route: Route;
  stacks: Record<TabKey, Route[]>;
  modal: ModalRoute | null;
  canGoBack: boolean;
  selectTab: (tab: TabKey) => void;
  /** Switch tabs and optionally open one route on top of the new tab's root. */
  openTab: (tab: TabKey, route?: Route) => void;
  push: (route: Route) => void;
  replace: (route: Route) => void;
  back: () => void;
  openModal: (modal: ModalRoute) => void;
  closeModal: () => void;
  openBoss: (bossIdOrFormId: string) => void;
  openEvent: (eventId: string) => void;
  openParty: (code: string) => void;
  openAccount: () => void;
  openScan: () => void;
  openSavedParty: (partyId: string, bossIdOrFormId: string) => void;
  openIvLab: (
    formId: string,
    options?: { ivs?: { atk: number; def: number; sta: number }; league?: LeagueId },
  ) => void;
}

const NavContext = createContext<NavContextValue | null>(null);

let keyCounter = 0;
const nextKey = (name: string) => `${name}:${Date.now().toString(36)}:${(keyCounter++).toString(36)}`;

function webHistory(): History | null {
  if (Platform.OS !== 'web') return null;
  if (typeof window === 'undefined' || !window.history) return null;
  return window.history;
}

function syncUrl(path: string, replace = false): void {
  const history = webHistory();
  if (!history) return;
  try {
    if (replace) history.replaceState({}, '', path);
    else history.pushState({}, '', path);
  } catch {
    // A sandboxed iframe can refuse history writes; navigation still works.
  }
}

interface Initial {
  tab: TabKey;
  stacks: Record<TabKey, Route[]>;
  modal: ModalRoute | null;
}

function initialFromLocation(): Initial {
  const roots: Record<TabKey, Route[]> = {
    today: [{ ...TAB_ROOTS.today }],
    box: [{ ...TAB_ROOTS.box }],
    raids: [{ ...TAB_ROOTS.raids }],
    battle: [{ ...TAB_ROOTS.battle }],
    chat: [{ ...TAB_ROOTS.chat }],
    more: [{ ...TAB_ROOTS.more }],
  };
  if (Platform.OS !== 'web' || typeof window === 'undefined') {
    return { tab: 'today', stacks: roots, modal: null };
  }
  const parsed = parsePath(window.location.pathname, nextKey);
  if (parsed.inviteCode) {
    const valid = decodeShareCode(parsed.inviteCode).ok;
    // An invalid invite must not leave a dead /party/... URL in the address
    // bar while the Today screen is shown.
    if (!valid) syncUrl(TAB_PATHS.today, true);
    return {
      tab: 'today',
      stacks: roots,
      modal: valid
        ? { name: 'inbound', key: nextKey('inbound'), code: parsed.inviteCode }
        : null,
    };
  }
  if (parsed.modal === 'scan') {
    return { tab: parsed.tab, stacks: roots, modal: { name: 'scan', key: nextKey('scan') } };
  }
  if (!parsed.route) return { tab: parsed.tab, stacks: roots, modal: null };
  return {
    tab: parsed.tab,
    stacks: { ...roots, [parsed.tab]: [...roots[parsed.tab], parsed.route] },
    modal: null,
  };
}

export function NavProvider({ children }: { children: React.ReactNode }) {
  const initial = useMemo(initialFromLocation, []);
  const [tab, setTab] = useState<TabKey>(initial.tab);
  const [stacks, setStacks] = useState<Record<TabKey, Route[]>>(initial.stacks);
  const [modal, setModal] = useState<ModalRoute | null>(initial.modal);

  const route = stacks[tab][stacks[tab].length - 1] ?? TAB_ROOTS[tab];

  // Switch tabs while preserving each tab's own stack. Use `openTab` when the
  // intent is "go to this tab's root" or "open this destination on that tab".
  const selectTab = useCallback(
    (next: TabKey) => {
      // Tapping the active tab is the standard way back to its root. Without
      // this, an account screen opened from More would keep More pointing at
      // the account route even after the user asked for the tab itself.
      if (next === tab) {
        setStacks((prev) =>
          prev[next].length > 1 ? { ...prev, [next]: [prev[next][0]!] } : prev,
        );
      }
      setTab(next);
      setModal(null);
      const destinationTop = stacks[next]?.[stacks[next].length - 1];
      syncUrl(tabSwitchPath(next, destinationTop, next === tab));
    },
    [stacks, tab],
  );

  // Quick Find can land on a screen that lives inside another tab. Doing the
  // tab switch and the push in one update avoids pushing into the old tab.
  const openTab = useCallback(
    (nextTab: TabKey, nextRoute?: Route) => {
      setTab(nextTab);
      setModal(null);
      setStacks((prev) => ({
        ...prev,
        [nextTab]: nextRoute ? [prev[nextTab][0]!, nextRoute] : [prev[nextTab][0]!],
      }));
      syncUrl(nextRoute ? routePath(nextRoute, nextTab) : TAB_PATHS[nextTab]);
    },
    [],
  );

  const push = useCallback(
    (next: Route) => {
      setStacks((prev) => ({ ...prev, [tab]: [...prev[tab], next] }));
      syncUrl(routePath(next, tab));
    },
    [tab],
  );

  const replace = useCallback(
    (next: Route) => {
      setStacks((prev) => ({ ...prev, [tab]: [...prev[tab].slice(0, -1), next] }));
      syncUrl(routePath(next, tab), true);
    },
    [tab],
  );

  const back = useCallback(() => {
    if (route.name === 'account' && route.from && route.from !== tab) {
      const origin = route.from;
      const originTop = stacks[origin]?.[stacks[origin].length - 1];
      setStacks((prev) => ({ ...prev, more: [prev.more[0]!] }));
      setTab(origin);
      syncUrl(originTop ? routePath(originTop, origin) : TAB_PATHS[origin], true);
      return;
    }
    // The URL must describe the route that remains after the pop, not the tab
    // root: backing out of /dex/25 should land on /dex, not /box.
    const remaining = stacks[tab].length > 1 ? stacks[tab].slice(0, -1) : stacks[tab];
    const nextTop = remaining[remaining.length - 1] ?? TAB_ROOTS[tab];
    setStacks((prev) => ({
      ...prev,
      [tab]: prev[tab].length > 1 ? prev[tab].slice(0, -1) : prev[tab],
    }));
    syncUrl(routePath(nextTop, tab), true);
  }, [route, stacks, tab]);

  const openModal = useCallback((next: ModalRoute) => {
    setModal(next);
    if (next.name === 'inbound') syncUrl(`/party/${encodeURIComponent(next.code)}`);
  }, []);

  const closeModal = useCallback(() => {
    setModal(null);
    // Restore the route the trainer was on, not the tab root: opening Quick
    // Find on a boss page and closing it must not rewrite /boss/... to /raids.
    const current = stacks[tab][stacks[tab].length - 1] ?? TAB_ROOTS[tab];
    syncUrl(routePath(current, tab), true);
  }, [stacks, tab]);

  const openBoss = useCallback((bossIdOrFormId: string) => {
    const next: Route = { name: 'boss', key: nextKey('boss'), bossIdOrFormId };
    setTab('raids');
    setModal(null);
    setStacks((prev) => ({ ...prev, raids: [prev.raids[0]!, next] }));
    syncUrl(routePath(next, 'raids'));
  }, []);

  const openEvent = useCallback((eventId: string) => {
    const next: Route = { name: 'event', key: nextKey('event'), eventId };
    setTab('today');
    setModal(null);
    setStacks((prev) => ({ ...prev, today: [prev.today[0]!, next] }));
    syncUrl(routePath(next, 'today'));
  }, []);

  const openSavedParty = useCallback((partyId: string, bossIdOrFormId: string) => {
    const next: Route = { name: 'boss', key: nextKey('boss'), bossIdOrFormId, partyId };
    setTab('raids');
    setModal(null);
    setStacks((prev) => ({ ...prev, raids: [...prev.raids, next] }));
    syncUrl(routePath(next, 'raids'));
  }, []);

  const openIvLab = useCallback(
    (
      formId: string,
      options?: { ivs?: { atk: number; def: number; sta: number }; league?: LeagueId },
    ) => {
      const next: Route = {
        name: 'cups',
        key: nextKey('cups'),
        tab: 'spreads',
        formId,
        ivs: options?.ivs,
        league: options?.league,
      };
      // Open the Battle tab with the lab on top: back returns to the planner root.
      setTab('battle');
      setModal(null);
      setStacks((prev) => ({ ...prev, battle: [prev.battle[0]!, next] }));
      syncUrl(routePath(next, 'battle'));
    },
    [],
  );

  const openParty = useCallback((code: string) => {
    setModal({ name: 'inbound', key: nextKey('inbound'), code });
    syncUrl(`/party/${encodeURIComponent(code)}`);
  }, []);

  const openAccount = useCallback(() => {
    const next: Route = { name: 'account', key: nextKey('account'), from: tab };
    setTab('more');
    setModal(null);
    setStacks((prev) => ({ ...prev, more: [prev.more[0]!, next] }));
    syncUrl(routePath(next, 'more'));
  }, [tab]);

  const openScan = useCallback(() => {
    setModal({ name: 'scan', key: nextKey('scan') });
    // Auto IV has a reloadable path: a shared link or a widget can open the
    // scanner directly, and closing it returns to the route underneath.
    syncUrl(SCAN_PATH);
  }, []);

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const onPop = () => {
      const next = initialFromLocation();
      setTab(next.tab);
      setStacks(next.stacks);
      setModal(next.modal);
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const value: NavContextValue = {
    tab,
    route,
    stacks,
    modal,
    canGoBack: stacks[tab].length > 1,
    selectTab,
    openTab,
    push,
    replace,
    back,
    openModal,
    closeModal,
    openBoss,
    openEvent,
    openParty,
    openAccount,
    openScan,
    openSavedParty,
    openIvLab,
  };

  return <NavContext.Provider value={value}>{children}</NavContext.Provider>;
}

export function useNav(): NavContextValue {
  const value = useContext(NavContext);
  if (!value) throw new Error('useNav must be used inside NavProvider');
  return value;
}

export { TAB_ROOTS };
