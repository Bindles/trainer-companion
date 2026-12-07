import type { Ivs, LeagueId } from '@pt/engine';

export type Platform = 'ios' | 'android';
export type ScreenKind = 'detail' | 'appraisal' | 'encounter';

export interface Region {
  /** Normalised 0–1, origin top-left. */
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface ScreenProfile {
  id: string;
  version: number;
  platform: Platform;
  kind: ScreenKind;
  /** Bump when the game moves anything; profiles are shipped from the server. */
  gameVersionRange: string;
  /** Tokens that must be present for this profile to be considered a match. */
  anchors: { en: string[]; ja: string[] };
  regions: {
    name: Region;
    cp: Region;
    bars: { atk: Region; def: Region; sta: Region } | null;
  };
  barAxis: 'horizontal' | 'vertical';
}

export interface OcrToken {
  text: string;
  confidence: number;
  box: Region;
  lang?: 'en' | 'ja';
}

export interface BarRead {
  /** 0–15, quantised from pixel fill. */
  iv: number;
  /** 0–1 fill fraction before quantisation. */
  fill: number;
  confidence: number;
  sampledPixels: number;
}

export type BarKey = 'atk' | 'def' | 'sta';

export type ScanStatus = 'ok' | 'repair' | 'rejected';

export type ScanErrorCode =
  | 'profile_not_found'
  | 'not_appraisal'
  | 'cp_missing'
  | 'species_unknown'
  | 'species_ambiguous'
  | 'impossible'
  | 'ambiguous'
  | 'layout_ambiguous'
  | 'invalid_input';

export interface ScanCandidate {
  formId: string;
  nameEn: string;
  nameJa: string;
  score: number;
}

export interface ScanConfidence {
  cp: number;
  species: number;
  iv: number;
  overall: number;
}

export interface ScanResult {
  status: ScanStatus;
  error?: ScanErrorCode;
  message: string;
  profileId: string | null;
  profileVersion: number | null;
  formId: string | null;
  nameEn: string | null;
  nameJa: string | null;
  cp: number | null;
  levelX2: number | null;
  level: number | null;
  ivs: Ivs | null;
  bestBuddy: boolean;
  bars: { atk: BarRead | null; def: BarRead | null; sta: BarRead | null };
  confidence: ScanConfidence;
  candidates: ScanCandidate[];
  /** True only when the scan is safe to save without asking the user. */
  savable: boolean;
}

export interface ScanInput {
  profileId?: string;
  tokens: OcrToken[];
  /** Raw luminance samples (0–1) across each bar's track, or null if unread. */
  barSamples?: { atk: number[] | null; def: number[] | null; sta: number[] | null };
  /** Optional pre-measured bars, used when the native bridge did the sampling. */
  bars?: { atk: BarRead | null; def: BarRead | null; sta: BarRead | null };
  image?: { width: number; height: number };
}

export interface ScanFieldConfidence {
  cp: number;
  iv: number;
  species: number;
}

export interface ScanProfileSet {
  schemaVersion: 1;
  publishedAt: number;
  profiles: ScreenProfile[];
}

export interface LeagueHint {
  league: LeagueId;
  cap: number;
}
