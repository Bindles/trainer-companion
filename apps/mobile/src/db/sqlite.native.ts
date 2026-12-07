import * as SQLite from 'expo-sqlite';
import {
  CPM,
  TYPES,
  TYPE_CHART,
  WEATHER_BOOSTED_TYPES,
  type Catalogue,
  type EntitlementState,
  type OwnedPokemon,
  type PartySlot,
} from '@pt/engine';
import { defaultSettings, mergeSettings, type Settings } from '../settings';
import { seedChat } from '../chat/seed';
import type { ChatCard, ChatMessage, ChatReaction, ChatRoom, ChatState } from '../chat/types';
import { CATALOG_SCHEMA, USER_SCHEMA } from './schema';
import { createWriteLock } from './write-lock';
import {
  decodeFlags,
  encodeFlags,
  type CatalogCounts,
  type PortableSnapshot,
  type Repository,
  type RepositorySnapshot,
  type SavedParty,
  type ScanRecord,
} from './types';

interface PokemonRow {
  id: string;
  form_id: string;
  nickname: string | null;
  cp: number;
  level_x2: number;
  iv_atk: number;
  iv_def: number;
  iv_sta: number;
  fast_move: string | null;
  charged_move: string | null;
  caught_at: number | null;
  flags: number;
  notes: string | null;
  scan_id: string | null;
  thumbnail_uri: string | null;
  created_at: number;
  updated_at: number;
  deleted_at: number | null;
}

interface PartyRow {
  id: string;
  name: string;
  boss_form: string | null;
  config: string;
  slots: string;
  frozen_at: number | null;
  created_at: number;
  updated_at: number;
  deleted_at: number | null;
}

interface ScanRow {
  id: string;
  platform: string;
  screen_profile_id: string | null;
  status: string;
  raw: string;
  created_at: number;
  json: string;
}

interface ChatRoomRow {
  id: string;
  name: string;
  topic: string;
  kind: string;
  icon: string;
  accent: string;
  created_at: number;
  updated_at: number;
  last_read_at: number;
  pinned: number;
  muted: number;
  archived: number;
  invite_code: string;
}

interface ChatMessageRow {
  id: string;
  room_id: string;
  author_id: string;
  author_name: string;
  author_handle: string;
  author_accent: string;
  body: string;
  created_at: number;
  edited_at: number | null;
  deleted_at: number | null;
  reply_to_id: string | null;
  reactions: string;
  card: string | null;
  pinned: number;
  kind: string;
}

