/**
 * The web harness has no OS settings page for this app. The caller keeps the
 * inline path text instead of opening a page that does not exist.
 */
export async function openNotificationSettings(): Promise<boolean> {
  return false;
}
