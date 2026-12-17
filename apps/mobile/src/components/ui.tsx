import React from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Switch,
  Text as RNText,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { colors, radius, spacing, typeColors, typeName } from '../theme';
import type { TypeName } from '@pt/engine';

type TextVariant = 'display' | 'title' | 'heading' | 'body' | 'small' | 'caption' | 'mono';

const textStyle: Record<TextVariant, TextStyle> = {
  display: { fontSize: 34, lineHeight: 38, fontWeight: '800', letterSpacing: -0.8 },
  title: { fontSize: 26, lineHeight: 30, fontWeight: '800', letterSpacing: -0.5 },
  heading: { fontSize: 18, lineHeight: 23, fontWeight: '700' },
  body: { fontSize: 15, lineHeight: 21, fontWeight: '400' },
  small: { fontSize: 13, lineHeight: 18, fontWeight: '500' },
  caption: { fontSize: 11, lineHeight: 15, fontWeight: '600', letterSpacing: 0.3, textTransform: 'uppercase' },
  mono: { fontSize: 13, lineHeight: 18, fontFamily: 'monospace', fontVariant: ['tabular-nums'] },
};

export function Text({
  children,
  variant = 'body',
  color = colors.ink,
  align,
  style,
  numberOfLines,
  selectable,
}: {
  children: React.ReactNode;
  variant?: TextVariant;
  color?: string;
  align?: TextStyle['textAlign'];
  style?: StyleProp<TextStyle>;
  numberOfLines?: number;
  selectable?: boolean;
}) {
  return (
    <RNText
      numberOfLines={numberOfLines}
      selectable={selectable}
      style={[textStyle[variant], { color, textAlign: align }, style]}
    >
      {children}
    </RNText>
  );
}

export function Card({
  children,
  style,
  onPress,
  accessibilityLabel,
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  onPress?: () => void;
  accessibilityLabel?: string;
}) {
  if (onPress) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        onPress={onPress}
        style={({ pressed }) => [styles.card, style, pressed && { opacity: 0.82 }]}
      >
        {children}
      </Pressable>
    );
  }
  return <View style={[styles.card, style]}>{children}</View>;
}

export function Header({
  title,
  subtitle,
  onBack,
  right,
}: {
  title: string;
  subtitle?: string;
  onBack?: () => void;
  right?: React.ReactNode;
}) {
  return (
    <View style={styles.header}>
      <View style={styles.headerTop}>
        {onBack ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={onBack} hitSlop={12} style={styles.back}>
            <Text variant="heading" color={colors.accent}>
              ‹
            </Text>
          </Pressable>
        ) : null}
        <View style={styles.headerTitle}>
          <Text variant="title" numberOfLines={2}>
            {title}
          </Text>
        </View>
        {right ? <View style={styles.headerRight}>{right}</View> : null}
      </View>
      {/* The subtitle gets the full width. Sharing the title's column made it
          wrap at 320px whenever the header also had actions. */}
      {subtitle ? (
        <Text
          variant="small"
          color={colors.muted}
          numberOfLines={2}
          style={[styles.headerSubtitle, onBack ? styles.headerSubtitleWithBack : null]}
        >
          {subtitle}
        </Text>
      ) : null}
    </View>
  );
}

export function Screen({
  children,
  title,
  subtitle,
  onBack,
  right,
  scroll = true,
  refreshControl,
  footer,
}: {
  children: React.ReactNode;
  title?: string;
  subtitle?: string;
  onBack?: () => void;
  right?: React.ReactNode;
  scroll?: boolean;
  refreshControl?: React.ReactElement;
  footer?: React.ReactNode;
}) {
  return (
    <SafeAreaView style={styles.safe}>
      {title ? <Header title={title} subtitle={subtitle} onBack={onBack} right={right} /> : null}
      {scroll ? (
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          refreshControl={refreshControl}
        >
          {children}
        </ScrollView>
      ) : (
        <View style={{ flex: 1 }}>{children}</View>
      )}
      {footer}
    </SafeAreaView>
  );
}

