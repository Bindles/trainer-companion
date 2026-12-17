/**
 * Local-first raid groups. A group is a small circle of trainers from the
 * Trainer Network with a home base and an optional linked chat room. It stays
 * on this device; sharing is an explicit Copy invite or opening the room.
 */
export const MAX_GROUPS = 12;
export const MAX_GROUP_MEMBERS = 20;

export interface RaidGroup {
  id: string;
  name: string;
  homeBase: string;
  note: string;
  /** 12-digit trainer codes picked from the local circle. */
  memberCodes: string[];
  roomId: string | null;
  roomCode: string | null;
  createdAt: number;
  updatedAt: number;
}

function text(value: unknown, max: number): string {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

function sanitizeMemberCodes(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const codes: string[] = [];
  for (const entry of value) {
    const code = String(entry ?? '').replace(/\D/g, '');
    if (code.length !== 12 || seen.has(code)) continue;
    seen.add(code);
    codes.push(code);
    if (codes.length >= MAX_GROUP_MEMBERS) break;
  }
  return codes;
}

/** Imported rows are untrusted: drop bad rows, clamp fields and cap the list. */
export function sanitizeGroups(value: unknown): RaidGroup[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const groups: RaidGroup[] = [];
  for (const entry of value) {
    if (!entry || typeof entry !== 'object') continue;
    const record = entry as Record<string, unknown>;
    const id = text(record.id, 80);
    const name = text(record.name, 40);
    const homeBase = text(record.homeBase, 60);
    if (!id || !name || !homeBase || seen.has(id)) continue;
    seen.add(id);
    const createdAt = Number(record.createdAt) || 0;
    const updatedAt = Number(record.updatedAt) || createdAt;
    groups.push({
      id,
      name,
      homeBase,
      note: text(record.note, 120),
      memberCodes: sanitizeMemberCodes(record.memberCodes),
      roomId: text(record.roomId, 120) || null,
      roomCode: text(record.roomCode, 12).toUpperCase() || null,
      createdAt,
      updatedAt,
    });
    if (groups.length >= MAX_GROUPS) break;
  }
  return groups.sort((a, b) => b.updatedAt - a.updatedAt);
}

export function withGroup(groups: RaidGroup[], group: RaidGroup): RaidGroup[] {
  return [group, ...groups.filter((entry) => entry.id !== group.id)].slice(0, MAX_GROUPS);
}

export function updateGroup(groups: RaidGroup[], id: string, patch: Partial<RaidGroup>): RaidGroup[] {
  return groups.map((entry) =>
    entry.id === id ? { ...entry, ...patch, updatedAt: patch.updatedAt ?? Date.now() } : entry,
  );
}

export function groupMemberNames(
  group: RaidGroup,
  friends: Array<{ name: string; trainerCode: string }>,
): string[] {
  const byCode = new Map(friends.map((friend) => [friend.trainerCode, friend.name]));
  return group.memberCodes.map((code) => byCode.get(code)).filter((name): name is string => Boolean(name));
}

export function groupInvite(
  group: RaidGroup,
  hostName: string,
  memberNames: string[],
  labels: {
    group: string;
    base: string;
    host: string;
    note: string;
    members: string;
    room: string;
    join?: string;
  },
): string {
  return [
    `${labels.group}: ${group.name}`,
    `${labels.base}: ${group.homeBase}`,
    `${labels.host}: ${hostName}`,
    group.note ? `${labels.note}: ${group.note}` : '',
    memberNames.length > 0 ? `${labels.members}: ${memberNames.join(', ')}` : '',
    group.roomCode ? `${labels.room}: ${group.roomCode}` : '',
    group.roomCode && labels.join ? labels.join : '',
  ]
    .filter((line, index, lines) => Boolean(line) && lines.indexOf(line) === index)
    .join('\n');
}
