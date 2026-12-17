import { describe, expect, it } from 'vitest';
import { EMPTY_FLAGS, type Form, type Move } from '@pt/engine';
import {
  MAX_GROUPS,
  MAX_GROUP_MEMBERS,
  groupInvite,
  groupMemberNames,
  sanitizeGroups,
  updateGroup,
  withGroup,
  type RaidGroup,
} from '../src/groups';
import {
  FAVOURITE_MARKS,
  favouriteMarkInfo,
  markFor,
  sanitizeFavouriteMarks,
  withFavouriteMark,
} from '../src/favourite-marks';
import {
  MAX_CATCH_POSTS,
  catchPostFromOwned,
  removeCatchPost,
  sanitizeCatchPosts,
  withCatchPost,
  type CatchPost,
} from '../src/catch-posts';
import {
  catchCardDataFromOwned,
  catchCardDataFromPost,
  catchCardSvg,
  formatLevel,
} from '../src/share-card';
import { defaultSettings, mergeSettings } from '../src/settings';
import { CHAT_ROOM_KINDS, roomKindInfo } from '../src/chat/types';
import { backupToPortableSnapshot, decodeCloudBackup, encodeCloudBackup } from '../src/cloud/backup';
import type { OwnedPokemon } from '@pt/engine';

const NOW = Date.UTC(2026, 11, 17, 12);

function group(overrides: Partial<RaidGroup> = {}): RaidGroup {
  return {
    id: 'group:one',
    name: 'Northside Raiders',
    homeBase: 'City Park, north gate',
    note: 'Wednesdays',
    memberCodes: ['111122223333'],
    roomId: null,
    roomCode: null,
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  };
}

const form = {
  id: 'venusaur',
  dex: 3,
  nameEn: 'Venusaur',
  nameJa: 'フシギバナ',
} as unknown as Form;

const moves = new Map<string, Move>([
  ['vine-whip', { id: 'vine-whip', name: 'Vine Whip' } as unknown as Move],
  ['frenzy-plant', { id: 'frenzy-plant', name: 'Frenzy Plant' } as unknown as Move],
]);

function owned(overrides: Partial<OwnedPokemon> = {}): OwnedPokemon {
  return {
    id: 'mon-1',
    formId: 'venusaur',
    nickname: null,
    cp: 2500,
    levelX2: 51,
    ivAtk: 15,
    ivDef: 14,
    ivSta: 13,
    fastMove: 'vine-whip',
    chargedMove: 'frenzy-plant',
    caughtAt: 1,
    flags: { ...EMPTY_FLAGS, shiny: true, shadow: true, purified: false, lucky: true },
    tags: [],
    notes: null,
    scanId: null,
    thumbnailUri: null,
    createdAt: 1,
    updatedAt: 1,
    deletedAt: null,
    ...overrides,
  };
}

function post(overrides: Partial<CatchPost> = {}): CatchPost {
  return {
    id: 'catchpost:mon-1',
    pokemonId: 'mon-1',
    formId: 'venusaur',
    nickname: null,
    cp: 2500,
    levelX2: 51,
    ivAtk: 15,
    ivDef: 14,
    ivSta: 13,
    shiny: true,
    shadow: false,
    purified: false,
    lucky: false,
    fastMove: 'vine-whip',
    chargedMove: 'frenzy-plant',
    trainerName: 'Rosa',
    createdAt: NOW,
    ...overrides,
  };
}

