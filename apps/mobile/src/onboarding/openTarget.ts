import type { NavContextValue } from '../navigation';
import type { GettingStartedTarget } from './gettingStarted';

/**
 * Perform a first-run destination. Every branch goes through the same
 * navigation action that writes its URL, so the step is a real deep link
 * rather than an in-memory screen swap.
 */
export function openGettingStartedTarget(nav: NavContextValue, target: GettingStartedTarget): void {
  switch (target.kind) {
    case 'scan':
      nav.openScan();
      return;
    case 'boss':
      nav.openBoss(target.bossId);
      return;
    case 'raids':
      nav.openTab('raids');
      return;
    case 'more':
      nav.openTab('more');
      return;
  }
}
