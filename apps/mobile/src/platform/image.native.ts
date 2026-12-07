import { File as ExpoFile } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';
import type { PickedImage } from './image';

export async function readImageFiles(_files: readonly File[]): Promise<PickedImage[]> {
  return [];
}

/**
 * Native picks carry a file URI, not bytes. Reading one file at a time keeps
 * a 30-screenshot batch from retaining 30 base64 strings in JS memory.
 */
export async function loadImageSource(image: PickedImage): Promise<string | null> {
  try {
    return await new ExpoFile(image.uri).base64();
  } catch {
    return null;
  }
}

export async function pickScreenshots(): Promise<PickedImage[]> {
  const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted) return [];
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    // The picker must return URIs only. Asking for base64 here buffers every
    // selected screenshot before the first OCR pass even starts.
    base64: false,
    quality: 0.9,
    allowsMultipleSelection: true,
    selectionLimit: 30,
    orderedSelection: true,
  });
  if (result.canceled) return [];
  return result.assets.map((asset) => ({
    uri: asset.uri,
    width: asset.width,
    height: asset.height,
  }));
}

export type { PickedImage } from './image';
