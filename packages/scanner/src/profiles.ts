import type { Region, ScanProfileSet, ScreenProfile } from './types.js';

export const PROFILE_SCHEMA_VERSION = 1;

const r = (x: number, y: number, w: number, h: number): Region => ({ x, y, w, h });

/**
 * Profiles are descriptors, not screenshots. They are deliberately published
 * separately from the binary so a game update can be fixed server-side in
 * minutes. Coordinates are normalised, so one profile survives every phone size.
 *
 * The two appraisal profiles differ in the bar layout, which is exactly why
 * assuming a fixed screen is the classic way to build a broken scanner.
 */
export const SCREEN_PROFILES: readonly ScreenProfile[] = [
  {
    id: 'ios-appraisal-v3',
    version: 3,
    platform: 'ios',
    kind: 'appraisal',
    gameVersionRange: '>=0.375',
    anchors: { en: ['CP', 'Appraise'], ja: ['CP', 'アセスメント'] },
    regions: {
      name: r(0.06, 0.12, 0.62, 0.07),
      cp: r(0.06, 0.2, 0.45, 0.07),
      bars: { atk: r(0.12, 0.62, 0.7, 0.035), def: r(0.12, 0.68, 0.7, 0.035), sta: r(0.12, 0.74, 0.7, 0.035) },
    },
    barAxis: 'horizontal',
  },
  {
    id: 'android-appraisal-v3',
    version: 3,
    platform: 'android',
    kind: 'appraisal',
    gameVersionRange: '>=0.375',
    anchors: { en: ['CP', 'Appraise'], ja: ['CP', 'アセスメント'] },
    regions: {
      name: r(0.05, 0.1, 0.6, 0.08),
      cp: r(0.05, 0.19, 0.45, 0.08),
      bars: { atk: r(0.1, 0.58, 0.72, 0.04), def: r(0.1, 0.65, 0.72, 0.04), sta: r(0.1, 0.72, 0.72, 0.04) },
    },
    barAxis: 'horizontal',
  },
  {
    id: 'ios-detail-v3',
    version: 3,
    platform: 'ios',
    kind: 'detail',
    gameVersionRange: '>=0.375',
    anchors: { en: ['CP'], ja: ['CP'] },
    regions: {
      name: r(0.06, 0.12, 0.62, 0.07),
      cp: r(0.06, 0.2, 0.45, 0.07),
      bars: null,
    },
    barAxis: 'horizontal',
  },
  {
    id: 'android-detail-v3',
    version: 3,
    platform: 'android',
    kind: 'detail',
    gameVersionRange: '>=0.375',
    anchors: { en: ['CP'], ja: ['CP'] },
    regions: {
      name: r(0.05, 0.1, 0.6, 0.08),
      cp: r(0.05, 0.19, 0.45, 0.08),
      bars: null,
    },
    barAxis: 'horizontal',
  },
];

export function profileById(id: string | undefined): ScreenProfile | undefined {
  if (!id) return undefined;
  return SCREEN_PROFILES.find((p) => p.id === id);
}

/**
 * Server-pushed profiles are validated before use. A malformed profile is a
 * failed update, not a scanner that silently guesses.
 */
export function parseProfileSet(value: unknown): ScanProfileSet {
  if (!value || typeof value !== 'object') throw new Error('Profile set must be an object');
  const input = value as Partial<ScanProfileSet>;
  if (input.schemaVersion !== PROFILE_SCHEMA_VERSION) {
    throw new Error(`Unsupported profile schema version ${String(input.schemaVersion)}`);
  }
  if (!Array.isArray(input.profiles) || input.profiles.length === 0) {
    throw new Error('Profile set has no profiles');
  }
  const ids = new Set<string>();
  for (const profile of input.profiles) {
    if (!profile.id || ids.has(profile.id)) throw new Error(`Duplicate or missing profile id ${profile.id ?? ''}`);
    ids.add(profile.id);
    if (!['ios', 'android'].includes(profile.platform)) throw new Error(`Bad platform on ${profile.id}`);
    if (!['detail', 'appraisal', 'encounter'].includes(profile.kind)) throw new Error(`Bad kind on ${profile.id}`);
    for (const region of [profile.regions.name, profile.regions.cp]) assertRegion(region, profile.id);
    if (profile.regions.bars) {
      for (const region of Object.values(profile.regions.bars)) assertRegion(region, profile.id);
    }
  }
  return {
    schemaVersion: 1,
    publishedAt: typeof input.publishedAt === 'number' ? input.publishedAt : Date.now(),
    profiles: input.profiles,
  };
}

function assertRegion(region: Region, profileId: string): void {
  for (const key of ['x', 'y', 'w', 'h'] as const) {
    if (!Number.isFinite(region[key]) || region[key] < 0 || region[key] > 1) {
      throw new Error(`Region ${key} out of range on ${profileId}`);
    }
  }
  if (region.x + region.w > 1.0001 || region.y + region.h > 1.0001) {
    throw new Error(`Region escapes the frame on ${profileId}`);
  }
}

export function detectProfile(
  tokens: Array<{ text: string }>,
  profiles: readonly ScreenProfile[] = SCREEN_PROFILES,
): { profile: ScreenProfile; score: number } | null {
  const text = tokens.map((t) => t.text.toLowerCase()).join(' ');
  let best: { profile: ScreenProfile; score: number } | null = null;
  for (const profile of profiles) {
    const anchors = [...profile.anchors.en, ...profile.anchors.ja].map((a) => a.toLowerCase());
    const hits = anchors.filter((a) => text.includes(a)).length;
    const score = hits / anchors.length;
    if (!best || score > best.score) best = { profile, score };
  }
  return best && best.score > 0 ? best : null;
}
