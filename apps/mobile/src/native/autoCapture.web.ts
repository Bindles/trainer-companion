import type { ScanResult, ScreenProfile } from '@pt/scanner';
import type { Form } from '@pt/engine';
import { autoScanDedupeKey, type AutoScanLanguage } from '../auto/autoScan';

/**
 * The OCR model and scanner are not startup code. A browser can start sharing
 * its screen without them, and most visits never open Auto IV, so load this
 * chain only when capture starts or the first frame is read.
 */
type CaptureOcr = {
  scanOcrResult: typeof import('../auto/ocrScan')['scanOcrResult'];
  captureScanFailure: typeof import('../ocr/captureFailure')['captureScanFailure'];
  preloadOcr: typeof import('./ocr.web')['preloadOcr'];
  recognizeFrame: typeof import('./ocr.web')['recognizeFrame'];
};
let ocrPromise: Promise<CaptureOcr> | null = null;
function loadOcr(): Promise<CaptureOcr> {
  ocrPromise ??= Promise.all([
    import('../auto/ocrScan'),
    import('../ocr/captureFailure'),
    import('./ocr.web'),
  ])
    .then(([scan, failure, ocr]) => ({
      scanOcrResult: scan.scanOcrResult,
      captureScanFailure: failure.captureScanFailure,
      preloadOcr: ocr.preloadOcr,
      recognizeFrame: ocr.recognizeFrame,
    }))
    .catch((error: unknown) => {
      // A failed chunk request must not poison every later retry.
      ocrPromise = null;
      throw error;
    });
  return ocrPromise;
}
import type {
  AutoCaptureListener,
  AutoCaptureStartOptions,
  AutoCaptureStatus,
} from './autoCapture';

const FRAME_INTERVAL_MS = 900;
const RESULT_COOLDOWN_MS = 20_000;
const MAX_CAPTURE_WIDTH = 1280;

// Reuse the capture and signature canvases across frames. Allocating a
// full-size canvas every 900 ms churns several megabytes per read and hands
// the garbage collector work while the game is running.
let captureCanvas: HTMLCanvasElement | null = null;
let captureCtx: CanvasRenderingContext2D | null = null;
let signatureCanvas: HTMLCanvasElement | null = null;
let signatureCtx: CanvasRenderingContext2D | null = null;

let stream: MediaStream | null = null;
let video: HTMLVideoElement | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;
let active = false;
let busy = false;
let forms: readonly Form[] = [];
let profiles: readonly ScreenProfile[] | undefined;
let language: AutoScanLanguage = 'en';
let autoLanguage = false;
let saveFailures = false;
let lastSignature: number[] | null = null;
let lastResultKey: string | null = null;
let lastResultAt = 0;
let queue: ScanResult[] = [];
let detail: string | null = null;
let reason: string | null = null;

const listeners = new Set<AutoCaptureListener>();

function supported(): boolean {
  return typeof navigator !== 'undefined' && Boolean(navigator.mediaDevices?.getDisplayMedia);
}

function status(): AutoCaptureStatus {
  return {
    supported: supported(),
    listening: active,
    platform: 'web',
    needsPermission: supported() && !active,
    reason: active ? null : reason,
    detail,
  };
}

function publish(result: ScanResult): void {
  const now = Date.now();
  const key = autoScanDedupeKey(result);
  if (key === lastResultKey && now - lastResultAt < RESULT_COOLDOWN_MS) return;
  lastResultKey = key;
  lastResultAt = now;
  if (listeners.size === 0) {
    queue.push(result);
    if (queue.length > 20) queue = queue.slice(-20);
    return;
  }
  for (const listener of listeners) {
    try {
      listener(result);
    } catch {
      // A consumer error must not stop the capture loop.
    }
  }
}

export function onAutoCaptureResult(listener: AutoCaptureListener): () => void {
  listeners.add(listener);
  if (queue.length > 0) {
    const pending = queue;
    queue = [];
    for (const result of pending) {
      try {
        listener(result);
      } catch {
        // Keep the remaining queued results flowing.
      }
    }
  }
  return () => listeners.delete(listener);
}

function makeVideo(source: MediaStream): HTMLVideoElement {
  const element = document.createElement('video');
  element.muted = true;
  element.playsInline = true;
  element.srcObject = source;
  element.style.position = 'fixed';
  element.style.width = '1px';
  element.style.height = '1px';
  element.style.left = '-10000px';
  element.style.opacity = '0';
  document.body.appendChild(element);
  return element;
}

function signatureOf(canvas: HTMLCanvasElement): number[] {
  if (!signatureCanvas) {
    signatureCanvas = document.createElement('canvas');
    signatureCanvas.width = 32;
    signatureCanvas.height = 32;
    signatureCtx = signatureCanvas.getContext('2d', { willReadFrequently: true });
  }
  if (!signatureCtx) return [];
  signatureCtx.drawImage(canvas, 0, 0, 32, 32);
  const data = signatureCtx.getImageData(0, 0, 32, 32).data;
  const out = new Array<number>(32 * 32);
  for (let i = 0; i < out.length; i++) {
    out[i] = 0.2126 * data[i * 4]! + 0.7152 * data[i * 4 + 1]! + 0.0722 * data[i * 4 + 2]!;
  }
  return out;
}

function changed(next: number[]): boolean {
  if (!lastSignature || lastSignature.length !== next.length) return true;
  let total = 0;
  for (let i = 0; i < next.length; i++) total += Math.abs(next[i]! - lastSignature[i]!);
  return total / Math.max(1, next.length) >= 5;
}

function schedule(delay = FRAME_INTERVAL_MS): void {
  if (!active) return;
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => void tick(false), delay);
}

