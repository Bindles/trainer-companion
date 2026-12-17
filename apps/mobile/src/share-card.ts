import type { Form, Move, OwnedPokemon } from '@pt/engine';
import type { Meetup } from './meetups';
import type { TeamId, TrainerIdentitySettings } from './settings';
import type { CatchPost } from './catch-posts';
import { typeName } from './theme';

/**
 * Relay-free sharing. A card is a self-contained SVG and a meetup also has an
 * .ics file, so both can leave the app through the OS share sheet or a file
 * download. Nothing here reads the network, the clock or storage except the
 * explicit `now` argument.
 */

const WIDTH = 1200;
const HEIGHT = 630;
const FONT = "system-ui, -apple-system, 'Segoe UI', 'Hiragino Sans', 'Noto Sans JP', sans-serif";

const TEAMS: Record<TeamId, { en: string; ja: string; color: string }> = {
  mystic: { en: 'Mystic', ja: 'ミスティック', color: '#4C8FD1' },
  valor: { en: 'Valor', ja: 'ヴァーラー', color: '#D4574A' },
  instinct: { en: 'Instinct', ja: 'インスティンクト', color: '#D8A21E' },
  none: { en: 'No team', ja: 'チームなし', color: '#78F0C2' },
};

export function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function chunkByChars(word: string, limit: number): string[] {
  const chars = Array.from(word);
  const chunks: string[] = [];
  for (let index = 0; index < chars.length; index += limit) {
    chunks.push(chars.slice(index, index + limit).join(''));
  }
  return chunks;
}

/**
 * Word-wraps for an SVG text block. Japanese has no spaces, so a word longer
 * than the limit is hard-wrapped by code point. The last line gets an ellipsis
 * when the input did not fit; the caller decides how many lines the card has.
 */
export function wrapText(value: string, maxChars: number, maxLines = 3): string[] {
  const limit = Math.max(1, Math.floor(maxChars));
  const text = value.replace(/\s+/g, ' ').trim();
  if (!text) return [];
  const lines: string[] = [];
  let line = '';
  const flush = () => {
    if (line) lines.push(line);
    line = '';
  };
  for (const word of text.split(' ')) {
    if (word.length > limit) {
      flush();
      for (const chunk of chunkByChars(word, limit)) lines.push(chunk);
      continue;
    }
    const next = line ? `${line} ${word}` : word;
    if (next.length <= limit) {
      line = next;
    } else {
      flush();
      line = word;
    }
  }
  flush();
  const clipped = lines.slice(0, maxLines);
  if (lines.length > maxLines && clipped.length > 0) {
    const last = clipped[clipped.length - 1]!;
    clipped[clipped.length - 1] = `${last.slice(0, Math.max(1, limit - 1))}…`;
  }
  return clipped;
}

function svgText(
  x: number,
  y: number,
  size: number,
  fill: string,
  value: string,
  options: {
    weight?: number;
    anchor?: 'start' | 'middle' | 'end';
    letterSpacing?: number;
    opacity?: number;
  } = {},
): string {
  const weight = options.weight ?? 400;
  const anchor = options.anchor ? ` text-anchor="${options.anchor}"` : '';
  const spacing = options.letterSpacing ? ` letter-spacing="${options.letterSpacing}"` : '';
  const opacity = options.opacity !== undefined ? ` opacity="${options.opacity}"` : '';
  return `<text x="${x}" y="${y}" font-family="${FONT}" font-size="${size}" font-weight="${weight}" fill="${fill}"${anchor}${spacing}${opacity}>${escapeXml(value)}</text>`;
}

function teamInfo(team: TeamId) {
  return TEAMS[team] ?? TEAMS.none;
}

function formatCode(code: string): string {
  return code.replace(/(\d{4})(?=\d)/g, '$1 ');
}

function cardFrame(accent: string, label: string, title: string, body: string[]): string {
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}" role="img" aria-label="${escapeXml(title)}">`,
    `<title>${escapeXml(title)}</title>`,
    `<rect width="${WIDTH}" height="${HEIGHT}" fill="#0A1F19"/>`,
    `<rect x="0" y="0" width="16" height="${HEIGHT}" fill="${accent}"/>`,
    `<circle cx="1040" cy="86" r="220" fill="${accent}" opacity="0.10"/>`,
    `<circle cx="1128" cy="558" r="150" fill="#78F0C2" opacity="0.06"/>`,
    svgText(64, 88, 20, '#78F0C2', label, { weight: 700, letterSpacing: 3 }),
    svgText(1136, 88, 18, '#4B8F78', 'TRAINER COMPANION', { weight: 700, anchor: 'end', letterSpacing: 2 }),
    ...body,
    `<line x1="64" y1="588" x2="1136" y2="588" stroke="#1E4A3B" stroke-width="1"/>`,
    svgText(64, 616, 18, '#9BBAB0', 'Unofficial fan tool · not affiliated with Niantic.'),
    '</svg>',
  ].join('');
}