function parseJson<T>(value: string | null, fallback: T): T {
  if (!value) return fallback;
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

/**
 * SQLite repository for the shipping app. catalog.db is imported wholesale
 * from the bundle; user.db is only ever written by user actions.
 */
export async function createSqliteRepository(bundle: Catalogue): Promise<Repository> {
  const user = await SQLite.openDatabaseAsync('user.db');
  const catalog = await SQLite.openDatabaseAsync('catalog.db');
  await user.execAsync(USER_SCHEMA);
  await catalog.execAsync(CATALOG_SCHEMA);
  await importCatalog(catalog, bundle);

  // Every write goes through this tail. A restore builds its replacement while
  // holding the lock, so a chat/scan save cannot land between the read and the
  // write and then be silently dropped by the delete. The lock is per repository
  // instance and covers all app-owned writes; reads never block.
  const withWriteLock = createWriteLock();

  const readTags = async (): Promise<Map<string, string[]>> => {
    const rows = await user.getAllAsync<{ pokemon_id: string; name: string }>(
      'SELECT pokemon_tag.pokemon_id AS pokemon_id, tag.name AS name FROM pokemon_tag JOIN tag ON tag.id = pokemon_tag.tag_id',
    );
    const map = new Map<string, string[]>();
    for (const row of rows) {
      const list = map.get(row.pokemon_id) ?? [];
      list.push(row.name);
      map.set(row.pokemon_id, list);
    }
    return map;
  };

  const load = async (): Promise<RepositorySnapshot> => {
    const tags = await readTags();
    const rows = await user.getAllAsync<PokemonRow>(
      'SELECT * FROM pokemon WHERE deleted_at IS NULL ORDER BY created_at DESC',
    );
    const box: OwnedPokemon[] = rows.map((row) => ({
      id: row.id,
      formId: row.form_id,
      nickname: row.nickname,
      cp: row.cp,
      levelX2: row.level_x2,
      ivAtk: row.iv_atk,
      ivDef: row.iv_def,
      ivSta: row.iv_sta,
      fastMove: row.fast_move,
      chargedMove: row.charged_move,
      caughtAt: row.caught_at,
      flags: decodeFlags(row.flags),
      tags: tags.get(row.id) ?? [],
      notes: row.notes,
      scanId: row.scan_id,
      thumbnailUri: row.thumbnail_uri ?? null,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      deletedAt: row.deleted_at,
    }));

    const partyRows = await user.getAllAsync<PartyRow>(
      'SELECT * FROM party WHERE deleted_at IS NULL ORDER BY updated_at DESC',
    );
    const parties: SavedParty[] = partyRows.map((row) => {
      const parsed = JSON.parse(row.slots) as { ids?: string[]; slots?: PartySlot[] } | PartySlot[];
      const slots = Array.isArray(parsed) ? parsed : (parsed.slots ?? []);
      const ids = Array.isArray(parsed) ? slots.map((s) => s.pokemonId) : (parsed.ids ?? slots.map((s) => s.pokemonId));
      return {
        id: row.id,
        name: row.name,
        bossFormId: row.boss_form,
        config: JSON.parse(row.config),
        pokemonIds: ids,
        slots,
        frozenAt: row.frozen_at,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
        deletedAt: row.deleted_at,
      };
    });

    const scanRows = await user.getAllAsync<ScanRow>('SELECT * FROM scan ORDER BY created_at DESC LIMIT 500');
    const scans: ScanRecord[] = scanRows.map((row) => ({
      id: row.id,
      createdAt: row.created_at,
      platform: (row.platform as ScanRecord['platform']) ?? 'ios',
      profileId: row.screen_profile_id,
      status: (row.status as ScanRecord['status']) ?? 'repair',
      raw: row.raw,
      result: JSON.parse(row.json),
    }));

    const roomRows = await user.getAllAsync<ChatRoomRow>('SELECT * FROM chat_room ORDER BY updated_at DESC');
    const chatRooms: ChatRoom[] = roomRows.map((row) => ({
      id: row.id,
      name: row.name,
      topic: row.topic,
      kind: (row.kind as ChatRoom['kind']) ?? 'general',
      icon: row.icon,
      accent: (row.accent as ChatRoom['accent']) ?? 'moss',
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      lastReadAt: row.last_read_at,
      pinned: row.pinned === 1,
      muted: row.muted === 1,
      archived: row.archived === 1,
      inviteCode: row.invite_code,
    }));
    const messageRows = await user.getAllAsync<ChatMessageRow>(
      'SELECT * FROM (SELECT * FROM chat_message ORDER BY created_at DESC LIMIT 1200) ORDER BY created_at ASC',
    );
    const chatMessages: ChatMessage[] = messageRows.map((row) => ({
      id: row.id,
      roomId: row.room_id,
      authorId: row.author_id,
      authorName: row.author_name,
      authorHandle: row.author_handle,
      authorAccent: (row.author_accent as ChatMessage['authorAccent']) ?? 'moss',
      body: row.body,
      createdAt: row.created_at,
      editedAt: row.edited_at,
      deletedAt: row.deleted_at,
      replyToId: row.reply_to_id,
      reactions: parseJson<ChatReaction[]>(row.reactions, []),
      card: parseJson<ChatCard | null>(row.card, null),
      pinned: row.pinned === 1,
      kind: (row.kind as ChatMessage['kind']) ?? 'text',
    }));
    const seeded = seedChat();
    let chat: ChatState;
    if (chatRooms.length > 0) {
      chat = { rooms: chatRooms, messages: chatMessages };
    } else {
      // Persist the starter rooms on first launch. Returning them without
      // writing means the first read-cursor save creates a lone room row, and
      // the next launch believes the chat has already been initialised.
      chat = { rooms: seeded.rooms, messages: seeded.messages };
      await user.withTransactionAsync(async () => {
        for (const room of seeded.rooms) await writeChatRoom(room);
        for (const message of seeded.messages) await writeChatMessage(message);
      });
    }

    const settingsRow = await user.getFirstAsync<{ value: string }>(
      "SELECT value FROM app_meta WHERE key = 'settings'",
    );
    const entitlementRow = await user.getFirstAsync<{ plan: string; expires_at: number | null; source: string }>(
      'SELECT plan, expires_at, source FROM entitlement WHERE id = 1',
    );
    const entitlement: EntitlementState = entitlementRow
      ? {
          plan: entitlementRow.plan as EntitlementState['plan'],
          expiresAt: entitlementRow.expires_at,
          source: entitlementRow.source as EntitlementState['source'],
        }
      : { plan: 'none', expiresAt: null, source: 'none' };

    return {
      box,
      parties,
      scans,
      settings: settingsRow ? mergeSettings(JSON.parse(settingsRow.value)) : defaultSettings(),
      entitlement,
      chat,
    };
  };

  const saveTags = async (mon: OwnedPokemon): Promise<void> => {
    await user.runAsync('DELETE FROM pokemon_tag WHERE pokemon_id = ?', mon.id);
    for (const tag of mon.tags) {
      const tagId = `tag:${tag.toLowerCase()}`;
      await user.runAsync('INSERT OR IGNORE INTO tag (id, name, created_at) VALUES (?, ?, ?)', tagId, tag, Date.now());
      await user.runAsync('INSERT OR IGNORE INTO pokemon_tag (pokemon_id, tag_id) VALUES (?, ?)', mon.id, tagId);
    }
  };

  const writePokemon = async (mon: OwnedPokemon): Promise<void> => {
    await user.runAsync(
      `INSERT OR REPLACE INTO pokemon
       (id, form_id, nickname, cp, level_x2, iv_atk, iv_def, iv_sta, fast_move, charged_move,
        caught_at, flags, notes, scan_id, thumbnail_uri, created_at, updated_at, deleted_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      mon.id,
      mon.formId,
      mon.nickname,
      mon.cp,
      mon.levelX2,
      mon.ivAtk,
      mon.ivDef,
      mon.ivSta,
      mon.fastMove,
      mon.chargedMove,
      mon.caughtAt,
      encodeFlags(mon.flags),
      mon.notes,
      mon.scanId,
      mon.thumbnailUri ?? null,
      mon.createdAt,
      mon.updatedAt,
      mon.deletedAt,
    );
    await saveTags(mon);
  };

  const writeParty = async (party: SavedParty): Promise<void> => {
    await user.runAsync(
      `INSERT OR REPLACE INTO party
       (id, name, boss_form, config, slots, frozen_at, created_at, updated_at, deleted_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      party.id,
      party.name,
      party.bossFormId,
      JSON.stringify(party.config),
      JSON.stringify({ ids: party.pokemonIds, slots: party.slots }),
      party.frozenAt,
      party.createdAt,
      party.updatedAt,
      party.deletedAt,
    );
  };

  const writeScan = async (scan: ScanRecord): Promise<void> => {
    await user.runAsync(
      `INSERT OR REPLACE INTO scan
       (id, platform, game_version, screen_profile_id, raw, confidence_cp, confidence_iv, status, created_at, json)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      scan.id,
      scan.platform,
      null,
      scan.profileId,
      scan.raw,
      scan.result.confidence.cp,
      scan.result.confidence.iv,
      scan.status,
      scan.createdAt,
      JSON.stringify(scan.result),
    );
  };

  const writeSettings = async (settings: Settings): Promise<void> => {
    await user.runAsync(
      "INSERT OR REPLACE INTO app_meta (key, value) VALUES ('settings', ?)",
      JSON.stringify(settings),
    );
  };

  const writeChatRoom = async (room: ChatRoom): Promise<void> => {
    await user.runAsync(
      `INSERT OR REPLACE INTO chat_room
       (id, name, topic, kind, icon, accent, created_at, updated_at, last_read_at, pinned, muted, archived, invite_code)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      room.id,
      room.name,
      room.topic,
      room.kind,
      room.icon,
      room.accent,
      room.createdAt,
      room.updatedAt,
      room.lastReadAt,
      room.pinned ? 1 : 0,
      room.muted ? 1 : 0,
      room.archived ? 1 : 0,
      room.inviteCode,
    );
  };

  const writeChatMessage = async (message: ChatMessage): Promise<void> => {
    await user.runAsync(
      `INSERT OR REPLACE INTO chat_message
       (id, room_id, author_id, author_name, author_handle, author_accent, body, created_at,
        edited_at, deleted_at, reply_to_id, reactions, card, pinned, kind)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      message.id,
      message.roomId,
      message.authorId,
      message.authorName,
      message.authorHandle,
      message.authorAccent,
      message.body,
      message.createdAt,
      message.editedAt,
      message.deletedAt,
      message.replyToId,
      JSON.stringify(message.reactions),
      message.card ? JSON.stringify(message.card) : null,
      message.pinned ? 1 : 0,
      message.kind,
    );
    // Keep native storage bounded to the same window the UI and web store use.
    await user.runAsync(
      'DELETE FROM chat_message WHERE id IN (SELECT id FROM chat_message ORDER BY created_at DESC LIMIT -1 OFFSET 1200)',
    );
  };

  const writeEntitlement = async (entitlement: EntitlementState): Promise<void> => {
    await user.runAsync('DELETE FROM entitlement');
    await user.runAsync(
      'INSERT INTO entitlement (id, plan, expires_at, source, updated_at) VALUES (1, ?, ?, ?, ?)',
      entitlement.plan,
      entitlement.expiresAt,
      entitlement.source,
      Date.now(),
    );
  };

  const clearAllUserData = async (): Promise<void> => {
    await user.execAsync(`
      DELETE FROM pokemon_tag;
      DELETE FROM tag;
      DELETE FROM pokemon;
      DELETE FROM party;
      DELETE FROM scan;
      DELETE FROM chat_message;
      DELETE FROM chat_room;
      DELETE FROM keep_rule;
      DELETE FROM alert;
      DELETE FROM watchlist;
      DELETE FROM entitlement;
      DELETE FROM app_meta;
      DELETE FROM pvp_rank_cache;
    `);
  };

  const writeSnapshot = async (snapshot: RepositorySnapshot): Promise<void> => {
    await user.withTransactionAsync(async () => {
      await clearAllUserData();
      for (const mon of snapshot.box) await writePokemon(mon);
      for (const party of snapshot.parties) await writeParty(party);
      for (const scan of snapshot.scans) await writeScan(scan);
      if (snapshot.chat) {
        for (const room of snapshot.chat.rooms) await writeChatRoom(room);
        for (const message of snapshot.chat.messages) await writeChatMessage(message);
      }
      await writeSettings(snapshot.settings);
      await writeEntitlement(snapshot.entitlement);
    });
  };

  return {
    kind: 'sqlite',
    load,
    savePokemon: (mon) => withWriteLock(() => writePokemon(mon)),
    async savePokemonMany(mons) {
      await withWriteLock(() =>
        user.withTransactionAsync(async () => {
          for (const mon of mons) await writePokemon(mon);
        }),
      );
    },
    async softDeletePokemon(id, at) {
      await withWriteLock(() =>
        user.runAsync('UPDATE pokemon SET deleted_at = ?, updated_at = ? WHERE id = ?', at, at, id),
      );
    },
    saveParty: (party) => withWriteLock(() => writeParty(party)),
    async softDeleteParty(id, at) {
      await withWriteLock(() =>
        user.runAsync('UPDATE party SET deleted_at = ?, updated_at = ? WHERE id = ?', at, at, id),
      );
    },
    saveScan: (scan) => withWriteLock(() => writeScan(scan)),
    saveChatRoom: (room) => withWriteLock(() => writeChatRoom(room)),
    saveChatMessage: (message) => withWriteLock(() => writeChatMessage(message)),
    saveSettings: (settings) => withWriteLock(() => writeSettings(settings)),
    saveEntitlement: (entitlement) => withWriteLock(() => writeEntitlement(entitlement)),
    deleteAllUserData: () => withWriteLock(clearAllUserData),
    async replaceSnapshot(build) {
      // Read and replace under the same write lock: no save can slip into the
      // gap and then be deleted without appearing in the replacement.
      return withWriteLock(async () => {
        const current = await load();
        const next = build(current);
        await writeSnapshot(next);
        return next;
      });
    },
    async replacePortable(build) {
      return withWriteLock(async () => {
        // load() returns the complete box, parties and settings; its scan/chat
        // windows are irrelevant because this path never deletes those tables.
        const full = await load();
        const current: PortableSnapshot = {
          box: full.box,
          parties: full.parties,
          settings: full.settings,
        };
        const next = build(current);
        await user.withTransactionAsync(async () => {
          await user.execAsync(`
            DELETE FROM pokemon_tag;
            DELETE FROM tag;
            DELETE FROM pokemon;
            DELETE FROM party;
          `);
          for (const mon of next.box) await writePokemon(mon);
          for (const party of next.parties) await writeParty(party);
          await writeSettings(next.settings);
        });
        return next;
      });
    },
    exportSnapshot: load,
    async catalogCounts(): Promise<CatalogCounts> {
      const counts = await Promise.all([
        catalog.getFirstAsync<{ n: number }>('SELECT COUNT(*) AS n FROM form'),
        catalog.getFirstAsync<{ n: number }>('SELECT COUNT(*) AS n FROM move'),
        catalog.getFirstAsync<{ n: number }>('SELECT COUNT(*) AS n FROM raid_boss'),
        catalog.getFirstAsync<{ n: number }>('SELECT COUNT(*) AS n FROM event'),
        catalog.getFirstAsync<{ n: number }>('SELECT COUNT(*) AS n FROM pvp_cup'),
        catalog.getFirstAsync<{ version: string; built_at: number }>('SELECT version, built_at FROM bundle_meta WHERE id = 1'),
      ]);
      return {
        forms: counts[0]?.n ?? 0,
        moves: counts[1]?.n ?? 0,
        bosses: counts[2]?.n ?? 0,
        events: counts[3]?.n ?? 0,
        cups: counts[4]?.n ?? 0,
        bundleVersion: counts[5]?.version ?? 'unknown',
        importedAt: counts[5]?.built_at ?? 0,
      };
    },
    async sizeBytes() {
      const sizes = await Promise.all([
        user.getFirstAsync<{ page_count: number }>('PRAGMA page_count'),
        user.getFirstAsync<{ page_size: number }>('PRAGMA page_size'),
        catalog.getFirstAsync<{ page_count: number }>('PRAGMA page_count'),
        catalog.getFirstAsync<{ page_size: number }>('PRAGMA page_size'),
      ]);
      return (
        (sizes[0]?.page_count ?? 0) * (sizes[1]?.page_size ?? 0) +
        (sizes[2]?.page_count ?? 0) * (sizes[3]?.page_size ?? 0)
      );
    },
    async close() {
      await user.closeAsync();
      await catalog.closeAsync();
    },
  };
}

/**
 * Import is a wholesale replace, not a reconcile: the catalogue is disposable
 * by design. It runs inside one transaction so a killed app cannot leave a
 * half-imported catalogue behind.
 */
async function importCatalog(db: SQLite.SQLiteDatabase, bundle: Catalogue): Promise<void> {
  const existing = await db.getFirstAsync<{ version: string }>('SELECT version FROM bundle_meta WHERE id = 1');
  if (existing?.version === bundle.meta.version) return;

  await db.withTransactionAsync(async () => {
    await db.execAsync(`
      DELETE FROM bundle_meta; DELETE FROM species; DELETE FROM form; DELETE FROM move;
      DELETE FROM type_effect; DELETE FROM weather_boost; DELETE FROM cp_multiplier;
      DELETE FROM raid_boss; DELETE FROM event; DELETE FROM pvp_cup; DELETE FROM catalog_meta;
    `);

    const speciesSeen = new Set<number>();
    for (const form of bundle.forms) {
      if (!speciesSeen.has(form.dex)) {
        speciesSeen.add(form.dex);
        await db.runAsync(
          'INSERT OR IGNORE INTO species (id, dex, name_en, name_ja) VALUES (?, ?, ?, ?)',
          `dex:${form.dex}`,
          form.dex,
          form.nameEn.replace(/\s*\([^)]*\)$/, ''),
          form.nameJa.replace(/\s*（[^）]*）$/, ''),
        );
      }
      await db.runAsync(
        `INSERT OR REPLACE INTO form
         (id, species_id, dex, name_en, name_ja, type1, type2, atk, def, sta, is_shadow, is_mega, is_primal, fast_moves, charged_moves, json)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        form.id,
        form.speciesId,
        form.dex,
        form.nameEn,
        form.nameJa,
        form.type1,
        form.type2,
        form.base.atk,
        form.base.def,
        form.base.sta,
        form.isShadow ? 1 : 0,
        form.isMega ? 1 : 0,
        form.isPrimal ? 1 : 0,
        JSON.stringify(form.fastMoves),
        JSON.stringify(form.chargedMoves),
        JSON.stringify(form),
      );
    }

    for (const move of bundle.moves) {
      await db.runAsync(
        'INSERT OR REPLACE INTO move (id, name, type, power, duration_ms, energy_delta, is_fast, json) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        move.id,
        move.name,
        move.type,
        move.power,
        move.durationMs,
        move.energyDelta,
        move.isFast ? 1 : 0,
        JSON.stringify(move),
      );
    }

    for (const attacker of TYPES) {
      for (const defender of TYPES) {
        const multiplier = TYPE_CHART[attacker][defender] ?? 1;
        await db.runAsync(
          'INSERT INTO type_effect (attacker, defender, multiplier) VALUES (?, ?, ?)',
          attacker,
          defender,
          multiplier,
        );
      }
    }
    for (const [weather, types] of Object.entries(WEATHER_BOOSTED_TYPES)) {
      for (const type of types) {
        await db.runAsync('INSERT INTO weather_boost (weather, type) VALUES (?, ?)', weather, type);
      }
    }
    for (let levelX2 = 2; levelX2 <= 102; levelX2++) {
      await db.runAsync(
        'INSERT INTO cp_multiplier (level_x2, cpm) VALUES (?, ?)',
        levelX2,
        CPM[levelX2 - 2] ?? 0,
      );
    }

    for (const boss of bundle.bosses) {
      await db.runAsync(
        `INSERT OR REPLACE INTO raid_boss
         (id, form_id, tier, raid_kind, boss_cp, boss_hp, boss_atk, boss_def, movesets, starts_at, ends_at, json)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        boss.id,
        boss.formId,
        boss.tier,
        boss.kind,
        boss.bossCp,
        boss.bossHp,
        boss.bossAtk,
        boss.bossDef,
        JSON.stringify(boss.movesets),
        boss.startsAt,
        boss.endsAt,
        JSON.stringify(boss),
      );
    }
    for (const event of bundle.events) {
      await db.runAsync(
        'INSERT OR REPLACE INTO event (id, name_en, name_ja, starts_at, ends_at, kind, json) VALUES (?, ?, ?, ?, ?, ?, ?)',
        event.id,
        event.nameEn,
        event.nameJa,
        event.startsAt,
        event.endsAt,
        event.kind,
        JSON.stringify(event),
      );
    }
    for (const cup of bundle.cups) {
      await db.runAsync(
        'INSERT OR REPLACE INTO pvp_cup (id, name_en, name_ja, league, cp_cap, starts_at, ends_at, json) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        cup.id,
        cup.nameEn,
        cup.nameJa,
        cup.league,
        cup.cpCap,
        cup.startsAt,
        cup.endsAt,
        JSON.stringify(cup),
      );
    }
    await db.runAsync(
      'INSERT INTO bundle_meta (id, version, built_at, oldest_source, json) VALUES (1, ?, ?, ?, ?)',
      bundle.meta.version,
      bundle.meta.builtAt,
      bundle.meta.oldestSourceAt,
      JSON.stringify(bundle.meta),
    );
    await db.runAsync("INSERT OR REPLACE INTO catalog_meta (key, value) VALUES ('imported_at', ?)", String(Date.now()));
  });
}
