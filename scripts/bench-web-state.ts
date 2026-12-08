/**
 * A heavy realistic web collection for the repository benchmark.
 *
 * The point of this generator is shape, not just byte count. The earlier
 * synthetic IndexedDB check wrote a padded 1.27 MiB blob; a real snapshot is a
 * large object graph — 2,000 Pokémon, 1,200 chat messages, 500 scans, parties,
 * friendships and settings — with many small objects, arrays and strings. That
 * is what the browser has to structured-clone on every save.
 *
 * Everything here is derived from the shipped catalogue: form ids, move pools,
 * base stats and CP are real, so the generated collection is the size and shape
 * a heavy player could actually have after years of play. Timestamps and random
 * choices are seeded, so two runs benchmark the same bytes.
 */
import {
  cpAtLevel,
  cpmAtLevelX2,
  type Catalogue,
  type Form,
  type Ivs,
  type OwnedPokemon,
  type PartyConfig,
} from '@pt/engine';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { ScanResult } from '@pt/scanner';
import { defaultRooms } from '../apps/mobile/src/chat/seed';
import type {
  ChatAccent,
  ChatCard,
  ChatMessage,
  ChatReaction,
  ChatRoom,
  ChatState,
} from '../apps/mobile/src/chat/types';
import type { Persisted } from '../apps/mobile/src/db/storage';
import type { SavedParty, ScanRecord } from '../apps/mobile/src/db/types';
import { defaultSettings, type Settings } from '../apps/mobile/src/settings';

const BUNDLE_URL = new URL('../apps/mobile/assets/bundle.v1.json', import.meta.url);
const DAY = 86_400_000;
const MINUTE = 60_000;

/** The demo box's species: the ones a real collection has several of. */
const COMMON_FORMS = [
  'garchomp',
  'mewtwo',
  'rayquaza',
  'kyogre',
  'groudon',
  'machamp',
  'rhyperior',
  'togekiss',
  'azumarill',
  'medicham',
  'bastiodon',
  'registeel',
  'gengar',
  'pikachu',
  'snorlax',
  'gyarados',
  'dragonite',
  'swampert',
  'charizard',
  'venusaur',
  'blissey',
  'tyranitar',
  'metagross',
  'lucario',
];

const LEGENDARY_FORMS = new Set([
  'articuno',
  'zapdos',
  'moltres',
  'mewtwo',
  'lugia',
  'ho-oh',
  'regirock',
  'regice',
  'registeel',
  'latias',
  'latios',
  'kyogre',
  'groudon',
  'rayquaza',
  'uxie',
  'mesprit',
  'azelf',
  'dialga',
  'palkia',
  'heatran',
  'regigigas',
  'giratina',
  'cresselia',
  'cobalion',
  'terrakion',
  'virizion',
  'tornadus',
  'thundurus',
  'reshiram',
  'zekrom',
  'landorus',
  'kyurem',
  'xerneas',
  'yveltal',
  'zygarde',
  'type_null',
  'silvally',
  'tapu_koko',
  'tapu_lele',
  'tapu_bulu',
  'tapu_fini',
  'cosmog',
  'cosmoem',
  'solgaleo',
  'lunala',
  'necrozma',
  'zacian',
  'zamazenta',
  'eternatus',
  'kubfu',
  'urshifu',
  'regieleki',
  'regidrago',
  'glastrier',
  'spectrier',
  'calyrex',
  'enamorus',
  'koraidon',
  'miraidon',
]);

const MYTHICAL_FORMS = new Set([
  'mew',
  'celebi',
  'jirachi',
  'deoxys',
  'phione',
  'manaphy',
  'darkrai',
  'shaymin',
  'arceus',
  'victini',
  'keldeo',
  'meloetta',
  'genesect',
  'diancie',
  'hoopa',
  'volcanion',
  'magearna',
  'marshadow',
  'zeraora',
  'meltan',
  'melmetal',
  'zarude',
]);

const TAGS = [
  'raid',
  'pvp',
  'gym',
  'defender',
  'trade',
  'event',
  'community-day',
  'legacy',
  'mega',
  'shiny',
] as const;

const NICKNAMES = [
  'Raid',
  'Great League',
  'Ultra League',
  'Master',
  'Lucky',
  'Shiny!',
  'Defender',
  'Gym',
  'Best buddy',
  'レイド',
  '色違い',
  '強化中',
  '相棒',
  'Great!',
];