export function Button({
  label,
  accessibilityLabel,
  onPress,
  variant = 'primary',
  disabled,
  loading,
  icon,
  expanded,
  style,
}: {
  label: string;
  accessibilityLabel?: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  disabled?: boolean;
  loading?: boolean;
  icon?: string;
  expanded?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const palette = {
    primary: { bg: colors.accent, fg: colors.accentInk, border: colors.accent },
    secondary: { bg: colors.surface, fg: colors.ink, border: colors.border },
    ghost: { bg: 'transparent', fg: colors.accent, border: 'transparent' },
    danger: { bg: colors.dangerSoft, fg: colors.danger, border: colors.dangerSoft },
  }[variant];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{
        disabled: Boolean(disabled || loading),
        ...(expanded === undefined ? {} : { expanded }),
      }}
      // react-native-web drops accessibilityState; mirror the disclosure for the DOM.
      aria-expanded={expanded}
      disabled={disabled || loading}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: palette.bg, borderColor: palette.border },
        (disabled || loading) && { opacity: 0.45 },
        pressed && { opacity: 0.8 },
        style,
      ]}
    >
      {loading ? <ActivityIndicator color={palette.fg} size="small" /> : null}
      {!loading && icon ? (
        <Text variant="body" color={palette.fg}>
          {icon}
        </Text>
      ) : null}
      <Text variant="small" color={palette.fg} style={{ fontWeight: '700' }}>
        {label}
      </Text>
    </Pressable>
  );
}

export function Chip({
  label,
  accessibilityLabel,
  selected,
  onPress,
  color = colors.accent,
  disabled,
}: {
  label: string;
  accessibilityLabel?: string;
  selected?: boolean;
  onPress?: () => void;
  color?: string;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole={onPress ? 'button' : 'text'}
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ selected: Boolean(selected), disabled: Boolean(disabled) }}
      // react-native-web drops accessibilityState; mirror the toggle for the DOM.
      aria-pressed={onPress ? Boolean(selected) : undefined}
      disabled={!onPress || disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.chip,
        {
          backgroundColor: selected ? color : colors.surface,
          borderColor: selected ? color : colors.border,
        },
        pressed && { opacity: 0.75 },
        disabled && { opacity: 0.5 },
      ]}
    >
      <Text variant="small" color={selected ? '#FFFFFF' : colors.ink} style={{ fontWeight: '600' }}>
        {label}
      </Text>
    </Pressable>
  );
}

export function TypePill({ type, lang }: { type: TypeName; lang: 'en' | 'ja' }) {
  return (
    <View style={[styles.typePill, { backgroundColor: typeColors[type] }]}>
      <Text variant="caption" color="#FFFFFF" style={{ textTransform: 'none', fontSize: 10 }}>
        {typeName(lang, type)}
      </Text>
    </View>
  );
}

export function SectionTitle({
  children,
  action,
}: {
  children: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <View style={styles.sectionTitle}>
      <Text variant="caption" color={colors.muted} style={{ flex: 1 }}>
        {children}
      </Text>
      {action}
    </View>
  );
}

export function Divider({ style }: { style?: StyleProp<ViewStyle> }) {
  return <View style={[{ height: 1, backgroundColor: colors.border }, style]} />;
}

/**
 * React Native Web's switch input is 40x20 px. Raise only the web control to
 * the 24 px WCAG 2.2 AA target; native switches keep their platform height.
 */
export function SwitchControl({ style, ...props }: React.ComponentProps<typeof Switch>) {
  return <Switch {...props} style={[Platform.OS === 'web' ? styles.switchControl : null, style]} />;
}

export function Input(props: TextInputProps & { label?: string }) {
  const { label, style, accessibilityLabel, ...rest } = props;
  return (
    <View style={{ gap: 6 }}>
      {label ? (
        <Text variant="caption" color={colors.muted}>
          {label}
        </Text>
      ) : null}
      <TextInput
        placeholderTextColor={colors.faint}
        {...rest}
        accessibilityLabel={accessibilityLabel ?? label}
        style={[styles.input, style]}
      />
    </View>
  );
}

