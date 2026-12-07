import { solveFromCpAndBars, type Form } from '@pt/engine';
import { measureBar } from './bars.js';
import { detectProfile, SCREEN_PROFILES } from './profiles.js';
import {
  matchSpecies,
  nameTokens,
  similarity,
  SPECIES_MATCH_FLOOR,
  type SpeciesMatch,
} from './species.js';
import { extractCp, textToTokens, tokensInRegion } from './text.js';
import type {
  BarKey,
  BarRead,
  OcrToken,
  ScanCandidate,
  ScanErrorCode,
  ScanInput,
  ScanResult,
  ScreenProfile,
  ScanStatus,
} from './types.js';

export interface ScanContext {
  forms: readonly Form[];
  profiles?: readonly ScreenProfile[];
}

export const SCAN_THRESHOLDS = {
  cpOk: 0.9,
  speciesOk: 0.72,
  ivOk: 0.7,
  ivRepairCap: 0.65,
  speciesFloor: SPECIES_MATCH_FLOOR,
  /**
   * A rival name this close to the best match could be the one on screen. If
   * its CP/bars also solve, the name — not the numbers — is the ambiguity.
   */
  speciesRivalMargin: 0.15,
} as const;

function rejected(
  error: ScanErrorCode,
  message: string,
  extra: Partial<ScanResult> = {},
): ScanResult {
  return {
    status: 'rejected',
    error,
    message,
    profileId: null,
    profileVersion: null,
    formId: null,
    nameEn: null,
    nameJa: null,
    cp: null,
    levelX2: null,
    level: null,
    ivs: null,
    bestBuddy: false,
    bars: { atk: null, def: null, sta: null },
    confidence: { cp: 0, species: 0, iv: 0, overall: 0 },
    candidates: [],
    savable: false,
    ...extra,
  };
}

/**
 * One screenshot in, one typed result out. The function is pure: no network,
 * no clock, no file system. Every path either returns a savable result or an
 * explicit reason the user has to repair it — never a guess.
 */
