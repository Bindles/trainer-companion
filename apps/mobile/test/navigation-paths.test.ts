import { describe, expect, it } from 'vitest';
import type { Route, TabKey } from '../src/navigation';
import { isDemoPath, parsePath, routePath, tabSwitchPath } from '../src/navigation/paths';

const key = (name: string) => `test:${name}`;

function route(name: string, extra: Record<string, unknown> = {}): Route {
  return { name, key: `test:${name}`, ...extra } as Route;
}

function path(name: string, extra: Record<string, unknown> = {}, tab?: TabKey): string {
  return routePath(route(name, extra), tab);
}

describe('routePath', () => {
  it('keeps the tab roots stable', () => {
    expect(path('box')).toBe('/box');
    expect(path('bosses')).toBe('/raids');
    expect(path('cups')).toBe('/battle');
    expect(path('chat')).toBe('/chat');
    expect(path('settings')).toBe('/more');
  });

  it('keeps a room code in the chat link', () => {
    expect(path('chat', { roomCode: 'ABC123' })).toBe('/chat/ABC123');
    expect(parsePath('/chat/ABC123', key).route).toMatchObject({
      name: 'chat',
      roomCode: 'ABC123',
    });
  });

  it('maps the Dex and its entries', () => {
    expect(path('dex')).toBe('/dex');
    expect(path('dexEntry', { dex: 25 })).toBe('/dex/25');
  });

  it('maps the screens Quick Find can open', () => {
    expect(path('scans')).toBe('/scans');
    expect(path('types')).toBe('/types');
    expect(path('data')).toBe('/data');
    expect(path('pro')).toBe('/pro');
    expect(path('account')).toBe('/account');
    expect(path('move')).toBe('/move');
    expect(path('tools')).toBe('/tools');
    expect(path('catchCheck')).toBe('/tools/catch');
    expect(path('huntBoard')).toBe('/tools/hunts');
    expect(path('tradeShelf')).toBe('/tools/trade');
    expect(path('searchBuilder')).toBe('/tools/search');
    expect(path('eventChecklists')).toBe('/tools/events');
  });

  it('keeps the Field Kit deep links addressable', () => {
    expect(parsePath('/tools', key)).toEqual({ tab: 'more', route: route('tools') });
    expect(parsePath('/tools/catch', key).route?.name).toBe('catchCheck');
    expect(parsePath('/tools/hunts', key).route?.name).toBe('huntBoard');
    expect(parsePath('/tools/trade', key).route?.name).toBe('tradeShelf');
    expect(parsePath('/tools/search', key).route?.name).toBe('searchBuilder');
    expect(parsePath('/tools/events', key).route?.name).toBe('eventChecklists');
  });

  it('maps the public blog under More', () => {
    expect(path('blog')).toBe('/blog');
    expect(parsePath('/blog', key)).toEqual({ tab: 'more', route: route('blog') });
  });

  it('keeps boss, event and invite links addressable', () => {
    expect(path('boss', { bossIdOrFormId: 'pikachu__normal__t1' })).toBe('/boss/pikachu__normal__t1');
    expect(path('event', { eventId: 'winter' })).toBe('/event/winter');
    expect(path('raidHub')).toBe('/raid-hub');
    expect(path('raidHub', { code: 'ABC 123' })).toBe('/join/ABC%20123');
  });

  it('escapes ids instead of building ambiguous links', () => {
    expect(path('boss', { bossIdOrFormId: 'a/b' })).toBe('/boss/a%2Fb');
    expect(path('event', { eventId: 'a?b' })).toBe('/event/a%3Fb');
  });

  it('falls back to the current tab root for an in-session screen', () => {
    expect(path('pokemon', { pokemonId: 'x' }, 'box')).toBe('/box');
    expect(path('triage', {}, 'box')).toBe('/box');
    expect(path('breakpoints', {}, 'battle')).toBe('/battle');
    // Without a tab there is no safe answer, so the home path is the fallback.
    expect(path('pokemon', { pokemonId: 'x' })).toBe('/today');
  });
});