export function SearchField({
  value,
  onChangeText,
  placeholder,
}: {
  value: string;
  onChangeText: (text: string) => void;
  placeholder: string;
}) {
  return (
    <View style={styles.search}>
      <Text variant="body" color={colors.muted}>
        ⌕
      </Text>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.faint}
        accessibilityLabel={placeholder}
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="search"
        style={styles.searchInput}
      />
      {value ? (
        <Pressable accessibilityRole="button" accessibilityLabel="Clear search" onPress={() => onChangeText('')} hitSlop={8}>
          <Text variant="small" color={colors.muted}>
            ✕
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function IvBar({
  label,
  value,
  color = colors.accent,
  compact,
}: {
  label: string;
  value: number;
  color?: string;
  compact?: boolean;
}) {
  return (
    <View style={{ gap: 4 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Text variant="caption" color={colors.muted}>
          {label}
        </Text>
        <Text variant="mono" color={colors.ink}>
          {value}
        </Text>
      </View>
      <View style={styles.ivTicks}>
        {Array.from({ length: 15 }, (_, i) => (
          <View
            key={i}
            style={{
              flex: 1,
              height: compact ? 4 : 6,
              borderRadius: 2,
              backgroundColor: i < value ? color : colors.border,
              marginRight: 2,
            }}
          />
        ))}
      </View>
    </View>
  );
}

export function ProgressBar({ percent, color = colors.accent }: { percent: number; color?: string }) {
  return (
    <View style={{ height: 8, borderRadius: 4, backgroundColor: colors.border, overflow: 'hidden' }}>
      <View style={{ width: `${Math.max(0, Math.min(100, percent))}%`, height: '100%', backgroundColor: color }} />
    </View>
  );
}

export function Metric({
  label,
  value,
  note,
  labelColor = colors.muted,
  valueColor = colors.ink,
}: {
  label: string;
  value: string;
  note?: string;
  labelColor?: string;
  valueColor?: string;
}) {
  return (
    <View style={{ flex: 1, gap: 2 }}>
      <Text variant="caption" color={labelColor}>
        {label}
      </Text>
      <Text variant="heading" color={valueColor}>{value}</Text>
      {note ? (
        <Text variant="caption" color={colors.faint} style={{ textTransform: 'none' }}>
          {note}
        </Text>
      ) : null}
    </View>
  );
}

export function EmptyState({
  title,
  body,
  action,
  icon = '·',
}: {
  title: string;
  body: string;
  action?: React.ReactNode;
  icon?: string;
}) {
  return (
    <View style={styles.empty}>
      <View style={styles.emptyIcon}>
        <Text variant="title" color={colors.accent}>
          {icon}
        </Text>
      </View>
      <Text variant="heading" align="center" style={{ marginTop: spacing.md }}>
        {title}
      </Text>
      <Text variant="body" color={colors.muted} align="center" style={{ marginTop: 6, maxWidth: 320 }}>
        {body}
      </Text>
      {action ? <View style={{ marginTop: spacing.lg }}>{action}</View> : null}
    </View>
  );
}

export function Callout({
  tone = 'info',
  title,
  children,
}: {
  tone?: 'info' | 'success' | 'warning' | 'danger';
  title?: string;
  children: React.ReactNode;
}) {
  const palette = {
    info: { bg: colors.infoSoft, fg: colors.info },
    success: { bg: colors.accentSoft, fg: colors.accent },
    warning: { bg: colors.warnSoft, fg: colors.warn },
    danger: { bg: colors.dangerSoft, fg: colors.danger },
  }[tone];
  return (
    <View style={[styles.callout, { backgroundColor: palette.bg }]}>
      {title ? (
        <Text variant="small" color={palette.fg} style={{ fontWeight: '700', marginBottom: 2 }}>
          {title}
        </Text>
      ) : null}
      {typeof children === 'string' ? (
        <Text variant="small" color={palette.fg}>
          {children}
        </Text>
      ) : (
        children
      )}
    </View>
  );
}

export function StaleBanner({ reason, onRefresh }: { reason: string | null; onRefresh?: () => void }) {
  if (!reason) return null;
  return (
    <Pressable
      accessibilityRole={onRefresh ? 'button' : 'text'}
      onPress={onRefresh}
      style={styles.stale}
    >
      <Text variant="small" color={colors.warn} style={{ flex: 1 }}>
        <Text variant="small" color={colors.warn} style={{ fontWeight: '800' }}>
          ⚠{' '}
        </Text>
        {reason}
      </Text>
      {onRefresh ? (
        <Text variant="small" color={colors.warn} style={{ fontWeight: '800' }}>
          Refresh
        </Text>
      ) : null}
    </Pressable>
  );
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
}: {
  options: Array<{ value: T; label: string }>;
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <View style={styles.segmented}>
      {options.map((option) => (
        <Pressable
          key={option.value}
          accessibilityRole="button"
          accessibilityState={{ selected: value === option.value }}
          aria-pressed={value === option.value}
          onPress={() => onChange(option.value)}
          style={[styles.segment, value === option.value && styles.segmentActive]}
        >
          <Text
            variant="small"
            color={value === option.value ? colors.accentInk : colors.muted}
            numberOfLines={1}
            style={{ fontWeight: '700', fontSize: 12 }}
          >
            {option.label}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

export function NoticeBar({
  message,
  tone,
  onDismiss,
  dismissLabel,
  bottomOffset = spacing.lg,
}: {
  message: string;
  tone: 'info' | 'success' | 'warning' | 'danger';
  onDismiss: () => void;
  dismissLabel: string;
  bottomOffset?: number;
}) {
  const palette = {
    info: colors.info,
    success: colors.accent,
    warning: colors.warn,
    danger: colors.danger,
  }[tone];
  return (
    <View style={[styles.notice, { borderColor: palette, bottom: bottomOffset }]}>
      <View role="status" aria-live="polite" style={{ flex: 1 }}>
        <Text variant="small" color={palette}>
          {message}
        </Text>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={dismissLabel}
        onPress={onDismiss}
        hitSlop={8}
        style={{ minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' }}
      >
        <Text variant="small" color={palette}>
          ✕
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  content: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xxl * 2, gap: spacing.md },
  header: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    paddingBottom: spacing.sm,
    backgroundColor: colors.bg,
  },
  headerTop: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  headerTitle: { flex: 1, minWidth: 0 },
  headerSubtitle: { marginTop: 2 },
  // Matches the back button's width plus the row gap.
  headerSubtitleWithBack: { paddingLeft: 32 },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingTop: 4 },
  back: { width: 30, height: 34, alignItems: 'center', justifyContent: 'center', marginLeft: -6 },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: spacing.sm,
  },
  button: {
    minHeight: 46,
    borderRadius: radius.md,
    borderWidth: 1,
    paddingHorizontal: spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  chip: {
    minHeight: 34,
    borderRadius: radius.pill,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
  },
  typePill: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 6, alignSelf: 'flex-start' },
  sectionTitle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  input: {
    minHeight: 46,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.md,
    fontSize: 15,
    color: colors.ink,
  },
  search: {
    minHeight: 44,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  searchInput: { flex: 1, fontSize: 15, color: colors.ink, paddingVertical: 8 },
  ivTicks: { flexDirection: 'row' },
  empty: { alignItems: 'center', paddingVertical: spacing.xxl, paddingHorizontal: spacing.lg },
  emptyIcon: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  callout: { padding: spacing.md, borderRadius: radius.md, gap: 2 },
  stale: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.warnSoft,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  segmented: {
    flexDirection: 'row',
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.md,
    padding: 3,
    gap: 3,
  },
  segment: {
    flex: 1,
    minHeight: 34,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
    // Three Japanese labels (プロフィール / カスタマイズ / 設定) fit at 320 px
    // with this padding; a two-line pill was the only wrapping left on a tab root.
    paddingHorizontal: 6,
  },
  segmentActive: { backgroundColor: colors.accent },
  switchControl: { height: 24 },
  notice: {
    position: 'absolute',
    left: spacing.lg,
    right: spacing.lg,
    bottom: spacing.lg,
    backgroundColor: colors.surface,
    borderWidth: 1.5,
    borderRadius: radius.md,
    padding: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    shadowColor: '#000',
    shadowOpacity: 0.12,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 4,
  },
});
