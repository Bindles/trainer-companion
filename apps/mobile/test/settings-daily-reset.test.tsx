// @vitest-environment happy-dom
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { defaultSettings } from '../src/settings';
import { SettingsScreen } from '../src/screens/more';

const appState = vi.hoisted(() => ({ current: null as Record<string, unknown> | null }));
const navState = vi.hoisted(() => ({ current: null as Record<string, unknown> | null }));
const adapter = vi.hoisted(() => ({
  scheduleDaily: vi.fn(async (..._args: unknown[]) => true),
  cancel: vi.fn(async (..._args: unknown[]) => undefined),
}));
const platform = vi.hoisted(() => ({ os: 'ios' }));
const opener = vi.hoisted(() => ({ open: vi.fn(async () => true) }));
const permissions = vi.hoisted(() => ({ available: true }));
const appStateEvents = vi.hoisted(() => ({ listeners: new Set<(state: string) => void>() }));

// The screen reads Platform.OS to decide whether local reminders exist.
vi.mock('react-native', async () => {
  const web = await import('react-native-web');
  return {
    ...web,
    Platform: {
      ...web.Platform,
      get OS() {
        return platform.os;
      },
    },
    AppState: {
      addEventListener: (_type: string, handler: (state: string) => void) => {
        appStateEvents.listeners.add(handler);
        return { remove: () => appStateEvents.listeners.delete(handler) };
      },
    },
  };
});
vi.mock('../src/platform/notifications', () => ({
  scheduleReminder: vi.fn(async () => false),
  scheduleDailyReminder: adapter.scheduleDaily,
  cancelReminder: adapter.cancel,
  notificationsAvailable: vi.fn(async () => permissions.available),
  requestNotificationPermission: vi.fn(async () => true),
  consumeAutoScanNotification: vi.fn(async () => null),
  onNotificationResponse: vi.fn(() => () => undefined),
}));
vi.mock('../src/platform/app-settings', () => ({ openNotificationSettings: opener.open }));
vi.mock('../src/store', () => ({ useApp: () => appState.current }));
vi.mock('../src/navigation', () => ({ useNav: () => navState.current }));
vi.mock('../src/auth/AuthProvider', () => ({ useAuth: () => ({ profile: null }) }));
vi.mock('../src/chat/RelayProvider', () => ({ useRelay: () => ({ configured: false }) }));
vi.mock('../src/use-event-checklists', () => ({
  useEventChecklists: () => ({ summary: { done: 0, items: 0 } }),
}));
vi.mock('../src/metrics', () => ({
  readMetrics: vi.fn(async () => null),
  setMetricsOptIn: vi.fn(async () => undefined),
  clearMetrics: vi.fn(async () => undefined),
}));
vi.mock('../src/platform/confirm', () => ({ confirmAction: vi.fn(async () => false) }));
vi.mock('../src/platform/clipboard', () => ({ copyText: vi.fn(async () => false) }));
vi.mock('../src/platform/share', () => ({ shareText: vi.fn(async () => false) }));
vi.mock('../src/platform/download', () => ({ downloadText: vi.fn(() => false) }));
vi.mock('../src/native/autoCapture', () => ({ stopAutoCapture: vi.fn(async () => undefined) }));
vi.mock('../src/ocr/failures', () => ({
  clearFailures: vi.fn(),
  exportFailures: vi.fn(),
  failureSummary: vi.fn(() => ''),
  listFailures: vi.fn(() => []),
}));
vi.mock('../src/screens/more/profile', () => ({ ProfileTab: () => <div>profile</div> }));
vi.mock('../src/screens/more/customize', () => ({ CustomizeTab: () => <div>customize</div> }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

type QuietHours = [number, number];

function context(notifications: { dailyReset: boolean; quietHours: QuietHours }) {
  const settings = defaultSettings();
  settings.notifications = notifications;
  return {
    settings,
    setSetting: vi.fn(),
    setLanguage: vi.fn(),
    tr: (en: string) => en,
    language: 'en',
    pro: false,
    bundle: { meta: { sampleRotation: false, version: '1.0.0' } },
    entitlement: { plan: 'free', expiresAt: null },
    showNotice: vi.fn(),
  };
}

let root: Root | null = null;
let container: HTMLElement | null = null;

async function renderScreen() {
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  await act(async () => {
    root?.render(<SettingsScreen />);
  });
}

async function click(element: Element | null | undefined, label: string) {
  expect(element, label).toBeTruthy();
  await act(async () => {
    (element as HTMLElement).click();
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

function button(label: string): Element | undefined {
  return [...(container?.querySelectorAll('[role="button"]') ?? [])].find(
    (entry) => entry.textContent?.trim() === label || entry.getAttribute('aria-label') === label,
  );
}

function dailySwitch(): Element | null {
  return container?.querySelector('[aria-label="Daily reset reminder"]') ?? null;
}

function dailySwitchInput(): HTMLInputElement | null {
  const element = dailySwitch();
  if (!element) return null;
  return element instanceof HTMLInputElement ? element : element.querySelector('input');
}

async function openSettings() {
  await click(button('Settings'), 'Settings section');
}

beforeEach(() => {
  appState.current = context({ dailyReset: false, quietHours: [8, 12] });
  navState.current = {
    back: vi.fn(),
    push: vi.fn(),
    selectTab: vi.fn(),
    openModal: vi.fn(),
    openAccount: vi.fn(),
  };
  adapter.scheduleDaily.mockResolvedValue(true);
  platform.os = 'ios';
  opener.open.mockResolvedValue(true);
  permissions.available = true;
  appStateEvents.listeners.clear();
});

afterEach(() => {
  act(() => root?.unmount());
  container?.remove();
  root = null;
  container = null;
  vi.clearAllMocks();
});

describe('native daily-reset switch', () => {
  it('schedules at local midnight and saves the switch', async () => {
    await renderScreen();
    await openSettings();
    expect(adapter.cancel).not.toHaveBeenCalled();
    expect(adapter.scheduleDaily).not.toHaveBeenCalled();
    expect(dailySwitchInput()?.checked).toBe(false);

    await click(dailySwitch(), 'daily reset switch');

    expect(adapter.cancel).toHaveBeenCalledWith('daily-reset');
    expect(adapter.scheduleDaily).toHaveBeenCalledWith(
      'daily-reset',
      0,
      'Daily reset',
      'Daily tasks and streaks reset at local midnight.',
    );
    expect(adapter.cancel.mock.invocationCallOrder[0]).toBeLessThan(
      adapter.scheduleDaily.mock.invocationCallOrder[0]!,
    );
    expect(appState.current?.setSetting).toHaveBeenCalledWith('notifications', {
      dailyReset: true,
      quietHours: [8, 12],
    });
    expect(appState.current?.showNotice).toHaveBeenCalledWith(
      'Daily reset reminder scheduled for local midnight.',
      'success',
    );
  });

  it('stays off, warns, and offers Settings when notification permission is denied', async () => {
    permissions.available = false;
    adapter.scheduleDaily.mockResolvedValue(false);
    await renderScreen();
    await openSettings();
    expect(adapter.cancel).not.toHaveBeenCalled();
    expect(adapter.scheduleDaily).not.toHaveBeenCalled();

    await click(dailySwitch(), 'daily reset switch');

    expect(adapter.scheduleDaily).toHaveBeenCalled();
    expect(dailySwitchInput()?.checked).toBe(false);
    expect(appState.current?.setSetting).toHaveBeenCalledWith('notifications', {
      dailyReset: false,
      quietHours: [8, 12],
    });
    expect(appState.current?.showNotice).toHaveBeenCalledWith(
      'Notification permission was denied, so the reminder stays off.',
      'warning',
    );
    expect(appState.current?.showNotice).not.toHaveBeenCalledWith(
      'Daily reset reminder scheduled for local midnight.',
      'success',
    );
    expect(container?.textContent).toContain('Notification permission was denied, so the reminder stays off.');

    const settingsButton = button('Open notification settings');
    expect(settingsButton, 'notification settings button').toBeTruthy();
    await click(settingsButton, 'open notification settings');

    expect(opener.open).toHaveBeenCalledTimes(1);
    expect(appState.current?.showNotice).not.toHaveBeenCalledWith(
      'Open the system settings for Trainer Companion, then open Notifications.',
      'info',
    );
  });

  it('offers the same Settings button on Android', async () => {
    platform.os = 'android';
    permissions.available = false;
    adapter.scheduleDaily.mockResolvedValue(false);
    await renderScreen();
    await openSettings();

    await click(dailySwitch(), 'daily reset switch');

    expect(dailySwitchInput()?.checked).toBe(false);
    expect(container?.textContent).toContain('Notification permission was denied, so the reminder stays off.');
    const settingsButton = button('Open notification settings');
    expect(settingsButton, 'notification settings button').toBeTruthy();
    await click(settingsButton, 'open notification settings');
    expect(opener.open).toHaveBeenCalledTimes(1);
  });

  it('does not claim a denial when permission is granted but scheduling fails', async () => {
    adapter.scheduleDaily.mockResolvedValue(false);
    await renderScreen();
    await openSettings();

    await click(dailySwitch(), 'daily reset switch');

    expect(appState.current?.showNotice).toHaveBeenCalledWith(
      'The reminder could not be scheduled. Try again.',
      'warning',
    );
    expect(button('Open notification settings')).toBeUndefined();
    expect(container?.textContent).not.toContain('Notification permission was denied');
  });

  it('clears the warning when permission is granted and the app returns', async () => {
    permissions.available = false;
    adapter.scheduleDaily.mockResolvedValue(false);
    await renderScreen();
    await openSettings();
    await click(dailySwitch(), 'daily reset switch');
    expect(button('Open notification settings'), 'notification settings button').toBeTruthy();

    permissions.available = true;
    await act(async () => {
      appStateEvents.listeners.forEach((handler) => handler('active'));
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    expect(button('Open notification settings')).toBeUndefined();
    expect(container?.textContent).not.toContain('Notification permission was denied');
  });

  it('keeps the notification settings path off the web preview', async () => {
    platform.os = 'web';
    await renderScreen();
    await openSettings();

    expect(button('Open notification settings')).toBeUndefined();
    expect(container?.textContent).toContain('This web preview cannot schedule local notifications.');
  });

  it('names the exact path when the settings page will not open', async () => {
    opener.open.mockResolvedValueOnce(false);
    permissions.available = false;
    adapter.scheduleDaily.mockResolvedValue(false);
    await renderScreen();
    await openSettings();

    await click(dailySwitch(), 'daily reset switch');
    await click(button('Open notification settings'), 'open notification settings');

    expect(appState.current?.showNotice).toHaveBeenCalledWith(
      'Open the system settings for Trainer Companion, then open Notifications.',
      'info',
    );
  });

  it('cancels the reminder when quiet hours start to cover 00:00', async () => {
    appState.current = context({ dailyReset: true, quietHours: [1, 5] });
    await renderScreen();
    await openSettings();
    // The mount effect already replaced the saved reminder once.
    expect(adapter.scheduleDaily).toHaveBeenCalledTimes(1);
    vi.clearAllMocks();

    await click(button('Quiet hours start From −'), 'quiet hours start minus');

    expect(adapter.cancel).toHaveBeenCalledWith('daily-reset');
    expect(adapter.scheduleDaily).not.toHaveBeenCalled();
    expect(appState.current?.setSetting).toHaveBeenCalledWith('notifications', {
      quietHours: [0, 5],
      dailyReset: false,
    });
    expect(appState.current?.showNotice).toHaveBeenCalledWith(
      'Quiet hours now cover 00:00, so the daily reset reminder was turned off.',
      'warning',
    );
  });

  it('re-arms a saved switch when Settings opens', async () => {
    appState.current = context({ dailyReset: true, quietHours: [8, 12] });
    await renderScreen();

    expect(adapter.cancel).toHaveBeenCalledTimes(1);
    expect(adapter.cancel).toHaveBeenCalledWith('daily-reset');
    expect(adapter.scheduleDaily).toHaveBeenCalledTimes(1);
    expect(adapter.scheduleDaily).toHaveBeenCalledWith(
      'daily-reset',
      0,
      'Daily reset',
      'Daily tasks and streaks reset at local midnight.',
    );
    expect(appState.current?.setSetting).not.toHaveBeenCalled();
  });

  it('does not reschedule when quiet hours still allow 00:00', async () => {
    appState.current = context({ dailyReset: true, quietHours: [1, 5] });
    await renderScreen();
    await openSettings();
    vi.clearAllMocks();

    await click(button('Quiet hours start From +'), 'quiet hours start plus');

    expect(adapter.cancel).not.toHaveBeenCalled();
    expect(adapter.scheduleDaily).not.toHaveBeenCalled();
    expect(appState.current?.setSetting).toHaveBeenCalledWith('notifications', {
      quietHours: [2, 5],
      dailyReset: true,
    });
  });

  it('turns the switch off and cancels without scheduling', async () => {
    appState.current = context({ dailyReset: true, quietHours: [1, 5] });
    await renderScreen();
    await openSettings();
    expect(dailySwitchInput()?.checked).toBe(true);
    vi.clearAllMocks();

    await click(dailySwitch(), 'daily reset switch');

    expect(adapter.cancel).toHaveBeenCalledWith('daily-reset');
    expect(adapter.scheduleDaily).not.toHaveBeenCalled();
    expect(appState.current?.setSetting).toHaveBeenCalledWith('notifications', {
      dailyReset: false,
      quietHours: [1, 5],
    });
  });

  it('turns a saved switch off when the re-arm is denied', async () => {
    appState.current = context({ dailyReset: true, quietHours: [8, 12] });
    permissions.available = false;
    adapter.scheduleDaily.mockResolvedValue(false);
    await renderScreen();

    expect(adapter.cancel).toHaveBeenCalledTimes(1);
    expect(adapter.scheduleDaily).toHaveBeenCalledTimes(1);
    expect(appState.current?.setSetting).toHaveBeenCalledWith('notifications', {
      dailyReset: false,
      quietHours: [8, 12],
    });

    await openSettings();
    expect(button('Open notification settings'), 'notification settings button').toBeTruthy();
  });

  it('turns a saved switch off when quiet hours already cover 00:00', async () => {
    appState.current = context({ dailyReset: true, quietHours: [23, 7] });
    await renderScreen();

    expect(adapter.cancel).toHaveBeenCalledWith('daily-reset');
    expect(adapter.scheduleDaily).not.toHaveBeenCalled();
    expect(appState.current?.setSetting).toHaveBeenCalledWith('notifications', {
      dailyReset: false,
      quietHours: [23, 7],
    });

    await openSettings();
    expect(button('Open notification settings')).toBeUndefined();
  });
});
