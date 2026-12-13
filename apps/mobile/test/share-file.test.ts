import { beforeEach, describe, expect, it, vi } from 'vitest';

const native = vi.hoisted(() => ({
  write: vi.fn(async (_contents: string) => undefined),
  shareAsync: vi.fn(async (_uri: string, _options: Record<string, unknown>) => undefined),
  available: { value: true },
  platform: { OS: 'ios' },
}));

vi.mock('react-native', () => ({ Platform: native.platform }));

vi.mock('expo-file-system', () => ({
  Paths: { cache: '/cache' },
  File: class {
    readonly uri: string;

    constructor(_directory: string, filename: string) {
      this.uri = `file:///cache/${filename}`;
    }

    write = native.write;
  },
}));

vi.mock('expo-sharing', () => ({
  isAvailableAsync: async () => native.available.value,
  shareAsync: native.shareAsync,
}));

import { shareFile } from '../src/platform/share-file.native';

describe('native share file types', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    native.available.value = true;
    native.platform.OS = 'ios';
  });

  it('gives iOS an extensionless name and the calendar UTI for an .ics invite', async () => {
    const ics = 'BEGIN:VCALENDAR\r\nEND:VCALENDAR\r\n';
    const filename = 'meetup-2026-12-13.ics';

    expect(await shareFile(filename, ics, 'ics')).toBe(true);

    expect(native.write).toHaveBeenCalledWith(ics);
    expect(native.shareAsync).toHaveBeenCalledWith('file:///cache/meetup-2026-12-13', {
      mimeType: 'text/calendar',
      UTI: 'com.apple.ical.ics',
      dialogTitle: filename,
    });
  });

  it('gives iOS an extensionless name and the SVG UTI for a card', async () => {
    const svg = '<svg xmlns="http://www.w3.org/2000/svg"></svg>';
    const filename = 'trainer-card.svg';

    expect(await shareFile(filename, svg, 'svg')).toBe(true);

    expect(native.shareAsync).toHaveBeenCalledWith('file:///cache/trainer-card', {
      mimeType: 'image/svg+xml',
      UTI: 'public.svg-image',
      dialogTitle: filename,
    });
  });

  it('keeps the suffix and MIME type on Android', async () => {
    native.platform.OS = 'android';
    const filename = 'meetup-2026-12-13.ics';

    expect(await shareFile(filename, 'BEGIN:VCALENDAR', 'ics')).toBe(true);

    expect(native.shareAsync).toHaveBeenCalledWith(`file:///cache/${filename}`, {
      mimeType: 'text/calendar',
      UTI: 'com.apple.ical.ics',
      dialogTitle: filename,
    });
  });

  it('returns false without writing when the share sheet is unavailable', async () => {
    native.available.value = false;

    expect(await shareFile('meetup.ics', 'BEGIN:VCALENDAR', 'ics')).toBe(false);
    expect(native.write).not.toHaveBeenCalled();
    expect(native.shareAsync).not.toHaveBeenCalled();
  });

  it('returns false when the native write throws, so the caller can use text', async () => {
    native.write.mockRejectedValueOnce(new Error('cache is full'));

    expect(await shareFile('meetup.ics', 'BEGIN:VCALENDAR', 'ics')).toBe(false);
    expect(native.shareAsync).not.toHaveBeenCalled();
  });
});