export function scanScreenshot(input: ScanInput, context: ScanContext): ScanResult {
  const profiles = context.profiles ?? SCREEN_PROFILES;
  const hasBars =
    Boolean(input.bars?.atk || input.bars?.def || input.bars?.sta) ||
    Boolean(input.barSamples?.atk || input.barSamples?.def || input.barSamples?.sta);

  let profile = input.profileId ? profiles.find((p) => p.id === input.profileId) : undefined;
  if (input.profileId && !profile) {
    return rejected('profile_not_found', `Unknown screen profile ${input.profileId}; update the profile bundle.`);
  }
  if (!profile) {
    const detected = detectProfile(
      input.tokens,
      hasBars ? profiles.filter((p) => p.kind === 'appraisal') : profiles,
    );
    profile = detected?.profile;
  }
  if (!profile) {
    return rejected('profile_not_found', 'This screenshot does not match any known screen profile.');
  }
  if (profile.kind !== 'appraisal') {
    return rejected(
      'not_appraisal',
      'This is the detail screen. Open the appraisal screen and scan again — IVs are not shown here.',
      { profileId: profile.id, profileVersion: profile.version },
    );
  }

  const cpRead = extractCp(input.tokens, profile.regions.cp);
  if (!cpRead) {
    return rejected('cp_missing', 'CP was not readable. Crop to the CP block and scan again.', {
      profileId: profile.id,
      profileVersion: profile.version,
    });
  }

  const scopedNames = tokensInRegion(input.tokens, profile.regions.name);
  const scopedNameTokens = nameTokens(scopedNames);
  // A region can contain only an anchor ("Appraise") when the layout shifted.
  // Fall back to the whole frame instead of passing an empty name to the
  // matcher and rejecting a screenshot whose name is clearly there.
  const nameInput = scopedNameTokens.length > 0 ? scopedNameTokens : nameTokens(input.tokens);
  const species = matchSpecies(nameInput, context.forms);
  if (!species.best || species.confidence < SCAN_THRESHOLDS.speciesFloor) {
    return rejected('species_unknown', 'The species name was not recognised. Edit it on the confirm screen.', {
      profileId: profile.id,
      profileVersion: profile.version,
      cp: cpRead.cp,
      candidates: species.candidates,
      confidence: { cp: cpRead.confidence, species: species.confidence, iv: 0, overall: 0 },
    });
  }

  const form = context.forms.find((f) => f.id === species.best!.formId)!;
  const bars = readBars(input);
  const hasAnyBar = Boolean(bars.atk || bars.def || bars.sta);
  if (!hasAnyBar && profile.regions.bars === null) {
    return rejected('not_appraisal', 'This profile has no appraisal bars.', {
      profileId: profile.id,
      profileVersion: profile.version,
    });
  }

  const barIvs = {
    atk: bars.atk?.iv ?? null,
    def: bars.def?.iv ?? null,
    sta: bars.sta?.iv ?? null,
  };
  const normalised = legalSolutions(form, cpRead.cp, barIvs);

  if (normalised.length === 0) {
    return rejected(
      'impossible',
      `CP ${cpRead.cp} and these appraisal bars do not describe any legal Pokémon. Scan again rather than saving a wrong one.`,
      {
        profileId: profile.id,
        profileVersion: profile.version,
        cp: cpRead.cp,
        formId: form.id,
        nameEn: form.nameEn,
        nameJa: form.nameJa,
        bars,
        confidence: { cp: cpRead.confidence, species: species.confidence, iv: 0, overall: 0 },
        candidates: species.candidates,
      },
    );
  }

  // Before trusting a unique numeric solution, check whether a name that is
  // almost as likely also fits the same CP and bars. If it does, the numbers
  // are not evidence for either species; guessing here is how a wrong Pokémon
  // gets auto-saved with full confidence.
  const rival = allBarsPresent(barIvs)
    ? rivalSpecies(form, species, cpRead.cp, barIvs, context.forms, nameInput.join(' '))
    : null;
  if (rival) {
    return {
      status: 'repair',
      error: 'species_ambiguous',
      message: `${form.nameEn} and ${rival.nameEn} both fit CP ${cpRead.cp}. Pick the right species before saving.`,
      profileId: profile.id,
      profileVersion: profile.version,
      formId: form.id,
      nameEn: form.nameEn,
      nameJa: form.nameJa,
      cp: cpRead.cp,
      levelX2: null,
      level: null,
      ivs: null,
      bestBuddy: false,
      bars,
      confidence: { cp: round(clamp(cpRead.confidence)), species: round(clamp(species.confidence)), iv: 0, overall: 0 },
      candidates: species.candidates,
      savable: false,
    };
  }

  if (normalised.length > 1) {
    const candidates: ScanCandidate[] = species.candidates;
    return {
      status: 'repair',
      error: 'ambiguous',
      message: `${normalised.length} legal combinations fit CP ${cpRead.cp}. Read the missing appraisal bar or edit the IVs.`,
      profileId: profile.id,
      profileVersion: profile.version,
      formId: form.id,
      nameEn: form.nameEn,
      nameJa: form.nameJa,
      cp: cpRead.cp,
      levelX2: null,
      level: null,
      ivs: null,
      bestBuddy: false,
      bars,
      confidence: { cp: cpRead.confidence, species: species.confidence, iv: 0, overall: 0 },
      candidates,
      savable: false,
    };
  }

  const solution = normalised[0]!;
  const reads = [bars.atk, bars.def, bars.sta];
  const present = reads.filter((b): b is BarRead => Boolean(b));
  const allPresent = present.length === 3;
  const ivConfidence = allPresent
    ? Math.min(...present.map((b) => b.confidence))
    : Math.min(...present.map((b) => b.confidence), SCAN_THRESHOLDS.ivRepairCap);
  const cpConfidence = clamp(cpRead.confidence);
  const speciesConfidence = clamp(species.confidence);
  const overall = Math.min(cpConfidence, speciesConfidence, ivConfidence);

  const ok =
    allPresent &&
    cpConfidence >= SCAN_THRESHOLDS.cpOk &&
    speciesConfidence >= SCAN_THRESHOLDS.speciesOk &&
    ivConfidence >= SCAN_THRESHOLDS.ivOk;
  const status: ScanStatus = ok ? 'ok' : 'repair';

  return {
    status,
    error: ok ? undefined : allPresent ? undefined : 'ambiguous',
    message: ok
      ? `${form.nameEn} · CP ${cpRead.cp} · ${solution.ivs.atk}/${solution.ivs.def}/${solution.ivs.sta} · L${solution.levelX2 / 2}`
      : `${form.nameEn} · CP ${cpRead.cp}: confirm the IVs before saving.`,
    profileId: profile.id,
    profileVersion: profile.version,
    formId: form.id,
    nameEn: form.nameEn,
    nameJa: form.nameJa,
    cp: cpRead.cp,
    levelX2: solution.levelX2,
    level: solution.levelX2 / 2,
    ivs: solution.ivs,
    bestBuddy: solution.bestBuddy,
    bars,
    confidence: {
      cp: round(cpConfidence),
      species: round(speciesConfidence),
      iv: round(ivConfidence),
      overall: round(overall),
    },
    candidates: species.candidates,
    savable: ok,
  };
}

function readBars(input: ScanInput): { atk: BarRead | null; def: BarRead | null; sta: BarRead | null } {
  if (input.bars && (input.bars.atk || input.bars.def || input.bars.sta)) {
    return { atk: input.bars.atk ?? null, def: input.bars.def ?? null, sta: input.bars.sta ?? null };
  }
  const out = { atk: null as BarRead | null, def: null as BarRead | null, sta: null as BarRead | null };
  if (!input.barSamples) return out;
  for (const key of ['atk', 'def', 'sta'] as BarKey[]) {
    const samples = input.barSamples[key];
    if (!samples || samples.length === 0) continue;
    const read = measureBar(samples);
    out[key] = read.confidence > 0 ? read : null;
  }
  return out;
}

