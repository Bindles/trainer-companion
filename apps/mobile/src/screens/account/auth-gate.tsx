import { Pressable, SafeAreaView, ScrollView, View } from 'react-native';
import type { AuthProviderId } from '../../auth/helpers';
import { useAuth } from '../../auth/AuthProvider';
import { AuroraField } from '../../components/account';
import { Callout, Text } from '../../components/ui';
import { useNav } from '../../navigation';
import { useApp } from '../../store';
import { colors, spacing } from '../../theme';
import { authErrorCopy, ProviderButton } from './parts';
import { styles } from './styles';

const GOOGLE_PROVIDER = {
  id: 'google' as const,
  label: 'Continue with Google',
  labelJa: 'Googleで続ける',
};

const FREEBUFF_PROVIDER = {
  id: 'freebuff' as const,
  label: 'Sign in with Freebuff',
  labelJa: 'Freebuffでサインイン',
};

// Google is the single primary action on every platform. Apple and GitHub stay
// available underneath, and the local app never waits for any of them.
const OTHER_PROVIDERS: Array<{ id: AuthProviderId; label: string; labelJa: string }> = [
  { id: 'apple', label: 'Continue with Apple', labelJa: 'Appleで続ける' },
  { id: 'github', label: 'Continue with GitHub', labelJa: 'GitHubで続ける' },
];

