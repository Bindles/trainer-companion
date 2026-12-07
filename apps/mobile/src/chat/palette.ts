import type { ChatAccent, ChatPalette } from './types';

export const CHAT_PALETTES: Record<ChatAccent, ChatPalette> = {
  moss: {
    accent: '#1E6B4B',
    soft: '#E2F0E7',
    ink: '#F7FFF9',
  },
  violet: {
    accent: '#6F59B0',
    soft: '#EEE8FF',
    ink: '#FBF9FF',
  },
  gold: {
    accent: '#8A6100',
    soft: '#F8ECD3',
    ink: '#FFFDF5',
  },
  ocean: {
    accent: '#2C5C8A',
    soft: '#E7F0F8',
    ink: '#F7FBFF',
  },
  rose: {
    accent: '#9A3453',
    soft: '#FAE7EC',
    ink: '#FFF8FA',
  },
};

export function chatPalette(accent: ChatAccent): ChatPalette {
  return CHAT_PALETTES[accent] ?? CHAT_PALETTES.moss;
}

export function initialsForName(name: string): string {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? '')
      .join('') || 'TR'
  );
}