export function trainerCardSvg(
  profile: TrainerIdentitySettings,
  language: 'en' | 'ja',
): string {
  const team = teamInfo(profile.team);
  const name = profile.displayName.trim() || (language === 'ja' ? 'ローカルトレーナー' : 'Local Trainer');
  const code = profile.trainerCode.replace(/\D/g, '').slice(0, 12);
  const meta = language === 'ja'
    ? `レベル${profile.level} · ${team.ja} · ${typeName(language, profile.favouriteType)}`
    : `Level ${profile.level} · ${team.en} · ${typeName(language, profile.favouriteType)}`;
  const nameLines = wrapText(name, 20, 2);
  const bioLines = wrapText(profile.bio, 52, 2);
  const initial = Array.from(name)[0] ?? 'T';
  const body: string[] = [
    `<circle cx="118" cy="214" r="62" fill="${team.color}" opacity="0.18"/>`,
    `<circle cx="118" cy="214" r="62" fill="none" stroke="${team.color}" stroke-width="3"/>`,
    svgText(118, 246, 58, team.color, initial, { weight: 800, anchor: 'middle' }),
    svgText(214, 176, 18, '#9BBAB0', language === 'ja' ? 'トレーナー' : 'TRAINER', {
      weight: 700,
      letterSpacing: 2,
    }),
  ];
  nameLines.forEach((line, index) => {
    body.push(svgText(214, 222 + index * 46, 46, '#F3FFF9', line, { weight: 800 }));
  });
  body.push(svgText(214, 312, 24, '#9BBAB0', meta));
  body.push(`<line x1="64" y1="352" x2="1136" y2="352" stroke="#1E4A3B" stroke-width="1"/>`);
  body.push(svgText(64, 402, 18, '#4B8F78', language === 'ja' ? 'トレーナーコード' : 'TRAINER CODE', {
    weight: 700,
    letterSpacing: 2,
  }));
  body.push(
    code.length === 12
      ? svgText(64, 456, 44, team.color, formatCode(code), { weight: 700, letterSpacing: 2 })
      : svgText(64, 456, 26, '#9BBAB0', language === 'ja' ? 'コードは未設定です' : 'No trainer code yet'),
  );
  bioLines.forEach((line, index) => {
    body.push(svgText(64, 512 + index * 34, 24, '#9BBAB0', line));
  });
  body.push(
    svgText(1018, 430, 24, team.color, language === 'ja' ? '一緒にレイドしよう' : 'Let’s raid together', {
      anchor: 'middle',
      weight: 700,
    }),
    svgText(1018, 464, 18, '#9BBAB0', language === 'ja' ? 'Pokémon GOでコードを入力' : 'Paste the code in Pokémon GO', {
      anchor: 'middle',
    }),
  );
  return cardFrame(team.color, language === 'ja' ? 'トレーナーカード' : 'TRAINER CARD', `${name} · Trainer Companion`, body);
}

export function meetupCardSvg(
  meetup: Meetup,
  whenText: string,
  language: 'en' | 'ja',
): string {
  const titleLines = wrapText(meetup.title, 30, 2);
  const noteLines = wrapText(meetup.note, 76, 2);
  const placeLine = wrapText(meetup.place, 52, 1)[0] ?? '';
  const room = meetup.roomCode ? meetup.roomCode.toUpperCase() : '';
  const body: string[] = [];
  titleLines.forEach((line, index) => {
    body.push(svgText(64, 176 + index * 56, 54, '#F3FFF9', line, { weight: 800 }));
  });
  // The title can take one or two lines, so every block below it moves down.
  // The divider never rises above 370, keeping the footer clear at 588.
  const metaY = 176 + titleLines.length * 56 + 28;
  const placeY = metaY + 44;
  const dividerY = Math.max(370, placeY + 34);
  body.push(svgText(64, metaY, 28, '#78F0C2', whenText, { weight: 600 }));
  body.push(svgText(64, placeY, 26, '#9BBAB0', placeLine));
  body.push(`<line x1="64" y1="${dividerY}" x2="1136" y2="${dividerY}" stroke="#1E4A3B" stroke-width="1"/>`);
  body.push(
    svgText(64, dividerY + 50, 24, '#9BBAB0', `${language === 'ja' ? 'ホスト' : 'Host'}: ${meetup.hostName || (language === 'ja' ? 'ローカルトレーナー' : 'Local Trainer')}`),
  );
  if (room) {
    body.push(
      svgText(64, dividerY + 94, 24, '#78F0C2', `${language === 'ja' ? 'ルームコード' : 'Room code'}: ${room}`, {
        weight: 700,
      }),
    );
  } else {
    body.push(svgText(64, dividerY + 94, 22, '#4B8F78', language === 'ja' ? 'ルームはまだ開いていません' : 'No room opened yet'));
  }
  noteLines.forEach((line, index) => {
    body.push(svgText(64, dividerY + 140 + index * 30, 22, '#9BBAB0', line));
  });
  return cardFrame('#78F0C2', language === 'ja' ? 'ミートアップ' : 'MEETUP', `${meetup.title} · Trainer Companion`, body);
}

