import { defaultSettings, type Language, type Settings } from './settings';
import { clearQuickFindRecents } from './search/quickFindRecents';

/**
 * One owner for the device wipe.
 *
 * The repository tables, the relay endpoint, OCR failures, usage counts,
 * moderation records and recent Quick Find searches live in different stores.
 * A wipe that forgets one is a privacy bug, so this service clears all of them
 * and returns the reset settings the caller must apply to React state. It never
 * writes the old settings back.
 *
 * A failed IndexedDB save leaves a full snapshot in a per-tab localStorage
 * record. The normal save path owns those records, but a user who asks to
 * delete everything must not leave one behind. These keys are the recovery
 * layer, not the primary state; the primary state is already reset by
 * `deleteAllUserData`. The auth and relay keys are separate and keep their own
 * controls.
 */
const WEB_RECOVERY_KEYS = [
  'trainer-companion:idb-fallback',
  'trainer-companion:idb-dirty',
  'trainer-companion:v1',
];
const WEB_FALLBACK_PREFIX = 'trainer-companion:idb-fallback:';

function clearBrowserRecoveryCopies(): void {
  try {
    if (typeof localStorage === 'undefined') return;
    for (let index = localStorage.length - 1; index >= 0; index -= 1) {
      const key = localStorage.key(index);
      if (key && key.startsWith(WEB_FALLBACK_PREFIX)) localStorage.removeItem(key);
    }
    for (const key of WEB_RECOVERY_KEYS) localStorage.removeItem(key);
  } catch {
    // A browser that denies storage access cannot have a readable copy cleared
    // here; the next successful load or browser storage clear removes it.
  }
}

export interface LocalWipeDeps {
  deleteAllUserData: () => Promise<void>;
  clearRelayEndpoint: () => Promise<void>;
  clearRelayQuota: () => Promise<void>;
  clearFailures: () => Promise<void>;
  clearMetrics: () => Promise<void>;
  clearModeration: () => Promise<void>;
  /** Older callers may omit this; the concrete key clear is safe to call. */
  clearQuickFindRecents?: () => Promise<void>;
  language: Language;
}

export async function wipeLocalUserData(deps: LocalWipeDeps): Promise<Settings> {
  await deps.deleteAllUserData();
  // Only after the primary store accepted the empty state: a failed wipe must
  // keep the recovery copy a user can still export.
  clearBrowserRecoveryCopies();
  await deps.clearRelayEndpoint();
  await deps.clearRelayQuota();
  await deps.clearFailures();
  await deps.clearMetrics();
  await deps.clearModeration();
  await (deps.clearQuickFindRecents ?? clearQuickFindRecents)();
  // Keep the language the trainer chose; every personal field and every
  // opt-in resets, including the trainer profile, friends and metrics choice.
  return { ...defaultSettings(), language: deps.language };
}
