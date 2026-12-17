import { DEFAULT_NAMING_FORMAT, normalizeNamingFormat, type PartyPresetId, type TypeName, type Weather } from '@pt/engine';
import type { ChatAccent, ChatBubble, ChatDensity, ChatRoomKind } from './chat/types';
import { DEFAULT_AUTO_SCAN_SETTINGS, type AutoScanSettings } from './auto/autoScan';
import { sanitizeBoxHistory, type BoxHistoryEntry } from './box-history';
import { sanitizeAlertRules, type AlertRule } from './alerts';
import { sanitizeHunts, type HuntTarget } from './hunts';
import { sanitizeChecklistDone } from './event-checklist';
import { sanitizeMeetups, type Meetup } from './meetups';
import { sanitizeFlare, type ActiveFlare } from './flare';
import { sanitizeGroups, type RaidGroup } from './groups';
import { sanitizeCatchPosts, type CatchPost } from './catch-posts';
import { sanitizeFavouriteMarks, type FavouriteMark } from './favourite-marks';

export type Language = 'en' | 'ja';

export type TeamId = 'mystic' | 'valor' | 'instinct' | 'none';

export interface NotificationRules {
  /** The only app-wide reminder. Per-meetup and per-event reminders live on their own screens. */
  dailyReset: boolean;
  quietHours: [number, number];
}

export interface TrainerIdentitySettings {
  localId: string;
  displayName: string;
  handle: string;
  trainerCode: string;
  team: TeamId;
  level: number;
  bio: string;
  favouriteType: TypeName;
  avatarAccent: ChatAccent;
}

export interface ChatSettings {
  accent: ChatAccent;
  bubble: ChatBubble;
  density: ChatDensity;
  showAvatars: boolean;
  showPresence: boolean;
  typingIndicators: boolean;
  readReceipts: boolean;
  sendOnEnter: boolean;
  haptics: boolean;
  quickReactions: string[];
  defaultRoomKind: ChatRoomKind;
  defaultRaidSlots: number;
  defaultStartMinutes: number;
}

export interface FriendEntry {
  id: string;
  name: string;
  trainerCode: string;
  team: TeamId;
  note: string;
  addedAt: number;
  lastRoomId: string | null;
  /** Pinned to the top of the trainer network. Older rows omit it. */
  favorite?: boolean;
}

export interface SavedCupTeam {
  id: string;
  cupId: string;
  name: string;
  pokemonIds: string[];
  createdAt: number;
}

export interface PvpSettings {
  /** Three-Pokémon cup teams saved locally, newest first. */
  teams: SavedCupTeam[];
}

export interface SocialSettings {
  /** Trainer codes you keep after a raid. Device-local; nothing is uploaded. */
  friends: FriendEntry[];
}

export interface OcrSettings {
  /** Retry once with the other Tesseract pack when the first pass read kana/Latin clearly. */
  autoLanguage: boolean;
  /** Keep a bounded, local queue of failed header crops for the accuracy gate. */
  saveFailures: boolean;
}

export interface NamingSettings {
  /** Apply the format to new scan results before they are saved. */
  auto: boolean;
  /** Token format shared by auto-naming and batch renaming. */
  format: string;
}

export const DEFAULT_NAMING_SETTINGS: NamingSettings = {
  auto: true,
  format: DEFAULT_NAMING_FORMAT,
};

export const DEFAULT_OCR_SETTINGS: OcrSettings = {
  autoLanguage: true,
  saveFailures: false,
};

