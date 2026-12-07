import React, { useEffect, useState } from 'react';
import { ActivityIndicator, SafeAreaView, View } from 'react-native';
import { useAuth } from '../../auth/AuthProvider';
import { Text } from '../../components/ui';
import { useApp } from '../../store';
import { colors, spacing } from '../../theme';
import { AuthGate } from './auth-gate';
import { Dashboard } from './dashboard';
import { accountRoute } from './route';
import { styles } from './styles';

export function AccountScreen() {
  const { loading } = useAuth();
  const { tr } = useApp();
  const [slow, setSlow] = useState(false);

  // A session restoration or a lazy auth chunk can stall on a bad connection.
  // Never leave the account tab as an endless spinner: after a short grace
  // period show the same gate (configured) or local dashboard (unconfigured).
  useEffect(() => {
    if (!loading) {
      setSlow(false);
      return;
    }
    const timer = setTimeout(() => setSlow(true), 3_000);
    return () => clearTimeout(timer);
  }, [loading]);

  if (loading && !slow) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.loading}>
          <ActivityIndicator color={colors.accent} />
          <Text variant="small" color={colors.muted} style={{ marginTop: spacing.sm }}>
            {tr('Checking your local session…', 'ローカルセッションを確認中…')}
          </Text>
        </View>
      </SafeAreaView>
    );
  }
  return <AccountRouter />;
}

export function AccountRouter() {
  const { configured, profile, preview } = useAuth();
  if (accountRoute(configured, Boolean(profile), preview) === 'dashboard') {
    return <Dashboard />;
  }
  return <AuthGate />;
}