describe('local-first raid groups', () => {
  it('sanitizes imported groups, clamps codes and drops bad rows', () => {
    const rows = sanitizeGroups([
      null,
      { id: 'bad' },
      { id: 'a', name: 'A', homeBase: 'Park', memberCodes: ['111122223333', '111122223333', 'bad', '444455556666', '1234567890123'] },
      { id: 'b', name: 'B', homeBase: 'Gym', roomId: 'room:1', roomCode: 'abc123', createdAt: 10, updatedAt: 20 },
      { id: 'a', name: 'Duplicate', homeBase: 'Drop', createdAt: 99 },
    ]);
    expect(rows.map((entry) => entry.id)).toEqual(['b', 'a']);
    expect(rows[1]).toEqual(
      expect.objectContaining({
        name: 'A',
        memberCodes: ['111122223333', '444455556666'],
        roomId: null,
        roomCode: null,
      }),
    );
    expect(rows[0]).toEqual(expect.objectContaining({ roomId: 'room:1', roomCode: 'ABC123', updatedAt: 20 }));
    expect(sanitizeGroups('nope')).toEqual([]);
    expect(sanitizeGroups({})).toEqual([]);
  });

  it('caps the group list and member codes', () => {
    const many = Array.from({ length: MAX_GROUPS + 5 }, (_, index) => ({
      id: `group:${index}`,
      name: `G${index}`,
      homeBase: 'Base',
      createdAt: index,
      updatedAt: index,
    }));
    expect(sanitizeGroups(many)).toHaveLength(MAX_GROUPS);
    const codes = Array.from({ length: MAX_GROUP_MEMBERS + 4 }, (_, index) => String(100000000000 + index));
    const [capped] = sanitizeGroups([{ id: 'g', name: 'G', homeBase: 'B', memberCodes: codes }]);
    expect(capped?.memberCodes).toHaveLength(MAX_GROUP_MEMBERS);
  });

  it('upserts, updates and resolves member names', () => {
    const one = group();
    const two = group({ id: 'group:two', name: 'Second', updatedAt: NOW + 10 });
    const list = withGroup(withGroup([], one), two);
    expect(list.map((entry) => entry.id)).toEqual(['group:two', 'group:one']);
    const replaced = withGroup(list, group({ name: 'Renamed', updatedAt: NOW + 20 }));
    expect(replaced.find((entry) => entry.id === 'group:one')?.name).toBe('Renamed');
    const updated = updateGroup(replaced, 'group:one', { note: 'New note' });
    expect(updated.find((entry) => entry.id === 'group:one')?.note).toBe('New note');
    expect(
      groupMemberNames(group({ memberCodes: ['111122223333', '999988887777'] }), [
        { name: 'Misty', trainerCode: '111122223333' },
      ]),
    ).toEqual(['Misty']);
  });

  it('builds an invite with host, members and a room code', () => {
    const invite = groupInvite(
      group({ roomCode: 'ABC123', note: 'Wednesdays' }),
      'Rosa',
      ['Misty'],
      {
        group: 'Group',
        base: 'Home base',
        host: 'Host',
        note: 'Note',
        members: 'Members',
        room: 'Room code',
        join: 'Join in Chat with this room code.',
      },
    );
    expect(invite).toContain('Group: Northside Raiders');
    expect(invite).toContain('Home base: City Park, north gate');
    expect(invite).toContain('Host: Rosa');
    expect(invite).toContain('Note: Wednesdays');
    expect(invite).toContain('Members: Misty');
    expect(invite).toContain('Room code: ABC123');
    expect(invite).toContain('Join in Chat with this room code.');
    const bare = groupInvite(group({ note: '', roomCode: null }), 'Rosa', [], {
      group: 'Group',
      base: 'Base',
      host: 'Host',
      note: 'Note',
      members: 'Members',
      room: 'Room',
    });
    expect(bare).not.toContain('Room');
    expect(bare).not.toContain('Note');
    const noRoomWithJoin = groupInvite(group({ roomCode: null }), 'Rosa', [], {
      group: 'Group',
      base: 'Base',
      host: 'Host',
      note: 'Note',
      members: 'Members',
      room: 'Room',
      join: 'Join in Chat with this room code.',
    });
    expect(noRoomWithJoin).not.toContain('Join in Chat');
  });
});

describe('favourite colour marks', () => {
  it('ships five labelled colours', () => {
    expect(FAVOURITE_MARKS.map((entry) => entry.id)).toEqual(['red', 'blue', 'green', 'yellow', 'purple']);
    for (const entry of FAVOURITE_MARKS) {
      expect(entry.en.length).toBeGreaterThan(0);
      expect(entry.ja.length).toBeGreaterThan(0);
      expect(favouriteMarkInfo(entry.id)?.color).toBe(entry.color);
    }
    expect(favouriteMarkInfo('pink')).toBeNull();
    expect(favouriteMarkInfo(null)).toBeNull();
  });

  it('sanitizes untrusted marks and toggles a mark off', () => {
    expect(sanitizeFavouriteMarks(null)).toEqual({});
    expect(sanitizeFavouriteMarks(['red'])).toEqual({});
    const clean = sanitizeFavouriteMarks({
      'mon-1': 'red',
      'mon-2': 'pink',
      '': 'blue',
      [String(100).repeat(4)]: 'green',
      'mon-3': 'purple',
    });
    expect(clean['mon-1']).toBe('red');
    expect('mon-2' in clean).toBe(false);
    expect(clean['mon-3']).toBe('purple');
    const marks = withFavouriteMark({}, 'mon-1', 'blue');
    expect(markFor(marks, 'mon-1')?.color).toBe(FAVOURITE_MARKS[1]!.color);
    expect(markFor(marks, 'mon-9')).toBeNull();
    expect(withFavouriteMark(marks, 'mon-1', null)).toEqual({});
    expect(marks).toEqual({ 'mon-1': 'blue' });
  });
});

