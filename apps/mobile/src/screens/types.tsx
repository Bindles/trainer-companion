import React, { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { TYPE_CHART, TYPES, type TypeName } from '@pt/engine';
import { useApp } from '../store';
import { useNav } from '../navigation';
import {
  Callout,
  Card,
  Chip,
  Screen,
  SectionTitle,
  Segmented,
  Text,
  TypePill,
} from '../components/ui';
import { colors, radius, spacing, typeColors, typeName } from '../theme';

type Mode = 'attack' | 'defense';

interface EffectRow {
  type: TypeName;
  multiplier: number;
}

function multiplierLabel(value: number): string {
  if (Math.abs(value - 1) < 0.0001) return '1×';
  if (Math.abs(value - 1.6) < 0.0001) return '1.6×';
  if (Math.abs(value - 0.625) < 0.0001) return '0.625×';
  if (Math.abs(value - 0.390625) < 0.0001) return '0.39×';
  return `${Number(value.toFixed(2))}×`;
}

function splitEffects(rows: EffectRow[]) {
  return {
    strong: rows.filter((row) => row.multiplier > 1).sort((a, b) => b.multiplier - a.multiplier),
    weak: rows.filter((row) => row.multiplier < 1).sort((a, b) => a.multiplier - b.multiplier),
    neutral: rows.filter((row) => row.multiplier === 1),
  };
}

function TypeSelector({
  label,
  types,
  selected,
  onToggle,
  onClear,
}: {
  label: string;
  types: readonly TypeName[];
  selected: TypeName[];
  onToggle: (type: TypeName) => void;
  onClear?: () => void;
}) {
  return (
    <Card>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <Text variant="caption" color={colors.muted} style={{ flex: 1 }}>
          {label}
        </Text>
        {onClear && selected.length > 0 ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Clear second type" onPress={onClear}>
            <Text variant="caption" color={colors.faint} style={{ textTransform: 'none' }}>
              clear
            </Text>
          </Pressable>
        ) : null}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 5 }}>
        {types.map((type) => (
          <Chip
            key={type}
            label={typeName('en', type)}
            selected={selected.includes(type)}
            onPress={() => onToggle(type)}
            color={typeColors[type]}
          />
        ))}
      </View>
    </Card>
  );
}

