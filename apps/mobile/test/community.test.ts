import { describe, expect, it } from 'vitest';
import { createRaidCard, isRelayedMessage } from '../src/chat/flows';
import type { ChatMessage, RaidCard } from '../src/chat/types';
import { mergeSettings } from '../src/settings';
import { backupToPortableSnapshot, portableCloudSettings, type CloudBackupData } from '../src/cloud/backup';
import {
  MAX_MEETUPS,
  meetupInvite,
  meetupState,
  nextMeetup,
  parseMeetupStart,
  pastMeetups,
  sanitizeMeetups,
  upcomingMeetups,
  withMeetup,
  type Meetup,
} from '../src/meetups';
import { openTeamUpLobbies, ownedTeamUpListings, TEAM_UP_TTL_MS, teamUpCard } from '../src/teamUp';

const NOW = Date.UTC(2026, 11, 8, 12);
const MINUTE = 60_000;

function meetup(overrides: Partial<Meetup> = {}): Meetup {
  return {
    id: 'meetup:one',
    title: 'Saturday Safari',
    place: 'City Park',
    startsAt: NOW + 2 * 60 * MINUTE,
    durationMinutes: 60,
    capacity: 20,
    note: 'Bring water',
    hostName: 'Rosa',
    rsvp: 'yes',
    roomId: null,
    roomCode: null,
    createdAt: NOW,
    reminderAt: null,
    ...overrides,
  };
}

function message(id: string, card: RaidCard, createdAt = NOW, roomId = 'room:code-teamup'): ChatMessage {
  return {
    id,
    roomId,
    authorId: 'host',
    authorName: 'Host',
    authorHandle: 'host',
    authorAccent: 'moss',
    body: '',
    createdAt,
    editedAt: null,
    deletedAt: null,
    replyToId: null,
    reactions: [],
    card,
    pinned: false,
    kind: 'text',
  };
}

function raid(overrides: Partial<RaidCard> = {}): RaidCard {
  return {
    ...createRaidCard({
      bossName: 'Mewtwo',
      slots: 5,
      startInMinutes: 10,
      now: NOW,
      hostName: 'Rosa',
      trainerCode: '123456789012',
      remote: true,
    }),
    ...overrides,
  };
}

