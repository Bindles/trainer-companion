import { Platform } from 'react-native';
import { requireNativeModule } from 'expo-modules-core';
import type { ScanResult } from '@pt/scanner';
import { parseAutoScanResult } from '../auto/autoScan';
import type { AutoCaptureStatus } from './autoCapture';

interface NativeAutoCaptureStatus {
  supported?: boolean;
  listening?: boolean;
  platform?: string;
  needsPermission?: boolean;
  reason?: string | null;
}

interface VisionOcrAutoCapture {
  autoIvStatus(): Promise<NativeAutoCaptureStatus>;
  startAutoIv(): Promise<NativeAutoCaptureStatus>;
  stopAutoIv(): Promise<NativeAutoCaptureStatus>;
  captureAutoIv(): Promise<NativeAutoCaptureStatus>;
  consumeAutoIvResult(): Promise<string | null>;
  setAutoIvNotifications(enabled: boolean): Promise<void>;
}

let native: VisionOcrAutoCapture | null | undefined;

function module(): VisionOcrAutoCapture | null {
  if (native !== undefined) return native;
  try {
    native = requireNativeModule<VisionOcrAutoCapture>('VisionOcr');
  } catch {
    native = null;
  }
  return native;
}

function fallback(reason: string): AutoCaptureStatus {
  return {
    supported: false,
    listening: false,
    platform: Platform.OS === 'ios' ? 'ios' : Platform.OS === 'android' ? 'android' : 'web',
    needsPermission: false,
    reason,
  };
}

function normalise(status: NativeAutoCaptureStatus | null): AutoCaptureStatus {
  if (!status) return fallback('The automatic screen reader is not available in this build.');
  return {
    supported: status.supported === true,
    listening: status.listening === true,
    platform:
      status.platform === 'ios' || status.platform === 'android'
        ? status.platform
        : Platform.OS === 'ios'
          ? 'ios'
          : 'android',
    needsPermission: status.needsPermission === true,
    reason: typeof status.reason === 'string' ? status.reason : null,
  };
}

export async function autoCaptureStatus(): Promise<AutoCaptureStatus> {
  const bridge = module();
  if (!bridge) return fallback('The native Auto IV bridge is not in this build.');
  try {
    return normalise(await bridge.autoIvStatus());
  } catch {
    return fallback('The native Auto IV bridge could not report its status.');
  }
}

export async function startAutoCapture(): Promise<AutoCaptureStatus> {
  const bridge = module();
  if (!bridge) return fallback('The native Auto IV bridge is not in this build.');
  try {
    return normalise(await bridge.startAutoIv());
  } catch {
    return fallback('Screen capture could not start. Check the system permission and try again.');
  }
}

export async function stopAutoCapture(): Promise<AutoCaptureStatus> {
  const bridge = module();
  if (!bridge) return fallback('The native Auto IV bridge is not in this build.');
  try {
    return normalise(await bridge.stopAutoIv());
  } catch {
    return fallback('The screen reader could not be stopped cleanly.');
  }
}

export async function captureAutoNow(): Promise<AutoCaptureStatus> {
  const bridge = module();
  if (!bridge) return fallback('The native Auto IV bridge is not in this build.');
  try {
    return normalise(await bridge.captureAutoIv());
  } catch {
    return fallback('The frame could not be queued. Start auto IV again.');
  }
}

export async function consumeAutoCaptureResult(): Promise<ScanResult | null> {
  const bridge = module();
  if (!bridge) return null;
  try {
    return parseAutoScanResult(await bridge.consumeAutoIvResult());
  } catch {
    return null;
  }
}

export async function setAutoCaptureNotifications(enabled: boolean): Promise<void> {
  const bridge = module();
  if (!bridge) return;
  try {
    await bridge.setAutoIvNotifications(enabled);
  } catch {
    // The setting is local UI preference; a bridge failure is not fatal.
  }
}

export type { AutoCaptureStatus } from './autoCapture';