/** Unique legal levels for one species, with level 51 folded into 50 + Buddy. */
function legalSolutions(
  form: Form,
  cp: number,
  bars: { atk: number | null; def: number | null; sta: number | null },
) {
  return solveFromCpAndBars(form, cp, bars)
    .map((solution) =>
      solution.levelX2 === 102
        ? { ...solution, levelX2: 100, bestBuddy: true }
        : { ...solution, bestBuddy: false },
    )
    .filter((solution) => solution.levelX2 >= 2 && solution.levelX2 <= 100);
}

/**
 * Return the strongest alternative species whose CP/bars also solve. Only
 * names close enough to the winner count: a clearly different name is not made
 * ambiguous by a coincidental numeric fit.
 */
function rivalSpecies(
  best: Form,
  species: SpeciesMatch,
  cp: number,
  bars: { atk: number; def: number; sta: number },
  forms: readonly Form[],
  nameText: string,
): ScanCandidate | null {
  // An exact displayed name settles the species. Form variants such as
  // "Charizard (Mega X)" and "Meowstic (Female)" are deliberately close, and
  // their CP can coincide; a literal name match is stronger evidence than the
  // numbers and must not be rejected as a lookalike.
  const exactBest = Math.max(similarity(nameText, best.nameEn), similarity(nameText, best.nameJa)) >= 0.999;
  if (exactBest) return null;

  const floor = Math.max(
    SCAN_THRESHOLDS.speciesFloor,
    (species.best?.score ?? 0) - SCAN_THRESHOLDS.speciesRivalMargin,
  );
  // `matches` is every form above the floor, not just the five shown in the
  // confirmation UI. A sixth close name can fit the same CP and bars, and that
  // is exactly the case that must not be auto-saved.
  for (const candidate of species.matches) {
    if (candidate.formId === best.id || candidate.score < floor) continue;
    const form = forms.find((entry) => entry.id === candidate.formId);
    if (!form) continue;
    // The candidate list is scored with a stripped qualifier ("Garchomp
    // (Mega)" matches "Garchomp"). For ambiguity, the qualifier matters: an
    // OCR read that never saw "Mega" is not a plausible Mega Garchomp. Compare
    // the full displayed name before calling it a rival.
    const nameFit = Math.max(similarity(nameText, form.nameEn), similarity(nameText, form.nameJa));
    if (nameFit < floor) continue;
    if (legalSolutions(form, cp, bars).length > 0) return candidate;
  }
  return null;
}

function allBarsPresent(
  bars: { atk: number | null; def: number | null; sta: number | null },
): bars is { atk: number; def: number; sta: number } {
  return bars.atk !== null && bars.def !== null && bars.sta !== null;
}

function clamp(value: number): number {
  return Math.max(0, Math.min(1, value));
}

function round(value: number): number {
  return Math.round(value * 1000) / 1000;
}

export interface BatchResult {
  results: ScanResult[];
  nextIndex: number;
  done: boolean;
  ok: number;
  repaired: number;
  rejected: number;
}

/**
 * Resumable batch scan. The caller persists `nextIndex` and the results it has
 * already shown; an interrupted batch resumes exactly where it stopped, which
 * is the difference between a 30-screenshot job and 30 single scans.
 */
export function scanBatch(
  inputs: readonly ScanInput[],
  context: ScanContext,
  options: { startIndex?: number; limit?: number } = {},
): BatchResult {
  // A malformed resume cursor must not turn into a NaN loop or skip the whole
  // remainder of the batch. Clamp both knobs to the actual work.
  // `Infinity` means "past the end", while a non-number/NaN starts at zero.
  const requestedStart =
    typeof options.startIndex === 'number' && !Number.isNaN(options.startIndex)
      ? Math.floor(options.startIndex)
      : 0;
  const start = Math.max(0, Math.min(inputs.length, requestedStart));
  const requestedLimit =
    typeof options.limit === 'number' && !Number.isNaN(options.limit)
      ? options.limit
      : inputs.length;
  const limit = Math.max(0, Math.floor(requestedLimit));
  const end = Math.min(inputs.length, start + limit);
  const results: ScanResult[] = [];
  let ok = 0;
  let repaired = 0;
  let rejectedCount = 0;
  for (let i = start; i < end; i++) {
    const result = scanScreenshot(inputs[i]!, context);
    results.push(result);
    if (result.status === 'ok') ok++;
    else if (result.status === 'repair') repaired++;
    else rejectedCount++;
  }
  return { results, nextIndex: end, done: end >= inputs.length, ok, repaired, rejected: rejectedCount };
}

export function scanFromText(text: string, context: ScanContext, profileId?: string): ScanResult {
  return scanScreenshot({ tokens: textToTokens(text), profileId }, context);
}
