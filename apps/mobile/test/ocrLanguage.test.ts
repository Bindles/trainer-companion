import { describe, expect, it } from 'vitest';
import { preferredLanguage, scriptCounts } from '../src/ocr/language';

const token = (text: string, confidence = 0.9) => ({ text, confidence });

describe('OCR language detection', () => {
  it('counts kana, kanji and Latin separately', () => {
    const counts = scriptCounts([token('Garchomp ガブリアス 耿鬼 3199')]);
    expect(counts.kana).toBeGreaterThan(0);
    expect(counts.cjk).toBeGreaterThan(0);
    expect(counts.latin).toBe(8);
  });

  it('switches to Japanese when an English pass sees kana', () => {
    expect(preferredLanguage('en', [token('CP 3199'), token('ガブリアス')])).toBe('ja');
  });

  it('switches to English when a Japanese pass sees only low-confidence Latin', () => {
    expect(preferredLanguage('ja', [token('Garchomp', 0.62), token('CP 3199', 0.8)])).toBe('en');
  });

  it('does not switch away from a confident Japanese read, or on kanji alone', () => {
    expect(preferredLanguage('ja', [token('ガブリアス', 0.97)])).toBeNull();
    expect(preferredLanguage('ja', [token('耿鬼', 0.9)])).toBeNull();
    expect(preferredLanguage('en', [token('Garchomp', 0.99)])).toBeNull();
    expect(preferredLanguage('en', [])).toBeNull();
  });
});
