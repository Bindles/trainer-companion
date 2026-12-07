import { describe, expect, it } from 'vitest';
import { DEFAULT_NAMING_FORMAT, type Catalogue } from '@pt/engine';
import rawBundle from '../assets/bundle.v1.json';
import {
  autoScanDedupeKey,
  autoScanGuide,
  autoScanNotification,
  parseAutoScanResult,
  shouldShowAutoScanNotification,
} from '../src/auto/autoScan';
import { automaticSample } from '../src/auto/demo';
import { defaultSettings, mergeSettings } from '../src/settings';

const bundle = rawBundle as unknown as Catalogue;

describe('automatic IV', () => {
  it('defaults to automatic mode and keeps old saved settings compatible', () => {
    const fresh = defaultSettings();
    expect(fresh.autoScan.enabled).toBe(true);
    expect(fresh.autoScan.notifications).toBe(true);
    expect(fresh.autoScan.autoSave).toBe(true);
    expect(fresh.autoScan.consent).toBe(false);
    expect(fresh.ocr).toEqual({ autoLanguage: true, saveFailures: false });
    expect(fresh.naming).toEqual({ auto: true, format: DEFAULT_NAMING_FORMAT });

    const old = mergeSettings({ language: 'en' });
    expect(old.autoScan.enabled).toBe(true);
    expect(old.ocr).toEqual({ autoLanguage: true, saveFailures: false });
    expect(old.naming).toEqual({ auto: true, format: DEFAULT_NAMING_FORMAT });
    const forNaming = mergeSettings({ naming: { auto: false, format: '  {name} {iv}  ' } });
    expect(forNaming.naming).toEqual({ auto: false, format: '{name} {iv}' });
    const ocr = mergeSettings({ ocr: { saveFailures: true } });
    expect(ocr.ocr).toEqual({ autoLanguage: true, saveFailures: true });
    const optedOut = mergeSettings({ autoScan: { enabled: false } });
    expect(optedOut.autoScan.enabled).toBe(false);
  });

  it('runs the real scanner on a simulated automatic frame', () => {
    const result = automaticSample(bundle, 'android');
    expect(result?.status).toBe('ok');
    expect(result?.savable).toBe(true);
    expect(result?.formId).toBe('garchomp');
    expect(result?.ivs).toEqual({ atk: 15, def: 14, sta: 13 });
  });

  it('formats the result banner that shows over the game', () => {
    const result = automaticSample(bundle, 'ios');
    const notification = autoScanNotification(result, 'en', 123);
    expect(notification?.title).toContain('Garchomp');
    expect(notification?.title).toContain('15/14/13');
    expect(notification?.body).toContain('read on-device');
    expect(notification?.data.kind).toBe('auto-iv');
  });

  it('round-trips the native/notification payload without trusting malformed data', () => {
    const result = automaticSample(bundle, 'android');
    const parsed = parseAutoScanResult(JSON.stringify(result));
    expect(parsed?.formId).toBe('garchomp');
    expect(parsed?.ivs).toEqual({ atk: 15, def: 14, sta: 13 });
    expect(parseAutoScanResult('{"status":"ok","formId":"garchomp"}')).toBeNull();
    expect(parseAutoScanResult(JSON.stringify({ ...result!, ivs: null }))).toBeNull();
    expect(parseAutoScanResult('not json')).toBeNull();

    // A repair with no IVs is a valid review payload (missing bars or two
    // disagreeing layouts); it must survive the native boundary.
    const repair = parseAutoScanResult(
      JSON.stringify({
        ...result!,
        status: 'repair',
        error: 'layout_ambiguous',
        ivs: null,
        levelX2: null,
        level: null,
        bestBuddy: false,
        bars: { atk: null, def: null, sta: null },
        savable: false,
      }),
    );
    expect(repair?.status).toBe('repair');
    expect(repair?.error).toBe('layout_ambiguous');
    expect(repair?.ivs).toBeNull();
  });

  it('deduplicates unchanged frames but allows a later rescan', () => {
    const result = automaticSample(bundle, 'ios')!;
    const key = autoScanDedupeKey(result);
    expect(shouldShowAutoScanNotification(null, null, result, 1000)).toBe(true);
    expect(shouldShowAutoScanNotification(key, 900, result, 1000, 8000)).toBe(false);
    expect(shouldShowAutoScanNotification(key, 900, result, 9000, 8000)).toBe(true);
  });

  it('gives each platform a clear no-screenshot route', () => {
    const android = autoScanGuide('android', 'en');
    expect(android.body).toContain('automatically');
    expect(android.setup).toContain('screen capture');
    expect(android.setup).toContain('once');
    expect(autoScanGuide('ios', 'en').setup).toContain('Control Center');
    expect(autoScanGuide('web', 'en').body).toContain('changed frames');
  });
});