describe('meetups', () => {
  it('parses a real local date and rejects rolled or malformed ones', () => {
    const value = parseMeetupStart('2026-12-13', '18:30');
    expect(value).not.toBeNull();
    expect(new Date(value!).getHours()).toBe(18);
    expect(new Date(value!).getMinutes()).toBe(30);
    expect(parseMeetupStart('2026-02-31', '10:00')).toBeNull();
    expect(parseMeetupStart('2026-12-13', '25:00')).toBeNull();
    expect(parseMeetupStart('13/12/2026', '10:00')).toBeNull();
  });

  it('sorts upcoming and past plans around the clock', () => {
    const live = meetup({ id: 'live', startsAt: NOW - 10 * MINUTE });
    const next = meetup({ id: 'next', startsAt: NOW + 30 * MINUTE });
    const later = meetup({ id: 'later', startsAt: NOW + 3 * 60 * MINUTE });
    const old = meetup({ id: 'old', startsAt: NOW - 4 * 60 * MINUTE });
    const list = [later, old, next, live];
    expect(upcomingMeetups(list, NOW).map((entry) => entry.id)).toEqual(['live', 'next', 'later']);
    expect(pastMeetups(list, NOW).map((entry) => entry.id)).toEqual(['old']);
    expect(nextMeetup(list, NOW)?.id).toBe('live');
    expect(meetupState(live, NOW)).toBe('live');
    expect(meetupState(old, NOW)).toBe('past');
  });

  it('sanitises imported plans, caps the board and keeps one row per id', () => {
    const rows = sanitizeMeetups([
      { ...meetup(), id: 'a', durationMinutes: 999, capacity: 500, note: 'x'.repeat(400) },
      { ...meetup(), id: 'a', title: 'Duplicated' },
      { ...meetup(), id: 'b', title: '' },
      { ...meetup(), id: 'c', startsAt: 'later' },
      { ...meetup(), id: 'd', rsvp: 'sometimes' },
    ]);
    expect(rows).toHaveLength(2);
    expect(rows[0]?.id).toBe('a');
    expect(rows[0]?.durationMinutes).toBe(60);
    expect(rows[0]?.capacity).toBe(200);
    expect(rows[0]?.note).toHaveLength(160);
    expect(rows[1]?.rsvp).toBe('yes');
    expect(sanitizeMeetups(null)).toEqual([]);
    expect(withMeetup(Array.from({ length: MAX_MEETUPS }, (_, index) => meetup({ id: `m${index}` })), meetup({ id: 'new' })))
      .toHaveLength(MAX_MEETUPS);
  });

  it('builds a shareable invite with the room code and no empty lines', () => {
    const text = meetupInvite(meetup({ roomCode: 'ABC123' }), 'Sat 13 Dec, 18:00', {
      title: 'Meetup',
      host: 'Host',
      room: 'Room code',
      note: 'Note',
      join: 'Open Chat and enter this room code.',
      rsvp: 'RSVP in the app.',
    });
    expect(text).toContain('Meetup: Saturday Safari');
    expect(text).toContain('Room code: ABC123');
    expect(text).toContain('Host: Rosa');
    expect(text).toContain('Open Chat and enter this room code.');
    expect(text.split('\n').every(Boolean)).toBe(true);
    const noRoom = meetupInvite(meetup(), 'Sat 13 Dec, 18:00', {
      title: 'Meetup',
      host: 'Host',
      room: 'Room code',
      note: 'Note',
      join: 'Open Chat and enter this room code.',
      rsvp: 'RSVP in the app.',
    });
    expect(noRoom).not.toContain('Open Chat');
  });

  it('drops the local circle and meetup plans from a cloud snapshot', () => {
    const merged = mergeSettings({
      social: { friends: [{ id: 'f1', name: 'Rosa', trainerCode: '123456789012', team: 'valor', note: '', addedAt: 1, lastRoomId: null, favorite: true }] },
      meetups: [meetup()],
    });
    expect(merged.social.friends[0]?.favorite).toBe(true);
    expect(merged.meetups).toHaveLength(1);
    const portable = portableCloudSettings(merged);
    expect(portable.social.friends).toEqual([]);
    expect(portable.meetups).toEqual([]);
    // A backup must never carry the device's measurement choice.
    expect(portable.metricsOptIn).toBe(false);
    expect(mergeSettings({ social: { friends: [] }, meetups: [] }).meetups).toEqual([]);

    const restored = backupToPortableSnapshot(
      { box: [], parties: [], settings: portable } as CloudBackupData,
      { box: [], parties: [], settings: merged },
    );
    expect(restored.settings.meetups).toHaveLength(1);
    expect(restored.settings.social.friends).toHaveLength(1);
  });
});