async function tick(force: boolean): Promise<void> {
  if (!active) return;
  if (busy) {
    if (force) {
      // A manual scan waits for the frame already in flight instead of
      // starting a second Tesseract job on the same worker.
      detail = 'Reading the current frame…';
    }
    schedule(300);
    return;
  }
  if (!video || video.readyState < 2 || video.videoWidth === 0) {
    schedule(250);
    return;
  }

  busy = true;
  try {
    const scale = Math.min(1, MAX_CAPTURE_WIDTH / Math.max(1, video.videoWidth));
    if (!captureCanvas) {
      captureCanvas = document.createElement('canvas');
      captureCtx = captureCanvas.getContext('2d', { willReadFrequently: true });
    }
    const canvas = captureCanvas;
    const width = Math.max(1, Math.round(video.videoWidth * scale));
    const height = Math.max(1, Math.round(video.videoHeight * scale));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    if (!captureCtx) throw new Error('Canvas is unavailable in this browser.');
    captureCtx.drawImage(video, 0, 0, width, height);

    const signature = signatureOf(canvas);
    if (!force && !changed(signature)) {
      detail = null;
      return;
    }
    lastSignature = signature;
    detail = 'Reading the frame…';

    // Hand the frame canvas straight to OCR. Encoding it to a PNG data URL
    // and decoding it again only to crop the header wasted a full round trip
    // on every changed frame.
    const { recognizeFrame, scanOcrResult, captureScanFailure } = await loadOcr();
    const ocr = await recognizeFrame(canvas, undefined, language, {
      autoLanguage,
      captureCrop: saveFailures,
    });
    if (!ocr) {
      detail = 'No readable text in this frame.';
      return;
    }
    const result = scanOcrResult(ocr, forms, profiles);
    if (saveFailures && (!result.savable || result.status === 'rejected')) {
      await captureScanFailure(result, ocr, 'web');
    }
    if (result.status !== 'rejected') {
      publish(result);
      detail = result.savable ? 'Read complete. Saved automatically if auto-save is on.' : 'Read complete. Tap review to confirm.';
    } else {
      detail = 'Appraisal not detected. Open the IV appraisal and keep it visible.';
    }
  } catch (error) {
    reason = error instanceof Error ? error.message : 'The screen could not be read.';
    detail = null;
  } finally {
    busy = false;
    schedule();
  }
}

export async function startAutoCapture(options: AutoCaptureStartOptions): Promise<AutoCaptureStatus> {
  forms = options.forms;
  profiles = options.profiles;
  language = options.language ?? 'en';
  autoLanguage = options.autoLanguage === true;
  saveFailures = options.saveFailures === true;
  if (!supported()) {
    reason = 'This browser does not support screen sharing. Use screenshot import instead.';
    return status();
  }
  if (active) return status();

  // Load the OCR chunk before asking for a screen. A failed import can then
  // report a reason and leave capture off, instead of sharing a screen that can
  // never be read.
  let runtime: CaptureOcr;
  try {
    runtime = await loadOcr();
  } catch (error) {
    reason = error instanceof Error ? error.message : 'The OCR runtime could not load.';
    detail = null;
    return status();
  }

  try {
    const captured = await navigator.mediaDevices.getDisplayMedia({
      video: {
        frameRate: { ideal: 8, max: 15 },
        width: { ideal: 1920, max: 2560 },
        height: { ideal: 1080, max: 1600 },
      },
      audio: false,
    });
    stream = captured;
    video = makeVideo(captured);
    await video.play().catch(() => undefined);
    captured.getVideoTracks()[0]?.addEventListener('ended', () => {
      void stopAutoCapture();
    });
    active = true;
    reason = null;
    detail = 'Loading the on-device OCR model…';
    // Kick off model loading in parallel with the first frame. The first
    // recognition waits on the same worker promise.
    void runtime
      .preloadOcr(language)
      .then(() => {
        detail = null;
        schedule(0);
      })
      .catch((error: unknown) => {
        reason = error instanceof Error ? error.message : 'The OCR model could not load.';
        detail = null;
      });
    schedule(0);
    return status();
  } catch (error) {
    const name = error instanceof DOMException ? error.name : '';
    reason =
      name === 'NotAllowedError'
        ? 'Screen sharing was cancelled. Press Start again and choose the game window.'
        : name === 'NotSupportedError'
          ? 'This browser cannot share a screen. Use screenshot import instead.'
          : error instanceof Error
            ? error.message
            : 'Screen capture did not start.';
    return status();
  }
}

export async function captureAutoNow(): Promise<AutoCaptureStatus> {
  if (!active) return startAutoCapture({ forms, language, profiles, autoLanguage, saveFailures });
  detail = 'Reading the current frame…';
  await tick(true);
  return status();
}

export async function stopAutoCapture(): Promise<AutoCaptureStatus> {
  active = false;
  busy = false;
  if (timer) clearTimeout(timer);
  timer = null;
  for (const track of stream?.getTracks() ?? []) track.stop();
  stream = null;
  if (video) {
    video.srcObject = null;
    video.remove();
    video = null;
  }
  lastSignature = null;
  captureCanvas = null;
  captureCtx = null;
  signatureCanvas = null;
  signatureCtx = null;
  detail = null;
  reason = null;
  return status();
}

export async function autoCaptureStatus(): Promise<AutoCaptureStatus> {
  return status();
}

export async function consumeAutoCaptureResult(): Promise<ScanResult | null> {
  if (queue.length > 0) return queue.shift() ?? null;
  return null;
}

export async function setAutoCaptureNotifications(_enabled: boolean): Promise<void> {
  // Browser results are delivered in-app, not as OS banners.
}
