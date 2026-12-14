import React from 'react';

/**
 * Web screen registry: the two lazy chunks the app ships.
 *
 * Screens are fetched when their route first renders, so opening Today no
 * longer downloads the planner, the chat, the raid hub and the scanner. The
 * granularity is measured, not guessed: `npm run perf:budget` counts every
 * chunk, and each extra lazy boundary costs about 2.6 KiB gzip in module
 * plumbing and per-stream overhead — five tab-sized groups shipped 386.1 KiB
 * against 375.7 KiB for a single lazy chunk, so the collection screens (which
 * share the box store and the party engine) and everything else are two.
 *
 * React.lazy suspends on the first render even when its module is already in
 * memory, which costs a fallback commit and a second render (~300 ms at 4× CPU)
 * every time a tab is opened after warming. This registry keeps the evaluated
 * module and renders the screen directly, so a warm chunk mounts in one commit.
 *
 * Native resolves `registry.tsx`, which imports the same barrels eagerly.
 */
export type ScreenChunk = 'collection' | 'rest';

/**
 * The same imports the lazy screens use, reachable before a render happens:
 * a tab starts its chunk on press-in, and the shell warms both while idle.
 */
const CHUNKS: Record<ScreenChunk, () => Promise<Record<string, unknown>>> = {
  collection: () => import('./group-collection'),
  rest: () => import('./group-rest'),
};

const loaded = new Map<ScreenChunk, Record<string, unknown>>();
const pending = new Map<ScreenChunk, Promise<void>>();

function loadChunk(chunk: ScreenChunk): Promise<void> {
  const inflight = pending.get(chunk);
  if (inflight) return inflight;
  const promise = CHUNKS[chunk]()
    .then((module) => {
      loaded.set(chunk, module);
    })
    .catch((error: unknown) => {
      pending.delete(chunk);
      throw error;
    });
  pending.set(chunk, promise);
  return promise;
}

/** Begin a chunk's download and evaluation without rendering its screen. */
export function preloadScreenChunk(chunk: ScreenChunk): void {
  void loadChunk(chunk).catch(() => undefined);
}

/** Warm every tab chunk once the shell is up and the browser is idle. */
export function warmScreenChunks(): void {
  for (const chunk of Object.keys(CHUNKS) as ScreenChunk[]) preloadScreenChunk(chunk);
}

function lazyScreen(chunk: ScreenChunk, name: string): React.ComponentType {
  function Screen(props: Record<string, unknown>) {
    const module = loaded.get(chunk);
    // Only the first, genuinely cold render suspends; a warmed chunk goes
    // straight to the real screen without a fallback pass.
    if (!module) throw loadChunk(chunk);
    const Component = module[name] as React.ComponentType<Record<string, unknown>>;
    return <Component {...props} />;
  }
  Screen.displayName = `Screen(${chunk}:${name})`;
  return Screen;
}

export const BoxScreen = lazyScreen('collection', 'BoxScreen');
export const PokemonScreen = lazyScreen('collection', 'PokemonScreen');
export const TriageScreen = lazyScreen('collection', 'TriageScreen');
export const TrashScreen = lazyScreen('collection', 'TrashScreen');
export const DexScreen = lazyScreen('collection', 'DexScreen');
export const BreakpointScreen = lazyScreen('collection', 'BreakpointScreen');
export const CupCandidateScreen = lazyScreen('collection', 'CupCandidateScreen');
export const CupsScreen = lazyScreen('collection', 'CupsScreen');

export const EventScreen = lazyScreen('rest', 'EventScreen');
export const BossListScreen = lazyScreen('rest', 'BossListScreen');
export const BossScreen = lazyScreen('rest', 'BossScreen');
export const SavedPartiesScreen = lazyScreen('rest', 'SavedPartiesScreen');
export const RaidHubScreen = lazyScreen('rest', 'RaidHubScreen');
export const ChatScreen = lazyScreen('rest', 'ChatScreen');
export const OnboardingModal = lazyScreen('rest', 'OnboardingModal');
export const QuickFindModal = lazyScreen('rest', 'QuickFindModal');
export const ScanModal = lazyScreen('rest', 'ScanModal');
export const InboundPartyModal = lazyScreen('rest', 'InboundPartyModal');
export const SettingsScreen = lazyScreen('rest', 'SettingsScreen');
export const AccountScreen = lazyScreen('rest', 'AccountScreen');
export const DataScreen = lazyScreen('rest', 'DataScreen');
export const ProScreen = lazyScreen('rest', 'ProScreen');
export const ScanVaultScreen = lazyScreen('rest', 'ScanVaultScreen');
export const TypeLabScreen = lazyScreen('rest', 'TypeLabScreen');
export const DexEntryScreen = lazyScreen('rest', 'DexEntryScreen');
export const FieldKitScreen = lazyScreen('rest', 'FieldKitScreen');
export const CatchCheckScreen = lazyScreen('rest', 'CatchCheckScreen');
export const HuntBoardScreen = lazyScreen('rest', 'HuntBoardScreen');
export const TradeShelfScreen = lazyScreen('rest', 'TradeShelfScreen');
export const SearchBuilderScreen = lazyScreen('rest', 'SearchBuilderScreen');
export const EventChecklistsScreen = lazyScreen('rest', 'EventChecklistsScreen');
export const FriendsScreen = lazyScreen('rest', 'FriendsScreen');
export const MeetupsScreen = lazyScreen('rest', 'MeetupsScreen');
export const RelayScreen = lazyScreen('rest', 'RelayScreen');
export const MoveScreen = lazyScreen('rest', 'MoveScreen');
export const BlogScreen = lazyScreen('rest', 'BlogScreen');
