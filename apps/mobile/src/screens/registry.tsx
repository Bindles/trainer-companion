/**
 * Native screen registry.
 *
 * A Metro release bundle is one file: `import()` inside it only defers
 * evaluation, it does not split anything (`npx expo export --platform android`
 * emits a single 3.8 MB .hbc with every screen in it). Expo's dev server does
 * split async bundles, and that path has had breakage on Android, so native
 * keeps the eager imports it has always shipped and the web build takes the
 * split instead. Metro resolves this file; Vite resolves `registry.web.tsx`.
 */
export type ScreenChunk = 'collection' | 'rest';

/** Native ships one bundle, so a chunk is already evaluated before any press. */
export function preloadScreenChunk(_chunk: ScreenChunk): void {}

export function warmScreenChunks(): void {}

export {
  BoxScreen,
  PokemonScreen,
  TriageScreen,
  TrashScreen,
  DexScreen,
  BreakpointScreen,
  CupCandidateScreen,
  CupsScreen,
} from './group-collection';
export {
  EventScreen,
  BossListScreen,
  BossScreen,
  SavedPartiesScreen,
  RaidHubScreen,
  ChatScreen,
  OnboardingModal,
  QuickFindModal,
  ScanModal,
  InboundPartyModal,
  SettingsScreen,
  AccountScreen,
  DataScreen,
  ProScreen,
  ScanVaultScreen,
  TypeLabScreen,
  DexEntryScreen,
  FieldKitScreen,
  CatchCheckScreen,
  HuntBoardScreen,
  TradeShelfScreen,
  SearchBuilderScreen,
  EventChecklistsScreen,
  FriendsScreen,
  MeetupsScreen,
  RelayScreen,
  MoveScreen,
  BlogScreen,
} from './group-rest';
