import type { Route, TabKey } from '../navigation';
import type { QuickFindItem } from './quickFind';

/**
 * What a Quick Find row does when it is chosen. Kept separate from the modal so
 * the mapping can be tested without React and so a new page cannot be added to
 * the index without deciding where it goes.
 *
 * `tab` deliberately means the tab *root*: a result named “More” must open the
 * More root, not whatever account or data screen the More stack happened to be
 * showing last. `route` is the one exception, for screens that are routes.
 */
export type QuickFindAction =
  | { type: 'scan' }
  | { type: 'account' }
  | { type: 'tab'; tab: TabKey }
  | { type: 'route'; tab: TabKey; route: Route }
  | { type: 'boss'; bossId: string }
  | { type: 'event'; eventId: string };

export function quickFindAction(
  item: Pick<QuickFindItem, 'id' | 'kind' | 'dex'>,
  stamp: number,
): QuickFindAction | null {
  const route = (tab: TabKey, next: Route): QuickFindAction => ({ type: 'route', tab, route: next });

  switch (item.id) {
    case 'action:scan':
      return { type: 'scan' };
    case 'page:today':
      return { type: 'tab', tab: 'today' };
    case 'page:box':
      return { type: 'tab', tab: 'box' };
    case 'page:dex':
      return route('box', { name: 'dex', key: `dex:${stamp}` });
    case 'page:raids':
      return { type: 'tab', tab: 'raids' };
    case 'page:raid-hub':
      return route('raids', { name: 'raidHub', key: `raidHub:${stamp}` });
    case 'page:battle':
      return { type: 'tab', tab: 'battle' };
    case 'page:chat':
      return { type: 'tab', tab: 'chat' };
    case 'page:more':
      return { type: 'tab', tab: 'more' };
    case 'page:scans':
      return route('box', { name: 'scans', key: `scans:${stamp}` });
    case 'page:types':
      return route('battle', { name: 'types', key: `types:${stamp}` });
    case 'page:data':
      return route('more', { name: 'data', key: `data:${stamp}` });
    case 'page:account':
      return { type: 'account' };
    case 'page:pro':
      return route('more', { name: 'pro', key: `pro:${stamp}` });
    case 'page:tools':
      return route('more', { name: 'tools', key: `tools:${stamp}` });
    case 'page:friends':
      return route('more', { name: 'friends', key: `friends:${stamp}` });
    case 'page:meetups':
      return route('more', { name: 'meetups', key: `meetups:${stamp}` });
    case 'page:catch-check':
      return route('more', { name: 'catchCheck', key: `catchCheck:${stamp}` });
    case 'page:hunt-board':
      return route('more', { name: 'huntBoard', key: `huntBoard:${stamp}` });
    case 'page:trade-shelf':
      return route('more', { name: 'tradeShelf', key: `tradeShelf:${stamp}` });
    case 'page:search-builder':
      return route('more', { name: 'searchBuilder', key: `searchBuilder:${stamp}` });
    case 'page:event-checklists':
      return route('more', { name: 'eventChecklists', key: `eventChecklists:${stamp}` });
    default:
      break;
  }

  if (item.kind === 'pokemon' && item.dex !== undefined) {
    return route('box', { name: 'dexEntry', key: `dex:${item.dex}`, dex: item.dex });
  }
  if (item.kind === 'boss') return { type: 'boss', bossId: item.id.slice('boss:'.length) };
  if (item.kind === 'event') return { type: 'event', eventId: item.id.slice('event:'.length) };
  return null;
}
