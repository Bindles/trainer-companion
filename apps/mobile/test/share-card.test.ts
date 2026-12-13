import { describe, expect, it } from 'vitest';
import {
  escapeXml,
  meetupCardSvg,
  meetupIcs,
  trainerCardSvg,
  wrapText,
} from '../src/share-card';
import type { Meetup } from '../src/meetups';
import type { TrainerIdentitySettings } from '../src/settings';

const NOW = Date.UTC(2026, 11, 8, 12);

const PROFILE: TrainerIdentitySettings = {
  localId: 'local-test',
  displayName: 'Rosa <Leader>',
  handle: 'rosa',
  trainerCode: '123456789012',
  team: 'valor',
  level: 42,
  bio: 'Raiding, trading & collecting.',
  favouriteType: 'dragon',
  avatarAccent: 'moss',
};

function meetup(overrides: Partial<Meetup> = {}): Meetup {
  return {
    id: 'meetup:one',
    title: 'Saturday Safari & Friends',
    place: 'City Park',
    startsAt: Date.UTC(2026, 11, 13, 9, 30),
    durationMinutes: 90,
    capacity: 20,
    note: 'Bring water',
    hostName: 'Rosa & Co',
    rsvp: 'yes',
    roomId: null,
    roomCode: 'ABC123',
    createdAt: NOW,
    reminderAt: null,
    ...overrides,
  };
}

function utf8Bytes(value: string): number {
  return new TextEncoder().encode(value).length;
}

describe('share cards', () => {
  it('escapes every XML metacharacter', () => {
    expect(escapeXml(`<&>"'`)).toBe('&lt;&amp;&gt;&quot;&apos;');
  });

  it('builds a self-contained trainer card with the code and no live references', () => {
    const card = trainerCardSvg(PROFILE, 'en');
    expect(card).toContain('width="1200"');
    expect(card).toContain('height="630"');
    expect(card).toContain('Rosa &lt;Leader&gt;');
    expect(card).not.toContain('<Rosa');
    expect(card).toContain('1234 5678 9012');
    expect(card).toContain('Level 42 · Valor · dragon');
    expect(card).toContain('Unofficial fan tool');
    expect(card).not.toContain('<script');
    expect(card).not.toContain('foreignObject');
    expect(card).not.toMatch(/href="https?:/);
  });

  it('builds a meetup card with the time, place, host and room code', () => {
    const card = meetupCardSvg(meetup(), 'Sat 13 Dec, 18:00', 'en');
    expect(card).toContain('Saturday Safari &amp; Friends');
    expect(card).toContain('Sat 13 Dec, 18:00');
    expect(card).toContain('City Park');
    expect(card).toContain('Host: Rosa &amp; Co');
    expect(card).toContain('Room code: ABC123');
    const noRoom = meetupCardSvg(meetup({ roomCode: null }), 'Sat 13 Dec, 18:00', 'en');
    expect(noRoom).not.toContain('Room code:');
    expect(noRoom).toContain('No room opened yet');
  });

  it('wraps long text and marks a truncated last line', () => {
    expect(wrapText('', 10)).toEqual([]);
    expect(wrapText('one two three four', 9, 1)[0]?.endsWith('…')).toBe(true);
    expect(wrapText('水'.repeat(25), 10, 2)).toHaveLength(2);
  });
});

describe('meetup .ics', () => {
  it('writes a UTC VEVENT with the meetup duration and escaped text', () => {
    const ics = meetupIcs(meetup({ title: 'Saturday Safari, with Rosa; bring water' }), NOW);
    expect(ics).toContain('BEGIN:VCALENDAR');
    expect(ics).toContain('BEGIN:VEVENT');
    expect(ics).toContain('UID:meetup:one@trainercompanion.app');
    expect(ics).toContain('DTSTAMP:20261208T120000Z');
    expect(ics).toContain('DTSTART:20261213T093000Z');
    expect(ics).toContain('DTEND:20261213T110000Z');
    expect(ics).toContain(String.raw`SUMMARY:Saturday Safari\, with Rosa\; bring water`);
    expect(ics).toContain('LOCATION:City Park');
    expect(ics).toContain('DESCRIPTION:');
    expect(ics.endsWith('\r\n')).toBe(true);
    expect(ics).not.toContain('\n\n');
  });

  it('folds every physical line to 75 octets or less, including Japanese', () => {
    const ics = meetupIcs(
      meetup({
        title: 'みんなでレイド',
        note: '水'.repeat(120),
      }),
      NOW,
    );
    const lines = ics.split('\r\n').filter(Boolean);
    for (const line of lines) {
      expect(utf8Bytes(line)).toBeLessThanOrEqual(75);
    }
    expect(lines.some((line) => line.startsWith(' '))).toBe(true);
  });
});
