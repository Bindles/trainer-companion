/**
 * Local community meetups. A meetup is a plan the trainer makes on this
 * device; opening its room is what shares it with other people. RSVP, reminder
 * state and the room link stay local, like the raid circle and hunt board.
 */
export const MAX_MEETUPS = 30;

export type MeetupRsvp = 'yes' | 'maybe' | 'no';

export interface Meetup {
  id: string;
  title: string;
  place: string;
  startsAt: number;
  durationMinutes: number;
  /** 0 means no cap. This is a plan, not a ticketed event. */
  capacity: number;
  note: string;
  hostName: string;
  rsvp: MeetupRsvp;
  roomId: string | null;
  roomCode: string | null;
  createdAt: number;
  reminderAt: number | null;
}

const RSVPS: MeetupRsvp[] = ['yes', 'maybe', 'no'];

export function meetupState(meetup: Meetup, now: number): 'upcoming' | 'live' | 'past' {
  if (meetup.startsAt > now) return 'upcoming';
  return meetupEndsAt(meetup) > now ? 'live' : 'past';
}

export function meetupEndsAt(meetup: Meetup): number {
  return meetup.startsAt + meetup.durationMinutes * 60_000;
}

/** Upcoming first, then live; the next plan is the earliest one still ahead. */
export function upcomingMeetups(meetups: Meetup[], now: number): Meetup[] {
  return meetups
    .filter((meetup) => meetupState(meetup, now) !== 'past')
    .sort((a, b) => a.startsAt - b.startsAt);
}

export function pastMeetups(meetups: Meetup[], now: number): Meetup[] {
  return meetups
    .filter((meetup) => meetupState(meetup, now) === 'past')
    .sort((a, b) => b.startsAt - a.startsAt);
}

export function nextMeetup(meetups: Meetup[], now: number): Meetup | null {
  return upcomingMeetups(meetups, now)[0] ?? null;
}

/**
 * Reads the two fields the planner asks for explicitly. A date that rolls
 * (31 February) or a time out of range returns null instead of silently
 * becoming another day.
 */
export function parseMeetupStart(date: string, time: string): number | null {
  const day = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date.trim());
  const clock = /^(\d{1,2}):(\d{2})$/.exec(time.trim());
  if (!day || !clock) return null;
  const year = Number(day[1]);
  const month = Number(day[2]);
  const dateOfMonth = Number(day[3]);
  const hours = Number(clock[1]);
  const minutes = Number(clock[2]);
  if (month < 1 || month > 12 || dateOfMonth < 1 || dateOfMonth > 31) return null;
  if (hours > 23 || minutes > 59) return null;
  const value = new Date(year, month - 1, dateOfMonth, hours, minutes, 0, 0);
  if (
    value.getFullYear() !== year ||
    value.getMonth() !== month - 1 ||
    value.getDate() !== dateOfMonth ||
    value.getHours() !== hours ||
    value.getMinutes() !== minutes
  ) {
    return null;
  }
  return value.getTime();
}

export function meetupDateParts(ts: number): { date: string; time: string } {
  const value = new Date(ts);
  const date = `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, '0')}-${String(value.getDate()).padStart(2, '0')}`;
  const time = `${String(value.getHours()).padStart(2, '0')}:${String(value.getMinutes()).padStart(2, '0')}`;
  return { date, time };
}

export function meetupInvite(
  meetup: Meetup,
  when: string,
  labels: { title: string; host: string; room: string; note: string; rsvp: string; join?: string },
): string {
  return [
    `${labels.title}: ${meetup.title}`,
    `${when} · ${meetup.place}`,
    `${labels.host}: ${meetup.hostName}`,
    meetup.note ? `${labels.note}: ${meetup.note}` : '',
    meetup.roomCode ? `${labels.room}: ${meetup.roomCode}` : '',
    meetup.roomCode && labels.join ? labels.join : '',
    labels.rsvp,
  ]
    .filter(Boolean)
    .join('\n');
}

function text(value: unknown, max: number): string {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

/**
 * A stored plan is untrusted input after an import or an old build. Codes,
 * room ids and times are rebuilt rather than trusted, malformed rows are
 * dropped, and duplicate ids keep the first (newest) row.
 */
export function sanitizeMeetups(value: unknown): Meetup[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const meetups: Meetup[] = [];
  for (const entry of value) {
    if (!entry || typeof entry !== 'object') continue;
    const record = entry as Record<string, unknown>;
    const id = text(record.id, 80);
    const title = text(record.title, 60);
    const place = text(record.place, 80);
    const startsAt = Number(record.startsAt);
    if (!id || !title || !place || !Number.isFinite(startsAt) || startsAt <= 0 || seen.has(id)) continue;
    const duration = Math.round(Number(record.durationMinutes));
    const capacity = Math.round(Number(record.capacity));
    meetups.push({
      id,
      title,
      place,
      startsAt,
      durationMinutes: [30, 60, 90, 120, 180, 240].includes(duration) ? duration : 60,
      capacity: Number.isFinite(capacity) ? Math.min(200, Math.max(0, capacity)) : 0,
      note: text(record.note, 160),
      hostName: text(record.hostName, 28),
      rsvp: RSVPS.includes(record.rsvp as MeetupRsvp) ? (record.rsvp as MeetupRsvp) : 'yes',
      roomId: text(record.roomId, 120) || null,
      roomCode: text(record.roomCode, 12).toUpperCase() || null,
      createdAt: Number(record.createdAt) || 0,
      reminderAt: Number.isFinite(Number(record.reminderAt)) ? Number(record.reminderAt) : null,
    });
    seen.add(id);
    if (meetups.length >= MAX_MEETUPS) break;
  }
  return meetups.sort((a, b) => a.startsAt - b.startsAt);
}

export function withMeetup(meetups: Meetup[], meetup: Meetup): Meetup[] {
  return [meetup, ...meetups.filter((entry) => entry.id !== meetup.id)]
    .sort((a, b) => a.startsAt - b.startsAt)
    .slice(0, MAX_MEETUPS);
}

export function updateMeetup(meetups: Meetup[], id: string, patch: Partial<Meetup>): Meetup[] {
  return meetups.map((entry) => (entry.id === id ? { ...entry, ...patch } : entry));
}
