import { Platform } from 'react-native';
import { downloadText } from './platform/download';
import { SHARE_FILE_TYPES } from './platform/file-types';
import { shareFile } from './platform/share-file';

export type CatchCardExport = 'downloaded' | 'shared' | 'unavailable';

/**
 * Web downloads the SVG; native opens the share sheet for the SVG file.
 * A test or an unsupported environment reports 'unavailable' so the caller
 * can tell the trainer instead of claiming success.
 */
export function catchCardFilename(formId: string, cp: number): string {
  return `catch-${formId}-${cp}.svg`;
}

export async function exportCatchCard(
  svg: string,
  filename: string,
  platformOS: string = Platform.OS,
): Promise<CatchCardExport> {
  if (platformOS === 'web' && downloadText(filename, svg, SHARE_FILE_TYPES.svg.mimeType)) {
    return 'downloaded';
  }
  if (await shareFile(filename, svg, 'svg')) return 'shared';
  return 'unavailable';
}

/** One shared notice mapping so the Pokémon panel and catch feed say the same thing. */
export function catchCardExportNotice(
  result: CatchCardExport,
  tr: (en: string, ja: string) => string,
): { message: string; tone: 'success' | 'warning' } {
  if (result === 'downloaded') {
    return { message: tr('Catch card downloaded as an SVG.', '捕獲カードをSVGで書き出しました。'), tone: 'success' };
  }
  if (result === 'shared') {
    return {
      message: tr('Catch card file opened in the share sheet.', '捕獲カードのファイルを共有シートで開きました。'),
      tone: 'success',
    };
  }
  return {
    message: tr('Sharing is unavailable on this device.', 'この端末では共有できません。'),
    tone: 'warning',
  };
}
