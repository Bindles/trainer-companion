/**
 * Local notifications are intentionally not scheduled in the web harness.
 * The native adapter is loaded by Metro through notifications.native.ts.
 */
export interface ReminderSpec {
  id: string;
  title: string;
  body: string;
  triggerAt: number;
}

export async function scheduleReminder(_spec: ReminderSpec): Promise<boolean> {
  return false;
}

export async function cancelReminder(_id: string): Promise<void> {
  // no-op on web
}

export async function notificationsAvailable(): Promise<boolean> {
  return false;
}

export async function requestNotificationPermission(): Promise<boolean> {
  return false;
}

export async function consumeAutoScanNotification(): Promise<string | null> {
  return null;
}

export function onNotificationResponse(_handler: () => void): () => void {
  return () => undefined;
}
