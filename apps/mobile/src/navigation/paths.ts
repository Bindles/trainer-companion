import type { Route, TabKey } from '../navigation';

/**
 * The URL a tab switch should write. Switching tabs keeps the destination's
 * current top route; tapping the active tab resets that tab to its root.
 */
export function tabSwitchPath(tab: TabKey, top: Route | undefined, reset: boolean): string {
  if (reset || !top) return TAB_PATHS[tab];
  return routePath(top, tab);
}

/** Auto IV is a modal, but it still owns a stable, reloadable link. */
export const SCAN_PATH = '/scan';

/** True for the portfolio demo entry (`/demo`, with or without a trailing slash). */
export function isDemoPath(pathname: string): boolean {
  return (pathname.replace(/\/+$/, '') || '/') === '/demo';
}

/** The URL each tab root owns. */
export const TAB_PATHS: Record<TabKey, string> = {
  today: '/today',
  box: '/box',
  raids: '/raids',
  battle: '/battle',
  chat: '/chat',
  more: '/more',
};

/**
 * The URL a route owns. Kept in its own module (and free of React Native) so
 * Quick Find, deep links and tests can agree on one mapping.
 *
 * A few screens only exist inside a session (Pokémon detail, triage, cup
 * candidates). They have no stable URL, so they fall back to their tab root —
 * never to Today, which would silently move the trainer to another tab.
 */
export function routePath(route: Route, tab?: TabKey): string {
  switch (route.name) {
    case 'boss':
      return `/boss/${encodeURIComponent(route.bossIdOrFormId)}`;
    case 'event':
      return `/event/${encodeURIComponent(route.eventId)}`;
    case 'box':
      return '/box';
    case 'bosses':
      return '/raids';
    case 'cups':
      return '/battle';
    case 'chat':
      return route.roomCode ? `/chat/${encodeURIComponent(route.roomCode)}` : '/chat';
    case 'settings':
      return '/more';
    case 'blog':
      return '/blog';
    case 'account':
      return '/account';
    case 'types':
      return '/types';
    case 'dex':
      return '/dex';
    case 'dexEntry':
      return `/dex/${route.dex}`;
    case 'scans':
      return '/scans';
    case 'data':
      return '/data';
    case 'pro':
      return '/pro';
    case 'tools':
      return '/tools';
    case 'catchCheck':
      return '/tools/catch';
    case 'huntBoard':
      return '/tools/hunts';
    case 'tradeShelf':
      return '/tools/trade';
    case 'searchBuilder':
      return '/tools/search';
    case 'eventChecklists':
      return '/tools/events';
    case 'friends':
      return '/friends';
    case 'meetups':
      return '/meetups';
    case 'relay':
      return '/relay';
    case 'move':
      return '/move';
    case 'raidHub':
      return route.code ? `/join/${encodeURIComponent(route.code)}` : '/raid-hub';
    default:
      return tab ? TAB_PATHS[tab] : TAB_PATHS.today;
  }
}

export interface ParsedPath {
  tab: TabKey;
  /** null means the tab root itself. */
  route: Route | null;
  /** A `/party/:code` link; navigation decides whether the code is valid. */
  inviteCode?: string;
  /** A modal that owns a path of its own, such as `/scan` for Auto IV. */
  modal?: 'scan';
}

function decodePart(raw: string | undefined): string | null {
  if (!raw) return null;
  try {
    return decodeURIComponent(raw);
  } catch {
    return null;
  }
}

/**
 * Turn a pathname into the tab and route navigation should open. This is the
 * one parser for browser reload, back/forward and tests; an unknown or
 * malformed path falls back to Today rather than throwing during startup.
 */
