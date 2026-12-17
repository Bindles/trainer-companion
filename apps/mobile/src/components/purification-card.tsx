import React from 'react';
import { View } from 'react-native';
import {
  formatLevel,
  ivPercent,
  purificationPreview,
  type Form,
  type Ivs,
  type OwnedPokemon,
} from '@pt/engine';
import { useApp } from '../store';
import { Card, Metric, Text } from './ui';
import { colors, spacing } from '../theme';

/**
 * Poke Genie's purification simulator answers what a Shadow Pokémon becomes
 * before the trainer spends Stardust: IVs gain 2 each (capped at 15), a low
 * level rises to trainer level (up to 25), CP follows the same CP maths, and
 * Frustration becomes Return. The game shows the exact purify cost.
 */
export function PurificationCard({
  form,
  source,
  ivs,
  trainerLevel,
}: {
  form: Form;
  source: OwnedPokemon;
  ivs: Ivs;
  trainerLevel: number;
}) {
  const { tr } = useApp();
  const preview = purificationPreview({ form, ivs, levelX2: source.levelX2, trainerLevel });
  const afterPct = ivPercent(preview.ivs).toFixed(1);
  return (
    <Card style={{ borderColor: colors.info, borderWidth: 1 }}>
      <Text variant="caption" color={colors.info}>{tr('PURIFICATION PREVIEW', 'リトレーン予測')}</Text>
      <Text variant="small">
        {tr(
          `IV ${ivs.atk}/${ivs.def}/${ivs.sta} → ${preview.ivs.atk}/${preview.ivs.def}/${preview.ivs.sta} (${afterPct}%)`,
          `個体値 ${ivs.atk}/${ivs.def}/${ivs.sta} → ${preview.ivs.atk}/${preview.ivs.def}/${preview.ivs.sta}（${afterPct}%）`,
        )}
      </Text>
      <View style={{ flexDirection: 'row', gap: spacing.md }}>
        <Metric label={tr('LEVEL', 'レベル')} value={`L${formatLevel(source.levelX2)} → L${formatLevel(preview.levelX2)}`} />
        <Metric label="CP" value={`${preview.cpBefore} → ${preview.cp}`} />
      </View>
      {preview.levelRaised ? (
        <Text variant="small" color={colors.muted}>
          {tr(
            `Raises it to L${formatLevel(preview.levelX2)}: trainer level, capped at L25.`,
            `L${formatLevel(preview.levelX2)}まで上がります（トレーナーレベル、上限L25）。`,
          )}
        </Text>
      ) : null}
      <Text variant="small" color={colors.muted}>
        {tr(
          'Return replaces Frustration. Power-ups cost 10% less, and the Shadow attack bonus is removed.',
          '「やつあたり」が「お返し」に代わります。強化は10%安くなり、シャドウの攻撃ボーナスはなくなります。',
        )}
      </Text>
      <Text variant="caption" color={colors.faint} style={{ textTransform: 'none' }}>
        {tr(
          'The game shows the Purify Stardust and Candy cost before you confirm. Species costs vary.',
          'リトレーンのすなとアメの必要数は確定前にゲーム内に表示されます。種族によって異なります。',
        )}
      </Text>
    </Card>
  );
}
