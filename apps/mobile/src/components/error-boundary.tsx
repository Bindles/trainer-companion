import React from 'react';
import { Platform, View } from 'react-native';
import { Button, Text } from './ui';
import { colors, spacing } from '../theme';

interface State {
  error: Error | null;
}

/**
 * Last line of defence around the shell. A screen that throws during render
 * should not leave the trainer staring at a blank page: the boundary shows the
 * message, keeps it selectable for a support report, and offers a reset that
 * re-renders the shell without reloading the app (and without losing the local
 * repository, which lives outside React).
 */
export class AppErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  override state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  override componentDidCatch(error: Error, info: React.ErrorInfo): void {
    // Keep the console report: the app has no crash uploader, and a developer
    // running the web harness or Metro needs the component stack.
    console.error('Trainer Companion screen error', error, info.componentStack);
  }

  override render(): React.ReactNode {
    if (!this.state.error) return this.props.children;
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg, justifyContent: 'center', padding: spacing.xl, gap: spacing.md }}>
        <Text variant="title">{'Something went wrong'}</Text>
        <Text variant="body" color={colors.muted}>{'画面でエラーが発生しました。'}</Text>
        <Text variant="small" color={colors.muted}>
          {'Your box, parties and settings are still on this device. Try again, or restart the app if this screen returns.'}
        </Text>
        <Text variant="small" color={colors.muted}>
          {'ボックス・パーティ・設定は端末に残っています。もう一度お試しください。'}
        </Text>
        <View style={{ backgroundColor: colors.surfaceAlt, borderRadius: 12, padding: spacing.md }}>
          <Text variant="mono" color={colors.danger} selectable>
            {this.state.error.message || String(this.state.error)}
          </Text>
        </View>
        <Button label={'Try again / 再試行'} onPress={() => this.setState({ error: null })} />
        {Platform.OS === 'web' ? (
          <Button
            label={'Reload the app / アプリを再読み込み'}
            variant="secondary"
            onPress={() => {
              if (typeof window !== 'undefined') window.location.reload();
            }}
          />
        ) : null}
      </View>
    );
  }
}
