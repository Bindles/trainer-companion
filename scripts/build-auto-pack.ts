import fs from 'node:fs';
import path from 'node:path';
import { CPM } from '@pt/engine';

interface RawBundle {
  meta: { version: string };
  forms: Array<{
    id: string;
    speciesId: string;
    nameEn: string;
    nameJa: string;
    base: { atk: number; def: number; sta: number };
    released: boolean;
  }>;
}

const root = path.resolve(import.meta.dirname, '..');
const bundle = JSON.parse(
  fs.readFileSync(path.join(root, 'packages/data/out/bundle.v1.json'), 'utf8'),
) as RawBundle;

const pack = {
  schemaVersion: 1,
  bundleVersion: bundle.meta.version,
  generatedAt: Date.now(),
  cpm: CPM,
  forms: bundle.forms
    .filter((form) => form.released)
    .map((form) => ({
      id: form.id,
      speciesId: form.speciesId,
      nameEn: form.nameEn,
      nameJa: form.nameJa,
      atk: form.base.atk,
      def: form.base.def,
      sta: form.base.sta,
    })),
};

if (pack.forms.length === 0) throw new Error('Auto IV pack has no forms');
if (pack.cpm.length !== 101) throw new Error(`Expected 101 CPM steps, got ${pack.cpm.length}`);

const files = [
  path.join(root, 'modules/vision-ocr/android/src/main/assets/auto-iv-pack.json'),
  path.join(root, 'modules/vision-ocr/ios/Resources/auto-iv-pack.json'),
];

for (const file of files) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `${JSON.stringify(pack)}\n`);
}

const bytes = fs.statSync(files[0]!).size;
console.log(
  `Auto IV pack: ${pack.forms.length} forms, ${Math.round(bytes / 1024)} KB, bundle ${pack.bundleVersion}`,
);