const NOTES = [
  'Caught during raid hour. Keep for the next psychic boss.',
  'Breakpoint check: 15 attack hits the next fast-move breakpoint at level 40.',
  'Lucky trade with Rosa. Do not transfer.',
  'Community Day leftover. Waiting for a better spread before powering up.',
  'Perfect for Great League with the current move update.',
  'Hundo from a remote raid. Power up only when the boss rotation changes.',
  'Old legacy move. Worth keeping even though the IVs are average.',
  'Best buddy candidate for the 1.5 level boost.',
  'レイド用。天候ブーストの時に強化する。',
  '色違いコレクション用。交換には出さない。',
];

const BODY_OPENERS = [
  'Raid hour is stacked today.',
  'Two spots open for the next one.',
  'Weather boost changed the breakpoint for my lead.',
  'Finally got the blue one after 214 checks.',
  'The park route is still producing.',
  'Cup team help: is the extra bulk worth losing breakpoint damage?',
  'Lobby code is in the pinned card.',
  'I would keep the breakpoint for this cup.',
  'Anyone free for a remote raid in ten minutes?',
  'The queue moved fast this morning.',
  'That shiny is absurd. Congratulations!',
  'I have a lucky swap available this weekend.',
  'Dust budget says no, but the heart says yes.',
  'The new move makes this thing much better in PvP.',
  'Check the IV floor before you trade it away.',
  'Three of us are already in the lobby.',
  'The gym is under attack again.',
  'Just hit level 48, the XL grind is real.',
  'Raid hour starts in twenty. Charge your phone.',
  'I can host if someone brings the counters.',
  'The boss moveset matters more than the CP.',
  'My best buddy finally reached the next level.',
  'That would be a rank 1 spread under the cap.',
  'Remote passes are getting expensive.',
  'I will pin the lobby code when it opens.',
  'Good luck with the hunt tonight.',
  'The event spawns are better near the river.',
  'Do not forget to set your party before joining.',
  'I need one more candy to finish the power-up.',
  'The appraisal bars look nearly perfect.',
  'That trade would cost 800 dust, not 40,000.',
  'I am saving my incubators for the next hatch event.',
  'The breakpoint is at level 42.5, not 40.',
  'Niantic moved the raid hour again?',
  'I saw a perfect one on the nearby list.',
  'The cup rotation changes tomorrow.',
  'My Great League team finally feels consistent.',
  'That is a spicy pick for this meta.',
  'Two remote invites left, first come first served.',
  'The lag in the lobby was terrible today.',
  'I will bring the fairy counters.',
  'That IV spread is rank 37, still very usable.',
  'The shiny odds feel better during events.',
  'Anyone have a spare Hydro Cannon legacy?',
  'The gym badge is nearly gold.',
  'I finally finished the platinum medal.',
  'That catch was worth the walk.',
  'The weather is wrong for the boost today.',
  'I would wait for a better attack IV.',
  'The party power bonus is worth coordinating.',
  'Lobby is full, thanks everyone.',
  'The next raid is a mega, bring your best.',
  'That is the third hundo this month.',
  'I am out of revives again.',
  'The remote raid queue is under two minutes.',
  'Check the event timer before you use a pass.',
  'That would be perfect for the limited cup.',
  'I can trade after raid hour.',
  'The boss catches are brutal without a golden razz.',
  'Two more wins for the next rank.',
  'The fast move update changed everything.',
  'I will be online after work.',
];

