import * as Notifications from 'expo-notifications';
import type { ReminderSpec } from './notifications';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

export async function scheduleReminder(spec: ReminderSpec): Promise<boolean> {
  try {
    const permission = await Notifications.requestPermissionsAsync();
    if (!permission.granted) return false;
    await Notifications.scheduleNotificationAsync({
      identifier: spec.id,
      content: { title: spec.title, body: spec.body },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: new Date(spec.triggerAt) },
    });
    return true;
  } catch {
    return false;
  }
}

export async function scheduleDailyReminder(
  id: string,
  hour: number,
  title: string,
  body: string,
): Promise<boolean> {
  try {
    const permission = await Notifications.requestPermissionsAsync();
    if (!permission.granted) return false;
    const safeHour = Math.min(23, Math.max(0, Math.round(hour)));
    // Replace any previous copy so changing quiet hours cannot leave two
    // reminders at different hours behind.
    await Notifications.cancelScheduledNotificationAsync(id).catch(() => undefined);
    await Notifications.scheduleNotificationAsync({
      identifier: id,
      content: { title, body },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DAILY,
        hour: safeHour,
        minute: 0,
      },
    });
    return true;
  } catch {
    return false;
  }
}

export async function cancelReminder(id: string): Promise<void> {
  try {
    await Notifications.cancelScheduledNotificationAsync(id);
  } catch {
    // an already-fired notification is not an error
  }
}

export async function notificationsAvailable(): Promise<boolean> {
  try {
    const permission = await Notifications.getPermissionsAsync();
    return permission.granted;
  } catch {
    return false;
  }
}

export async function requestNotificationPermission(): Promise<boolean> {
  try {
    const permission = await Notifications.requestPermissionsAsync();
    return permission.granted;
  } catch {
    return false;
  }
}

let lastConsumedId: string | null = null;

function autoResultFromResponse(response: Notifications.NotificationResponse | null): string | null {
  const data = response?.notification.request.content.data;
  const result = data?.autoIvResult;
  return typeof result === 'string' ? result : null;
}

export async function consumeAutoScanNotification(): Promise<string | null> {
  try {
    const response = await Notifications.getLastNotificationResponseAsync();
    if (!response) return null;
    const id = response.notification.request.identifier;
    if (id === lastConsumedId) return null;
    const result = autoResultFromResponse(response);
    if (result) lastConsumedId = id;
    return result;
  } catch {
    return null;
  }
}

export function onNotificationResponse(handler: () => void): () => void {
  const subscription = Notifications.addNotificationResponseReceivedListener(() => handler());
  return () => subscription.remove();
}

export type { ReminderSpec } from './notifications';
