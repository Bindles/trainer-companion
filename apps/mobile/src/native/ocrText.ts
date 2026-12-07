export function normalizeOcrText(text: string): string {
  // Low-contrast screen fonts make Tesseract see CP as the euro glyph or GP.
  return text
    .replace(/€\s*P/gi, 'CP')
    .replace(/€\s*(?=\d)/g, '')
    .replace(/\bGP(?=\s*[:：]?\s*\d)/gi, 'CP');
}

export function parseCp(value: string): number | null {
  const text = normalizeOcrText(value);
  const direct = /CP\s*[:：]?\s*([\d,]{1,7})/i.exec(text);
  const bare = /^\s*([\d,]{3,5})\s*$/.exec(text);
  const cp = Number((direct?.[1] ?? bare?.[1] ?? '').replace(/,/g, ''));
  return Number.isInteger(cp) && cp >= 10 && cp <= 10_000 ? cp : null;
}
