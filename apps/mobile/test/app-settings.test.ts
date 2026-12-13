import { beforeEach, describe, expect, it, vi } from 'vitest';

const native = vi.hoisted(() => ({
  platform: { OS: 'ios' },
  openSettings: vi.fn(async () => undefined),
  sendIntent: vi.fn(async (_action: string, _extras?: Array<{ key: string; value: string }>) => undefined),
}));

vi.mock('react-native', () => ({
  Platform: native.platform,
  Linking: { openSettings: native.openSettings, sendIntent: native.sendIntent },
}));

import { openNotificationSettings } from '../src/platform/app-settings.native';

describe('native notification settings link', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    native.platform.OS = 'ios';
    native.openSettings.mockResolvedValue(undefined);
    native.sendIntent.mockResolvedValue(undefined);
  });

  it('opens app settings on iOS, where Notifications is the next row', async () => {
    expect(await openNotificationSettings()).toBe(true);

    expect(native.openSettings).toHaveBeenCalledTimes(1);
    expect(native.sendIntent).not.toHaveBeenCalled();
  });

  it('opens this app’s notification page on Android', async () => {
    native.platform.OS = 'android';

    expect(await openNotificationSettings()).toBe(true);

    expect(native.sendIntent).toHaveBeenCalledWith('android.settings.APP_NOTIFICATION_SETTINGS', [
      { key: 'android.provider.extra.APP_PACKAGE', value: 'com.trainercompanion.app' },
    ]);
    expect(native.openSettings).not.toHaveBeenCalled();
  });

  it('falls back to app details when the Android intent is refused', async () => {
    native.platform.OS = 'android';
    native.sendIntent.mockRejectedValueOnce(new Error('no activity'));

    expect(await openNotificationSettings()).toBe(true);

    expect(native.sendIntent).toHaveBeenCalledTimes(1);
    expect(native.openSettings).toHaveBeenCalledTimes(1);
  });

  it('returns false when both the intent and the settings page fail', async () => {
    native.platform.OS = 'android';
    native.sendIntent.mockRejectedValueOnce(new Error('no activity'));
    native.openSettings.mockRejectedValueOnce(new Error('settings is unavailable'));

    expect(await openNotificationSettings()).toBe(false);
  });

  it('returns false when the settings page fails on iOS', async () => {
    native.openSettings.mockRejectedValueOnce(new Error('settings is unavailable'));

    expect(await openNotificationSettings()).toBe(false);
  });
});
