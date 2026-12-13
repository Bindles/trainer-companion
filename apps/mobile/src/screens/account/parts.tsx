import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import type { AuthErrorCode } from '../../auth/AuthProvider';
import type { AuthProviderId } from '../../auth/helpers';
import { ProviderMark } from '../../components/account';
import { Text } from '../../components/ui';
import { formatNumber } from '../../format';
import { colors } from '../../theme';
import { styles } from './styles';

export function authErrorCopy(
  code: AuthErrorCode,
  tr: (en: string, ja: string) => string,
  method: 'none' | 'supabase' | 'freebuff' = 'supabase',
): { title: string; body: string } {
  switch (code) {
    case 'not_configured':
      return {
        title: tr('Sign-in is not connected yet', 'サインインはまだ接続されていません'),
        body: tr('Sign-in is not configured in this build. The local app still works.', 'このビルドではサインインが設定されていません。ローカル機能は引き続き使えます。'),
      };
    case 'provider_failed':
      return {
        title: tr('The provider did not finish sign-in', 'プロバイダのサインインを完了できませんでした'),
        body:
          method === 'freebuff'
            ? tr(
                'Freebuff did not finish the sign-in round trip. Try again, or continue without an account.',
                'Freebuffのサインインを完了できませんでした。再試行するか、アカウントなしで続けてください。',
              )
            : tr(
                'Check that this provider is enabled and that the redirect URL is allowed. You can try again or explore the local preview.',
                'プロバイダが有効で、リダイレクトURLが許可されているか確認してください。再試行するか、ローカルプレビューを使えます。',
              ),
      };
    case 'callback_failed':
      return {
        title: tr('The sign-in callback was not accepted', 'サインインのコールバックを受け付けられませんでした'),
        body: tr(
          'The redirect returned without a usable session. Try signing in again.',
          'リダイレクトに有効なセッションがありません。もう一度サインインしてください。',
        ),
      };
    case 'session_failed':
      return {
        title: tr('Your saved session could not be read', '保存セッションを読み込めませんでした'),
        body:
          method === 'freebuff'
            ? tr(
                'The Freebuff session could not be loaded. Check your connection, then try again.',
                'Freebuffセッションを読み込めませんでした。接続を確認して、もう一度お試しください。',
              )
            : tr(
                'The local session may have expired or its secure storage is unavailable. Sign in again to continue.',
                'ローカルセッションの期限切れ、または安全なストレージを利用できない可能性があります。再度サインインしてください。',
              ),
      };
    case 'sign_out_failed':
      return {
        title: tr('Could not sign out', 'サインアウトできませんでした'),
        body:
          method === 'freebuff'
            ? tr(
                'The Freebuff session is still active. Check your connection and try again.',
                'Freebuffセッションは有効なままです。接続を確認して再試行してください。',
              )
            : tr('The local session stays active. Try again.', 'ローカルセッションは有効なままです。再試行してください。'),
      };
  }
}

export function ProviderButton({
  provider,
  label,
  onPress,
  busy,
  disabled,
  available = true,
  primary = false,
}: {
  provider: AuthProviderId;
  label: string;
  onPress: () => void;
  busy: boolean;
  disabled: boolean;
  available?: boolean;
  /** The single Google action is visually dominant; other providers stay secondary. */
  primary?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled, busy }}
      // react-native-web drops accessibilityState; disabled still maps from the
      // prop below, but busy has no equivalent.
      aria-busy={busy}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.providerButton,
        primary && styles.providerButtonPrimary,
        pressed && { opacity: 0.78 },
        disabled && { opacity: 0.55 },
      ]}
    >
      <ProviderMark provider={provider} size={primary ? 32 : 30} />
      <Text variant="body" style={{ flex: 1, fontWeight: primary ? '800' : '700' }}>
        {label}
      </Text>
      {busy ? (
        <ActivityIndicator size="small" color={colors.accent} />
      ) : available ? (
        <Text variant="heading" color={colors.faint}>
          ›
        </Text>
      ) : (
        <View style={styles.providerSetupPill}>
          <Text variant="caption" color={colors.muted} style={{ textTransform: 'none', fontSize: 9 }}>
            SETUP
          </Text>
        </View>
      )}
    </Pressable>
  );
}

export function StatusPill({ label, tone }: { label: string; tone: 'neon' | 'amber' }) {
  const color = tone === 'neon' ? colors.neon : '#F8C977';
  return (
    <View style={[styles.statusPill, { borderColor: tone === 'neon' ? colors.nightBorder : 'rgba(248, 201, 119, 0.25)' }]}>
      <View style={[styles.statusDot, { backgroundColor: color }]} />
      <Text variant="caption" color={color} style={{ textTransform: 'none', fontSize: 9, letterSpacing: 0.4 }}>
        {label}
      </Text>
    </View>
  );
}

export function DashboardMetric({
  label,
  value,
  note,
  accent = colors.accent,
}: {
  label: string;
  value: string;
  note: string;
  accent?: string;
}) {
  return (
    <View style={styles.metricCard}>
      <View style={[styles.metricAccent, { backgroundColor: accent }]} />
      <Text variant="caption" color={colors.muted} style={{ textTransform: 'none', letterSpacing: 0.2 }}>
        {label}
      </Text>
      <Text variant="title" style={{ fontSize: 23, lineHeight: 27 }}>
        {value}
      </Text>
      <Text variant="caption" color={colors.faint} style={{ textTransform: 'none', fontSize: 10 }}>
        {note}
      </Text>
    </View>
  );
}

export function MiniStat({ label, value }: { label: string; value: number }) {
  return (
    <View style={{ flex: 1, gap: 2 }}>
      <Text variant="caption" color={colors.faint} style={{ textTransform: 'none' }}>
        {label}
      </Text>
      <Text variant="heading" style={{ fontSize: 16 }}>
        {formatNumber(value)}
      </Text>
    </View>
  );
}

export function AccountRow({ label, value, tone = colors.ink }: { label: string; value: string; tone?: string }) {
  return (
    <View style={styles.accountRow}>
      <Text variant="small" color={colors.muted} style={{ flex: 1 }}>
        {label}
      </Text>
      <Text variant="small" color={tone} style={{ fontWeight: '600', maxWidth: '58%', textAlign: 'right' }} numberOfLines={1}>
        {value}
      </Text>
    </View>
  );
}

export function LifecycleStep({
  number,
  label,
  detail,
  children,
}: {
  number: number;
  label: string;
  detail: string;
  children?: ReactNode;
}) {
  return (
    <View style={styles.lifecycleStep}>
      <View style={styles.lifecycleNumber}>
        <Text variant="caption" color={colors.accent} style={{ textTransform: 'none', fontWeight: '800' }}>
          {number}
        </Text>
      </View>
      <View style={{ flex: 1, gap: 4 }}>
        <Text variant="small" style={{ fontWeight: '700' }}>
          {label}
        </Text>
        <Text variant="caption" color={colors.muted} style={{ textTransform: 'none' }}>
          {detail}
        </Text>
        {children}
      </View>
    </View>
  );
}

export function QuickAction({ icon, label, onPress }: { icon: string; label: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.quickAction, pressed && { opacity: 0.7 }]}
    >
      <View style={styles.quickIcon}>
        <Text variant="heading" color={colors.accent}>
          {icon}
        </Text>
      </View>
      <Text variant="small" style={{ fontWeight: '700' }} numberOfLines={1}>
        {label}
      </Text>
      <Text variant="heading" color={colors.faint} style={{ position: 'absolute', right: 12, top: 12 }}>
        ›
      </Text>
    </Pressable>
  );
}

