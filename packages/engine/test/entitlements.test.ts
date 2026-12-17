import { describe, expect, it } from 'vitest';
import {
  canUse,
  isPro,
  PRO_FEATURE_INFO,
  PRO_FEATURES,
  type EntitlementState,
} from '../src/entitlements.js';

describe('free and Pro', () => {
  it('has exactly five Pro rows and every one works in this build', () => {
    expect(PRO_FEATURES).toEqual([
      'box_history',
      'powerup_optimiser',
      'hosted_party_pages',
      'custom_alert_rules',
      'cup_team_builder',
    ]);
    expect(PRO_FEATURE_INFO.map((feature) => feature.id)).toEqual([...PRO_FEATURES]);
  });

  it('never gates the party builder, scans, triage or export', () => {
    const free = ['scan', 'party_builder', 'triage', 'export', 'pvp_rank', 'dex', 'today'];
    for (const feature of free) {
      expect(PRO_FEATURES as readonly string[]).not.toContain(feature);
    }
  });

  it('does not list later-phase promises', () => {
    for (const removed of [
      'cloud_backup_sync',
      'friends_trade_matching',
      'widgets_live_activity',
      'early_access',
    ]) {
      expect(PRO_FEATURES as readonly string[]).not.toContain(removed);
      expect(PRO_FEATURE_INFO.map((feature) => feature.id) as readonly string[]).not.toContain(removed);
    }
  });

  it('honours expiry and lifetime plans', () => {
    const expired: EntitlementState = { plan: 'monthly', expiresAt: 1000, source: 'app_store' };
    expect(isPro(expired, 999)).toBe(true);
    expect(isPro(expired, 1000)).toBe(false);
    const lifetime: EntitlementState = { plan: 'founder', expiresAt: null, source: 'app_store' };
    expect(isPro(lifetime, Date.now())).toBe(true);
    expect(canUse('box_history', lifetime, Date.now())).toBe(true);
  });
});
