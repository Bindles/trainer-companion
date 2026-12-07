/**
 * Native Vision/ML Kit bridge. The app talks to the module through
 * `requireNativeModule('VisionOcr')`; this file only carries the shared types.
 * Keeping the types here means the JS repair form and the Swift/Kotlin result
 * cannot drift apart silently.
 */
export interface NativeToken {
  text: string;
  confidence: number;
  box: { x: number; y: number; w: number; h: number };
}

export interface NativeOcrResult {
  tokens: NativeToken[];
  barSamples?: {
    atk: number[] | null;
    def: number[] | null;
    sta: number[] | null;
  };
  image: { width: number; height: number };
  profileId?: string;
}

export type RecognizeScreenshot = (
  base64: string,
  width: number,
  height: number,
  profileId?: string,
) => Promise<NativeOcrResult>;
