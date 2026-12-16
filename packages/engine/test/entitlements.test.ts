import { describe, expect, it } from 'vitest';
import {
  canUse,
  isLiveProFeature,
  isPro,
  LIVE_PRO_FEATURES,
  PRO_FEATURE_INFO,
  PRO_FEATURES,
  type EntitlementState,
} from '../src/entitlements.js';

describe('free and Pro', () => {
  it('has exactly nine Pro rows', () => {
    expect(PRO_FEATURES).toHaveLength(9);
    expect(new Set(PRO_FEATURES).size).toBe(9);
  });

  it('never gates the party builder, scans, triage or export', () => {
    const free = ['scan', 'party_builder', 'triage', 'export', 'pvp_rank', 'dex', 'today'];
    for (const feature of free) {
      expect(PRO_FEATURES as readonly string[]).not.toContain(feature);
    }
  });

  it('marks the five local Pro rows as live', () => {
    expect([...LIVE_PRO_FEATURES].sort()).toEqual([
      'box_history',
      'cup_team_builder',
      'custom_alert_rules',
      'hosted_party_pages',
      'powerup_optimiser',
    ]);
    for (const id of LIVE_PRO_FEATURES) {
      expect(PRO_FEATURES as readonly string[]).toContain(id);
    }
    for (const feature of PRO_FEATURE_INFO) {
      expect(isLiveProFeature(feature.id)).toBe((LIVE_PRO_FEATURES as readonly string[]).includes(feature.id));
    }
    expect(isLiveProFeature('box_history')).toBe(true);
    expect(isLiveProFeature('cloud_backup_sync')).toBe(false);
  });

  it('honours expiry and lifetime plans', () => {
    const expired: EntitlementState = { plan: 'monthly', expiresAt: 1000, source: 'app_store' };
    expect(isPro(expired, 999)).toBe(true);
    expect(isPro(expired, 1000)).toBe(false);
    const lifetime: EntitlementState = { plan: 'founder', expiresAt: null, source: 'app_store' };
    expect(isPro(lifetime, Date.now())).toBe(true);
    expect(canUse('cloud_backup_sync', lifetime, Date.now())).toBe(true);
  });
});
