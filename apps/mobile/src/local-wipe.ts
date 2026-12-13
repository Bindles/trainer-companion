import { defaultSettings, type Language, type Settings } from './settings';

/**
 * One owner for the device wipe.
 *
 * The repository tables, the relay endpoint, OCR failures, usage counts and
 * moderation records live in different stores. A wipe that forgets one is a
 * privacy bug, so this service clears all of them and returns the reset
 * settings the caller must apply to React state. It never writes the old
 * settings back.
 */
export interface LocalWipeDeps {
  deleteAllUserData: () => Promise<void>;
  clearRelayEndpoint: () => Promise<void>;
  clearRelayQuota: () => Promise<void>;
  clearFailures: () => Promise<void>;
  clearMetrics: () => Promise<void>;
  clearModeration: () => Promise<void>;
  language: Language;
}

export async function wipeLocalUserData(deps: LocalWipeDeps): Promise<Settings> {
  await deps.deleteAllUserData();
  await deps.clearRelayEndpoint();
  await deps.clearRelayQuota();
  await deps.clearFailures();
  await deps.clearMetrics();
  await deps.clearModeration();
  // Keep the language the trainer chose; every personal field and every
  // opt-in resets, including the trainer profile, friends and metrics choice.
  return { ...defaultSettings(), language: deps.language };
}