export interface Settings {
  language: Language;
  units: 'metric' | 'imperial';
  weather: Weather;
  weatherSource: 'manual' | 'device';
  defaultPreset: PartyPresetId;
  notifications: NotificationRules;
  dustBudget: number;
  /** Explicit opt-in for count-only usage data kept on this device. */
  metricsOptIn: boolean;
  onboardingDone: boolean;
  /** The trainer hid the Today "Start here" card before finishing it. */
  gettingStartedDismissed: boolean;
  disclaimerAccepted: boolean;
  trialStartedAt: number | null;
  profile: TrainerIdentitySettings;
  chat: ChatSettings;
  social: SocialSettings;
  pvp: PvpSettings;
  autoScan: AutoScanSettings;
  ocr: OcrSettings;
  naming: NamingSettings;
  /** Local collector targets; never part of the box or a cloud backup. */
  hunts: HuntTarget[];
  /** Manual event-checklist checks; local, like hunts. */
  eventChecklistDone: string[];
  /** Community plans made on this device; never uploaded. */
  meetups: Meetup[];
  /** Pro undo log of recent box changes; never uploaded or restored from cloud. */
  boxHistory: BoxHistoryEntry[];
  /** Pro custom alert rules; checked locally on Today. */
  alertRules: AlertRule[];
  /** One active 15-minute raid flare; local-only and never uploaded. */
  flare: ActiveFlare | null;
  /** Local-first raid groups with a home base, circle members and a linked room. */
  groups: RaidGroup[];
  /** Local catch feed snapshots used for share cards; never uploaded. */
  catchPosts: CatchPost[];
  /** Five-colour favourite marks keyed by Box Pokémon id; travels with the collection. */
  favouriteMarks: Record<string, FavouriteMark>;
}

const ACCENTS: ChatAccent[] = ['moss', 'violet', 'gold', 'ocean', 'rose'];
const BUBBLES: ChatBubble[] = ['soft', 'glass', 'outline'];
const DENSITIES: ChatDensity[] = ['cozy', 'compact'];
const TEAMS: TeamId[] = ['mystic', 'valor', 'instinct', 'none'];
const TYPES: TypeName[] = [
  'normal', 'fire', 'water', 'electric', 'grass', 'ice', 'fighting', 'poison',
  'ground', 'flying', 'psychic', 'bug', 'rock', 'ghost', 'dragon', 'dark',
  'steel', 'fairy',
];

function pick<T extends string>(value: unknown, options: T[], fallback: T): T {
  return options.includes(value as T) ? (value as T) : fallback;
}

/** Friends are keyed by trainer code; duplicates and malformed rows are dropped. */
function sanitizeCupTeams(value: unknown): SavedCupTeam[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const teams: SavedCupTeam[] = [];
  for (const entry of value) {
    if (!entry || typeof entry !== 'object') continue;
    const record = entry as Record<string, unknown>;
    const id = typeof record.id === 'string' ? record.id : '';
    const cupId = typeof record.cupId === 'string' ? record.cupId : '';
    const name = String(record.name ?? '').trim().slice(0, 40);
    const pokemonIds = Array.isArray(record.pokemonIds)
      ? record.pokemonIds.filter((value): value is string => typeof value === 'string').slice(0, 3)
      : [];
    if (!id || !cupId || !name || pokemonIds.length === 0 || seen.has(id)) continue;
    seen.add(id);
    teams.push({ id, cupId, name, pokemonIds, createdAt: Number(record.createdAt) || 0 });
    if (teams.length >= 30) break;
  }
  return teams;
}

function sanitizeFriends(value: unknown): FriendEntry[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const friends: FriendEntry[] = [];
  for (const entry of value) {
    if (!entry || typeof entry !== 'object') continue;
    const record = entry as Record<string, unknown>;
    const trainerCode = String(record.trainerCode ?? '').replace(/\D/g, '').slice(0, 12);
    const name = String(record.name ?? '').trim().slice(0, 28);
    if (trainerCode.length !== 12 || !name || seen.has(trainerCode)) continue;
    seen.add(trainerCode);
    friends.push({
      id: typeof record.id === 'string' && record.id ? record.id : `friend:${trainerCode}`,
      name,
      trainerCode,
      team: pick(record.team, TEAMS, 'none'),
      note: String(record.note ?? '').slice(0, 60),
      addedAt: Number(record.addedAt) || 0,
      lastRoomId: typeof record.lastRoomId === 'string' && record.lastRoomId ? record.lastRoomId : null,
      favorite: record.favorite === true,
    });
    if (friends.length >= 100) break;
  }
  return friends;
}

