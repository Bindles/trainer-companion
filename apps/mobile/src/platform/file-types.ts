/**
 * The share sheet needs two type hints:
 * - `mimeType` sets the Android intent and is the iOS fallback.
 * - `UTI` is the iOS Uniform Type Identifier. `public.svg-image` marks the
 *   card as an SVG, and `com.apple.ical.ics` marks the invite as a calendar
 *   event. iOS maps each UTI to its canonical .svg or .ics suffix.
 *
 * Keep the pair together so a caller cannot pass the calendar MIME with the
 * SVG UTI.
 */
export type ShareFileKind = 'svg' | 'ics';

export const SHARE_FILE_TYPES = {
  svg: {
    mimeType: 'image/svg+xml',
    UTI: 'public.svg-image',
  },
  ics: {
    mimeType: 'text/calendar',
    UTI: 'com.apple.ical.ics',
  },
} as const;