const BODY_DETAILS = [
  'Lobby code 482 913 775.',
  'Bring fighting and fairy counters.',
  'I will be there in five.',
  'The weather is windy here.',
  'Add me if you need a remote invite.',
  'Reply with your trainer code.',
  'The raid starts in twelve minutes.',
  'I have two passes left.',
  'We need at least four people.',
  'The gym is at the north entrance.',
  'Use the party card so the slots stay right.',
  'I can host two rounds.',
  'Check the pinned message for the code.',
  'The queue is moving quickly.',
  'I will post the catch results after.',
  'Good luck, everyone.',
  'That spread is worth powering up.',
  'I would save the dust for the next rotation.',
  'The event ends at midnight local time.',
  'Bring a mega if you have one.',
  'The boss has a weather-boosted charged move.',
  'I will try the other route tonight.',
  'That is a very safe swap.',
  'The breakpoint depends on friendship level.',
  'I am one XL candy short.',
  'The appraisal screen is up.',
  'I can send the invite now.',
  'The lobby code changed, use the new one.',
  'That catch was a critical one.',
  'The event research is worth doing.',
  'I will check the IVs after the catch.',
  'The next cup has a 1,500 cap.',
  'That move is legacy now.',
  'I would keep it as a trophy.',
  'The remote penalty is already included.',
  'The raid hour forecast looks clear.',
  'I have enough energy for one more.',
  'That is a great lead for the cup.',
  'The party is full now.',
  'Use a golden razz on the last ball.',
  'I will trade it for a shiny dragon.',
  'The gym has been ours all day.',
  'That route is better at night.',
  'I can help with the counters.',
  'The boss is almost down.',
  'The catch rate is better with a curveball.',
  'I will save the encounter for later.',
  'That is a rank 1 spread.',
  'The new season starts next week.',
  'I need a break after that set.',
];

const AUTHORS: Array<{ id: string; name: string; handle: string; accent: ChatAccent }> = [
  { id: 'sample:rosa', name: 'Rosa', handle: 'rosa.catches', accent: 'violet' },
  { id: 'sample:kai', name: 'Kai', handle: 'kai.lobbies', accent: 'ocean' },
  { id: 'sample:mina', name: 'Mina', handle: 'mina.swaps', accent: 'rose' },
  { id: 'sample:leo', name: 'Leo', handle: 'leo.raids', accent: 'gold' },
  { id: 'sample:ana', name: 'Ana', handle: 'ana.great', accent: 'moss' },
  { id: 'sample:sam', name: 'Sam', handle: 'sam.hatches', accent: 'violet' },
  { id: 'sample:yuki', name: 'Yuki', handle: 'yuki.hunts', accent: 'rose' },
  { id: 'sample:noah', name: 'Noah', handle: 'noah.meta', accent: 'ocean' },
  { id: 'sample:emma', name: 'Emma', handle: 'emma.gyms', accent: 'gold' },
  { id: 'sample:ren', name: 'Ren', handle: 'ren.walks', accent: 'moss' },
  { id: 'sample:maya', name: 'Maya', handle: 'maya.pvp', accent: 'violet' },
  { id: 'sample:alex', name: 'Alex', handle: 'alex.remote', accent: 'ocean' },
  { id: 'sample:haru', name: 'Haru', handle: 'haru.candy', accent: 'rose' },
  { id: 'sample:nina', name: 'Nina', handle: 'nina.maps', accent: 'gold' },
  { id: 'sample:omar', name: 'Omar', handle: 'omar.passes', accent: 'moss' },
  { id: 'sample:ivy', name: 'Ivy', handle: 'ivy.spreads', accent: 'violet' },
  { id: 'sample:jules', name: 'Jules', handle: 'jules.lucky', accent: 'ocean' },
  { id: 'sample:kofi', name: 'Kofi', handle: 'kofi.codes', accent: 'rose' },
  { id: 'sample:lina', name: 'Lina', handle: 'lina.cups', accent: 'gold' },
  { id: 'sample:theo', name: 'Theo', handle: 'theo.breaks', accent: 'moss' },
];

const EMOJI = ['🔥', '👏', '✨', '🤝', '⚡', '👀'];
const FRIEND_NAMES = ['Rosa', 'Kai', 'Mina', 'Leo', 'Ana', 'Sam', 'Yuki', 'Noah'];

export interface BenchStateOptions {
  pokemon?: number;
  messages?: number;
  scans?: number;
  parties?: number;
  now?: number;
  seed?: number;
}

export interface BenchStateCounts {
  pokemon: number;
  chatMessages: number;
  chatRooms: number;
  scans: number;
  parties: number;
  friends: number;
  cupTeams: number;
}

export interface BenchStateBytes {
  total: number;
  box: number;
  chat: number;
  scans: number;
  parties: number;
  settings: number;
  entitlement: number;
}

