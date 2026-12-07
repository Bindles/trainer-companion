import type { Catalogue, EntitlementState, OwnedPokemon } from '@pt/engine';
import { seedChat } from '../chat/seed';
import type { ChatMessage, ChatRoom, ChatState } from '../chat/types';
import { demoBox } from '../demo';
import { defaultSettings, mergeSettings, type Settings } from '../settings';
import type { Repository, RepositorySnapshot, SavedParty, ScanRecord } from './types';

const KEY = 'trainer-companion:v1';

interface Persisted {
  box: OwnedPokemon[];
  parties: SavedParty[];
  scans: ScanRecord[];
  settings: Settings;
  entitlement: EntitlementState;
  chat: ChatState;
  seeded: boolean;
}

function storage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

function read(): Persisted | null {
  const store = storage();
  if (!store) return null;
  try {
    const raw = store.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<Persisted>;
    return {
      box: parsed.box ?? [],
      parties: parsed.parties ?? [],
      scans: parsed.scans ?? [],
      settings: mergeSettings(parsed.settings),
      entitlement: parsed.entitlement ?? { plan: 'none', expiresAt: null, source: 'none' },
      chat: parsed.chat ?? seedChat(),
      seeded: Boolean(parsed.seeded),
    };
  } catch {
    return null;
  }
}

/**
 * The web harness repository. It is deliberately a real implementation of the
 * same interface as SQLite, not a mock in the screens: the UI cannot tell which
 * one it is talking to, which is the point.
 */
export async function createMemoryRepository(
  bundle: Catalogue,
  options: { seedDemo?: boolean; now?: number } = {},
): Promise<Repository> {
  const now = options.now ?? Date.now();
  const existing = read();
  let state: Persisted =
    existing ?? {
      box: options.seedDemo ? demoBox(now) : [],
      parties: [],
      scans: [],
      settings: defaultSettings(),
      entitlement: { plan: 'none', expiresAt: null, source: 'none' },
      chat: seedChat(now, true),
      seeded: Boolean(options.seedDemo),
    };
  let dirty = existing === null;
  if (!state.seeded && options.seedDemo && state.box.length === 0) {
    state = { ...state, box: demoBox(now), seeded: true };
    dirty = true;
  }

  const persist = () => {
    const store = storage();
    if (!store) return;
    try {
      store.setItem(KEY, JSON.stringify(state));
    } catch {
      // Private-mode quota failures must not take the app down.
    }
  };
  // The initial load already matches storage; rewriting the whole snapshot
  // here was a synchronous stringify + localStorage write before first paint.
  // Schedule the seed write so the first usable frame is not blocked by it.
  if (dirty) setTimeout(persist, 0);

  const snapshot = (): RepositorySnapshot => ({
    box: state.box,
    parties: state.parties,
    scans: state.scans,
    settings: state.settings,
    entitlement: state.entitlement,
    chat: state.chat,
  });

  return {
    kind: 'memory',
    async load() {
      return snapshot();
    },
    async savePokemon(mon) {
      const index = state.box.findIndex((m) => m.id === mon.id);
      if (index >= 0) state.box[index] = mon;
      else state.box = [mon, ...state.box];
      persist();
    },
    async savePokemonMany(mons) {
      for (const mon of mons) {
        const index = state.box.findIndex((m) => m.id === mon.id);
        if (index >= 0) state.box[index] = mon;
        else state.box = [mon, ...state.box];
      }
      persist();
    },
    async softDeletePokemon(id, at) {
      state.box = state.box.map((m) => (m.id === id ? { ...m, deletedAt: at, updatedAt: at } : m));
      persist();
    },
    async saveParty(party) {
      const index = state.parties.findIndex((p) => p.id === party.id);
      if (index >= 0) state.parties[index] = party;
      else state.parties = [party, ...state.parties];
      persist();
    },
    async softDeleteParty(id, at) {
      state.parties = state.parties.map((p) => (p.id === id ? { ...p, deletedAt: at, updatedAt: at } : p));
      persist();
    },
    async saveScan(scan) {
      const index = state.scans.findIndex((s) => s.id === scan.id);
      if (index >= 0) state.scans[index] = scan;
      else state.scans = [scan, ...state.scans].slice(0, 500);
      persist();
    },
    async saveChatRoom(room: ChatRoom) {
      const index = state.chat.rooms.findIndex((entry) => entry.id === room.id);
      if (index >= 0) state.chat.rooms[index] = room;
      else state.chat.rooms = [room, ...state.chat.rooms];
      state.chat = { ...state.chat, rooms: [...state.chat.rooms] };
      persist();
    },
    async saveChatMessage(message: ChatMessage) {
      const index = state.chat.messages.findIndex((entry) => entry.id === message.id);
      if (index >= 0) state.chat.messages[index] = message;
      else state.chat.messages = [...state.chat.messages, message].slice(-1200);
      state.chat = { ...state.chat, messages: [...state.chat.messages] };
      persist();
    },
    async saveSettings(settings) {
      state.settings = settings;
      persist();
    },
    async saveEntitlement(entitlement) {
      state.entitlement = entitlement;
      persist();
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
      persist();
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
      persist();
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
      persist();
      return { box: state.box, parties: state.parties, settings: state.settings };
    },
    async exportSnapshot() {
      return snapshot();
    },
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
      persist();
    },
  };
}
