import React from 'react';
import { StyleSheet, View } from 'react-native';
import { AuroraField } from './account';
import { Button, Text } from './ui';
import { useApp } from '../store';
import { colors, radius, spacing } from '../theme';

export function AiBadge({ dark = false, label = 'AI' }: { dark?: boolean; label?: string }) {
  const tone = dark ? colors.neon : colors.accent;
  const border = dark ? colors.nightBorder : colors.accentSoft;
  return (
    <View style={[styles.badge, { borderColor: border, backgroundColor: dark ? colors.glass : colors.accentSoft }]}>
      <View style={[styles.badgeDot, { backgroundColor: tone }]} />
      <Text variant="caption" color={tone} style={styles.badgeText}>
        {label}
      </Text>
    </View>
  );
}

export function AutoIvHero({ onStart }: { onStart: () => void }) {
  const { tr } = useApp();
  return (
    <View style={styles.hero}>
      <AuroraField muted />
      <View style={styles.heroTop}>
        <View style={styles.icon}>
          <Text variant="heading" color={colors.neon} style={styles.iconGlyph}>
            ◉
          </Text>
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <View style={styles.eyebrowRow}>
            <Text variant="caption" color={colors.neonSoft} style={styles.eyebrow}>
              {tr('AUTO IV · AI SCAN', '自動IV · AIスキャン')}
            </Text>
            <AiBadge dark />
          </View>
          <Text variant="title" color={colors.nightText} style={styles.title}>
            {tr('Your AI read.', 'あなたのAI読み取り。')}
          </Text>
        </View>
      </View>
      <Text variant="small" color={colors.nightMuted} style={styles.body}>
        {tr(
          'Open the appraisal in Pokémon GO. Auto IV reads CP, species and IVs on this device and saves confident reads automatically; only an ambiguous read asks you to confirm.',
          'ポケモンGOでアセスメントを開きます。自動IVがCP・種族・個体値を端末内で読み取り、高信頼の結果は自動保存します。確認が必要なのは曖昧な結果だけです。',
        )}
      </Text>
      <View style={styles.tags}>
        <View style={styles.tag}>
          <Text variant="caption" color={colors.neonSoft} style={styles.tagText}>
            {tr('ON DEVICE', '端末内')}
          </Text>
        </View>
        <View style={styles.tag}>
          <Text variant="caption" color={colors.neonSoft} style={styles.tagText}>
            {tr('NO SCREENSHOT', 'スクリーンショット不要')}
          </Text>
        </View>
        <View style={styles.tag}>
          <Text variant="caption" color={colors.neonSoft} style={styles.tagText}>
            {tr('NO UPLOAD', 'アップロードなし')}
          </Text>
        </View>
      </View>
      <View style={styles.actionRow}>
        <Button label={tr('Start Auto IV', '自動IVを開始')} onPress={onStart} variant="secondary" />
        <Text variant="caption" color={colors.neonSoft} style={styles.actionNote}>
          {tr('ONE-TIME SETUP', '初回設定のみ')}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderRadius: radius.pill,
    paddingHorizontal: 7,
    paddingVertical: 3,
  },
  badgeDot: { width: 5, height: 5, borderRadius: 3 },
  badgeText: { textTransform: 'none', fontSize: 9, letterSpacing: 0.4 },
  hero: {
    backgroundColor: colors.night,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.nightBorder,
    padding: spacing.lg,
    gap: spacing.sm,
    overflow: 'hidden',
  },
  heroTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  icon: {
    width: 44,
    height: 44,
    borderRadius: 15,
    backgroundColor: 'rgba(120, 240, 194, 0.12)',
    borderWidth: 1,
    borderColor: colors.nightBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconGlyph: { fontSize: 21 },
  eyebrowRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  eyebrow: { letterSpacing: 1.1, fontSize: 10 },
  title: { fontSize: 24, lineHeight: 28 },
  body: { maxWidth: 460, lineHeight: 19 },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 5 },
  tag: {
    borderWidth: 1,
    borderColor: colors.nightBorder,
    backgroundColor: 'rgba(120, 240, 194, 0.06)',
    borderRadius: radius.pill,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  tagText: { textTransform: 'none', fontSize: 9, letterSpacing: 0.3 },
  actionRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap', marginTop: 2 },
  actionNote: { textTransform: 'none', fontSize: 9, opacity: 0.8 },
});