export interface BenchState {
  state: Persisted;
  counts: BenchStateCounts;
  bytes: BenchStateBytes;
  chars: number;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

function bytesOf(value: unknown): number {
  return Buffer.byteLength(JSON.stringify(value), 'utf8');
}

let cachedCatalogue: Catalogue | null = null;

function loadCatalogue(): Catalogue {
  cachedCatalogue ??= JSON.parse(readFileSync(fileURLToPath(BUNDLE_URL), 'utf8')) as Catalogue;
  return cachedCatalogue;
}

function makeMessage(
  id: string,
  roomId: string,
  author: (typeof AUTHORS)[number],
  body: string,
  createdAt: number,
  extra: Partial<ChatMessage> = {},
): ChatMessage {
  return {
    id,
    roomId,
    authorId: author.id,
    authorName: author.name,
    authorHandle: author.handle,
    authorAccent: author.accent,
    body,
    createdAt,
    editedAt: null,
    deletedAt: null,
    replyToId: null,
    reactions: [],
    card: null,
    pinned: false,
    kind: 'text',
    ...extra,
  };
}

function makeRaidCard(now: number, rng: () => number, bossFormIds: string[]): ChatCard {
  const bossNames = ['Mewtwo', 'Rayquaza', 'Kyogre', 'Groudon', 'Garchomp', 'Charizard'];
  const host = AUTHORS[Math.floor(rng() * AUTHORS.length)]!;
  const second = AUTHORS[Math.floor(rng() * AUTHORS.length)]!;
  const third = AUTHORS[Math.floor(rng() * AUTHORS.length)]!;
  const members = [
    { id: host.id, name: host.name, ready: rng() > 0.3 },
    { id: second.id, name: second.name, ready: rng() > 0.5 },
    { id: third.id, name: third.name, ready: rng() > 0.5 },
  ];
  return {
    kind: 'raid',
    bossName: bossNames[Math.floor(rng() * bossNames.length)]!,
    bossFormId: bossFormIds.length > 0 ? bossFormIds[Math.floor(rng() * bossFormIds.length)]! : null,
    startsAt: now + Math.floor(rng() * 60) * MINUTE,
    slots: 6,
    joined: members.map((member) => member.id),
    note: 'Two flexible spots. Counters preferred; lobby code in the thread.',
    partyId: null,
    partyName: null,
    hostName: host.name,
    trainerCode: '482913775',
    remote: rng() > 0.4,
    members,
    status: rng() > 0.2 ? 'open' : 'started',
  };
}

function makeTradeCard(rng: () => number): ChatCard {
  return {
    kind: 'trade',
    offering: ['Shiny Gyarados', 'Lucky Machop', 'Rayquaza'],
    seeking: ['Shiny Dratini', 'Shiny Bagon'],
    status: rng() > 0.3 ? 'open' : 'reserved',
    note: 'Registered and ready. Happy to mirror during the next event.',
  };
}

function makePollCard(rng: () => number): ChatCard {
  const options = [
    { id: 'a', label: 'Great League', votes: ['sample:rosa', 'sample:kai', 'sample:mina'] },
    { id: 'b', label: 'Ultra League', votes: ['sample:leo'] },
    { id: 'c', label: 'Master League', votes: ['sample:ana', 'sample:sam'] },
  ];
  return {
    kind: 'poll',
    question: 'Which league should the cup team target?',
    options: options.map((option) => ({ ...option, votes: rng() > 0.5 ? option.votes : [] })),
  };
}

/** A realistic appraisal record, including the OCR text the app keeps. */
function makeScan(
  id: string,
  createdAt: number,
  form: Form,
  ivs: Ivs,
  levelX2: number,
  cp: number,
  rng: () => number,
): ScanRecord {
  const ok = rng() > 0.12;
  const repaired = !ok && rng() > 0.35;
  const status: ScanResult['status'] = ok ? 'ok' : repaired ? 'repair' : 'rejected';
  const bars = {
    atk: { iv: ivs.atk, fill: ivs.atk / 15, confidence: 0.92, sampledPixels: 128 },
    def: { iv: ivs.def, fill: ivs.def / 15, confidence: 0.89, sampledPixels: 128 },
    sta: { iv: ivs.sta, fill: ivs.sta / 15, confidence: 0.94, sampledPixels: 128 },
  };
  const candidates = Array.from({ length: Math.floor(rng() * 3) }, (_, index) => ({
    formId: form.id,
    nameEn: form.nameEn,
    nameJa: form.nameJa,
    score: Math.round((0.95 - index * 0.11) * 100) / 100,
  }));
  const result: ScanResult = {
    status,
    ...(status === 'rejected' ? { error: 'ambiguous' as const } : {}),
    message: status === 'ok' ? 'Appraisal read cleanly.' : 'Some fields needed a second pass.',
    profileId: 'ios-appraisal',
    profileVersion: 5,
    formId: form.id,
    nameEn: form.nameEn,
    nameJa: form.nameJa,
    cp,
    levelX2,
    level: levelX2 / 2,
    ivs,
    bestBuddy: rng() > 0.95,
    bars,
    confidence: { cp: 0.96, species: 0.94, iv: 0.9, overall: ok ? 0.93 : 0.71 },
    candidates,
    savable: status === 'ok',
  };
  const hp = Math.max(10, Math.floor((form.base.sta + ivs.sta) * cpmAtLevelX2(levelX2)));
  const raw = [
    `CP ${cp}`,
    `HP ${hp}/${hp}`,
    form.nameEn.toUpperCase(),
    `${ivs.atk} / ${ivs.def} / ${ivs.sta}`,
    'ATTACK DEFENSE HP',
    `Appraisal: ${ivs.atk + ivs.def + ivs.sta}/45`,
    'Lucky trade? no',
    'Transfer? no',
    'This is a sample OCR frame retained only on this device.',
  ].join('\n');
  return {
    id,
    createdAt,
    platform: rng() > 0.35 ? 'ios' : 'android',
    profileId: 'ios-appraisal',
    status,
    raw,
    result,
  };
}

function makeParty(
  id: string,
  name: string,
  bossFormId: string | null,
  pokemonIds: string[],
  createdAt: number,
  now: number,
  config: PartyConfig,
): SavedParty {
  return {
    id,
    name,
    bossFormId,
    config,
    pokemonIds,
    slots: [],
    frozenAt: null,
    createdAt,
    updatedAt: Math.min(now, createdAt + 4 * DAY),
    deletedAt: null,
  };
}

function makeSettings(now: number, battlePokemonIds: string[]): Settings {
  const settings = defaultSettings();
  settings.language = 'en';
  settings.onboardingDone = true;
  settings.disclaimerAccepted = true;
  settings.gettingStartedDismissed = true;
  settings.trialStartedAt = now - 90 * DAY;
  settings.profile = {
    ...settings.profile,
    localId: 'bench-local-trainer',
    displayName: 'Professor Bench',
    handle: 'bench.trainer',
    trainerCode: '482913775012',
    team: 'mystic',
    level: 48,
    bio: 'Raids, cups and a box that has seen too many Community Days.',
    favouriteType: 'dragon',
    avatarAccent: 'moss',
  };
  // The settings caps are 100 friends and 30 cup teams. Filling them makes the
  // benchmark a real ceiling, not only a 2,000/1,200 target.
  settings.social = {
    friends: Array.from({ length: 100 }, (_, index) => ({
      id: `friend:bench-${index}`,
      name: `${FRIEND_NAMES[index % FRIEND_NAMES.length]!} ${Math.floor(index / FRIEND_NAMES.length) + 1}`,
      trainerCode: String(482913775012 + index).padStart(12, '0').slice(-12),
      team: (['mystic', 'valor', 'instinct', 'none'] as const)[index % 4]!,
      note: index % 3 === 0 ? 'Local raid group' : '',
      addedAt: now - (index + 1) * 7 * DAY,
      lastRoomId: index % 2 === 0 ? 'room:raid-lounge' : null,
    })),
  };
  settings.pvp = {
    teams: Array.from({ length: 30 }, (_, index) => {
      const start = (index * 3) % Math.max(1, battlePokemonIds.length - 2);
      return {
        id: `cup-team-${index}`,
        cupId: ['great-league', 'ultra-league', 'master-league'][index % 3]!,
        name: `Cup team ${index + 1}`,
        pokemonIds: battlePokemonIds.slice(start, start + 3),
        createdAt: now - (index + 2) * 7 * DAY,
      };
    }),
  };
  return settings;
}

/**
 * Build the heavy realistic state. Defaults are the benchmark target:
 * 2,000 Pokémon and 1,200 chat messages, plus the repository's own caps
 * (500 scans) and a realistic set of saved parties, friends and cup teams.
 */
export function buildWebBenchState(options: BenchStateOptions = {}): BenchState {
  const pokemonCount = options.pokemon ?? 2_000;
  const messageCount = options.messages ?? 1_200;
  const scanCount = options.scans ?? 500;
  const partyCount = options.parties ?? 24;
  const now = options.now ?? Date.UTC(2026, 11, 7, 12, 0, 0);
  const rng = mulberry32(options.seed ?? 0x5eed_1200);

  const catalogue = loadCatalogue();
  const forms = catalogue.forms.filter(
    (form) => form.released && !form.isMega && !form.isPrimal && form.base.atk > 0,
  );
  const common = forms.filter((form) => COMMON_FORMS.includes(form.id));
  const formPool = common.length > 0 ? common : forms;
  const movePool = catalogue.moves;
  const fastMoves = movePool.filter((move) => move.isFast).map((move) => move.id);
  const chargedMoves = movePool.filter((move) => !move.isFast).map((move) => move.id);
  const bossFormIds = catalogue.bosses
    .map((boss) => boss.formId)
    .filter((id): id is string => typeof id === 'string' && forms.some((form) => form.id === id));

  const scanIds = Array.from({ length: scanCount }, (_, index) => `scan-${String(index).padStart(4, '0')}`);
  const scans: ScanRecord[] = scanIds.map((id, index) => {
    const form = forms[Math.floor(rng() * forms.length)] ?? formPool[0]!;
    const ivs = { atk: Math.floor(rng() * 16), def: Math.floor(rng() * 16), sta: Math.floor(rng() * 16) };
    const levelX2 = 2 + Math.floor(rng() * 95);
    const cp = cpAtLevel(form, ivs, levelX2);
    return makeScan(id, now - Math.floor(rng() * 400) * DAY - Math.floor(rng() * DAY), form, ivs, levelX2, cp, rng);
  });
  // A box row may point only at a scan of the same form. Random references made
  // the fixture internally inconsistent without changing its size.
  const scanIdsBySpread = new Map<string, string[]>();
  for (const scan of scans) {
    const formId = scan.result.formId;
    const scanIvs = scan.result.ivs;
    const scanCp = scan.result.cp;
    if (!formId || !scanIvs || scanCp === null) continue;
    const key = `${formId}:${scanIvs.atk}/${scanIvs.def}/${scanIvs.sta}:${scanCp}`;
    const list = scanIdsBySpread.get(key) ?? [];
    list.push(scan.id);
    scanIdsBySpread.set(key, list);
  }

  const box: OwnedPokemon[] = [];
  for (let index = 0; index < pokemonCount; index += 1) {
    const form = rng() < 0.55 ? formPool[Math.floor(rng() * formPool.length)]! : forms[Math.floor(rng() * forms.length)]!;
    const spreadRoll = rng();
    let ivs: Ivs;
    if (spreadRoll < 0.015) ivs = { atk: 15, def: 15, sta: 15 };
    else if (spreadRoll < 0.09) {
      ivs = { atk: 12 + Math.floor(rng() * 4), def: 12 + Math.floor(rng() * 4), sta: 12 + Math.floor(rng() * 4) };
    } else if (spreadRoll < 0.34) {
      ivs = { atk: 10 + Math.floor(rng() * 6), def: 10 + Math.floor(rng() * 6), sta: 10 + Math.floor(rng() * 6) };
    } else {
      ivs = { atk: Math.floor(rng() * 16), def: Math.floor(rng() * 16), sta: Math.floor(rng() * 16) };
    }
    const levelRoll = rng();
    const levelX2 =
      ivs.atk >= 10 && ivs.def >= 10 && ivs.sta >= 10
        ? [40, 50, 60, 70, 80, 90, 100, 101][Math.floor(rng() * 8)]!
        : levelRoll < 0.4
          ? 2 + Math.floor(rng() * 59)
          : levelRoll < 0.75
            ? 60 + Math.floor(rng() * 20)
            : 80 + Math.floor(rng() * 21);
    const cp = cpAtLevel(form, ivs, levelX2);
    const matchingScans =
      scanIdsBySpread.get(`${form.id}:${ivs.atk}/${ivs.def}/${ivs.sta}:${cp}`) ?? [];
    const caughtAt = now - Math.floor(rng() * 1_200) * DAY - Math.floor(rng() * DAY);
    const deletedAt = rng() < 0.015 ? Math.max(caughtAt, now - Math.floor(rng() * 90) * DAY) : null;
    const shiny = rng() < 0.022;
    const lucky = rng() < 0.07;
    const tags = new Set<string>();
    if (shiny) tags.add('shiny');
    if (lucky) tags.add('lucky');
    if (rng() < 0.14) tags.add(TAGS[Math.floor(rng() * TAGS.length)]!);
    if (rng() < 0.05) tags.add(TAGS[Math.floor(rng() * TAGS.length)]!);
    if (ivs.atk === 15 && ivs.def === 15 && ivs.sta === 15) tags.add('hundo');
    const fastMove =
      rng() < 0.1
        ? null
        : (form.fastMoves.length > 0 ? form.fastMoves[Math.floor(rng() * form.fastMoves.length)]! : fastMoves[Math.floor(rng() * fastMoves.length)]!);
    const chargedMove =
      rng() < 0.1
        ? null
        : (form.chargedMoves.length > 0
            ? form.chargedMoves[Math.floor(rng() * form.chargedMoves.length)]!
            : chargedMoves[Math.floor(rng() * chargedMoves.length)]!);
    box.push({
      id: `mon-${String(index).padStart(5, '0')}`,
      formId: form.id,
      nickname: rng() < 0.12 ? NICKNAMES[Math.floor(rng() * NICKNAMES.length)]! : null,
      cp,
      levelX2,
      ivAtk: ivs.atk,
      ivDef: ivs.def,
      ivSta: ivs.sta,
      fastMove,
      chargedMove,
      caughtAt,
      flags: {
        lucky,
        shadow: form.isShadow,
        purified: !form.isShadow && rng() < 0.015,
        bestBuddy: rng() < 0.025,
        favourite: rng() < 0.04,
        shiny,
        legendary: LEGENDARY_FORMS.has(form.id.replace(/_(shadow|purified)$/, '')),
        mythical: MYTHICAL_FORMS.has(form.id.replace(/_(shadow|purified)$/, '')),
      },
      tags: [...tags].slice(0, 3),
      notes: rng() < 0.055 ? NOTES[Math.floor(rng() * NOTES.length)]! : null,
      scanId: matchingScans.length > 0 && rng() < 0.25 ? matchingScans[Math.floor(rng() * matchingScans.length)]! : null,
      thumbnailUri: null,
      createdAt: caughtAt,
      updatedAt: Math.min(now, caughtAt + Math.floor(rng() * 30) * DAY),
      deletedAt,
    });
  }

  const lobby = {
    players: 4,
    remote: false,
    friendship: 'best' as const,
    partySize: 3,
    partyPower: true,
    megaFormId: null,
    megaLevel: 0 as const,
    weather: 'partly_cloudy' as const,
    dodge: 'realistic' as const,
    remotePenalty: 0,
    megaAlreadyUsed: false,
  };
  const parties: SavedParty[] = Array.from({ length: partyCount }, (_, index) => {
    const start = (index * 7) % Math.max(1, box.length - 6);
    const ids = box.slice(start, start + 6).map((mon) => mon.id);
    return makeParty(
      `party-${String(index).padStart(3, '0')}`,
      `${['Raid', 'Cup', 'Gym', 'Fun'][index % 4]} team ${index + 1}`,
      bossFormIds.length > 0 ? bossFormIds[index % bossFormIds.length]! : null,
      ids,
      now - (index + 2) * DAY,
      now,
      {
        preset: index % 3 === 0 ? 'party_of_3' : 'custom',
        lobby,
        mode: (['max_dps', 'max_tdo', 'survive_clock', 'cheapest'] as const)[index % 4]!,
        filters: { allowShadow: index % 2 === 0, requireOwnedMoves: true, keepOneEach: index % 3 === 0 },
      },
    );
  });

  const rooms: ChatRoom[] = [
    ...defaultRooms(now),
    {
      id: 'room:general',
      name: 'General',
      topic: 'Anything that does not fit the other rooms.',
      kind: 'general',
      icon: '◎',
      accent: 'rose',
      createdAt: now - 60 * DAY,
      updatedAt: now - 9 * MINUTE,
      lastReadAt: now - 9 * MINUTE,
      pinned: false,
      muted: false,
      archived: false,
      inviteCode: 'GENERL',
    },
  ];
  const weights = [0.42, 0.2, 0.16, 0.17, 0.05];
  const perRoom = weights.map((weight) => Math.floor(messageCount * weight));
  perRoom[perRoom.length - 1] += messageCount - perRoom.reduce((sum, count) => sum + count, 0);

  const messages: ChatMessage[] = [];
  rooms.forEach((room, roomIndex) => {
    const count = perRoom[roomIndex] ?? 0;
    const roomMessages: ChatMessage[] = [];
    const start = now - 30 * DAY + roomIndex * 2 * DAY;
    const end = now - 5 * MINUTE;
    const step = Math.max(1, Math.floor((end - start) / Math.max(1, count)));
    for (let index = 0; index < count; index += 1) {
      const createdAt = Math.min(
        end,
        start + index * step + Math.floor(rng() * Math.min(step, 60 * MINUTE)),
      );
      const author = AUTHORS[Math.floor(rng() * AUTHORS.length)]!;
      const long = rng() < 0.06;
      const body = `${BODY_OPENERS[Math.floor(rng() * BODY_OPENERS.length)]} ${
        BODY_DETAILS[Math.floor(rng() * BODY_DETAILS.length)]
      }${long ? ` ${BODY_DETAILS[Math.floor(rng() * BODY_DETAILS.length)]}` : ''}`;
      const messageId = `msg:${room.id}:${String(index).padStart(5, '0')}`;
      const replyToId =
        roomMessages.length > 0 && rng() < 0.1
          ? roomMessages[Math.floor(rng() * roomMessages.length)]!.id
          : null;
      const reactions: ChatReaction[] = [];
      if (rng() < 0.35) {
        const reactionCount = 1 + Math.floor(rng() * 3);
        for (let reactionIndex = 0; reactionIndex < reactionCount; reactionIndex += 1) {
          const emoji = EMOJI[Math.floor(rng() * EMOJI.length)]!;
          if (reactions.some((reaction) => reaction.emoji === emoji)) continue;
          const userIds = AUTHORS.slice(0, 1 + Math.floor(rng() * 5)).map((entry) => entry.id);
          reactions.push({ emoji, userIds });
        }
      }
      const cardRoll = rng();
      const card =
        cardRoll < 0.03
          ? makeRaidCard(now, rng, bossFormIds)
          : cardRoll < 0.05
            ? makeTradeCard(rng)
            : cardRoll < 0.06
              ? makePollCard(rng)
              : null;
      const system = rng() < 0.04;
      const message = system
        ? makeMessage(
            messageId,
            room.id,
            { id: 'system', name: 'Trainer Companion', handle: 'system', accent: room.accent },
            `Welcome to ${room.name}. Keep it friendly, share the lobby code, and never post account details.`,
            createdAt,
            { kind: 'system', pinned: index === 0 },
          )
        : makeMessage(messageId, room.id, author, body, createdAt, {
            replyToId,
            reactions,
            card,
            pinned: index === 0 || rng() < 0.01,
            editedAt: rng() < 0.04 ? createdAt + 2 * MINUTE : null,
            deletedAt: rng() < 0.018 ? createdAt + 5 * MINUTE : null,
          });
      roomMessages.push(message);
    }
    messages.push(...roomMessages);
  });
  messages.sort((a, b) => a.createdAt - b.createdAt);

  const settings = makeSettings(now, box.slice(0, 9).map((mon) => mon.id));
  const chat: ChatState = { rooms, messages };
  const entitlement = { plan: 'annual' as const, expiresAt: now + 180 * DAY, source: 'promo' as const };
  const state: Persisted = {
    box,
    parties,
    scans,
    settings,
    entitlement,
    chat,
    seeded: true,
  };

  const json = JSON.stringify(state);
  return {
    state,
    counts: {
      pokemon: box.length,
      chatMessages: messages.length,
      chatRooms: rooms.length,
      scans: scans.length,
      parties: parties.length,
      friends: settings.social.friends.length,
      cupTeams: settings.pvp.teams.length,
    },
    bytes: {
      total: Buffer.byteLength(json, 'utf8'),
      box: bytesOf(box),
      chat: bytesOf(chat),
      scans: bytesOf(scans),
      parties: bytesOf(parties),
      settings: bytesOf(settings),
      entitlement: bytesOf(entitlement),
    },
    chars: json.length,
  };
}
