import { describe, expect, it } from 'vitest';
import type { Catalogue } from '@pt/engine';
import rawBundle from '../assets/bundle.v1.json';
import { buildQuickFindIndex, searchQuickFind } from '../src/search/quickFind';
import { quickFindAction } from '../src/search/quickFindTargets';

const bundle = rawBundle as unknown as Catalogue;
const index = buildQuickFindIndex({
  forms: bundle.forms,
  bosses: bundle.bosses,
  events: bundle.events,
  language: 'en',
});

describe('quickFindAction', () => {
  it('has a destination for every page and action in the jump list', () => {
    const jumpList = searchQuickFind(index, '');
    expect(jumpList.length).toBeGreaterThan(10);
    for (const item of jumpList) {
      expect(quickFindAction(item, 1), item.id).not.toBeNull();
    }
  });

  it('opens page results at the tab root, not a deep stack', () => {
    expect(quickFindAction({ id: 'page:more', kind: 'page' }, 1)).toEqual({ type: 'tab', tab: 'more' });
    expect(quickFindAction({ id: 'page:raids', kind: 'page' }, 1)).toEqual({ type: 'tab', tab: 'raids' });
  });

  it('maps route-backed pages to the right tab and route', () => {
    expect(quickFindAction({ id: 'page:dex', kind: 'page' }, 7)).toEqual({
      type: 'route',
      tab: 'box',
      route: { name: 'dex', key: 'dex:7' },
    });
    expect(quickFindAction({ id: 'page:data', kind: 'page' }, 7)).toEqual({
      type: 'route',
      tab: 'more',
      route: { name: 'data', key: 'data:7' },
    });
    expect(quickFindAction({ id: 'page:types', kind: 'page' }, 7)).toEqual({
      type: 'route',
      tab: 'battle',
      route: { name: 'types', key: 'types:7' },
    });
    expect(quickFindAction({ id: 'page:event-checklists', kind: 'page' }, 7)).toEqual({
      type: 'route',
      tab: 'more',
      route: { name: 'eventChecklists', key: 'eventChecklists:7' },
    });
  });

  it('maps the action and the optional account dashboard', () => {
    expect(quickFindAction({ id: 'action:scan', kind: 'action' }, 1)).toEqual({ type: 'scan' });
    expect(quickFindAction({ id: 'page:account', kind: 'page' }, 1)).toEqual({ type: 'account' });
  });

  it('maps a species result to its dex entry', () => {
    expect(quickFindAction({ id: 'form:pikachu', kind: 'pokemon', dex: 25 }, 1)).toEqual({
      type: 'route',
      tab: 'box',
      route: { name: 'dexEntry', key: 'dex:25', dex: 25 },
    });
  });

  it('maps raid and event rows by their ids', () => {
    expect(quickFindAction({ id: 'boss:abc', kind: 'boss' }, 1)).toEqual({ type: 'boss', bossId: 'abc' });
    expect(quickFindAction({ id: 'event:xyz', kind: 'event' }, 1)).toEqual({ type: 'event', eventId: 'xyz' });
  });

  it('refuses an unknown row instead of guessing', () => {
    expect(quickFindAction({ id: 'page:unknown', kind: 'page' }, 1)).toBeNull();
    expect(quickFindAction({ id: 'form:no-dex', kind: 'pokemon' }, 1)).toBeNull();
  });
});
