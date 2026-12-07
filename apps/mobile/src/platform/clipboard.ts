/**
 * Clipboard adapter. Native uses Expo Clipboard; the browser harness uses the
 * async Clipboard API with a textarea fallback for iframes that deny it.
 */
export async function copyText(text: string): Promise<boolean> {
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      // A browser can leave writeText pending (a document without focus, or a
      // permission prompt), so bound it. Copying is a convenience and must
      // never stall the action that asked for it.
      const wrote = await Promise.race([
        navigator.clipboard.writeText(text).then(() => true).catch(() => false),
        new Promise<boolean>((resolve) => setTimeout(() => resolve(false), 1200)),
      ]);
      if (wrote) return true;
    }
  } catch {
    // fall through
  }
  if (typeof document === 'undefined') return false;
  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(area);
    return ok;
  } catch {
    return false;
  }
}
