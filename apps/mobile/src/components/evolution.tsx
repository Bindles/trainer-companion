import React from 'react';
import { View } from 'react-native';
import {
  cpAtLevel,
  evolutionFamily,
  evolutionTargets,
  evolutionTraits,
  type Form,
  type Ivs,
} from '@pt/engine';
import { useApp } from '../store';
import { PokemonAvatar } from './pokemon';
import { Card, Divider, Text } from './ui';
import { colors, radius, spacing } from '../theme';
import { levelLabel } from '../format';
import { evolutionStepLabel, evolutionTraitsText } from '../evolution-copy';

/**
 * The evolution family for one Dex entry: every branch from the family root,
 * with each step's requirement and the perfect-IV max CP at L40. Current form
 * is marked so the trainer can see where this entry sits.
 */
export function EvolutionTreeCard({ forms, formId }: { forms: readonly Form[]; formId: string }) {
  const { tr, language } = useApp();
  const family = evolutionFamily(forms, formId);
  if (!family) return null;
  const current = family.nodes.find((node) => node.form.id === formId)?.form ?? family.root;
  const traits = evolutionTraits(forms, current);
  const traitsText = evolutionTraitsText(traits, language);
  return (
    <Card>
      <Text variant="caption" color={colors.accent}>{tr('EVOLUTION FAMILY', '進化系統')}</Text>
      {family.nodes.length === 1 ? (
        <Text variant="small" color={colors.muted}>
          {tr('This species does not evolve.', 'この種族は進化しません。')}
        </Text>
      ) : (
        family.nodes.map((node) => {
          const isCurrent = node.form.id === formId;
          const name = language === 'ja' ? node.form.nameJa : node.form.nameEn;
          const maxCp40 = cpAtLevel(node.form, { atk: 15, def: 15, sta: 15 }, 80);
          const requirement = node.step ? evolutionStepLabel(node.step, language) : null;
          return (
            <View
              key={node.form.id}
              style={{
                marginLeft: Math.min(node.depth, 3) * 14,
                paddingLeft: spacing.sm,
                paddingVertical: 5,
                borderLeftWidth: node.depth > 0 ? 2 : 0,
                borderLeftColor: colors.border,
                backgroundColor: isCurrent ? colors.accentSoft : 'transparent',
                borderRadius: radius.sm,
                gap: 2,
              }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                <PokemonAvatar form={node.form} size={30} />
                <View style={{ flex: 1 }}>
                  <Text variant="small" style={{ fontWeight: isCurrent ? '800' : '600' }}>
                    {node.depth > 0 ? '↳ ' : ''}
                    {name}
                    {isCurrent ? ` · ${tr('Current', '現在')}` : ''}
                  </Text>
                  <Text variant="caption" color={colors.muted} style={{ textTransform: 'none' }}>
                    CP L40 {maxCp40}
                  </Text>
                </View>
              </View>
              {requirement ? (
                <Text variant="caption" color={colors.muted} style={{ textTransform: 'none' }}>
                  {requirement}
                </Text>
              ) : null}
            </View>
          );
        })
      )}
      {traitsText ? (
        <Text variant="small" color={colors.muted}>{traitsText}</Text>
      ) : null}
      <Text variant="caption" color={colors.faint} style={{ textTransform: 'none' }}>
        {tr(
          'CP is the L40 maximum with perfect IVs. Requirements come from the bundled PokeMiners game master.',
          'CPは個体値15のL40最大値です。条件は同梱のPokeMinersゲームマスターに基づきます。',
        )}
      </Text>
    </Card>
  );
}

/**
 * CP preview for an owned Pokémon. Targets show the CP they would have at the
 * same level and IVs, with the candy and condition needed for that branch.
 */
export function EvolutionPreviewCard({
  forms,
  form,
  ivs,
  levelX2,
}: {
  forms: readonly Form[];
  form: Form;
  ivs: Ivs;
  levelX2: number;
}) {
  const { tr, language } = useApp();
  if (form.isMega || form.isPrimal) return null;
  // Shadow Pokémon evolve into shadow forms; use the base form's branches when
  // the shadow row has no branch of its own.
  const source = form.isShadow
    ? forms.find((entry) => entry.id === form.id.replace(/_shadow$/, '')) ?? form
    : form;
  const targets = evolutionTargets(forms, source)
    .map(({ step, form: target }) => ({
      step,
      form: form.isShadow
        ? forms.find((entry) => entry.id === `${target.id}_shadow`) ?? target
        : target,
    }))
    .filter(({ form: target }) => !form.isShadow || target.isShadow);
  const family = evolutionFamily(forms, source.id);
  if (targets.length === 0 && (!family || family.nodes.length <= 1)) return null;
  const traitsText = evolutionTraitsText(evolutionTraits(forms, source), language);
  return (
    <Card style={{ borderColor: colors.accent, borderWidth: 1 }}>
      <Text variant="caption" color={colors.accent}>{tr('EVOLUTION PREVIEW', '進化予測')}</Text>
      {targets.length === 0 ? (
        <Text variant="small" color={colors.muted}>
          {tr('Final evolution.', '最終進化です。')}
        </Text>
      ) : (
        targets.map(({ step, form: target }) => {
          const cp = cpAtLevel(target, ivs, levelX2);
          const name = language === 'ja' ? target.nameJa : target.nameEn;
          return (
            <View key={target.id} style={{ gap: 3 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                <PokemonAvatar form={target} size={36} />
                <View style={{ flex: 1 }}>
                  <Text variant="small" style={{ fontWeight: '700' }}>{name}</Text>
                  <Text variant="caption" color={colors.muted} style={{ textTransform: 'none' }}>
                    CP {cp} · L{levelLabel(levelX2)} · {tr('same IVs', '同じ個体値')}
                  </Text>
                </View>
              </View>
              <Text variant="caption" color={colors.muted} style={{ textTransform: 'none' }}>
                {evolutionStepLabel(step, language)}
              </Text>
            </View>
          );
        })
      )}
      {traitsText ? (
        <>
          <Divider />
          <Text variant="small" color={colors.muted}>{traitsText}</Text>
        </>
      ) : null}
      <Text variant="caption" color={colors.faint} style={{ textTransform: 'none' }}>
        {tr(
          'CP preview uses this Pokémon’s IVs and level. Requirements come from the bundled PokeMiners game master.',
          'CP予測はこのポケモンの個体値とレベルを使います。条件は同梱のPokeMinersゲームマスターに基づきます。',
        )}
      </Text>
    </Card>
  );
}
