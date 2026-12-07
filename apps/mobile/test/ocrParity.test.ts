import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { measureBar } from '@pt/scanner';

interface BarFixture {
  name: string;
  samples: number[];
  fill: number;
  iv: number;
}

interface CpFixture {
  name: string;
  cpm: number;
  baseAtk: number;
  baseDef: number;
  baseSta: number;
  atkIv: number;
  defIv: number;
  staIv: number;
  cp: number;
}

const fixtures = JSON.parse(
  readFileSync(new URL('../../../modules/vision-ocr/test/ocr-parity.json', import.meta.url), 'utf8'),
) as { bars: BarFixture[]; cp: CpFixture[] };

describe('native OCR parity fixtures', () => {
  it('pins the bar sampler shared by the browser and Android', () => {
    for (const fixture of fixtures.bars) {
      const measured = measureBar(fixture.samples);
      expect(measured.fill, fixture.name).toBeCloseTo(fixture.fill, 12);
      expect(measured.iv, fixture.name).toBe(fixture.iv);
    }
  });

  it('pins the CP formula shared by the engine and Android', () => {
    for (const fixture of fixtures.cp) {
      const atk = (fixture.baseAtk + fixture.atkIv) * fixture.cpm;
      const def = (fixture.baseDef + fixture.defIv) * fixture.cpm;
      const sta = (fixture.baseSta + fixture.staIv) * fixture.cpm;
      const cp = Math.max(10, Math.floor((atk * Math.sqrt(def) * Math.sqrt(sta)) / 10));
      expect(cp, fixture.name).toBe(fixture.cp);
    }
  });
});
