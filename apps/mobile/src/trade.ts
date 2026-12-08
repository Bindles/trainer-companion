import type { DexEntry } from '@pt/engine';
import { huntVariantLabel, type HuntTarget } from './hunts';

export interface TradeMatch {
  target: HuntTarget;
  entry: DexEntry;
}

function speciesName(entry: DexEntry, language: 'en' | 'ja'): string {
  return language === 'ja' ? entry.nameJa : entry.nameEn;
}

/**
 * The copyable offer is deliberately plain text. It works in a chat, a note or
 * a message to a friend, and it never pretends to know whether the other
 * trainer wants the Pokémon or whether the trade is special.
 */
export function buildTradeMessage(
  matches: readonly TradeMatch[],
  spares: readonly DexEntry[],
  language: 'en' | 'ja',
): string {
  const lookingFor = matches.map(
    (match) => `${huntVariantLabel(match.target.variant, language)} ${speciesName(match.entry, language)}`,
  );
  const forTrade = spares.map((entry) => `${speciesName(entry, language)} ×${entry.spares}`);
  const note =
    language === 'ja'
      ? '端末内の交換メモです。アップロードはしません。ほしのすなと特別交換の条件はゲーム内で確認してください。'
      : 'Local offer only — nothing was uploaded. Check stardust cost and special-trade eligibility in-game.';
  const lfLabel = language === 'ja' ? 'LF（探しているもの）' : 'LF (looking for)';
  const ftLabel = language === 'ja' ? 'FT（交換できるもの）' : 'FT (for trade)';
  return [
    `${lfLabel}: ${lookingFor.length > 0 ? lookingFor.join(', ') : '—'}`,
    `${ftLabel}: ${forTrade.length > 0 ? forTrade.join(', ') : '—'}`,
    note,
  ].join('\n');
}