describe('local catch posts', () => {
  it('snapshots a Box Pokémon with flags and a trainer fallback', () => {
    const snapshot = catchPostFromOwned({ mon: owned({ nickname: 'Bud' }), trainerName: '  Rosa  ', now: NOW });
    expect(snapshot).toEqual(
      expect.objectContaining({
        id: 'catchpost:mon-1',
        pokemonId: 'mon-1',
        nickname: 'Bud',
        cp: 2500,
        shiny: true,
        shadow: true,
        lucky: true,
        fastMove: 'vine-whip',
        trainerName: 'Rosa',
        createdAt: NOW,
      }),
    );
    const fallback = catchPostFromOwned({ mon: owned(), trainerName: '   ', now: Number.NaN });
    expect(fallback.trainerName).toBe('Local Trainer');
    expect(fallback.createdAt).toBeGreaterThan(0);
  });

  it('sanitizes posts, drops duplicates and caps the feed', () => {
    expect(sanitizeCatchPosts('no')).toEqual([]);
    const clean = sanitizeCatchPosts([
      null,
      { pokemonId: 'mon-1' },
      { ...post(), ivAtk: 99 },
      post({ id: 'catchpost:one', pokemonId: 'mon-1' }),
      post({ id: 'catchpost:two', pokemonId: 'mon-2', createdAt: NOW + 100, shiny: 'yes', levelX2: 40 }),
    ]);
    expect(clean).toHaveLength(2);
    expect(clean[0]?.id).toBe('catchpost:two');
    expect(clean[0]?.shiny).toBe(false);
    const many = Array.from({ length: MAX_CATCH_POSTS + 5 }, (_, index) =>
      post({ id: `catchpost:${index}`, pokemonId: `mon-${index}`, createdAt: index }),
    );
    const capped = sanitizeCatchPosts([...many].reverse());
    expect(capped).toHaveLength(MAX_CATCH_POSTS);
    expect(capped[0]?.pokemonId).toBe(`mon-${MAX_CATCH_POSTS + 4}`);
    const dupes = sanitizeCatchPosts([
      post({ id: 'old', pokemonId: 'mon-1', cp: 100, createdAt: 1 }),
      post({ id: 'new-a', pokemonId: 'mon-1', cp: 200, createdAt: 2 }),
      post({ id: 'same', pokemonId: 'mon-3', cp: 300, createdAt: 3 }),
      post({ id: 'same', pokemonId: 'mon-4', cp: 400, createdAt: 4 }),
    ]);
    expect(dupes.map((entry) => `${entry.id}:${entry.pokemonId}`)).toEqual([
      'same:mon-4',
      'new-a:mon-1',
    ]);
  });

  it('upserts by Pokémon, removes and caps the local feed', () => {
    const first = post({ id: 'catchpost:one', pokemonId: 'mon-1', createdAt: NOW });
    const second = post({ id: 'catchpost:two', pokemonId: 'mon-2', createdAt: NOW + 10 });
    const list = withCatchPost(withCatchPost([], first), second);
    expect(list.map((entry) => entry.pokemonId)).toEqual(['mon-2', 'mon-1']);
    const updated = withCatchPost(list, post({ id: 'catchpost:one-new', pokemonId: 'mon-1', cp: 2600, createdAt: NOW + 20 }));
    expect(updated).toHaveLength(2);
    expect(updated[0]?.pokemonId).toBe('mon-1');
    expect(updated[0]?.cp).toBe(2600);
    expect(removeCatchPost(updated, updated[0]!.id)).toHaveLength(1);
    const capped = Array.from({ length: MAX_CATCH_POSTS + 2 }, (_, index) =>
      withCatchPost([], post({ id: `p:${index}`, pokemonId: `m:${index}`, createdAt: index })),
    );
    const feed = capped.reduce((all, entry) => withCatchPost(all, entry[0]!), []);
    expect(feed).toHaveLength(MAX_CATCH_POSTS);
  });
});