export interface CatchCardData {
  name: string;
  dex: number;
  cp: number;
  levelText: string;
  ivAtk: number;
  ivDef: number;
  ivSta: number;
  shiny: boolean;
  shadow: boolean;
  purified: boolean;
  lucky: boolean;
  fastMove: string;
  chargedMove: string;
  trainerName: string;
  language: 'en' | 'ja';
}

/** Format a level from its doubled integer (levelX2) without float noise. */
export function formatLevel(levelX2: number): string {
  const whole = Math.floor(levelX2 / 2);
  return levelX2 % 2 === 0 ? `L${whole}` : `L${whole}.5`;
}

function catchFlagLabels(data: CatchCardData): string[] {
  const ja = data.language === 'ja';
  return [
    data.shiny ? (ja ? '色違い' : 'Shiny') : '',
    data.shadow ? (ja ? 'シャドウ' : 'Shadow') : '',
    data.purified ? (ja ? 'リトレーン' : 'Purified') : '',
    data.lucky ? (ja ? 'キラ' : 'Lucky') : '',
  ].filter(Boolean);
}

function pokemonDisplayName(form: Form, language: 'en' | 'ja'): string {
  return language === 'ja' ? form.nameJa : form.nameEn;
}

function moveLabel(id: string | null, moves: Map<string, Move>): string {
  if (!id) return '';
  return moves.get(id)?.name ?? id;
}

export function catchCardDataFromOwned(input: {
  mon: OwnedPokemon;
  form: Form;
  moves: Map<string, Move>;
  trainerName: string;
  language: 'en' | 'ja';
}): CatchCardData {
  const { mon, form } = input;
  return {
    name: mon.nickname || pokemonDisplayName(form, input.language),
    dex: form.dex,
    cp: mon.cp,
    levelText: formatLevel(mon.levelX2),
    ivAtk: mon.ivAtk,
    ivDef: mon.ivDef,
    ivSta: mon.ivSta,
    shiny: mon.flags.shiny === true,
    shadow: mon.flags.shadow === true,
    purified: mon.flags.purified === true,
    lucky: mon.flags.lucky === true,
    fastMove: moveLabel(mon.fastMove, input.moves),
    chargedMove: moveLabel(mon.chargedMove, input.moves),
    trainerName: input.trainerName.trim() || (input.language === 'ja' ? 'ローカルトレーナー' : 'Local Trainer'),
    language: input.language,
  };
}

export function catchCardDataFromPost(
  post: CatchPost,
  form: Form,
  moves: Map<string, Move>,
  language: 'en' | 'ja',
): CatchCardData {
  return {
    name: post.nickname || pokemonDisplayName(form, language),
    dex: form.dex,
    cp: post.cp,
    levelText: formatLevel(post.levelX2),
    ivAtk: post.ivAtk,
    ivDef: post.ivDef,
    ivSta: post.ivSta,
    shiny: post.shiny,
    shadow: post.shadow,
    purified: post.purified,
    lucky: post.lucky,
    fastMove: moveLabel(post.fastMove, moves),
    chargedMove: moveLabel(post.chargedMove, moves),
    trainerName: post.trainerName || (language === 'ja' ? 'ローカルトレーナー' : 'Local Trainer'),
    language,
  };
}

