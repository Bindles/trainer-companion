import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';
import { SHARE_FILE_TYPES, type ShareFileKind } from './file-types';

/**
 * Writes a real file to the cache and opens the OS share sheet with that file.
 * Used for SVG cards and .ics invites, so a phone receives an attachment rather
 * than a wall of text. Returns false when sharing is unavailable, and the
 * caller falls back to text.
 */
export async function shareFile(
  filename: string,
  contents: string,
  kind: ShareFileKind,
): Promise<boolean> {
  try {
    if (!(await Sharing.isAvailableAsync())) return false;
    const type = SHARE_FILE_TYPES[kind];
    // expo-sharing only applies a UTI when the cache name has no matching
    // suffix. On iOS, hand over the stem so the UTI adds the canonical .svg or
    // .ics suffix to the staged share item. Android keeps the suffix and uses
    // the MIME type.
    const cacheName = Platform.OS === 'ios' ? filename.replace(/\.[^.]+$/, '') : filename;
    const file = new File(Paths.cache, cacheName);
    await file.write(contents);
    await Sharing.shareAsync(file.uri, {
      mimeType: type.mimeType,
      UTI: type.UTI,
      dialogTitle: filename,
    });
    return true;
  } catch {
    return false;
  }
}