export function parsePath(pathname: string, key: (name: string) => string): ParsedPath {
  const path = pathname.replace(/\/+$/, '') || '/';
  const root = (tab: TabKey): ParsedPath => ({ tab, route: null });

  // `/` serves the public landing page; the app entry is `/today` and the
  // portfolio demo link is `/demo`. Both render Today inside the app shell.
  if (path === '/' || path === '/today' || isDemoPath(path)) return root('today');
  if (path === SCAN_PATH) return { tab: 'today', route: null, modal: 'scan' };
  if (path === '/box') return root('box');
  if (path === '/raids') return root('raids');
  if (path === '/battle') return root('battle');
  if (path === '/chat') return root('chat');
  const chatRoom = /^\/chat\/([^/]+)$/.exec(path);
  if (chatRoom) {
    const roomCode = decodePart(chatRoom[1]);
    return roomCode
      ? { tab: 'chat', route: { name: 'chat', key: key('chat'), roomCode: roomCode.toUpperCase() } }
      : root('chat');
  }
  if (path === '/more') return root('more');
  if (path === '/blog') return { tab: 'more', route: { name: 'blog', key: key('blog') } };

  if (path === '/types') return { tab: 'battle', route: { name: 'types', key: key('types') } };
  if (path === '/scans') return { tab: 'box', route: { name: 'scans', key: key('scans') } };
  if (path === '/dex') return { tab: 'box', route: { name: 'dex', key: key('dex') } };

  const dexEntry = /^\/dex\/(\d+)$/.exec(path);
  if (dexEntry) {
    return {
      tab: 'box',
      route: { name: 'dexEntry', key: key('dexEntry'), dex: Number(dexEntry[1]) },
    };
  }

  if (path === '/data') return { tab: 'more', route: { name: 'data', key: key('data') } };
  if (path === '/pro') return { tab: 'more', route: { name: 'pro', key: key('pro') } };
  if (path === '/tools') return { tab: 'more', route: { name: 'tools', key: key('tools') } };
  if (path === '/tools/catch') {
    return { tab: 'more', route: { name: 'catchCheck', key: key('catchCheck') } };
  }
  if (path === '/tools/hunts') {
    return { tab: 'more', route: { name: 'huntBoard', key: key('huntBoard') } };
  }
  if (path === '/tools/trade') {
    return { tab: 'more', route: { name: 'tradeShelf', key: key('tradeShelf') } };
  }
  if (path === '/tools/search') {
    return { tab: 'more', route: { name: 'searchBuilder', key: key('searchBuilder') } };
  }
  if (path === '/tools/events') {
    return { tab: 'more', route: { name: 'eventChecklists', key: key('eventChecklists') } };
  }
  if (path === '/friends') {
    return { tab: 'more', route: { name: 'friends', key: key('friends') } };
  }
  if (path === '/meetups') {
    return { tab: 'more', route: { name: 'meetups', key: key('meetups') } };
  }
  if (path === '/relay') {
    return { tab: 'more', route: { name: 'relay', key: key('relay') } };
  }
  if (path === '/move') {
    return { tab: 'more', route: { name: 'move', key: key('move') } };
  }
  if (path === '/raid-hub') {
    return { tab: 'raids', route: { name: 'raidHub', key: key('raidHub') } };
  }
  if (path === '/account' || path === '/auth/callback') {
    return { tab: 'more', route: { name: 'account', key: key('account') } };
  }

  const boss = /^\/boss\/([^/]+)$/.exec(path);
  if (boss) {
    const bossIdOrFormId = decodePart(boss[1]);
    return bossIdOrFormId
      ? { tab: 'raids', route: { name: 'boss', key: key('boss'), bossIdOrFormId } }
      : root('today');
  }

  const event = /^\/event\/([^/]+)$/.exec(path);
  if (event) {
    const eventId = decodePart(event[1]);
    return eventId
      ? { tab: 'today', route: { name: 'event', key: key('event'), eventId } }
      : root('today');
  }

  const join = /^\/join\/([^/]+)$/.exec(path);
  if (join) {
    const code = decodePart(join[1]);
    return code
      ? {
          tab: 'raids',
          route: {
            name: 'raidHub',
            key: key('raidHub'),
            mode: 'join',
            code: code.toUpperCase(),
          },
        }
      : root('today');
  }

  const party = /^\/party\/([^/]+)$/.exec(path);
  if (party) {
    const inviteCode = decodePart(party[1]);
    return inviteCode ? { tab: 'today', route: null, inviteCode } : root('today');
  }

  return root('today');
}