describe('Team Up board', () => {
  it('lists only open, recent, joinable lobbies with a room code', () => {
    const board = [
      message('open', raid({ roomCode: 'ABC123' }), NOW),
      message('old', raid({ roomCode: 'OLD123', startsAt: NOW - 40 * MINUTE }), NOW),
      message('full', raid({ roomCode: 'FULL12', slots: 1, joined: ['a'], members: [{ id: 'a', name: 'A', ready: true }] }), NOW),
      message('done', raid({ roomCode: 'DONE12', status: 'done' }), NOW),
      message('nocode', raid(), NOW),
      message('otherroom', raid({ roomCode: 'OTHR12' }), NOW, 'room:other'),
    ];
    expect(openTeamUpLobbies(board, 'room:code-teamup', NOW).map((entry) => entry.roomCode)).toEqual(['ABC123']);
  });

  it('uses the live host card so a completed or full lobby leaves the board', () => {
    const hostRoom = 'room:code-abc123';
    const board = [message('board', raid({ roomCode: 'ABC123' }), NOW)];
    const done = message('done', raid({ roomCode: 'ABC123', status: 'done' }), NOW + 1_000, hostRoom);
    expect(openTeamUpLobbies([...board, done], 'room:code-teamup', NOW + 2_000)).toEqual([]);

    const full = message(
      'full',
      raid({
        roomCode: 'ABC123',
        slots: 1,
        joined: ['a'],
        members: [{ id: 'a', name: 'A', ready: false }],
      }),
      NOW + 1_000,
      hostRoom,
    );
    expect(openTeamUpLobbies([...board, full], 'room:code-teamup', NOW + 2_000)).toEqual([]);
  });

  it('expires a board listing after six hours even if the room stays open', () => {
    const stale = message(
      'stale',
      raid({ roomCode: 'ABC123' }),
      NOW - TEAM_UP_TTL_MS - 1,
    );
    expect(openTeamUpLobbies([stale], 'room:code-teamup', NOW)).toEqual([]);
  });

  it('does not resurrect an older open copy after the newest copy is full', () => {
    const newerFull = message(
      'newer-full',
      raid({
        roomCode: 'ABC123',
        slots: 1,
        joined: ['a'],
        members: [{ id: 'a', name: 'A', ready: false }],
      }),
      NOW,
    );
    const olderOpen = message('older-open', raid({ roomCode: 'ABC123' }), NOW - 10_000);
    expect(openTeamUpLobbies([newerFull, olderOpen], 'room:code-teamup', NOW)).toEqual([]);
  });

  it('drops an older open copy when the host published a completed replacement', () => {
    const completed = message('completed', raid({ roomCode: 'ABC123', status: 'done' }), NOW);
    const open = message('open', raid({ roomCode: 'ABC123' }), NOW - 10_000);
    expect(openTeamUpLobbies([completed, open], 'room:code-teamup', NOW)).toEqual([]);
  });

  it('finds this device’s listings after a reload and keeps the newest copy', () => {
    const mineOld = { ...message('mine-old', raid({ roomCode: 'ABC123' }), NOW - 10_000), authorId: 'local' };
    const mineNew = { ...message('mine-new', raid({ roomCode: 'ABC123' }), NOW), authorId: 'local' };
    const other = { ...message('other', raid({ roomCode: 'OTHR12' }), NOW), authorId: 'remote' };
    expect(ownedTeamUpListings([mineOld, other, mineNew], 'room:code-teamup', 'local')).toEqual([
      expect.objectContaining({ messageId: 'mine-new', roomCode: 'ABC123' }),
    ]);
  });

  it('keeps the newest card per room and respects the limit', () => {
    const board = [
      message('older', raid({ roomCode: 'ABC123', bossName: 'Old boss' }), NOW - 10_000),
      message('newer', raid({ roomCode: 'ABC123', bossName: 'New boss' }), NOW),
      message('b', raid({ roomCode: 'BBB222' }), NOW - 1_000),
      message('c', raid({ roomCode: 'CCC333' }), NOW - 2_000),
    ];
    const lobbies = openTeamUpLobbies(board, 'room:code-teamup', NOW, 2);
    expect(lobbies).toHaveLength(2);
    expect(lobbies[0]?.card.bossName).toBe('New boss');
    expect(openTeamUpLobbies(board, 'room:code-teamup', NOW, 6)).toHaveLength(3);
  });

  it('stamps a copy with the host room code without changing the original', () => {
    const card = raid();
    const stamped = teamUpCard(card, 'abc123');
    expect(stamped.roomCode).toBe('ABC123');
    expect(card.roomCode).toBeUndefined();
  });

  it('accepts a valid room code on the relay and rejects a malformed one', () => {
    const base = message('relay', raid({ roomCode: 'ABC123' }));
    expect(isRelayedMessage(base)).toBe(true);
    expect(isRelayedMessage({ ...base, card: { ...base.card, roomCode: 42 } })).toBe(false);
  });
});
