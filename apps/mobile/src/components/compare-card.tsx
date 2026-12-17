import React from 'react';
import { View } from 'react-native';
import type { Form, LeagueId, Move, OwnedPokemon, PvpRank } from '@pt/engine';
import { markFor, type FavouriteMark } from '../favourite-marks';
import { formatLevel } from '../share-card';
import { Button, Card, Text } from './ui';
import { colors, radius, spacing } from '../theme';

function ivTotal(mon: OwnedPokemon): number {
  return mon.ivAtk + mon.ivDef + mon.ivSta;
}

function moveName(id: string | null, moves: Map<string, Move>): string {
  if (!id) return '—';
  return moves.get(id)?.name ?? id;
}

function CompareSide({
  mon,
  other,
  forms,
  moves,
  ranks,
  mark,
  language,
  tr,
}: {
  mon: OwnedPokemon;
  other: OwnedPokemon;
  forms: Map<string, Form>;
  moves: Map<string, Move>;
  ranks: Partial<Record<LeagueId, PvpRank | null>> | null;
  mark: ReturnType<typeof markFor>;
  language: 'en' | 'ja';
  tr: (en: string, ja: string) => string;
}) {
  const form = forms.get(mon.formId);
  const name = mon.nickname || (form ? (language === 'ja' ? form.nameJa : form.nameEn) : mon.formId);
  const mine = ivTotal(mon);
  const theirs = ivTotal(other);
  const better = mine > theirs ? colors.accent : mine < theirs ? colors.danger : colors.muted;
  const flags = [
    mon.flags.shiny ? tr('Shiny', '色違い') : '',
    mon.flags.shadow ? tr('Shadow', 'シャドウ') : '',
    mon.flags.purified ? tr('Purified', 'リトレーン') : '',
    mon.flags.lucky ? tr('Lucky', 'キラ') : '',
  ].filter(Boolean);
  return (
    <View style={{ flex: 1, gap: 6, backgroundColor: colors.surfaceAlt, borderRadius: radius.md, padding: spacing.sm }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        {mark ? (
          <>
            <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: mark.color }} />
            <Text variant="caption" color={colors.muted}>
              {language === 'ja' ? mark.ja : mark.en}
            </Text>
          </>
        ) : null}
        <Text variant="small" style={{ flex: 1, fontWeight: '700' }} numberOfLines={1}>
          {name}
        </Text>
      </View>
      <Text variant="caption" color={colors.accent}>
        CP {mon.cp} · {formatLevel(mon.levelX2)}
      </Text>
      <Text variant="caption" color={better}>
        IV {mon.ivAtk}/{mon.ivDef}/{mon.ivSta} · {((mine / 45) * 100).toFixed(1)}%
      </Text>
      {flags.length > 0 ? <Text variant="caption" color={colors.neonSoft}>{flags.join(' · ')}</Text> : null}
      <Text variant="caption" color={colors.muted} numberOfLines={1}>
        {tr('Fast', 'ノーマル')}: {moveName(mon.fastMove, moves)}
      </Text>
      <Text variant="caption" color={colors.muted} numberOfLines={1}>
        {tr('Charged', 'スペシャル')}: {moveName(mon.chargedMove, moves)}
      </Text>
      {ranks
        ? (['great', 'ultra', 'master'] as const).map((league) => {
            const rank = ranks[league];
            return (
              <Text key={league} variant="caption" color={colors.muted}>
                {league === 'great' ? tr('Great', 'スーパー') : league === 'ultra' ? tr('Ultra', 'ハイパー') : tr('Master', 'マスター')}:{' '}
                {rank ? `#${rank.rank} · ${rank.percentile}%` : '—'}
              </Text>
            );
          })
        : null}
    </View>
  );
}

/** Side-by-side compare card for exactly two selected Box Pokémon. */
export function CompareCard({
  left,
  right,
  forms,
  moves,
  ranksFor,
  marks,
  language,
  tr,
  onClose,
}: {
  left: OwnedPokemon;
  right: OwnedPokemon;
  forms: Map<string, Form>;
  moves: Map<string, Move>;
  ranksFor: (mon: OwnedPokemon) => Partial<Record<LeagueId, PvpRank | null>>;
  marks: Record<string, FavouriteMark>;
  language: 'en' | 'ja';
  tr: (en: string, ja: string) => string;
  onClose?: () => void;
}) {
  return (
    <Card>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <Text variant="caption" color={colors.accent} style={{ flex: 1 }}>
          {tr('COMPARE', '比較')}
        </Text>
        {onClose ? <Button label={tr('Close compare', '比較を閉じる')} onPress={onClose} variant="ghost" /> : null}
      </View>
      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        <CompareSide
          mon={left}
          other={right}
          forms={forms}
          moves={moves}
          ranks={ranksFor(left)}
          mark={markFor(marks, left.id)}
          language={language}
          tr={tr}
        />
        <CompareSide
          mon={right}
          other={left}
          forms={forms}
          moves={moves}
          ranks={ranksFor(right)}
          mark={markFor(marks, right.id)}
          language={language}
          tr={tr}
        />
      </View>
      <Text variant="caption" color={colors.faint} style={{ textTransform: 'none' }}>
        {tr(
          'IV colour shows which catch rolled higher. PvP ranks use each Pokémon’s own best level.',
          'IVの色は捕獲時の個体値が高い方を示します。PvP順位は各ポケモンの最適レベルで計算します。',
        )}
      </Text>
    </Card>
  );
}
