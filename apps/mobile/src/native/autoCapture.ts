import type { ScanResult, ScreenProfile } from '@pt/scanner';
import type { Form } from '@pt/engine';
import { autoScanDedupeKey, type AutoScanLanguage } from '../auto/autoScan';

export interface AutoCaptureStatus {
  supported: boolean;
  listening: boolean;
  platform: 'ios' | 'android' | 'web';
  needsPermission: boolean;
  reason: string | null;
  detail?: string | null;
}

export interface AutoCaptureStartOptions {
  forms: readonly Form[];
  language?: AutoScanLanguage;
  profiles?: readonly ScreenProfile[];
  autoLanguage?: boolean;
  saveFailures?: boolean;
}

export type AutoCaptureListener = (result: ScanResult) => void;

export async function autoCaptureStatus(): Promise<AutoCaptureStatus> {
  return {
    supported: false,
    listening: false,
    platform: 'web',
    needsPermission: false,
    reason: 'Screen capture is not available in this browser.',
  };
}

export async function startAutoCapture(_options: AutoCaptureStartOptions): Promise<AutoCaptureStatus> {
  return autoCaptureStatus();
}

export async function stopAutoCapture(): Promise<AutoCaptureStatus> {
  return autoCaptureStatus();
}

export async function captureAutoNow(): Promise<AutoCaptureStatus> {
  return autoCaptureStatus();
}

export async function consumeAutoCaptureResult(): Promise<ScanResult | null> {
  return null;
}

/** Web pushes results as soon as OCR finishes; native polls its result queue. */
export function onAutoCaptureResult(_listener: AutoCaptureListener): () => void {
  return () => {};
}

export async function setAutoCaptureNotifications(_enabled: boolean): Promise<void> {
  // The browser has no OS banner. The app shows an in-app preview.
}
