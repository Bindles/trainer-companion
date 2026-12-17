import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import {
  buildToday,
  evaluateTriage,
  formatUsesPvp,
  isPro,
  LruCache,
  normalizeNamingFormat,
  rankFor,
  renderPokemonName,
  type Catalogue,
  type EntitlementState,
  type Form,
  type LeagueId,
  type Move,
  type OwnedPokemon,
  type PartyResult,
  type PvpRank,
  type TriageResult,
} from '@pt/engine';
import { SCREEN_PROFILES } from '@pt/scanner/profiles';
import type { ScanResult, ScreenProfile } from '@pt/scanner';
import { createRepository, readRecoverableState } from './db';
import { buildRecoveryText } from './db/recovery';
import { readRawPersisted, type Persisted } from './db/storage';
import { loadCatalogue } from './data/catalogue';
import { colors, spacing } from './theme';
import type {
  CatalogCounts,
  PortableSnapshot,
  Repository,
  RepositorySnapshot,
  SavedParty,
  ScanRecord,
} from './db/types';
import { clearStoredRelayEndpoint } from './chat/relay-store';
import { clearRelayQuota } from './chat/relay-quota';
import { seedChat } from './chat/seed';
import type { ChatMessage, ChatRoom, ChatState } from './chat/types';
import { newId } from './ids';
import { defaultSettings, mergeSettings, type Language, type Settings } from './settings';
import {
  addBoxHistory,
  applyRestore,
  classifyBoxChange,
  restoreTargets,
  type BoxHistoryEntry,
  type BoxHistoryItem,
  type BoxHistoryKind,
} from './box-history';
import { removeMetrics, setMetricsOptIn, track } from './metrics';
import { clearModerationStore } from './moderation';
import { wipeLocalUserData } from './local-wipe';
import { isImportTooLarge } from './move';
import { triageCacheKey } from './triage-cache';
import { autoScanDedupeKey, parseAutoScanResult } from './auto/autoScan';
import { consumeAutoCaptureResult, onAutoCaptureResult, setAutoCaptureNotifications } from './native/autoCapture';
import { consumeAutoScanNotification, onNotificationResponse } from './platform/notifications';
import { loadProfiles, refreshProfiles as refreshOcrProfileSet, type ProfileRefresh } from './ocr/profiles';
import { clearFailures } from './ocr/failures';
import type { CloudBackupData } from './cloud/backup';

/** Build the three league ranks a naming format can infer from. */
function namingRanks(form: Form, mon: Pick<OwnedPokemon, 'ivAtk' | 'ivDef' | 'ivSta'>) {
  const ivs = { atk: mon.ivAtk, def: mon.ivDef, sta: mon.ivSta };
  return {
    great: rankFor(form, ivs, 'great'),
    ultra: rankFor(form, ivs, 'ultra'),
    master: rankFor(form, ivs, 'master'),
  };
}

export type NoticeTone = 'info' | 'success' | 'warning' | 'danger';

export interface StorageFailure {
  message: string;
  at: number;
}

interface Notice {
  message: string;
  tone: NoticeTone;
}

interface AppContextValue {
  bundle: Catalogue;
  forms: Map<string, Form>;
  moves: Map<string, Move>;
  box: OwnedPokemon[];
  parties: SavedParty[];
  scans: ScanRecord[];
  chat: ChatState;
  settings: Settings;
  boxHistory: BoxHistoryEntry[];
  /** Cached screen-profile overrides, or the bundled set when none are valid. */
  profiles: readonly ScreenProfile[];
  refreshOcrProfiles: () => Promise<ProfileRefresh>;
  entitlement: EntitlementState;
  pro: boolean;
  loading: boolean;
  error: string | null;
  now: number;
  online: boolean;
  stale: boolean;
  staleReason: string | null;
  freshnessSeconds: number;
  language: Language;
  tr: (en: string, ja: string) => string;
  setLanguage: (language: Language) => void;
  setSetting: <K extends keyof Settings>(key: K, value: Settings[K]) => void;
  addScanResult: (result: ScanResult, platform: ScanRecord['platform'], raw?: string) => Promise<OwnedPokemon | null>;
  recordScan: (result: ScanResult, platform: ScanRecord['platform'], raw?: string) => Promise<void>;
  savePokemon: (mon: OwnedPokemon) => Promise<void>;
  savePokemons: (mons: OwnedPokemon[]) => Promise<void>;
  renamePokemonMany: (mons: OwnedPokemon[], format?: string) => Promise<number>;
  transferPokemon: (id: string) => Promise<void>;
  transferPokemons: (ids: string[]) => Promise<void>;
  undoBoxHistory: () => Promise<BoxHistoryEntry | null>;
  saveParty: (result: PartyResult, name: string, partyId?: string) => Promise<SavedParty>;
  saveChatRoom: (room: ChatRoom) => Promise<void>;
  saveChatMessage: (message: ChatMessage) => Promise<void>;
  importParty: (party: SavedParty) => Promise<void>;
  deleteParty: (id: string) => Promise<void>;
  grantPro: (plan?: EntitlementState['plan']) => Promise<void>;
  restorePurchases: () => Promise<void>;
  exportJson: () => Promise<string>;
  exportCsv: () => string;
  importJson: (text: string) => Promise<void>;
  restoreCloudBackup: (data: CloudBackupData) => Promise<void>;
  deleteAllUserData: () => Promise<void>;
  refreshBundle: () => Promise<void>;
  catalogCounts: CatalogCounts | null;
  storageBytes: number | null;
  refreshStorage: () => Promise<void>;
  notice: Notice | null;
  showNotice: (message: string, tone?: NoticeTone) => void;
  dismissNotice: () => void;
  storageFailure: StorageFailure | null;
  retryStorage: () => Promise<boolean>;
  getRecoveryText: () => Promise<string>;
  pendingAutoScan: ScanResult | null;
  clearPendingAutoScan: () => void;
  bestRankFor: (mon: OwnedPokemon) => PvpRank | null;
  ranksFor: (mon: OwnedPokemon) => Partial<Record<LeagueId, PvpRank | null>>;
  triageFor: (mon: OwnedPokemon) => TriageResult | null;
  speciesCountFor: (formId: string) => number;
  today: ReturnType<typeof buildToday>;
  reload: () => Promise<boolean>;
}

