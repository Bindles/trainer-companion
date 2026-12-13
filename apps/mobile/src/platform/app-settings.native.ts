import { Linking, Platform } from 'react-native';

/** Must match expo.android.package in app.json. */
const ANDROID_PACKAGE = 'com.trainercompanion.app';

/**
 * Opens the OS page where the user can allow notifications for this app.
 * Android goes straight to this app's notification page. iOS opens the app's
 * settings page, where Notifications is the next row. Returns false when the
 * OS refuses to open either page, so the caller can print the exact path.
 */
export async function openNotificationSettings(): Promise<boolean> {
  if (Platform.OS === 'android') {
    try {
      await Linking.sendIntent('android.settings.APP_NOTIFICATION_SETTINGS', [
        { key: 'android.provider.extra.APP_PACKAGE', value: ANDROID_PACKAGE },
      ]);
      return true;
    } catch {
      // Some Android builds refuse the intent. Fall back to the app details page.
    }
  }
  try {
    await Linking.openSettings();
    return true;
  } catch {
    return false;
  }
}