export function detectLanguage(): Language {
  try {
    const locale = Intl.DateTimeFormat().resolvedOptions().locale;
    return locale.toLowerCase().startsWith('ja') ? 'ja' : 'en';
  } catch {
    return 'en';
  }
}

function quietHour(value: unknown, fallback: number): number {
  const hour = Math.round(Number(value));
  return Number.isFinite(hour) && hour >= 0 && hour <= 23 ? hour : fallback;
}

/** Stored quiet hours are untrusted after an import; keep two whole hours. */
export function sanitizeQuietHours(value: unknown): [number, number] {
  if (!Array.isArray(value)) return [23, 7];
  return [quietHour(value[0], 23), quietHour(value[1], 7)];
}

/**
 * Quiet hours are a half-open window, [from, to). A window that crosses
 * midnight wraps; from === to means there is no quiet window.
 */
export function isQuietHour(hour: number, quietHours: [number, number]): boolean {
  const [from, to] = sanitizeQuietHours(quietHours);
  const normalized = ((Math.floor(hour) % 24) + 24) % 24;
  if (from === to) return false;
  return from < to
    ? normalized >= from && normalized < to
    : normalized >= from || normalized < to;
}

function localId(): string {
  return `local-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function defaultProfileSettings(): TrainerIdentitySettings {
  return {
    localId: localId(),
    displayName: 'Local Trainer',
    handle: 'local.trainer',
    trainerCode: '',
    team: 'none',
    level: 40,
    bio: 'Raiding, trading and collecting one good story at a time.',
    favouriteType: 'dragon',
    avatarAccent: 'moss',
  };
}

export function defaultChatSettings(): ChatSettings {
  return {
    accent: 'moss',
    bubble: 'soft',
    density: 'cozy',
    showAvatars: true,
    showPresence: true,
    typingIndicators: true,
    readReceipts: true,
    sendOnEnter: true,
    haptics: true,
    quickReactions: ['🔥', '👏', '✨', '🤝', '⚡'],
    defaultRoomKind: 'raid',
    defaultRaidSlots: 6,
    defaultStartMinutes: 30,
  };
}

export function defaultSettings(): Settings {
  return {
    language: detectLanguage(),
    units: 'metric',
    weather: 'none',
    weatherSource: 'manual',
    defaultPreset: 'party_of_3',
    notifications: { dailyReset: false, quietHours: [23, 7] },
    dustBudget: 200_000,
    metricsOptIn: false,
    onboardingDone: false,
    gettingStartedDismissed: false,
    disclaimerAccepted: false,
    trialStartedAt: null,
    profile: defaultProfileSettings(),
    chat: defaultChatSettings(),
    social: { friends: [] },
    pvp: { teams: [] },
    autoScan: { ...DEFAULT_AUTO_SCAN_SETTINGS },
    ocr: { ...DEFAULT_OCR_SETTINGS },
    naming: { ...DEFAULT_NAMING_SETTINGS },
    hunts: [],
    eventChecklistDone: [],
    meetups: [],
    boxHistory: [],
    alertRules: [],
    flare: null,
    groups: [],
    catchPosts: [],
    favouriteMarks: {},
  };
}

export function mergeSettings(value: Partial<Settings> | null | undefined): Settings {
  const base = defaultSettings();
  if (!value) return base;
  const profile = { ...base.profile, ...(value.profile ?? {}) };
  const chat = { ...base.chat, ...(value.chat ?? {}) };
  const autoScan = { ...base.autoScan, ...(value.autoScan ?? {}) };
  const ocr = { ...base.ocr, ...(value.ocr ?? {}) };
  const naming = { ...base.naming, ...(value.naming ?? {}) };
  // Old snapshots may carry a dead analytics opt-out or fake rotation/hatch
  // flags. Build the live model from explicit fields so dead settings drop out.
  const stored = { ...value } as Partial<Settings> & { analyticsOptOut?: unknown };
  delete stored.analyticsOptOut;
  return {
    ...base,
    ...stored,
    social: { friends: sanitizeFriends(value.social?.friends) },
    pvp: { teams: sanitizeCupTeams(value.pvp?.teams) },
    notifications: {
      // A malformed import can carry the string "false", which is truthy in a
      // switch and in the scheduler. Only a real boolean true enables it.
      dailyReset: value.notifications?.dailyReset === true,
      quietHours: sanitizeQuietHours(value.notifications?.quietHours),
    },
    metricsOptIn: value.metricsOptIn === true,
    language: value.language === 'ja' ? 'ja' : value.language === 'en' ? 'en' : base.language,
    gettingStartedDismissed: value.gettingStartedDismissed === true,
    profile: {
      ...profile,
      localId: typeof profile.localId === 'string' && profile.localId ? profile.localId : base.profile.localId,
      displayName: String(profile.displayName || base.profile.displayName).slice(0, 28),
      handle: String(profile.handle || base.profile.handle).replace(/^@/, '').slice(0, 24),
      trainerCode: String(profile.trainerCode || '').replace(/\D/g, '').slice(0, 12),
      team: pick(profile.team, TEAMS, base.profile.team),
      level: Math.min(80, Math.max(1, Number(profile.level) || base.profile.level)),
      bio: String(profile.bio || '').slice(0, 140),
      favouriteType: pick(profile.favouriteType, TYPES, base.profile.favouriteType),
      avatarAccent: pick(profile.avatarAccent, ACCENTS, base.profile.avatarAccent),
    },
    chat: {
      ...chat,
      accent: pick(chat.accent, ACCENTS, base.chat.accent),
      bubble: pick(chat.bubble, BUBBLES, base.chat.bubble),
      density: pick(chat.density, DENSITIES, base.chat.density),
      quickReactions: Array.isArray(chat.quickReactions)
        ? chat.quickReactions.filter((emoji) => typeof emoji === 'string').slice(0, 8)
        : base.chat.quickReactions,
      defaultRoomKind: pick(chat.defaultRoomKind, ['raid', 'trade', 'battle', 'shiny', 'general', 'dm'], base.chat.defaultRoomKind),
      defaultRaidSlots: [3, 5, 6].includes(Number(chat.defaultRaidSlots))
        ? Number(chat.defaultRaidSlots)
        : base.chat.defaultRaidSlots,
      defaultStartMinutes: [0, 15, 30, 60].includes(Number(chat.defaultStartMinutes))
        ? Number(chat.defaultStartMinutes)
        : base.chat.defaultStartMinutes,
    },
    autoScan: {
      // Auto IV is the default. Only an explicit opt-out turns it off.
      enabled: autoScan.enabled !== false,
      notifications: autoScan.notifications !== false,
      autoSave: autoScan.autoSave !== false,
      consent: autoScan.consent === true,
    },
    ocr: {
      autoLanguage: ocr.autoLanguage !== false,
      saveFailures: ocr.saveFailures === true,
    },
    naming: {
      auto: naming.auto !== false,
      format: normalizeNamingFormat(naming.format),
    },
    hunts: sanitizeHunts(value.hunts),
    eventChecklistDone: sanitizeChecklistDone(value.eventChecklistDone),
    meetups: sanitizeMeetups(value.meetups),
    boxHistory: sanitizeBoxHistory(value.boxHistory),
    alertRules: sanitizeAlertRules(value.alertRules),
    flare: sanitizeFlare(value.flare),
    groups: sanitizeGroups(value.groups),
    catchPosts: sanitizeCatchPosts(value.catchPosts),
    favouriteMarks: sanitizeFavouriteMarks(value.favouriteMarks),
  };
}
