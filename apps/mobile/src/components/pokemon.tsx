import React from 'react';
import { Image, Pressable, StyleSheet, View } from 'react-native';
import type { Form, OwnedPokemon, PvpRank } from '@pt/engine';
import { colors, radius, spacing, typeColors } from '../theme';
import { levelLabel } from '../format';
import { ivPercent } from '@pt/engine';
import { Text } from './ui';

export function PokemonAvatar({
  form,
  size = 48,
  thumbnailUri,
  shadow,
}: {
  form: Form | undefined;
  size?: number;
  thumbnailUri?: string | null;
  shadow?: boolean;
}) {
  const color = form ? typeColors[form.type1] : colors.muted;
  if (thumbnailUri) {
    return (
      <Image
        source={{ uri: thumbnailUri }}
        style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: colors.surfaceAlt }}
        resizeMode="cover"
      />
    );
  }
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: color,
        alignItems: 'center',
        justifyContent: 'center',
        opacity: shadow ? 0.72 : 1,
      }}
    >
      <Text
        variant="small"
        color="#FFFFFF"
        style={{ fontWeight: '800', fontSize: Math.max(11, size * 0.3) }}
        numberOfLines={1}
      >
        {form ? form.dex : '?'}
      </Text>
      {form?.isMega ? (
        <View style={styles.megaBadge}>
          <Text variant="caption" color={colors.ink} style={{ fontSize: 8, textTransform: 'none' }}>
            M
          </Text>
        </View>
      ) : null}
    </View>
  );
}

export function MiniIv({ mon }: { mon: OwnedPokemon }) {
  const stats = [
    { label: 'A', value: mon.ivAtk },
    { label: 'D', value: mon.ivDef },
    { label: 'S', value: mon.ivSta },
  ];
  return (
    <View style={{ gap: 3 }}>
      {stats.map((stat) => (
        <View key={stat.label} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <Text variant="caption" color={colors.faint} style={{ width: 8, fontSize: 8 }}>
            {stat.label}
          </Text>
          <View style={{ flexDirection: 'row', flex: 1, gap: 2 }}>
            {Array.from({ length: 15 }, (_, i) => (
              <View
                key={i}
                style={{
                  flex: 1,
                  height: 3,
                  borderRadius: 1.5,
                  backgroundColor: i < stat.value ? colors.accent : colors.border,
                }}
              />
            ))}
          </View>
          <Text variant="mono" color={colors.muted} style={{ width: 13, fontSize: 9, textAlign: 'right' }}>
            {stat.value}
          </Text>
        </View>
      ))}
    </View>
  );
}

export function RankChip({ rank, league }: { rank: PvpRank | null | undefined; league?: string }) {
  if (!rank) return null;
  const label = league ? `${league} #${rank.rank}` : `#${rank.rank}`;
  return (
    <View style={[styles.rank, { backgroundColor: rank.rank <= 100 ? colors.accentSoft : colors.surfaceAlt }]}>
      <Text variant="caption" color={rank.rank <= 100 ? colors.accent : colors.muted} style={{ textTransform: 'none', fontSize: 10 }}>
        {label}
      </Text>
    </View>
  );
}

export function PokemonRow({
  mon,
  form,
  rank,
  league,
  onPress,
  selected,
  selectMode,
  right,
  showTags = true,
  lang = 'en',
  markColor = null,
  markLabel = null,
}: {
  mon: OwnedPokemon;
  form: Form | undefined;
  rank?: PvpRank | null;
  league?: string;
  onPress: () => void;
  selected?: boolean;
  selectMode?: boolean;
  right?: React.ReactNode;
  showTags?: boolean;
  lang?: 'en' | 'ja';
  markColor?: string | null;
  markLabel?: string | null;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${form ? (lang === 'ja' ? form.nameJa : form.nameEn) : mon.formId} CP ${mon.cp}${markLabel ? ` · ${markLabel}` : ''}`}
      onPress={onPress}
      style={({ pressed }) => [styles.row, selected && styles.rowSelected, pressed && { opacity: 0.8 }]}
    >
      {selectMode ? (
        <View style={[styles.check, selected && styles.checkOn]}>
          {selected ? (
            <Text variant="small" color="#FFFFFF" style={{ fontWeight: '800' }}>
              ✓
            </Text>
          ) : null}
        </View>
      ) : null}
      <PokemonAvatar form={form} thumbnailUri={mon.thumbnailUri} shadow={mon.flags.shadow} />
      <View style={{ flex: 1, gap: 3 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          {markColor ? (
            <View
              testID={`mark-dot-${mon.id}`}
              style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: markColor }}
            />
          ) : null}
          <Text variant="heading" numberOfLines={1} style={{ flexShrink: 1 }}>
            {mon.nickname || (form ? (lang === 'ja' ? form.nameJa : form.nameEn) : mon.formId)}
          </Text>
          {mon.flags.shiny ? <Text variant="small" color={colors.gold}>✦</Text> : null}
          {mon.flags.favourite ? <Text variant="small" color={colors.danger}>♥</Text> : null}
          {mon.flags.lucky ? <Text variant="caption" color={colors.gold} style={{ textTransform: 'none' }}>Lucky</Text> : null}
        </View>
        <Text variant="small" color={colors.muted}>
          CP {mon.cp} · L{levelLabel(mon.levelX2)} · {ivPercent({ atk: mon.ivAtk, def: mon.ivDef, sta: mon.ivSta }).toFixed(1)}%
        </Text>
        <MiniIv mon={mon} />
        {showTags && mon.tags.length > 0 ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4, marginTop: 2 }}>
            {mon.tags.slice(0, 4).map((tag) => (
              <View key={tag} style={styles.tag}>
                <Text variant="caption" color={colors.muted} style={{ textTransform: 'none', fontSize: 9 }}>
                  {tag}
                </Text>
              </View>
            ))}
          </View>
        ) : null}
      </View>
      <View style={{ alignItems: 'flex-end', gap: 4 }}>
        {rank ? <RankChip rank={rank} league={league} /> : null}
        {right}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  rowSelected: { borderColor: colors.accent, backgroundColor: colors.accentSoft },
  check: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.5,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkOn: { backgroundColor: colors.accent, borderColor: colors.accent },
  tag: {
    backgroundColor: colors.surfaceAlt,
    borderRadius: 4,
    paddingHorizontal: 5,
    paddingVertical: 1,
  },
  rank: { borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2 },
  megaBadge: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    width: 15,
    height: 15,
    borderRadius: 8,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.border,
  },
});
