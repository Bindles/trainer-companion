import type { EntitlementState, OwnedPokemon, PartyConfig, PartySlot } from '@pt/engine';
import type { ScanResult } from '@pt/scanner';
import type { ChatMessage, ChatRoom, ChatState } from '../chat/types';
import type { Settings } from '../settings';

export interface SavedParty {
  id: string;
  name: string;
  bossFormId: string | null;
  config: PartyConfig;
  pokemonIds: string[];
  slots: PartySlot[];
  frozenAt: number | null;
  createdAt: number;
  updatedAt: number;
  deletedAt: number | null;
}

export interface ScanRecord {
  id: string;
  createdAt: number;
  platform: 'ios' | 'android' | 'web';
  profileId: string | null;
  status: ScanResult['status'];
  raw: string;
  result: ScanResult;
}

export interface PortableSnapshot {
  box: OwnedPokemon[];
  parties: SavedParty[];
  settings: Settings;
}

export interface RepositorySnapshot extends PortableSnapshot {
  scans: ScanRecord[];
  entitlement: EntitlementState;
  chat: ChatState;
}

export interface RepositoryOptions {
  /** Called after this repository reloads a newer snapshot following a stale write. */
  onExternalChange?: (snapshot: RepositorySnapshot) => void;
  /** A dirty fallback could not be applied automatically and is still stored. */
  onFallbackConflict?: (count: number) => void;
  /** This save lost a revision race; the edit was not applied. */
  onStaleWrite?: (error: Error) => void;
  /** Both the primary store and its emergency fallback rejected a write. */
  onStorageFailure?: (error: Error) => void;
}

export interface CatalogCounts {
  forms: number;
  moves: number;
  bosses: number;
  events: number;
  cups: number;
  bundleVersion: string;
  importedAt: number;
}

export interface Repository {
  readonly kind: 'sqlite' | 'indexeddb' | 'memory';
  load(): Promise<RepositorySnapshot>;
  savePokemon(mon: OwnedPokemon): Promise<void>;
  savePokemonMany(mons: OwnedPokemon[]): Promise<void>;
  softDeletePokemon(id: string, now: number): Promise<void>;
  saveParty(party: SavedParty): Promise<void>;
  softDeleteParty(id: string, now: number): Promise<void>;
  saveScan(scan: ScanRecord): Promise<void>;
  saveChatRoom(room: ChatRoom): Promise<void>;
  saveChatMessage(message: ChatMessage): Promise<void>;
  saveSettings(settings: Settings): Promise<void>;
  saveEntitlement(entitlement: EntitlementState): Promise<void>;
  deleteAllUserData(): Promise<void>;
  /**
   * Build and write a replacement under the repository's write lock, so a
   * concurrent save cannot slip between the read of `current` and the write.
   * Returns the snapshot that was applied. Used by explicit full-file import.
   */
  replaceSnapshot(build: (current: RepositorySnapshot) => RepositorySnapshot): Promise<RepositorySnapshot>;
  /**
   * Replace only the portable fields (box, parties, settings). Scans, chat,
   * entitlement and the other local tables are never deleted by a cloud restore.
   */
  replacePortable(build: (current: PortableSnapshot) => PortableSnapshot): Promise<PortableSnapshot>;
  exportSnapshot(): Promise<RepositorySnapshot>;
  /** Retry the pending in-memory snapshot after a write failure. */
  retry?(): Promise<boolean>;
  catalogCounts(): Promise<CatalogCounts>;
  sizeBytes(): Promise<number>;
  close(): Promise<void>;
}

export const FLAG_BITS = {
  lucky: 1,
  shadow: 2,
  purified: 4,
  bestBuddy: 8,
  favourite: 16,
  shiny: 32,
  legendary: 64,
  mythical: 128,
} as const;

export function encodeFlags(flags: OwnedPokemon['flags']): number {
  let value = 0;
  for (const [key, bit] of Object.entries(FLAG_BITS)) {
    if (flags[key as keyof typeof FLAG_BITS]) value |= bit;
  }
  return value;
}

export function decodeFlags(value: number): OwnedPokemon['flags'] {
  return {
    lucky: (value & FLAG_BITS.lucky) !== 0,
    shadow: (value & FLAG_BITS.shadow) !== 0,
    purified: (value & FLAG_BITS.purified) !== 0,
    bestBuddy: (value & FLAG_BITS.bestBuddy) !== 0,
    favourite: (value & FLAG_BITS.favourite) !== 0,
    shiny: (value & FLAG_BITS.shiny) !== 0,
    legendary: (value & FLAG_BITS.legendary) !== 0,
    mythical: (value & FLAG_BITS.mythical) !== 0,
  };
}