describe('tabSwitchPath', () => {
  it('keeps the destination tab\'s top route when switching tabs', () => {
    expect(tabSwitchPath('raids', route('boss', { bossIdOrFormId: 'pikachu__normal__t1' }), false)).toBe(
      '/boss/pikachu__normal__t1',
    );
    expect(tabSwitchPath('box', route('dex'), false)).toBe('/dex');
  });

  it('writes the root when the active tab is tapped again', () => {
    expect(tabSwitchPath('raids', route('boss', { bossIdOrFormId: 'x' }), true)).toBe('/raids');
    expect(tabSwitchPath('box', route('dex'), true)).toBe('/box');
  });

  it('uses the root when the destination stack has no route', () => {
    expect(tabSwitchPath('box', undefined, false)).toBe('/box');
  });
});

describe('parsePath', () => {
  it('round-trips every advertised destination', () => {
    const destinations: Array<[Route, TabKey]> = [
      [route('types'), 'battle'],
      [route('scans'), 'box'],
      [route('dex'), 'box'],
      [route('dexEntry', { dex: 25 }), 'box'],
      [route('chat', { roomCode: 'ABC123' }), 'chat'],
      [route('data'), 'more'],
      [route('pro'), 'more'],
      [route('account'), 'more'],
      [route('tools'), 'more'],
      [route('catchCheck'), 'more'],
      [route('huntBoard'), 'more'],
      [route('tradeShelf'), 'more'],
      [route('searchBuilder'), 'more'],
      [route('eventChecklists'), 'more'],
      [route('boss', { bossIdOrFormId: 'pikachu__normal__t1' }), 'raids'],
      [route('event', { eventId: 'winter' }), 'today'],
      [route('raidHub'), 'raids'],
      [route('move'), 'more'],
      [route('raidHub', { mode: 'join', code: 'ABC 123' }), 'raids'],
    ];
    for (const [source, tab] of destinations) {
      const parsed = parsePath(routePath(source, tab), key);
      expect(parsed.tab, source.name).toBe(tab);
      expect(parsed.route?.name, source.name).toBe(source.name);
      expect(parsed.route?.key, source.name).toBe(`test:${source.name}`);
      if (source.name === 'boss' && parsed.route?.name === 'boss') {
        expect(parsed.route.bossIdOrFormId).toBe(source.bossIdOrFormId);
      }
      if (source.name === 'event' && parsed.route?.name === 'event') {
        expect(parsed.route.eventId).toBe(source.eventId);
      }
      if (source.name === 'dexEntry' && parsed.route?.name === 'dexEntry') {
        expect(parsed.route.dex).toBe(source.dex);
      }
      if (source.name === 'chat' && parsed.route?.name === 'chat') {
        expect(parsed.route.roomCode).toBe(source.roomCode);
      }
      if (source.name === 'raidHub' && parsed.route?.name === 'raidHub') {
        expect(parsed.route.code).toBe(source.code);
      }
    }
  });

  it('parses every tab root, with or without a trailing slash', () => {
    expect(parsePath('/', key)).toEqual({ tab: 'today', route: null });
    expect(parsePath('/today', key)).toEqual({ tab: 'today', route: null });
    expect(parsePath('/box/', key)).toEqual({ tab: 'box', route: null });
    expect(parsePath('/raids', key)).toEqual({ tab: 'raids', route: null });
    expect(parsePath('/battle', key)).toEqual({ tab: 'battle', route: null });
    expect(parsePath('/chat', key)).toEqual({ tab: 'chat', route: null });
    expect(parsePath('/more', key)).toEqual({ tab: 'more', route: null });
  });

  it('opens Auto IV from its stable /scan link', () => {
    expect(parsePath('/scan', key)).toEqual({ tab: 'today', route: null, modal: 'scan' });
    expect(parsePath('/scan/', key)).toEqual({ tab: 'today', route: null, modal: 'scan' });
  });

  it('parses the social and support screens that live under More', () => {
    expect(parsePath('/friends', key)).toEqual({ tab: 'more', route: route('friends') });
    expect(parsePath('/meetups', key)).toEqual({ tab: 'more', route: route('meetups') });
    expect(parsePath('/relay', key)).toEqual({ tab: 'more', route: route('relay') });
  });

  it('parses a join code and keeps its display spaces', () => {
    expect(parsePath('/join/ABC%20123', key)).toEqual({
      tab: 'raids',
      route: route('raidHub', { mode: 'join', code: 'ABC 123' }),
    });
    expect(parsePath('/join/ABC123', key).route).toMatchObject({ name: 'raidHub', code: 'ABC123' });
  });

  it('falls back to Today for empty join, party and data ids', () => {
    expect(parsePath('/join/', key)).toEqual({ tab: 'today', route: null });
    expect(parsePath('/party/', key)).toEqual({ tab: 'today', route: null });
    expect(parsePath('/boss/', key)).toEqual({ tab: 'today', route: null });
    expect(parsePath('/event/', key)).toEqual({ tab: 'today', route: null });
  });

  it('rejects malformed percent-encoded ids instead of throwing', () => {
    expect(parsePath('/join/%E0%A4%A', key)).toEqual({ tab: 'today', route: null });
    expect(parsePath('/event/%E0%A4%A', key)).toEqual({ tab: 'today', route: null });
    expect(parsePath('/party/%E0%A4%A', key)).toEqual({ tab: 'today', route: null });
    expect(parsePath('/boss/%E0%A4%A', key)).toEqual({ tab: 'today', route: null });
  });

  it('normalises a trailing slash on a dex entry', () => {
    expect(parsePath('/dex/25/', key).route).toMatchObject({ name: 'dexEntry', dex: 25 });
  });

  it('keeps box detail and IV Lab state out of the URL', () => {
    // These screens are in-session only. A reload must not invent a route for
    // them; it returns to the tab root and the screen's local state is rebuilt.
    expect(path('pokemon', { pokemonId: 'pikachu' }, 'box')).toBe('/box');
    expect(path('cups', { tab: 'spreads', formId: 'pikachu', league: 'great' }, 'battle')).toBe('/battle');
    expect(path('cupCandidate', { cupId: 'great-league', pokemonId: 'pikachu' }, 'battle')).toBe('/battle');
  });

  it('accepts the /today and /demo entry paths without rewriting them', () => {
    expect(parsePath('/today', key)).toEqual({ tab: 'today', route: null });
    expect(parsePath('/demo', key)).toEqual({ tab: 'today', route: null });
    expect(parsePath('/demo/', key)).toEqual({ tab: 'today', route: null });
  });

  it('detects only the demo entry as the onboarding-skip path', () => {
    expect(isDemoPath('/demo')).toBe(true);
    expect(isDemoPath('/demo/')).toBe(true);
    expect(isDemoPath('/today')).toBe(false);
    expect(isDemoPath('/')).toBe(false);
    expect(isDemoPath('/demo/extra')).toBe(false);
  });

  it('turns a party link into an invite for Today', () => {
    expect(parsePath('/party/ABC123', key)).toEqual({
      tab: 'today',
      route: null,
      inviteCode: 'ABC123',
    });
  });

  it('maps the auth callback onto the account screen', () => {
    expect(parsePath('/auth/callback', key).route?.name).toBe('account');
  });

  it('falls back to Today for unknown or malformed paths', () => {
    expect(parsePath('/nope', key)).toEqual({ tab: 'today', route: null });
    expect(parsePath('/boss/%E0%A4%A', key)).toEqual({ tab: 'today', route: null });
    expect(parsePath('/dex/not-a-number', key)).toEqual({ tab: 'today', route: null });
  });
});