function EffectGroup({
  title,
  tone,
  rows,
  empty,
}: {
  title: string;
  tone: 'strong' | 'weak' | 'neutral';
  rows: EffectRow[];
  empty?: string;
}) {
  const palette = tone === 'strong' ? colors.accent : tone === 'weak' ? colors.warn : colors.muted;
  return (
    <View style={{ gap: spacing.sm }}>
      <SectionTitle action={<Text variant="caption" color={palette}>{rows.length}</Text>}>{title}</SectionTitle>
      {rows.length === 0 ? (
        <Card>
          <Text variant="small" color={colors.muted}>{empty ?? 'None'}</Text>
        </Card>
      ) : (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {rows.map((row) => (
            <View
              key={row.type}
              style={{
                width: '31%',
                minWidth: 96,
                flexGrow: 1,
                borderRadius: radius.md,
                borderWidth: 1,
                borderColor: typeColors[row.type],
                backgroundColor: colors.surface,
                paddingHorizontal: spacing.sm,
                paddingVertical: 8,
                gap: 5,
              }}
            >
              <TypePill type={row.type} lang="en" />
              <Text variant="mono" color={palette}>{multiplierLabel(row.multiplier)}</Text>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

export function TypeLabScreen() {
  const { tr, language } = useApp();
  const { back } = useNav();
  const [mode, setMode] = useState<Mode>('attack');
  const [attacker, setAttacker] = useState<TypeName>('fire');
  const [defenders, setDefenders] = useState<TypeName[]>(['grass']);

  const attackRows = useMemo<EffectRow[]>(
    () => TYPES.map((type) => ({ type, multiplier: TYPE_CHART[attacker][type] ?? 1 })),
    [attacker],
  );
  const attackGroups = useMemo(() => splitEffects(attackRows), [attackRows]);

  const defenseRows = useMemo<EffectRow[]>(
    () =>
      TYPES.map((type) => {
        const first = TYPE_CHART[type][defenders[0]!] ?? 1;
        const second = defenders[1] ? TYPE_CHART[type][defenders[1]] ?? 1 : 1;
        return { type, multiplier: first * second };
      }),
    [defenders],
  );
  const defenseGroups = useMemo(() => splitEffects(defenseRows), [defenseRows]);

  const toggleAttacker = (type: TypeName) => setAttacker(type);
  const toggleDefender = (type: TypeName) => {
    setDefenders((prev) => {
      if (prev.includes(type)) {
        return prev.length === 1 ? prev : prev.filter((entry) => entry !== type);
      }
      if (prev.length >= 2) return [prev[1]!, type];
      return [...prev, type];
    });
  };

  return (
    <Screen
      title={tr('Type Lab', 'タイプラボ')}
      subtitle={tr('Plan attacks and find a species’ real weaknesses.', '攻撃と弱点をひと目で確認。')}
      onBack={back}
    >
      <Segmented
        options={[
          { value: 'attack', label: tr('Attack', '攻撃') },
          { value: 'defense', label: tr('Defense', '防御') },
        ]}
        value={mode}
        onChange={(value) => setMode(value as Mode)}
      />

      {mode === 'attack' ? (
        <>
          <TypeSelector
            label={tr('ATTACKING TYPE', '攻撃タイプ')}
            types={TYPES}
            selected={[attacker]}
            onToggle={toggleAttacker}
          />
          <Card style={{ borderColor: typeColors[attacker], borderWidth: 1.5 }}>
            <Text variant="caption" color={colors.muted}>{tr('MOVE TYPE', 'わざタイプ')}</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
              <TypePill type={attacker} lang={language} />
              <Text variant="heading" style={{ flex: 1 }}>
                {tr(`${typeName('en', attacker)} attacks`, `${typeName('ja', attacker)}で攻撃`)}
              </Text>
            </View>
            <Text variant="small" color={colors.muted}>
              {tr(
                'Tap a defending type below to see its dual-type result in Defense mode.',
                '下の防御タイプをタップすると、複合タイプの結果を防御モードで確認できます。',
              )}
            </Text>
          </Card>
          <EffectGroup title={tr('Super effective', '効果ばつぐん')} tone="strong" rows={attackGroups.strong} />
          <EffectGroup title={tr('Resisted', 'いまひとつ')} tone="weak" rows={attackGroups.weak} />
          <Card>
            <Text variant="caption" color={colors.muted}>{tr('NEUTRAL', '等倍')}</Text>
            <Text variant="small" color={colors.muted}>
              {attackGroups.neutral.map((row) => typeName(language, row.type)).join(' · ') || tr('None', 'なし')}
            </Text>
          </Card>
        </>
      ) : (
        <>
          <TypeSelector
            label={tr('DEFENDING TYPE 1', '防御タイプ1')}
            types={TYPES}
            selected={[defenders[0]!]}
            onToggle={(type) => setDefenders((prev) => [type, ...(prev[1] ? [prev[1]] : [])])}
          />
          <TypeSelector
            label={tr('DEFENDING TYPE 2 · OPTIONAL', '防御タイプ2・任意')}
            types={TYPES}
            selected={defenders.slice(1)}
            onToggle={toggleDefender}
            onClear={() => setDefenders((prev) => [prev[0]!])}
          />
          <Card style={{ borderColor: typeColors[defenders[0]!], borderWidth: 1.5 }}>
            <Text variant="caption" color={colors.muted}>{tr('DEFENDER', '防御側')}</Text>
            <View style={{ flexDirection: 'row', gap: 5, flexWrap: 'wrap' }}>
              {defenders.map((type) => <TypePill key={type} type={type} lang={language} />)}
            </View>
            <Text variant="small" color={colors.muted}>
              {tr(
                'A dual type multiplies both weaknesses and resistances. The numbers below use the game’s published steps.',
                '複合タイプは弱点・抵抗を掛け合わせます。下の数値はゲームの公開ステップを使用しています。',
              )}
            </Text>
          </Card>
          <EffectGroup title={tr('Weak to', '弱点')} tone="strong" rows={defenseGroups.strong} />
          <EffectGroup title={tr('Resists', '耐性')} tone="weak" rows={defenseGroups.weak} />
          <Card>
            <Text variant="caption" color={colors.muted}>{tr('NEUTRAL', '等倍')}</Text>
            <Text variant="small" color={colors.muted}>
              {defenseGroups.neutral.map((row) => typeName(language, row.type)).join(' · ') || tr('None', 'なし')}
            </Text>
          </Card>
        </>
      )}

      <Callout tone="info" title={tr('How to read this', '見方')}>
        {tr(
          'These are attacking-type multipliers, not damage numbers. STAB, weather, shadow and boss stats are added later in the party builder. Dual-type results multiply, so 1.6 × 1.6 becomes 2.56×.',
          'これはわざタイプの倍率で、ダメージ数値ではありません。タイプ一致・天候・シャドウ・ボスの数値はパーティ計算で追加されます。複合タイプは掛け算になり、1.6×1.6は2.56×です。',
        )}
      </Callout>
    </Screen>
  );
}
