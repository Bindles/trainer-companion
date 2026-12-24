import type { Catalogue } from '@pt/engine';
import { seedChat } from '../chat/seed';
import type { ChatMessage, ChatRoom } from '../chat/types';
import { demoBox, demoParties, demoScans } from '../demo';
import { defaultSettings, mergeSettings, type Settings } from '../settings';
import {
  createLocalStorageStore,
  PERSISTED_PARTS,
  type Persisted,
  type PersistedPart,
  type WebStore,
  type WebStoreChange,
} from './storage';
import type { Repository, RepositoryOptions, RepositorySnapshot } from './types';

/**
 * The web harness repository. It is deliberately a real implementation of the
 * same interface as SQLite, not a mock in the screens: the UI cannot tell which
 * one it is talking to, which is the point.
 */
export async function createMemoryRepository(
  bundle: Catalogue,
  options: { seedDemo?: boolean; now?: number; store?: WebStore; coalesceMs?: number } & RepositoryOptions = {},
): Promise<Repository> {
  const now = options.now ?? Date.now();
  const store = options.store ?? createLocalStorageStore();
  const existing = await store.load();
  const seed = options.seedDemo
    ? { box: demoBox(now), parties: demoParties(bundle, now), scans: demoScans(now) }
    : { box: [], parties: [], scans: [] };
  let state: Persisted =
    existing ?? {
      ...seed,
      settings: defaultSettings(),
      entitlement: { plan: 'none', expiresAt: null, source: 'none' },
      chat: seedChat(now, true),
      seeded: Boolean(options.seedDemo),
    };
  let dirty = existing === null;
  if (!state.seeded && options.seedDemo && state.box.length === 0) {
    state = {
      ...state,
      box: demoBox(now),
      parties: state.parties.length > 0 ? state.parties : demoParties(bundle, now),
      scans: state.scans.length > 0 ? state.scans : demoScans(now),
      seeded: true,
    };
    dirty = true;
  } else if (options.seedDemo && state.seeded && state.parties.length === 0 && state.scans.length === 0) {
    // Profiles seeded before 24 Dec 2026 have the box and chat but no saved
    // parties or scans. Backfill the sample records so a returning demo visitor
    // sees the same Saved parties and Scan history screens as a fresh visitor.
    state = {
      ...state,
      parties: demoParties(bundle, now),
      scans: demoScans(now),
    };
    dirty = true;
  }

  const snapshot = (): RepositorySnapshot => ({
    box: state.box,
    parties: state.parties,
    scans: state.scans,
    settings: state.settings,
    entitlement: state.entitlement,
    chat: state.chat,
  });

  // Whole-snapshot writes are coalesced: while a write is in flight, later
  // saves mark the state dirty and the next write picks up the latest object.
  // A rapid follow-up chat save also waits for a short window, so a burst
  // writes one snapshot instead of one per message. Other saves stay immediate.
  // The first chat save after a quiet period is immediate; flush/close forces
  // the timer.
  const coalesceMs = Math.max(0, options.coalesceMs ?? 120);
  let pending: Promise<void> = Promise.resolve();
  let queued = false;
  let coalesceTimer: ReturnType<typeof setTimeout> | null = null;
  let wakeCoalesce: (() => void) | null = null;
  let lastSaveAt = 0;
  let seedTimer: ReturnType<typeof setTimeout> | null = null;
  let lastStorageError: Error | null = null;
  let lastStaleError: Error | null = null;
  // Top-level records changed since the last write. A split store clones only
  // these, so a chat save no longer copies the whole box and scan history.
  const pendingParts = new Set<PersistedPart>();
  const pendingMessages = new Set<string>();
  const pendingRemoved = new Set<string>();
  let pendingFull = false;

  const waitForCoalesce = (): Promise<void> =>
    new Promise<void>((resolve) => {
      wakeCoalesce = resolve;
      coalesceTimer = setTimeout(() => {
        coalesceTimer = null;
        wakeCoalesce = null;
        resolve();
      }, coalesceMs);
    });

  const wakeCoalesceNow = () => {
    if (coalesceTimer === null) return;
    clearTimeout(coalesceTimer);
    coalesceTimer = null;
    const wake = wakeCoalesce;
    wakeCoalesce = null;
    wake?.();
  };

  const persist = (
    batched = false,
    changed: readonly PersistedPart[] = PERSISTED_PARTS,
    chatHint = false,
  ): Promise<void> => {
    for (const part of changed) pendingParts.add(part);
    // A whole-state save in the same batch wins; its snapshot already has every
    // chat message, so the finer hint must not narrow the write.
    if (!chatHint) pendingFull = true;
    if (queued) return pending;
    const now = Date.now();
    const delay = batched && now - lastSaveAt < coalesceMs ? waitForCoalesce() : Promise.resolve();
    if (batched) lastSaveAt = now;
    queued = true;
    pending = pending.catch(() => undefined).then(() => delay).then(async () => {
      queued = false;
      const writing = [...pendingParts];
      const change: WebStoreChange | undefined =
        pendingFull || !writing.includes('chat')
          ? undefined
          : { chat: { messageIds: [...pendingMessages], removedIds: [...pendingRemoved] } };
      pendingParts.clear();
      pendingMessages.clear();
      pendingRemoved.clear();
      pendingFull = false;
      // A shallow chat copy fixes the message order and rooms at the moment the
      // hint was captured. A save that arrives during the async transaction
      // cannot then add an order entry whose message record this write lacks.
      const writingState: Persisted = writing.includes('chat')
        ? { ...state, chat: { rooms: state.chat.rooms, messages: [...state.chat.messages] } }
        : state;
      try {
        await store.save(writingState, writing, change);
        lastStorageError = null;
      } catch (error) {
        if (error instanceof Error && error.name === 'StaleWriteError') {
          lastStaleError = error;
          // Another tab committed a newer revision. Replace this tab's stale
          // snapshot with the latest one instead of leaving it permanently
          // unable to save while the UI still says the old edit was saved.
          try {
            const latest = await store.load();
            if (latest) {
              state = latest;
              options.onExternalChange?.(snapshot());
            }
          } catch {
            // Keep the local snapshot; the next save will compare revisions again.
          }
          options.onStaleWrite?.(error);
          // The rejected batch describes the old state. Never carry its message
          // or removal hints into the reloaded snapshot: a room save could then
          // delete a message that the newer snapshot still uses. The next save
          // writes the reloaded state in full instead.
          pendingParts.clear();
          pendingMessages.clear();
          pendingRemoved.clear();
          pendingFull = true;
          return;
        }
        // A failed write still has to land. Keep its parts pending so the next
        // save or retry writes them, instead of writing only a newer slice.
        for (const part of writing) pendingParts.add(part);
        if (change?.chat) {
          for (const id of change.chat.messageIds ?? []) pendingMessages.add(id);
          for (const id of change.chat.removedIds ?? []) pendingRemoved.add(id);
        } else {
          pendingFull = true;
        }
        // Keep the in-memory snapshot and make the failure visible. The app
        // shows a recovery screen; a retry writes this same snapshot instead
        // of dropping the user's last edit.
        lastStorageError = error instanceof Error ? error : new Error(String(error));
        options.onStorageFailure?.(lastStorageError);
      }
    });
    return pending;
  };

  const flush = async () => {
    if (seedTimer !== null) {
      clearTimeout(seedTimer);
      seedTimer = null;
      persist(false, PERSISTED_PARTS);
    }
    wakeCoalesceNow();
    await pending;
    // A save that arrived while the previous write was in flight schedules
    // another write. Keep draining until no queued snapshot remains.
    while (queued) {
      await pending;
    }
    if (lastStorageError) throw lastStorageError;
  };

  const retry = async (): Promise<boolean> => {
    lastStorageError = null;
    lastStaleError = null;
    lastSaveAt = 0;
    wakeCoalesceNow();
    await persist(false, PERSISTED_PARTS);
    while (queued) await pending;
    return lastStorageError === null && lastStaleError === null;
  };

  // The initial load already matches storage; rewriting the whole snapshot
  // here was a synchronous stringify + localStorage write before first paint.
  // Schedule the seed write so the first usable frame is not blocked by it.
  if (dirty) seedTimer = setTimeout(() => {
    seedTimer = null;
    persist(false, PERSISTED_PARTS);
  }, 0);

  return {
    kind: store.kind,
    async load() {
      return snapshot();
    },
    async savePokemon(mon) {
      const index = state.box.findIndex((m) => m.id === mon.id);
      if (index >= 0) state.box[index] = mon;
      else state.box = [mon, ...state.box];
      await persist(false, ['box']);
    },
    async savePokemonMany(mons) {
      for (const mon of mons) {
        const index = state.box.findIndex((m) => m.id === mon.id);
        if (index >= 0) state.box[index] = mon;
        else state.box = [mon, ...state.box];
      }
      await persist(false, ['box']);
    },
    async softDeletePokemon(id, at) {
      state.box = state.box.map((m) => (m.id === id ? { ...m, deletedAt: at, updatedAt: at } : m));
      await persist(false, ['box']);
    },
    async saveParty(party) {
      const index = state.parties.findIndex((p) => p.id === party.id);
      if (index >= 0) state.parties[index] = party;
      else state.parties = [party, ...state.parties];
      await persist(false, ['parties']);
    },
    async softDeleteParty(id, at) {
      state.parties = state.parties.map((p) => (p.id === id ? { ...p, deletedAt: at, updatedAt: at } : p));
      await persist(false, ['parties']);
    },
    async saveScan(scan) {
      const index = state.scans.findIndex((s) => s.id === scan.id);
      if (index >= 0) state.scans[index] = scan;
      else state.scans = [scan, ...state.scans].slice(0, 500);
      await persist(false, ['scans']);
    },
    async saveChatRoom(room: ChatRoom) {
      const index = state.chat.rooms.findIndex((entry) => entry.id === room.id);
      if (index >= 0) state.chat.rooms[index] = room;
      else state.chat.rooms = [room, ...state.chat.rooms];
      state.chat = { ...state.chat, rooms: [...state.chat.rooms] };
      await persist(true, ['chat'], true);
    },
    async saveChatMessage(message: ChatMessage) {
      const index = state.chat.messages.findIndex((entry) => entry.id === message.id);
      if (index >= 0) {
        state.chat.messages[index] = message;
      } else {
        const grown = [...state.chat.messages, message];
        const trimmed = grown.slice(-1200);
        for (let drop = 0; drop < grown.length - trimmed.length; drop += 1) {
          pendingRemoved.add(grown[drop]!.id);
        }
        state.chat.messages = trimmed;
      }
      state.chat = { ...state.chat, messages: [...state.chat.messages] };
      pendingMessages.add(message.id);
      await persist(true, ['chat'], true);
    },
    async saveSettings(settings) {
      state.settings = settings;
      await persist(false, ['settings']);
    },
    async saveEntitlement(entitlement) {
      state.entitlement = entitlement;
      await persist(false, ['entitlement']);
    },
    async deleteAllUserData() {
      state = {
        box: [],
        parties: [],
        scans: [],
        settings: { ...defaultSettings(), language: state.settings.language },
        entitlement: { plan: 'none', expiresAt: null, source: 'none' },
        chat: seedChat(Date.now(), false),
        seeded: true,
      };
      await persist(false, PERSISTED_PARTS);
    },
    async replaceSnapshot(build) {
      // JavaScript runs this builder and the assignment without an await, so a
      // concurrent save cannot interleave on the web harness either.
      const next = build(snapshot());
      state = {
        box: next.box,
        parties: next.parties,
        scans: next.scans,
        settings: mergeSettings(next.settings),
        entitlement: next.entitlement,
        chat: next.chat ?? seedChat(),
        seeded: true,
      };
      await persist(false, PERSISTED_PARTS);
      return snapshot();
    },
    async replacePortable(build) {
      const next = build({
        box: state.box,
        parties: state.parties,
        settings: state.settings,
      });
      state = {
        ...state,
        box: next.box,
        parties: next.parties,
        settings: mergeSettings(next.settings),
      };
      await persist(false, ['box', 'parties', 'settings']);
      return { box: state.box, parties: state.parties, settings: state.settings };
    },
    async exportSnapshot() {
      return snapshot();
    },
    retry,
    async catalogCounts() {
      return {
        forms: bundle.forms.length,
        moves: bundle.moves.length,
        bosses: bundle.bosses.length,
        events: bundle.events.length,
        cups: bundle.cups.length,
        bundleVersion: bundle.meta.version,
        importedAt: now,
      };
    },
    async sizeBytes() {
      try {
        return new TextEncoder().encode(JSON.stringify(state)).length;
      } catch {
        return JSON.stringify(state).length * 2;
      }
    },
    async close() {
      await flush().catch(() => undefined);
      store.close?.();
    },
  };
}
