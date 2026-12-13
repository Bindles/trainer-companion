import { describe, expect, it } from 'vitest';
import {
  MAX_BLOCKED_CODES,
  MAX_REPORTS,
  addReport,
  blockCode,
  blockHandle,
  clearModerationStore,
  clearReports,
  createReport,
  emptyModeration,
  filterLobbiesByBlocked,
  isCodeBlocked,
  isHandleBlocked,
  isLobbyBlocked,
  isMessageHidden,
  normalizeCode,
  normalizeHandle,
  readModeration,
  reportText,
  sanitizeModeration,
  unblockAll,
  writeModeration,
} from '../src/moderation';
import type { ChatMessage, RaidCard } from '../src/chat/types';

const CODE = '123456789012';

function raidCard(overrides: Partial<RaidCard> = {}): RaidCard {
  return {
    kind: 'raid',
    bossName: 'Mega Rayquaza',
    bossFormId: 'rayquaza_mega',
    startsAt: 1,
    slots: 6,
    joined: [],
    note: '',
    partyId: null,
    hostName: 'Rosa',
    trainerCode: CODE,
    ...overrides,
  };
}

function message(overrides: Partial<ChatMessage> = {}): ChatMessage {
  return {
    id: 'm1',
    roomId: 'room:abc123',
    authorId: 'trainer-b',
    authorName: 'Rosa',
    authorHandle: 'Rosa.Trainer',
    authorAccent: 'moss',
    body: 'Lobby code 1234 5678',
    createdAt: 10,
    editedAt: null,
    deletedAt: null,
    replyToId: null,
    reactions: [],
    card: null,
    pinned: false,
    kind: 'text',
    ...overrides,
  };
}

describe('moderation keys', () => {
  it('normalises handles and trainer codes', () => {
    expect(normalizeHandle('  @Rosa.Trainer ')).toBe('rosa.trainer');
    expect(normalizeHandle('local.trainer')).toBe('local.trainer');
    expect(normalizeCode('1234 5678 9012')).toBe(CODE);
    expect(normalizeCode('abc')).toBe('');
  });

  it('blocks a code once and caps the list', () => {
    let state = emptyModeration();
    state = blockCode(state, '1234 5678 9012');
    state = blockCode(state, CODE);
    expect(state.blockedCodes).toEqual([CODE]);
    expect(isCodeBlocked(state, CODE)).toBe(true);
    expect(isCodeBlocked(state, '000000000000')).toBe(false);
  });

  it('never blocks the shared default handle', () => {
    const state = blockHandle(emptyModeration(), 'local.trainer');
    expect(state.blockedHandles).toEqual([]);
    expect(isHandleBlocked(state, 'Local.Trainer')).toBe(false);
  });

  it('caps each block list', () => {
    let state = emptyModeration();
    for (let index = 0; index < MAX_BLOCKED_CODES + 5; index += 1) {
      state = blockCode(state, String(index).padStart(12, '0'));
    }
    expect(state.blockedCodes).toHaveLength(MAX_BLOCKED_CODES);
  });

  it('unblocks everyone but keeps reports', () => {
    let state = blockHandle(emptyModeration(), 'rosa.trainer');
    state = addReport(state, createReport({ kind: 'chat', authorHandle: 'rosa.trainer' }, 100));
    const next = unblockAll(state);
    expect(next.blockedHandles).toEqual([]);
    expect(next.reports).toHaveLength(1);
    expect(clearReports(next).reports).toEqual([]);
  });
});