describe('catch card SVG', () => {
  it('formats levels without float noise', () => {
    expect(formatLevel(40)).toBe('L20');
    expect(formatLevel(51)).toBe('L25.5');
    expect(formatLevel(1)).toBe('L0.5');
  });

  it('builds card data from a Box Pokémon and from a post', () => {
    const fromOwned = catchCardDataFromOwned({
      mon: owned({ nickname: 'Bud' }),
      form,
      moves,
      trainerName: 'Rosa',
      language: 'en',
    });
    expect(fromOwned).toEqual(
      expect.objectContaining({
        name: 'Bud',
        dex: 3,
        cp: 2500,
        levelText: 'L25.5',
        fastMove: 'Vine Whip',
        chargedMove: 'Frenzy Plant',
        shiny: true,
        shadow: true,
        lucky: true,
      }),
    );
    const unnamed = catchCardDataFromOwned({
      mon: owned({ nickname: null, fastMove: null }),
      form,
      moves,
      trainerName: ' ',
      language: 'ja',
    });
    expect(unnamed.name).toBe('フシギバナ');
    expect(unnamed.fastMove).toBe('');
    expect(unnamed.trainerName).toBe('ローカルトレーナー');
    const fromPost = catchCardDataFromPost(
      post({ nickname: null, purified: true, shadow: false }),
      form,
      moves,
      'en',
    );
    expect(fromPost.name).toBe('Venusaur');
    expect(fromPost.fastMove).toBe('Vine Whip');
    expect(fromPost.purified).toBe(true);
  });

  it('renders a self-contained catch card with flags and escaped names', () => {
    const svg = catchCardSvg({
      name: 'Bud <Leader> & Co',
      dex: 3,
      cp: 2500,
      levelText: 'L25.5',
      ivAtk: 15,
      ivDef: 14,
      ivSta: 13,
      shiny: true,
      shadow: true,
      purified: false,
      lucky: true,
      fastMove: 'Vine Whip',
      chargedMove: 'Frenzy Plant',
      trainerName: 'Rosa & Co',
      language: 'en',
    });
    expect(svg).toContain('width="1200"');
    expect(svg).toContain('CATCH CARD');
    expect(svg).toContain('Bud &lt;Leader&gt; &amp; Co');
    expect(svg).toContain('2500');
    expect(svg).toContain('IV 15/14/13 · 93.3%');
    expect(svg).toContain('L25.5');
    expect(svg).toContain('Shiny · Shadow · Lucky');
    expect(svg).toContain('Fast: Vine Whip');
    expect(svg).toContain('Charged: Frenzy Plant');
    expect(svg).toContain('Trainer: Rosa &amp; Co');
    expect(svg).not.toContain('<script');
    expect(svg).not.toMatch(/href="https?:/);

    const ja = catchCardSvg({
      name: 'フシギバナ',
      dex: 3,
      cp: 2500,
      levelText: 'L25',
      ivAtk: 15,
      ivDef: 15,
      ivSta: 15,
      shiny: false,
      shadow: false,
      purified: false,
      lucky: false,
      fastMove: '',
      chargedMove: '',
      trainerName: 'ローカルトレーナー',
      language: 'ja',
    });
    expect(ja).toContain('捕獲カード');
    expect(ja).toContain('トレーナー: ローカルトレーナー');
    expect(ja).not.toContain('Fast:');
  });
});

describe('settings and cloud backup for v1.1 local data', () => {
  it('defaults the new settings and accepts direct message rooms', () => {
    const defaults = defaultSettings();
    expect(defaults.groups).toEqual([]);
    expect(defaults.catchPosts).toEqual([]);
    expect(defaults.favouriteMarks).toEqual({});
    expect(CHAT_ROOM_KINDS.some((entry) => entry.id === 'dm')).toBe(true);
    expect(roomKindInfo('dm').en).toBe('Direct message');
    const merged = mergeSettings({
      chat: { ...defaults.chat, defaultRoomKind: 'dm' },
      groups: [group()],
      catchPosts: [post()],
      favouriteMarks: { 'mon-1': 'red', 'mon-2': 'pink' as never },
    });
    expect(merged.chat.defaultRoomKind).toBe('dm');
    expect(merged.groups).toEqual([group()]);
    expect(merged.catchPosts).toEqual([post()]);
    expect(merged.favouriteMarks).toEqual({ 'mon-1': 'red' });
    expect(mergeSettings({ groups: 'bad' as never }).groups).toEqual([]);
  });

  it('keeps groups and catch posts out of cloud uploads but keeps marks', () => {
    const current = {
      ...defaultSettings(),
      groups: [group()],
      catchPosts: [post()],
      favouriteMarks: { 'mon-1': 'red' as const },
    };
    const encoded = encodeCloudBackup({
      box: [],
      parties: [],
      settings: current,
      platform: 'web',
      catalogVersion: 'bundle.v1',
      createdAt: NOW,
    });
    expect(encoded.envelope.data.settings.groups).toEqual([]);
    expect(encoded.envelope.data.settings.catchPosts).toEqual([]);
    expect(encoded.envelope.data.settings.favouriteMarks).toEqual({ 'mon-1': 'red' });

    const decoded = decodeCloudBackup(encoded.payload);
    const restored = backupToPortableSnapshot(decoded.data, {
      box: [],
      parties: [],
      settings: current,
    });
    expect(restored.settings.groups).toEqual([group()]);
    expect(restored.settings.catchPosts).toEqual([post()]);
    expect(restored.settings.favouriteMarks).toEqual({ 'mon-1': 'red' });
  });
});
