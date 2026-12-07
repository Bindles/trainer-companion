import { copyText } from './clipboard';

export async function shareText(text: string): Promise<boolean> {
  const nav = typeof navigator === 'undefined' ? null : navigator;
  if (nav?.share) {
    try {
      await nav.share({ text });
      return true;
    } catch {
      return false;
    }
  }
  return copyText(text);
}
