export interface PickedImage {
  uri: string;
  width: number;
  height: number;
}

/**
 * Resolve one picked image to the source string accepted by the platform OCR:
 * a data URL on web, raw base64 on native. Native reads the file on demand so
 * a batch never holds every screenshot in memory.
 */
export async function loadImageSource(_image: PickedImage): Promise<string | null> {
  return null;
}

/** Native has no paste/drop path; this stub keeps the shared call site compiling. */
export async function readImageFiles(_files: readonly File[]): Promise<PickedImage[]> {
  return [];
}

/** The web/native adapters implement real picking; this stub keeps other targets compiling. */
export async function pickScreenshots(): Promise<PickedImage[]> {
  return [];
}
