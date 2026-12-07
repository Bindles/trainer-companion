import { cpAtLevel, type Catalogue, type Form } from '@pt/engine';
import { scanScreenshot, syntheticBar, type ScanResult } from '@pt/scanner';

/**
 * A deterministic auto-IV frame for the browser harness. It runs the same
 * scanner as a native frame; only the capture edge is simulated.
 */
export function automaticSample(bundle: Catalogue, platform: 'ios' | 'android' = 'ios'): ScanResult | null {
  const forms = new Map(bundle.forms.map((form) => [form.id, form]));
  const form = forms.get('garchomp') ?? bundle.forms.find((entry) => !entry.isMega);
  if (!form) return null;
  const ivs = { atk: 15, def: 14, sta: 13 };
  const levelX2 = 80;
  const cp = cpAtLevel(form, ivs, levelX2);
  const profileId = platform === 'android' ? 'android-appraisal-v3' : 'ios-appraisal-v3';
  return scanScreenshot(
    {
      profileId,
      tokens: [
        { text: form.nameEn, confidence: 0.98, box: { x: 0.1, y: 0.13, w: 0.4, h: 0.04 } },
        { text: `CP ${cp}`, confidence: 0.98, box: { x: 0.1, y: 0.21, w: 0.3, h: 0.04 } },
        { text: 'Appraise', confidence: 0.99, box: { x: 0.1, y: 0.3, w: 0.3, h: 0.04 } },
      ],
      barSamples: {
        atk: syntheticBar(ivs.atk),
        def: syntheticBar(ivs.def),
        sta: syntheticBar(ivs.sta),
      },
      image: { width: 1170, height: 2532 },
    },
    { forms: bundle.forms },
  );
}

export function formForAutoSample(bundle: Catalogue, result: ScanResult | null): Form | null {
  if (!result?.formId) return null;
  return bundle.forms.find((form) => form.id === result.formId) ?? null;
}