const AppContext = createContext<AppContextValue | null>(null);

// Both caches are recency-capped: a box can be arbitrarily large, and a long
// session must not retain a rank and triage result for every row ever drawn.
const CACHE_LIMIT = 2_000;
const rankCache = new LruCache<string, Partial<Record<LeagueId, PvpRank | null>>>(CACHE_LIMIT);
const triageCache = new LruCache<string, TriageResult>(CACHE_LIMIT);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [catalogue, setCatalogue] = useState<Catalogue | null>(null);
  const [catalogueError, setCatalogueError] = useState<string | null>(null);
  const [catalogueAttempt, setCatalogueAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setCatalogueError(null);
    globalThis.performance?.mark?.('tc:catalogue-effect');
    loadCatalogue()
      .then((loaded) => {
        globalThis.performance?.mark?.('tc:catalogue-ready');
        if (!cancelled) setCatalogue(loaded);
      })
      .catch((error: unknown) => {
        if (!cancelled) setCatalogueError(catalogueFailureMessage(error));
      });
    return () => {
      cancelled = true;
    };
  }, [catalogueAttempt]);

  // Nothing below can render without the catalogue: every screen reads forms,
  // moves and meta through the context. The splash is the same one the shell
  // shows while the repository opens.
  if (!catalogue) {
    return (
      <CatalogueSplash
        error={catalogueError}
        onRetry={() => setCatalogueAttempt((attempt) => attempt + 1)}
      />
    );
  }
  return <AppProviderInner bundle={catalogue}>{children}</AppProviderInner>;
}