export function catchCardSvg(data: CatchCardData): string {
  const ja = data.language === 'ja';
  const nameLines = wrapText(data.name, ja ? 11 : 17, 2);
  const ivTotal = data.ivAtk + data.ivDef + data.ivSta;
  const ivPercent = ((ivTotal / 45) * 100).toFixed(1);
  const flags = catchFlagLabels(data);
  const body: string[] = [];
  nameLines.forEach((line, index) => {
    body.push(svgText(64, 184 + index * 56, 52, '#F3FFF9', line, { weight: 800 }));
  });
  // The CP block sits on the right so a two-line name never collides with it.
  body.push(svgText(1136, 218, 86, '#78F0C2', String(data.cp), { anchor: 'end', weight: 800 }));
  body.push(svgText(1136, 256, 20, '#4B8F78', 'CP', { anchor: 'end', weight: 700, letterSpacing: 2 }));
  body.push(`<line x1="64" y1="292" x2="1136" y2="292" stroke="#1E4A3B" stroke-width="1"/>`);
  body.push(
    svgText(
      64,
      344,
      26,
      '#F3FFF9',
      `IV ${data.ivAtk}/${data.ivDef}/${data.ivSta} · ${ivPercent}% · ${data.levelText} · #${data.dex}`,
      { weight: 700 },
    ),
  );
  if (flags.length > 0) {
    body.push(svgText(64, 390, 24, '#78F0C2', flags.join(' · '), { weight: 700 }));
  }
  if (data.fastMove) {
    body.push(svgText(64, 442, 24, '#9BBAB0', `${ja ? 'ノーマル' : 'Fast'}: ${data.fastMove}`));
  }
  if (data.chargedMove) {
    body.push(svgText(64, 482, 24, '#9BBAB0', `${ja ? 'スペシャル' : 'Charged'}: ${data.chargedMove}`));
  }
  body.push(svgText(64, 538, 22, '#4B8F78', `${ja ? 'トレーナー' : 'Trainer'}: ${data.trainerName}`));
  return cardFrame('#78F0C2', ja ? '捕獲カード' : 'CATCH CARD', `${data.name} · Trainer Companion`, body);
}

function icsEscape(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\r\n|\r|\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

function icsDate(timestamp: number): string {
  const value = new Date(timestamp);
  const pad = (part: number) => String(part).padStart(2, '0');
  return `${value.getUTCFullYear()}${pad(value.getUTCMonth() + 1)}${pad(value.getUTCDate())}T${pad(value.getUTCHours())}${pad(value.getUTCMinutes())}${pad(value.getUTCSeconds())}Z`;
}

/** UTF-8 length of one code point, without TextEncoder (Hermes-safe). */
function utf8Length(char: string): number {
  const code = char.codePointAt(0) ?? 0;
  if (code <= 0x7f) return 1;
  if (code <= 0x7ff) return 2;
  if (code <= 0xffff) return 3;
  return 4;
}

/**
 * RFC 5545 folding: no physical line is longer than 75 octets, and a folded
 * continuation starts with one space. Iterating code points keeps a surrogate
 * pair together.
 */
function foldLine(line: string): string[] {
  const parts: string[] = [];
  let current = '';
  let bytes = 0;
  for (const char of Array.from(line)) {
    const length = utf8Length(char);
    const limit = parts.length === 0 ? 75 : 74;
    if (bytes + length > limit && current) {
      parts.push(current);
      current = '';
      bytes = 0;
    }
    current += char;
    bytes += length;
  }
  parts.push(current);
  return parts.map((part, index) => (index === 0 ? part : ` ${part}`));
}

export function meetupIcs(meetup: Meetup, now: number = Date.now()): string {
  const end = meetup.startsAt + Math.max(1, meetup.durationMinutes) * 60_000;
  const description = [
    meetup.note,
    meetup.roomCode ? `Room code: ${meetup.roomCode}` : '',
    'Planned in Trainer Companion. Unofficial fan tool.',
  ]
    .filter(Boolean)
    .join('\n');
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Trainer Companion//Meetups//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${icsEscape(meetup.id)}@trainercompanion.app`,
    `DTSTAMP:${icsDate(now)}`,
    `DTSTART:${icsDate(meetup.startsAt)}`,
    `DTEND:${icsDate(end)}`,
    `SUMMARY:${icsEscape(meetup.title)}`,
    `LOCATION:${icsEscape(meetup.place)}`,
    `DESCRIPTION:${icsEscape(description)}`,
    'STATUS:CONFIRMED',
    'END:VEVENT',
    'END:VCALENDAR',
  ];
  return `${lines.flatMap(foldLine).join('\r\n')}\r\n`;
}
