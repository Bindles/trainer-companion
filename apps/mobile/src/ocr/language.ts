export type OcrLanguage = 'en' | 'ja';

export interface ScriptCounts {
  kana: number;
  cjk: number;
  latin: number;
  letters: number;
}

const KANA = /[\u3040-\u30ff]/g;
const CJK = /[\u4e00-\u9fff]/g;
const LATIN = /[a-z]/gi;

/** Cheap script census over recognised lines, used to detect a language mismatch. */
export function scriptCounts(tokens: readonly { text: string }[]): ScriptCounts {
  const text = tokens.map((token) => token.text).join(' ');
  const kana = text.match(KANA)?.length ?? 0;
  const cjk = text.match(CJK)?.length ?? 0;
  const latin = text.match(LATIN)?.length ?? 0;
  const letters = text.match(/[\p{L}]/gu)?.length ?? 0;
  return { kana, cjk, latin, letters };
}

/**
 * Pick the other OCR pack only when the first pass proves it read the wrong
 * script. Kana is decisive. A Japanese pack that returns only Latin text at low
 * confidence is probably reading an English screen; kanji alone is ambiguous
 * and deliberately does not trigger a switch.
 */
export function preferredLanguage(
  requested: OcrLanguage,
  tokens: readonly { text: string; confidence: number }[],
): OcrLanguage | null {
  if (tokens.length === 0) return null;
  const { kana, cjk, latin, letters } = scriptCounts(tokens);
  if (requested === 'en' && kana > 0) return 'ja';
  if (requested === 'ja' && kana === 0 && cjk === 0 && latin >= 3 && letters > 0) {
    const average = tokens.reduce((sum, token) => sum + token.confidence, 0) / tokens.length;
    if (average < 0.9) return 'en';
  }
  return null;
}