function AppProviderInner({ bundle, children }: { bundle: Catalogue; children: React.ReactNode }) {
  const [repo, setRepo] = useState<Repository | null>(null);
  const [box, setBox] = useState<OwnedPokemon[]>([]);
  const boxRef = useRef<OwnedPokemon[]>([]);
  boxRef.current = box;
  const [parties, setParties] = useState<SavedParty[]>([]);
  const [scans, setScans] = useState<ScanRecord[]>([]);
  const [chat, setChat] = useState<ChatState>(() => seedChat());
  const [settings, setSettings] = useState<Settings>(defaultSettings());
  const [profiles, setProfiles] = useState<readonly ScreenProfile[]>(SCREEN_PROFILES);
  const [entitlement, setEntitlement] = useState<EntitlementState>({ plan: 'none', expiresAt: null, source: 'none' });
  const [catalogCounts, setCatalogCounts] = useState<CatalogCounts | null>(null);
  const [storageBytes, setStorageBytes] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now());
  const [online, setOnline] = useState(true);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [pendingAutoScan, setPendingAutoScan] = useState<ScanResult | null>(null);
  const [storageFailure, setStorageFailure] = useState<StorageFailure | null>(null);
  const noticeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const storageFailureRef = useRef<StorageFailure | null>(null);
  const staleWriteRef = useRef(0);
  const staleSaveAtRef = useRef(0);

  const showNotice = useCallback((message: string, tone: NoticeTone = 'info') => {
    // A failed persistence callback runs before the save method returns. Do not
    // let a screen's optimistic "Saved." overwrite the recovery screen.
    if (storageFailureRef.current && tone === 'success') return;
    if (tone === 'success' && Date.now() - staleSaveAtRef.current < 2000) return;
    if (noticeTimer.current) clearTimeout(noticeTimer.current);
    setNotice({ message, tone });
    noticeTimer.current = setTimeout(() => setNotice(null), 3200);
  }, []);

  const handleStaleWrite = useCallback(() => {
    staleWriteRef.current += 1;
    staleSaveAtRef.current = Date.now();
    showNotice(
      'Another tab saved newer data. This edit was not saved; the latest version is shown. / 別のタブが新しいデータを保存しました。この編集は保存されていません。最新の状態を表示しています。',
      'warning',
    );
  }, [showNotice]);

  const failStorage = useCallback((error: Error) => {
    const failure: StorageFailure = {
      message: error.message || 'Local storage could not save the latest change.',
      at: Date.now(),
    };
    storageFailureRef.current = failure;
    setStorageFailure(failure);
    setNotice(null);
  }, []);

  const forms = useMemo(() => new Map(bundle.forms.map((f) => [f.id, f])), [bundle]);
  const moves = useMemo(() => new Map(bundle.moves.map((m) => [m.id, m])), [bundle]);
  // Triage asks for a species count for every card it renders. Scanning the
  // whole box inside that callback made box/triage O(n²); count once per box.
  const speciesCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const mon of box) {
      if (mon.deletedAt !== null) continue;
      const form = forms.get(mon.formId);
      if (!form) continue;
      counts.set(form.speciesId, (counts.get(form.speciesId) ?? 0) + 1);
    }
    return counts;
  }, [box, forms]);

  const applySnapshot = useCallback((snapshot: RepositorySnapshot) => {
    setBox(snapshot.box.filter((m) => m.deletedAt === null));
    setParties(snapshot.parties.filter((p) => p.deletedAt === null));
    setScans(snapshot.scans);
    setChat(snapshot.chat ?? seedChat());
    setSettings(mergeSettings(snapshot.settings));
    setEntitlement(snapshot.entitlement);
  }, []);

  const applyPortable = useCallback((snapshot: PortableSnapshot) => {
    setBox(snapshot.box.filter((m) => m.deletedAt === null));
    setParties(snapshot.parties.filter((p) => p.deletedAt === null));
    setSettings(mergeSettings(snapshot.settings));
  }, []);

  const load = useCallback(async () => {
    try {
      // Retry re-enters load after a failure. Keep the shell on the loading
      // screen until the repository has loaded and the snapshot is applied,
      // otherwise appReady can fire while the fallback migration is still in
      // flight.
      setLoading(true);
      setError(null);
      globalThis.performance?.mark?.('tc:repository-start');
      const repository = await createRepository(bundle, {
        onExternalChange: (next) => {
          applySnapshot(next);
          showNotice(
            'Another tab saved newer data. The latest version was reloaded. / 別のタブが新しいデータを保存しました。最新の状態を読み込みました。',
            'warning',
          );
        },
        onFallbackConflict: (count) => {
          showNotice(
            `Another tab has unsaved changes (${count}) that could not be merged. They are still stored on this device. / 別のタブの未保存の変更（${count}件）は統合できませんでした。この端末に保存されています。`,
            'warning',
          );
        },
        onStaleWrite: handleStaleWrite,
        onStorageFailure: failStorage,
      });
      setRepo(repository);
      globalThis.performance?.mark?.('tc:repository-created');
      const [snapshot, cachedProfiles] = await Promise.all([repository.load(), loadProfiles()]);
      globalThis.performance?.mark?.('tc:repository-ready');
      applySnapshot(snapshot);
      setProfiles(cachedProfiles);
      storageFailureRef.current = null;
      setStorageFailure(null);
      // Storage stats are diagnostic, not part of the first usable frame. On the
      // web repository sizeBytes stringifies the whole collection; awaiting it
      // here kept the splash screen up for no user-visible benefit.
      setLoading(false);
      // Both methods can do their work synchronously before returning a promise
      // (the web repository stringifies the whole state), so schedule them after
      // the commit instead of merely dropping the await.
      setTimeout(() => {
        void repository.catalogCounts().then(setCatalogCounts).catch(() => undefined);
        void repository.sizeBytes().then(setStorageBytes).catch(() => undefined);
      }, 0);
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not open local storage');
      return false;
    } finally {
      setLoading(false);
    }
  }, [applySnapshot, bundle, failStorage, handleStaleWrite, showNotice]);

  const retryStorage = useCallback(async (): Promise<boolean> => {
    const active = repo;
    if (active && storageFailureRef.current && active.retry) {
      try {
        const saved = await active.retry();
        if (saved) {
          storageFailureRef.current = null;
          setStorageFailure(null);
          setError(null);
          showNotice('Local storage is saving again.', 'success');
        }
        return saved;
      } catch {
        return false;
      }
    }
    return load();
  }, [load, repo, showNotice]);

  const getRecoveryText = useCallback(async (): Promise<string> => {
    let snapshot: Persisted | RepositorySnapshot | null = null;
    let rawSnapshot: string | null = null;
    if (repo && !error) {
      try {
        snapshot = await repo.exportSnapshot();
      } catch {
        // Fall through to the raw storage reader.
      }
    }
    if (!snapshot) {
      rawSnapshot = readRawPersisted();
      try {
        snapshot = await readRecoverableState();
      } catch {
        // The diagnostics file is still useful when nothing is readable.
      }
    }
    return buildRecoveryText(snapshot, error ?? storageFailure?.message ?? null, rawSnapshot);
  }, [error, repo, storageFailure]);

  useEffect(() => {
    if (bundle.meta.schemaVersion !== 1) {
      setError(`This build cannot read catalogue schema ${String(bundle.meta.schemaVersion)}.`);
      setLoading(false);
      return;
    }
    void load();
  }, [load]);

  useEffect(() => {
    // Countdowns are shown in minutes/hours. A one-minute tick halves the
    // number of full-tree recomputes without changing anything the user sees.
    const timer = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof navigator === 'undefined') return;
    const update = () => setOnline(navigator.onLine !== false);
    update();
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, []);

  useEffect(() => {
    if (repo) void repo.saveSettings(settings);
  }, [repo, settings]);

  // Keep the metrics module's opt-in flag in step with the saved setting. Waits
  // for the snapshot so the default false cannot disable a stored opt-in.
  useEffect(() => {
    if (loading) return;
    void setMetricsOptIn(settings.metricsOptIn);
  }, [loading, settings.metricsOptIn]);

  const appOpenTracked = useRef(false);
  useEffect(() => {
    if (loading || appOpenTracked.current) return;
    appOpenTracked.current = true;
    // Create the opt-in row first, so the first enabled launch counts itself.
    void setMetricsOptIn(settings.metricsOptIn).then(() => track('app_open'));
  }, [loading, settings.metricsOptIn]);

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const flush = (event: PageTransitionEvent) => {
      // A bfcache entry keeps the same repository alive. Only a real unload
      // should close it and drain any queued IndexedDB snapshot.
      if (!event.persisted) void repo?.close();
    };
    window.addEventListener('pagehide', flush);
    return () => {
      window.removeEventListener('pagehide', flush);
      void repo?.close();
    };
  }, [repo]);

  useEffect(() => {
    void setAutoCaptureNotifications(settings.autoScan.notifications);
  }, [settings.autoScan.notifications]);

  const clearPendingAutoScan = useCallback(() => setPendingAutoScan(null), []);
  const recentAutoResults = useRef(new Map<string, number>());

  const dismissNotice = useCallback(() => setNotice(null), []);

  const setSetting = useCallback(<K extends keyof Settings>(key: K, value: Settings[K]) => {
    setSettings((prev) => ({ ...prev, [key]: value }));
  }, []);

  const setLanguage = useCallback((language: Language) => {
    setSettings((prev) => ({ ...prev, language }));
  }, []);

    const language = settings.language;
  const tr = useCallback((en: string, ja: string) => (language === 'ja' ? ja : en), [language]);

  const refreshOcrProfiles = useCallback(async () => {
    const result = await refreshOcrProfileSet();
    if (result.updated) {
      setProfiles(await loadProfiles());
      showNotice(
        tr(
          `${result.count} OCR screen profiles updated. New scans use them immediately.`,
          `OCR画面プロファイルを${result.count}件更新しました。次のスキャンから適用されます。`,
        ),
        'success',
      );
    } else {
      showNotice(
        result.reason ?? tr('OCR profiles are already up to date.', 'OCRプロファイルは最新です。'),
        'warning',
      );
    }
    return result;
  }, [showNotice, tr]);

  const pro = isPro(entitlement, now);
  const recordBoxHistory = useCallback(
    (kind: BoxHistoryKind, items: BoxHistoryItem[], at: number) => {
      if (!pro) return;
      setSettings((prev) => ({
        ...prev,
        boxHistory: addBoxHistory(prev.boxHistory, kind, items, at),
      }));
    },
    [pro],
  );
  const freshnessSeconds = Math.max(0, Math.floor((now - bundle.meta.oldestSourceAt) / 1000));
  const failedSources = bundle.meta.sources.filter((s) => s.status === 'failed');
  const stale = freshnessSeconds > 6 * 3600 || failedSources.length > 0;
  const staleReason = failedSources.length
    ? `${tr('Source unavailable', '取得できないデータ')}: ${failedSources.map((s) => s.label).join(', ')}`
    : stale
      ? tr('Catalogue is more than six hours old', 'カタログが6時間以上前のものです')
      : null;

  const recordScan = useCallback(
    async (result: ScanResult, platform: ScanRecord['platform'], raw = '') => {
      if (!repo) return;
      const record: ScanRecord = {
        id: newId(),
        createdAt: Date.now(),
        platform,
        profileId: result.profileId,
        status: result.status,
        raw,
        result,
      };
      await repo.saveScan(record);
      setScans((prev) => [record, ...prev].slice(0, 500));
    },
    [repo],
  );

  const addScanResult = useCallback(
    async (result: ScanResult, platform: ScanRecord['platform'], raw = '') => {
      if (!repo || !result.savable || !result.formId || !result.ivs || result.levelX2 === null || result.cp === null) {
        return null;
      }
      const timestamp = Date.now();
      const mon: OwnedPokemon = {
        id: newId(),
        formId: result.formId,
        nickname: null,
        cp: result.cp,
        levelX2: result.levelX2,
        ivAtk: result.ivs.atk,
        ivDef: result.ivs.def,
        ivSta: result.ivs.sta,
        fastMove: null,
        chargedMove: null,
        caughtAt: timestamp,
        flags: {
          lucky: false,
          shadow: false,
          purified: false,
          bestBuddy: result.bestBuddy,
          favourite: false,
          shiny: false,
          legendary: false,
          mythical: false,
        },
        tags: [],
        notes: null,
        scanId: null,
        createdAt: timestamp,
        updatedAt: timestamp,
        deletedAt: null,
      };
      const form = forms.get(mon.formId);
      if (form && settings.naming.auto) {
        const format = normalizeNamingFormat(settings.naming.format);
        const name = renderPokemonName({
          mon,
          form,
          ranks: formatUsesPvp(format) ? namingRanks(form, mon) : undefined,
          language,
          format,
        });
        if (name) mon.nickname = name;
      }
      await repo.savePokemon(mon);
      setBox((prev) => [mon, ...prev]);
      await recordScan(result, platform, raw);
      void track('scan_saved');
      return mon;
    },
    [forms, language, recordScan, repo, settings.naming],
  );

  const ingestAutoScan = useCallback(
    async (result: ScanResult, platform: ScanRecord['platform']) => {
      const now = Date.now();
      const key = autoScanDedupeKey(result);
      const previous = recentAutoResults.current.get(key);
      if (previous !== undefined && now - previous < 20_000) return null;
      recentAutoResults.current.set(key, now);
      for (const [oldKey, at] of recentAutoResults.current) {
        if (now - at > 60_000) recentAutoResults.current.delete(oldKey);
      }

      if (settings.autoScan.autoSave && result.savable) {
        const saved = await addScanResult(result, platform, JSON.stringify(result));
        if (saved) {
          const name = language === 'ja' ? result.nameJa ?? result.nameEn ?? result.formId : result.nameEn ?? result.formId;
          showNotice(
            language === 'ja'
              ? `${name ?? 'ポケモン'}を自動保存しました。ボックスで確認できます。`
              : `${name ?? 'Pokémon'} saved automatically. Review it in your Box.`,
            'success',
          );
          return saved;
        }
      }
      setPendingAutoScan(result);
      return null;
    },
    [addScanResult, language, settings.autoScan.autoSave, showNotice],
  );

  const ingestAutoRaw = useCallback(
    async (raw: string | null | undefined) => {
      const result = parseAutoScanResult(raw);
      if (result) await ingestAutoScan(result, Platform.OS === 'ios' ? 'ios' : Platform.OS === 'android' ? 'android' : 'web');
    },
    [ingestAutoScan],
  );

  // Web OCR pushes results the moment a frame is read. Native writes to a
  // queue: drain it on launch, when the app becomes active, and after a banner
  // tap. Confident reads save immediately when auto-save is on; everything
  // else opens the existing review screen.
  useEffect(() => {
    if (Platform.OS === 'web') {
      return onAutoCaptureResult((result) => {
        void ingestAutoScan(result, 'web');
      });
    }

    let mounted = true;
    const drain = async () => {
      let captured: ScanResult | null = null;
      let count = 0;
      while (mounted && count < 20 && (captured = await consumeAutoCaptureResult())) {
        await ingestAutoScan(captured, Platform.OS === 'ios' ? 'ios' : 'android');
        count += 1;
      }
      const notified = await consumeAutoScanNotification();
      if (mounted) await ingestAutoRaw(notified);
    };
    void drain();
    const appState = AppState.addEventListener('change', (state) => {
      if (state === 'active') void drain();
    });
    const unsubscribe = onNotificationResponse(() => {
      void drain();
    });
    return () => {
      mounted = false;
      appState.remove();
      unsubscribe();
    };
  }, [ingestAutoRaw, ingestAutoScan]);

  const savePokemon = useCallback(
    async (mon: OwnedPokemon) => {
      if (!repo) return;
      const previous = boxRef.current.find((entry) => entry.id === mon.id);
      const next = { ...mon, updatedAt: Date.now() };
      const staleAt = staleWriteRef.current;
      await repo.savePokemon(next);
      // A stale save reloads the newer tab's snapshot through onExternalChange.
      // Re-applying this row here would put the rejected edit back on screen.
      if (staleWriteRef.current !== staleAt) return;
      setBox((prev) => prev.map((entry) => (entry.id === next.id ? next : entry)));
      triageCache.clear();
      if (previous) {
        const kind = classifyBoxChange(previous, next);
        if (kind) {
          recordBoxHistory(kind, [{ pokemonId: next.id, before: previous, after: next }], next.updatedAt);
        }
      }
    },
    [recordBoxHistory, repo],
  );

  /** Save a bulk edit (such as tags) and record it as one undoable entry. */
  const savePokemons = useCallback(
    async (mons: OwnedPokemon[]) => {
      if (!repo || mons.length === 0) return;
      const timestamp = Date.now();
      const previous = new Map(boxRef.current.map((mon) => [mon.id, mon]));
      const changed = mons
        .filter((mon) => previous.has(mon.id))
        .map((mon) => ({ ...mon, updatedAt: timestamp }));
      if (changed.length === 0) return;
      const staleAt = staleWriteRef.current;
      await repo.savePokemonMany(changed);
      if (staleWriteRef.current !== staleAt) return;
      const byId = new Map(changed.map((mon) => [mon.id, mon]));
      setBox((prev) => prev.map((mon) => byId.get(mon.id) ?? mon));
      triageCache.clear();
      const items: BoxHistoryItem[] = [];
      for (const after of changed) {
        const before = previous.get(after.id);
        if (!before || !classifyBoxChange(before, after)) continue;
        items.push({ pokemonId: after.id, before, after });
      }
      if (items.length > 0) recordBoxHistory('edit', items, timestamp);
    },
    [recordBoxHistory, repo],
  );

  const transferPokemons = useCallback(
    async (ids: string[]) => {
      if (!repo || ids.length === 0) return;
      const wanted = new Set(ids);
      const targets = boxRef.current.filter((mon) => wanted.has(mon.id));
      if (targets.length === 0) return;
      const timestamp = Date.now();
      const staleAt = staleWriteRef.current;
      for (const mon of targets) await repo.softDeletePokemon(mon.id, timestamp);
      if (staleWriteRef.current !== staleAt) return;
      setBox((prev) => prev.filter((mon) => !wanted.has(mon.id)));
      triageCache.clear();
      recordBoxHistory(
        'transfer',
        targets.map((before) => ({ pokemonId: before.id, before, after: null })),
        timestamp,
      );
    },
    [recordBoxHistory, repo],
  );

  const transferPokemon = useCallback(
    async (id: string) => {
      await transferPokemons([id]);
    },
    [transferPokemons],
  );

  const undoBoxHistory = useCallback(async (): Promise<BoxHistoryEntry | null> => {
    if (!repo || !pro) return null;
    const latest = settings.boxHistory[0];
    if (!latest) return null;
    const timestamp = Date.now();
    const present = new Set(boxRef.current.map((mon) => mon.id));
    const targets = restoreTargets(latest, timestamp, present);
    if (targets.length === 0) {
      setSettings((prev) => ({
        ...prev,
        boxHistory: prev.boxHistory.filter((entry) => entry.id !== latest.id),
      }));
      return null;
    }
    const staleAt = staleWriteRef.current;
    await repo.savePokemonMany(targets);
    if (staleWriteRef.current !== staleAt) return null;
    setBox((prev) => applyRestore(prev, latest, targets));
    triageCache.clear();
    setSettings((prev) => ({
      ...prev,
      boxHistory: prev.boxHistory.filter((entry) => entry.id !== latest.id),
    }));
    return latest;
  }, [pro, repo, settings.boxHistory]);

  const saveParty = useCallback(
    async (result: PartyResult, name: string, partyId?: string) => {
      const timestamp = Date.now();
      const existing = partyId ? parties.find((p) => p.id === partyId) : undefined;
      const party: SavedParty = {
        id: existing?.id ?? newId(timestamp),
        name,
        bossFormId: result.bossFormId,
        config: result.config,
        pokemonIds: result.slots.map((s) => s.pokemonId),
        // A local saved party is a query over the live collection. Only a
        // shared/imported party stores a frozen slot snapshot.
        slots: [],
        frozenAt: null,
        createdAt: existing?.createdAt ?? timestamp,
        updatedAt: timestamp,
        deletedAt: null,
      };
      const staleAt = staleWriteRef.current;
      if (repo) await repo.saveParty(party);
      if (staleWriteRef.current !== staleAt) return party;
      setParties((prev) => (existing ? prev.map((p) => (p.id === party.id ? party : p)) : [party, ...prev]));
      void track('party_saved');
      return party;
    },
    [parties, repo],
  );

  const saveChatRoom = useCallback(
    async (room: ChatRoom) => {
      // Show the room change immediately; persistence can run in the background.
      setChat((prev) => {
        const index = prev.rooms.findIndex((entry) => entry.id === room.id);
        const rooms = index >= 0 ? prev.rooms.map((entry) => (entry.id === room.id ? room : entry)) : [room, ...prev.rooms];
        return { ...prev, rooms };
      });
      if (repo) await repo.saveChatRoom(room);
    },
    [repo],
  );

  const saveChatMessage = useCallback(
    async (message: ChatMessage) => {
      // Show the message before the batched web save resolves. A send must not
      // wait for the 120 ms chat window before it reaches the relay.
      setChat((prev) => {
        const index = prev.messages.findIndex((entry) => entry.id === message.id);
        const messages =
          index >= 0
            ? prev.messages.map((entry) => (entry.id === message.id ? message : entry))
            : [...prev.messages, message].slice(-1200);
        return { ...prev, messages };
      });
      if (repo) await repo.saveChatMessage(message);
    },
    [repo],
  );

  const importParty = useCallback(
    async (party: SavedParty) => {
      const staleAt = staleWriteRef.current;
      if (repo) await repo.saveParty(party);
      if (staleWriteRef.current !== staleAt) return;
      setParties((prev) => [party, ...prev]);
    },
    [repo],
  );

  const deleteParty = useCallback(
    async (id: string) => {
      if (repo) await repo.softDeleteParty(id, Date.now());
      setParties((prev) => prev.filter((p) => p.id !== id));
    },
    [repo],
  );

  const grantPro = useCallback(
    async (plan: EntitlementState['plan'] = 'annual') => {
      const next: EntitlementState = {
        plan,
        expiresAt: plan === 'founder' ? null : Date.now() + 30 * 86_400_000,
        source: 'promo',
      };
      setEntitlement(next);
      if (repo) await repo.saveEntitlement(next);
      showNotice(tr('Pro unlocked for this build.', 'このビルドでProを有効にしました。'), 'success');
    },
    [repo, showNotice, tr],
  );

  const restorePurchases = useCallback(async () => {
    showNotice(
      tr(
        'Store purchases need the RevenueCat key, which is not configured in this build.',
        'ストア購入にはRevenueCatのキーが必要です。このビルドでは未設定です。',
      ),
      'warning',
    );
  }, [showNotice, tr]);

  const exportJson = useCallback(async () => {
    if (!repo) return '{}';
    const snapshot = await repo.exportSnapshot();
    void track('export_json');
    return JSON.stringify({ format: 'trainer-companion-export', version: 1, exportedAt: Date.now(), ...snapshot }, null, 2);
  }, [repo]);

  const exportCsv = useCallback(() => {
    const header = 'id,formId,nickname,cp,level,ivAtk,ivDef,ivSta,fastMove,chargedMove,tags';
    const rows = box.map((m) =>
      [
        m.id,
        m.formId,
        m.nickname ?? '',
        m.cp,
        m.levelX2 / 2,
        m.ivAtk,
        m.ivDef,
        m.ivSta,
        m.fastMove ?? '',
        m.chargedMove ?? '',
        m.tags.join('|'),
      ]
        .map((v) => `"${String(v).replace(/"/g, '""')}"`)
        .join(','),
    );
    return [header, ...rows].join('\n');
  }, [box]);

  const importJson = useCallback(
    async (text: string) => {
      if (!repo) return;
      if (isImportTooLarge(text)) {
        throw new Error(
          tr(
            'That file is too large to import. Use the JSON export from the app.',
            'そのファイルは大きすぎてインポートできません。アプリのJSONエクスポートを使用してください。',
          ),
        );
      }
      const parsed = JSON.parse(text) as Partial<RepositorySnapshot> & { format?: string };
      if (parsed.format === 'trainer-companion-recovery') {
        throw new Error(
          tr(
            'That is a recovery diagnostics file. It contains no snapshot, so importing it would erase the current collection.',
            'これは復旧用の診断ファイルです。スナップショットが含まれていないため、インポートすると現在のコレクションが消去されます。',
          ),
        );
      }
      const box = parsed.box;
      const parties = parsed.parties;
      if (!Array.isArray(box) || !Array.isArray(parties)) {
        throw new Error(tr('That file is not a Trainer Companion export.', 'Trainer Companionのエクスポートではありません。'));
      }
      // Measurement is a per-device choice. A move file or export must not
      // opt this device in or out without the switch being touched.
      const importedSettings = mergeSettings(parsed.settings);
      importedSettings.metricsOptIn = settings.metricsOptIn;
      const snapshot = await repo.replaceSnapshot((current) => ({
        box,
        parties,
        scans: parsed.scans ?? [],
        // A box-only export must not wipe the local chat back to seed samples.
        chat: parsed.chat ?? current.chat,
        settings: importedSettings,
        entitlement: parsed.entitlement ?? { plan: 'none', expiresAt: null, source: 'none' },
      }));
      applySnapshot(snapshot);
      triageCache.clear();
      showNotice(tr('Import complete.', 'インポートが完了しました。'), 'success');
    },
    [applySnapshot, repo, settings.metricsOptIn, showNotice, tr],
  );

  const restoreCloudBackup = useCallback(
    async (data: CloudBackupData) => {
      if (!repo) throw new Error(tr('Local storage is not ready.', 'ローカルストレージの準備ができていません。'));
      // Cloud restore is rare. Keep its compression and format code out of the
      // first-screen entry chunk.
      const { restorePortableCloudBackup } = await import('./cloud/restore');
      const snapshot = await restorePortableCloudBackup(repo, data, settings.metricsOptIn);
      applyPortable(snapshot);
      triageCache.clear();
      showNotice(
        tr(
          'Cloud backup restored. Scans, chat and Pro status were kept on this device.',
          'クラウドバックアップを復元しました。スキャン・チャット・Pro状態は端末に残っています。',
        ),
        'success',
      );
    },
    [applyPortable, repo, settings.metricsOptIn, showNotice, tr],
  );

  const deleteAllUserData = useCallback(async () => {
    if (!repo) return;
    const resetSettings = await wipeLocalUserData({
      deleteAllUserData: () => repo.deleteAllUserData(),
      clearRelayEndpoint: clearStoredRelayEndpoint,
      clearRelayQuota,
      clearFailures,
      clearMetrics: removeMetrics,
      clearModeration: clearModerationStore,
      language: settings.language,
    });
    const emptyChat = seedChat(Date.now(), false);
    // Persist the welcome-only chat as well. Otherwise native sees zero rooms
    // on the next launch and restores the full sample conversation.
    for (const room of emptyChat.rooms) await saveChatRoom(room);
    for (const message of emptyChat.messages) await saveChatMessage(message);
    setBox([]);
    setParties([]);
    setScans([]);
    setChat(emptyChat);
    setSettings(resetSettings);
    setEntitlement({ plan: 'none', expiresAt: null, source: 'none' });
    setPendingAutoScan(null);
    setStorageBytes(await repo.sizeBytes());
    triageCache.clear();
    rankCache.clear();
    showNotice(tr('Local data deleted. The catalogue is intact.', 'ローカルデータを削除しました。カタログは残っています。'), 'success');
  }, [repo, saveChatMessage, saveChatRoom, settings.language, showNotice, tr]);

  const refreshStorage = useCallback(async () => {
    if (repo) setStorageBytes(await repo.sizeBytes());
  }, [repo]);

  const refreshBundle = useCallback(async () => {
    showNotice(
      tr(
        'This build ships a bundled catalogue. Add a bundle URL to refresh remotely.',
        'このビルドは同梱カタログを使用します。遠隔更新にはバンドルURLの設定が必要です。',
      ),
      'info',
    );
  }, [showNotice, tr]);

  const speciesCountFor = useCallback(
    (formId: string) => {
      const form = forms.get(formId);
      if (!form) return 0;
      return speciesCounts.get(form.speciesId) ?? 0;
    },
    [forms, speciesCounts],
  );

  const ranksFor = useCallback(
    (mon: OwnedPokemon) => {
      const form = forms.get(mon.formId);
      if (!form) return {};
      const key = `${mon.formId}:${mon.ivAtk}/${mon.ivDef}/${mon.ivSta}`;
      const cached = rankCache.get(key);
      if (cached) return cached;
      const ivs = { atk: mon.ivAtk, def: mon.ivDef, sta: mon.ivSta };
      const ranks = {
        great: rankFor(form, ivs, 'great'),
        ultra: rankFor(form, ivs, 'ultra'),
        master: rankFor(form, ivs, 'master'),
      };
      rankCache.set(key, ranks);
      return ranks;
    },
    [forms],
  );

  const bestRankFor = useCallback(
    (mon: OwnedPokemon) => {
      const ranks = ranksFor(mon);
      let best: PvpRank | null = null;
      for (const league of ['great', 'ultra', 'master'] as const) {
        const rank = ranks[league];
        if (rank && (!best || rank.rank < best.rank)) best = rank;
      }
      return best;
    },
    [ranksFor],
  );

  const renamePokemonMany = useCallback(
    async (mons: OwnedPokemon[], format = settings.naming.format) => {
      if (!repo || mons.length === 0) return 0;
      const normalized = normalizeNamingFormat(format);
      const needsPvp = formatUsesPvp(normalized);
      const updatedAt = Date.now();
      const changed: OwnedPokemon[] = [];
      for (const mon of mons) {
        const form = forms.get(mon.formId);
        if (!form) continue;
        const name = renderPokemonName({
          mon,
          form,
          ranks: needsPvp ? ranksFor(mon) : undefined,
          language,
          format: normalized,
        });
        if (!name || name === mon.nickname) continue;
        changed.push({ ...mon, nickname: name, updatedAt });
      }
      if (changed.length === 0) return 0;
      const previous = new Map(boxRef.current.map((mon) => [mon.id, mon]));
      const staleAt = staleWriteRef.current;
      await repo.savePokemonMany(changed);
      if (staleWriteRef.current !== staleAt) return 0;
      const byId = new Map(changed.map((mon) => [mon.id, mon]));
      setBox((prev) => prev.map((mon) => byId.get(mon.id) ?? mon));
      const items: BoxHistoryItem[] = [];
      for (const after of changed) {
        const before = previous.get(after.id);
        if (before) items.push({ pokemonId: after.id, before, after });
      }
      if (items.length > 0) recordBoxHistory('rename', items, updatedAt);
      return changed.length;
    },
    [forms, language, ranksFor, recordBoxHistory, repo, settings.naming.format],
  );

  const triageFor = useCallback(
    (mon: OwnedPokemon) => {
      const form = forms.get(mon.formId);
      if (!form) return null;
      const speciesCount = speciesCountFor(mon.formId);
      const key = triageCacheKey(mon, speciesCount);
      const cached = triageCache.get(key);
      if (cached) return cached;
      const ranks = ranksFor(mon);
      const result = evaluateTriage({
        mon,
        form,
        ranks: { great: ranks.great ?? null, ultra: ranks.ultra ?? null, master: ranks.master ?? null },
        speciesCount,
      });
      triageCache.set(key, result);
      return result;
    },
    [forms, ranksFor, speciesCountFor],
  );

  const today = useMemo(() => buildToday({ now, catalogue: bundle, box }), [bundle, now, box]);

  const value: AppContextValue = {
    bundle,
    forms,
    moves,
    box,
    parties,
    scans,
    chat,
    settings,
    boxHistory: settings.boxHistory,
    profiles,
    refreshOcrProfiles,
    entitlement,
    pro,
    loading,
    error,
    now,
    online,
    stale,
    staleReason,
    freshnessSeconds,
    language,
    tr,
    setLanguage,
    setSetting,
    addScanResult,
    recordScan,
    savePokemon,
    savePokemons,
    renamePokemonMany,
    transferPokemon,
    transferPokemons,
    undoBoxHistory,
    saveParty,
    saveChatRoom,
    saveChatMessage,
    importParty,
    deleteParty,
    grantPro,
    restorePurchases,
    exportJson,
    exportCsv,
    importJson,
    restoreCloudBackup,
    deleteAllUserData,
    refreshBundle,
    catalogCounts,
    storageBytes,
    refreshStorage,
    notice,
    showNotice,
    dismissNotice: dismissNotice,
    storageFailure,
    retryStorage,
    getRecoveryText,
    pendingAutoScan,
    clearPendingAutoScan,
    bestRankFor,
    ranksFor,
    triageFor,
    speciesCountFor,
    today,
    reload: load,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

/** Plain words for the two failures a trainer can act on; keep the raw text out of the splash. */
function catalogueFailureMessage(error: unknown): string {
  const raw = error instanceof Error ? error.message : '';
  if (/failed to fetch|networkerror|load failed/i.test(raw)) {
    return 'The catalogue could not be downloaded. Check your connection, then try again. カタログをダウンロードできませんでした。接続を確認して、もう一度お試しください。';
  }
  if (/^Catalogue download failed \(\d+\)/.test(raw)) {
    return `${raw} Try again. カタログをダウンロードできませんでした。もう一度お試しください。`;
  }
  return raw || 'The catalogue could not be loaded. カタログを読み込めませんでした。';
}

function CatalogueSplash({ error, onRetry }: { error: string | null; onRetry: () => void }) {
  return (
    <View style={splash.root}>
      <View style={splash.logo}>
        <Text style={splash.logoText}>TC</Text>
      </View>
      <Text style={splash.title}>Trainer Companion</Text>
      <Text style={splash.note}>{error ?? 'Opening the local catalogue…'}</Text>
      {error ? (
        <Pressable
          accessibilityRole="button"
          onPress={onRetry}
          style={({ pressed }) => [splash.retry, pressed && splash.retryPressed]}
        >
          <Text style={splash.retryText}>Try again · 再試行</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const splash = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center', padding: spacing.lg },
  logo: {
    width: 78,
    height: 78,
    borderRadius: 22,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoText: { fontSize: 34, fontWeight: '800', color: colors.accentInk },
  title: { marginTop: spacing.md, fontSize: 20, fontWeight: '700', color: colors.ink },
  note: { marginTop: 4, fontSize: 13, color: colors.muted, textAlign: 'center' },
  retry: {
    marginTop: spacing.md,
    minHeight: 44,
    minWidth: 132,
    paddingHorizontal: spacing.lg,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    backgroundColor: colors.accent,
  },
  retryPressed: { opacity: 0.75 },
  retryText: { fontSize: 14, fontWeight: '700', color: colors.accentInk },
});

export function useApp(): AppContextValue {
  const value = useContext(AppContext);
  if (!value) throw new Error('useApp must be used inside AppProvider');
  return value;
}