/** Rendered only when an auth provider is configured (see AccountRouter). */
export function AuthGate() {
  const { tr } = useApp();
  const { back } = useNav();
  const { busyProvider, error, signIn, enterPreview, method } = useAuth();
  const isFreebuff = method === 'freebuff';
  const errorCopy = error ? authErrorCopy(error.code, tr, method) : null;

  const localCta = (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={tr('Open a local dashboard preview', 'ローカルダッシュボードをプレビュー')}
      onPress={enterPreview}
      style={({ pressed }) => [styles.previewRow, pressed && { opacity: 0.7 }]}
    >
      <View style={styles.previewIcon}>
        <Text variant="heading" color={colors.violet}>
          ◈
        </Text>
      </View>
      <View style={{ flex: 1 }}>
        <Text variant="body" style={{ fontWeight: '700' }}>
          {tr('Preview the dashboard', 'ダッシュボードをプレビュー')}
        </Text>
        <Text variant="small" color={colors.muted}>
          {tr(
            'Sample identity · uses this device’s real local numbers',
            'サンプル身元 · この端末の実際のデータを使用',
          )}
        </Text>
      </View>
      <Text variant="heading" color={colors.faint}>
        ›
      </Text>
    </Pressable>
  );

  const continueWithout = (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={tr('Continue without an account', 'アカウントなしで続ける')}
      onPress={back}
      style={({ pressed }) => [styles.continueRow, pressed && { opacity: 0.7 }]}
    >
      <View style={{ flex: 1, gap: 1 }}>
        <Text variant="body" style={{ fontWeight: '700' }}>
          {tr('Continue without an account', 'アカウントなしで続ける')}
        </Text>
        <Text variant="small" color={colors.muted}>
          {isFreebuff
            ? tr(
                'The app works signed out. Linking a Freebuff account is optional.',
                'サインアウトでも使えます。Freebuffアカウントの連携は任意です。',
              )
            : tr(
                'The app works signed out. Cloud backup is optional.',
                'サインアウトでも使えます。クラウドバックアップは任意です。',
              )}
        </Text>
      </View>
      <Text variant="heading" color={colors.faint}>
        ›
      </Text>
    </Pressable>
  );

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.gateContent} keyboardShouldPersistTaps="handled">
        <View style={styles.hero}>
          <AuroraField />
          <View style={styles.heroTop}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={tr('Back', '戻る')}
              onPress={back}
              hitSlop={12}
              style={styles.heroBack}
            >
              <Text variant="heading" color={colors.nightText}>
                ‹
              </Text>
            </Pressable>
            <View style={styles.heroBrand}>
              <Text variant="caption" color={colors.nightText} style={{ letterSpacing: 1.4 }}>
                TRAINER COMPANION
              </Text>
            </View>
            <View style={styles.heroSpacer} />
            <View style={styles.heroPill}>
              <View style={styles.heroDot} />
              <Text variant="caption" color={colors.neon} style={{ textTransform: 'none', fontSize: 10 }}>
                {tr('OPTIONAL', '任意')}
              </Text>
            </View>
          </View>
          <Text variant="display" color={colors.nightText} style={{ marginTop: spacing.xl }}>
            {tr('One tap.', 'ワンタップで。')}
          </Text>
          <Text variant="display" color={colors.neon} style={{ marginTop: -2 }}>
            {tr('Your archive, in focus.', '記録を、ひとつの視点へ。')}
          </Text>
          <Text variant="body" color={colors.nightMuted} style={{ marginTop: spacing.md, maxWidth: 370 }}>
            {isFreebuff
              ? tr(
                  'Sign in with Freebuff to link a trainer profile and open your dashboard. Use Google, GitHub or Apple through one account. Everything else works without an account.',
                  'Freebuffでサインインしてトレーナープロフィールを連携し、ダッシュボードを開けます。Google・GitHub・Appleをひとつのアカウントで使えます。それ以外はアカウントなしで動作します。',
                )
              : tr(
                  'Sign in with Google to link a trainer profile, open your dashboard and use optional cloud backup. Everything else works without an account.',
                  'Googleでサインインしてトレーナープロフィールを連携し、ダッシュボードと任意のクラウドバックアップを使えます。それ以外はアカウントなしで動作します。',
                )}
          </Text>
          <View style={styles.heroTags}>
            <View style={styles.heroTag}>
              <Text variant="caption" color={colors.neonSoft} style={{ textTransform: 'none', fontSize: 10 }}>
                {isFreebuff ? tr('Freebuff account', 'Freebuffアカウント') : tr('Google one tap', 'Googleワンタップ')}
              </Text>
            </View>
            <View style={styles.heroTag}>
              <Text variant="caption" color={colors.neonSoft} style={{ textTransform: 'none', fontSize: 10 }}>
                {tr('Local by default', '既定でローカル')}
              </Text>
            </View>
            <View style={styles.heroTag}>
              <Text variant="caption" color={colors.neonSoft} style={{ textTransform: 'none', fontSize: 10 }}>
                {tr('Skip anytime', 'いつでもスキップ')}
              </Text>
            </View>
          </View>
        </View>

        <View style={styles.gateBody}>
          <View style={styles.gateSection}>
            <Text variant="caption" color={colors.muted}>
              {isFreebuff ? tr('ACCOUNT SIGN-IN', 'アカウントサインイン') : tr('ONE-TAP SIGN-IN', 'ワンタップサインイン')}
            </Text>
            {isFreebuff ? (
              <ProviderButton
                provider={FREEBUFF_PROVIDER.id}
                label={tr(FREEBUFF_PROVIDER.label, FREEBUFF_PROVIDER.labelJa)}
                onPress={() => void signIn(FREEBUFF_PROVIDER.id)}
                busy={busyProvider === FREEBUFF_PROVIDER.id}
                disabled={Boolean(busyProvider)}
                primary
              />
            ) : (
              <ProviderButton
                provider={GOOGLE_PROVIDER.id}
                label={tr(GOOGLE_PROVIDER.label, GOOGLE_PROVIDER.labelJa)}
                onPress={() => void signIn(GOOGLE_PROVIDER.id)}
                busy={busyProvider === GOOGLE_PROVIDER.id}
                disabled={Boolean(busyProvider)}
                primary
              />
            )}
            <Text variant="caption" color={colors.faint} style={{ textTransform: 'none' }}>
              {isFreebuff
                ? tr(
                    'No password. Freebuff handles Google, GitHub or Apple, and you can still skip sign-in and use everything locally.',
                    'パスワード不要。FreebuffがGoogle・GitHub・Appleを処理します。サインインをスキップしても、すべてローカルで使えます。',
                  )
                : tr(
                    'One click with Google. No password. You can still skip sign-in and use everything locally.',
                    'Googleでワンクリック。パスワード不要。サインインをスキップしても、すべてローカルで使えます。',
                  )}
            </Text>
          </View>

          {!isFreebuff ? (
            <View style={styles.gateSection}>
              <Text variant="caption" color={colors.muted}>
                {tr('OTHER WAYS', 'その他の方法')}
              </Text>
              {OTHER_PROVIDERS.map((provider) => (
                <ProviderButton
                  key={provider.id}
                  provider={provider.id}
                  label={tr(provider.label, provider.labelJa)}
                  onPress={() => void signIn(provider.id)}
                  busy={busyProvider === provider.id}
                  disabled={Boolean(busyProvider)}
                />
              ))}
            </View>
          ) : null}

          {error && errorCopy ? (
            <Callout tone="danger" title={errorCopy.title}>
              <Text variant="small" color={colors.danger}>
                {errorCopy.body}
              </Text>
              {error.detail ? (
                <Text variant="caption" color={colors.danger} style={{ textTransform: 'none', marginTop: 4 }}>
                  {error.detail}
                </Text>
              ) : null}
            </Callout>
          ) : null}

          <View style={styles.gateSection}>
            <Text variant="caption" color={colors.muted}>
              {tr('LOCAL ONLY', 'ローカルのみ')}
            </Text>
            {continueWithout}
            {localCta}
          </View>

          <Text variant="caption" color={colors.faint} align="center" style={{ textTransform: 'none', lineHeight: 17 }}>
            {isFreebuff
              ? tr(
                  'Your Freebuff account is optional. The free core loop, box, scans and parties work signed out. Signing in links an identity; it does not upload the collection. Trainer Companion never asks for a Pokémon GO or Niantic login.',
                  'Freebuffアカウントは任意です。無料の基本機能・ボックス・スキャン・パーティはサインアウトでも使えます。サインインは身元の連携で、コレクションはアップロードされません。Trainer CompanionがポケモンGOやNianticのログインを求めることはありません。',
                )
              : tr(
                  'Your account is optional. The free core loop, box, scans and parties work signed out. Cloud backup is a manual account action; signing in alone uploads no collection data. Trainer Companion never asks for a Pokémon GO or Niantic login.',
                  'アカウントは任意です。無料の基本機能・ボックス・スキャン・パーティはサインアウトでも使えます。クラウドバックアップは手動のアカウント機能で、サインインだけではコレクションのデータはアップロードされません。Trainer CompanionがポケモンGOやNianticのログインを求めることはありません。',
                )}
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