describe('stored moderation', () => {
  it('sanitises malformed rows and duplicates', () => {
    const state = sanitizeModeration({
      blockedCodes: [CODE, CODE, '123', 42],
      blockedHandles: ['@Rosa.Trainer', 'rosa.trainer', '', 'local.trainer'],
      reports: [
        { id: 'r1', createdAt: 5, kind: 'chat', excerpt: '  hello   there ', roomCode: 'abc123' },
        { id: 'r1', createdAt: 6, kind: 'chat' },
        { id: 'r2', createdAt: 6, kind: 'chat' },
        { id: 'r3', createdAt: 0, kind: 'chat' },
        { id: 'r4', createdAt: 7, kind: 'other' },
      ],
    });
    expect(state.blockedCodes).toEqual([CODE]);
    expect(state.blockedHandles).toEqual(['rosa.trainer']);
    expect(state.reports).toHaveLength(2);
    expect(state.reports[0]).toMatchObject({
      id: 'r1',
      roomCode: 'ABC123',
      excerpt: 'hello there',
    });
  });

  it('caps stored reports', () => {
    let state = emptyModeration();
    for (let index = 0; index < MAX_REPORTS + 3; index += 1) {
      state = addReport(
        state,
        createReport({ kind: 'lobby', authorName: `Host ${index}` }, 1_000 + index),
      );
    }
    expect(state.reports).toHaveLength(MAX_REPORTS);
    expect(state.reports[0]?.authorName).toBe(`Host ${MAX_REPORTS + 2}`);
  });
});

describe('hiding content', () => {
  it('hides a blocked sender from another trainer, not from themselves', () => {
    const state = blockHandle(emptyModeration(), 'rosa.trainer');
    const sent = message();
    expect(isMessageHidden(state, sent, 'trainer-a')).toBe(true);
    expect(isMessageHidden(state, sent, 'trainer-b')).toBe(false);
  });

  it('hides a raid card whose trainer code is blocked', () => {
    const state = blockCode(emptyModeration(), CODE);
    const card = message({ card: raidCard(), authorHandle: 'other' });
    expect(isMessageHidden(state, card, 'trainer-a')).toBe(true);
  });

  it('filters lobbies by code, and by host name when the code is missing', () => {
    const state = blockCode(emptyModeration(), CODE);
    const byCode = { card: raidCard(), roomCode: 'ABC123', messageId: 'a', createdAt: 1 };
    const byName = { card: raidCard({ trainerCode: null, hostName: 'Rosa' }), roomCode: 'DEF456', messageId: 'b', createdAt: 1 };
    const other = { card: raidCard({ trainerCode: '000000000000', hostName: 'Misty' }), roomCode: 'GHI789', messageId: 'c', createdAt: 1 };
    expect(isLobbyBlocked(state, byCode.card)).toBe(true);
    expect(isLobbyBlocked(state, byName.card)).toBe(false);
    expect(filterLobbiesByBlocked([byCode, byName, other], state)).toEqual([byName, other]);

    const byHost = blockHandle(emptyModeration(), 'rosa');
    expect(filterLobbiesByBlocked([byCode, byName, other], byHost)).toEqual([byCode, other]);
  });
});

describe('report text', () => {
  it('names the room, sender and support address, and says it is not sent', () => {
    const report = createReport(
      {
        kind: 'lobby',
        roomName: 'Team Up board',
        roomCode: 'abc123',
        authorName: 'Rosa',
        authorHandle: '@Rosa.Trainer',
        trainerCode: CODE,
        excerpt: '  Mega   Rayquaza · 4/6  ',
        detail: 'Host did not start the raid.',
      },
      1_000,
    );
    const text = reportText(report);
    expect(text).toContain('Trainer Companion report');
    expect(text).toContain('App version: 1.0.0');
    expect(text).toContain('Room: Team Up board');
    expect(text).toContain('Room code: ABC123');
    expect(text).toContain('Author: Rosa @rosa.trainer');
    expect(text).toContain(`Trainer code: ${CODE}`);
    expect(text).toContain('Excerpt: Mega Rayquaza · 4/6');
    expect(text).toContain('support@trainercompanion.app');
    expect(text).toContain('does not send it automatically');
  });

  it('removes the local block and report record for a device wipe', async () => {
    const report = createReport({ kind: 'chat', roomName: 'Raid Lounge' }, 2_000);
    await writeModeration(addReport(blockCode(emptyModeration(), CODE), report));
    expect((await readModeration()).blockedCodes).toContain(CODE);
    await clearModerationStore();
    expect(await readModeration()).toEqual(emptyModeration());
  });
});
