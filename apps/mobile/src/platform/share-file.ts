import type { ShareFileKind } from './file-types';

/**
 * Web and root-test fallback. The browser downloads the file, and a test never
 * opens a share sheet, so this reports false and the caller uses that path.
 * Metro resolves share-file.native.ts on iOS and Android.
 */
export async function shareFile(
  _filename: string,
  _contents: string,
  _kind: ShareFileKind,
): Promise<boolean> {
  return false;
}
