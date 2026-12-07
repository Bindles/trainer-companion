import { buildAndWrite } from '../src/pipeline.js';

const result = buildAndWrite();
console.log(
  `Bundle ${result.bundle.meta.version}: ${result.bundle.meta.counts.forms} forms, ` +
    `${result.bundle.meta.counts.moves} moves, ${result.bundle.meta.counts.bosses} bosses, ` +
    `${result.bundle.meta.counts.events} events, ${result.bundle.meta.counts.cups} cups.`,
);
console.log(
  `Size: ${(result.rawBytes / 1024).toFixed(0)} KB raw, ${(result.gzipBytes / 1024).toFixed(0)} KB gzipped ` +
    `(hard ceiling 6 MB gzipped).`,
);
if (result.warnings.length > 0) {
  console.log(`${result.warnings.length} normalisation warning(s):`);
  for (const warning of result.warnings.slice(0, 10)) console.log(`  - ${warning}`);
}
if (result.bundle.meta.changelog?.length) {
  console.log('Changelog:');
  for (const line of result.bundle.meta.changelog) console.log(`  ${line}`);
}
if (result.copied.length > 0) console.log(`Copied to: ${result.copied.join(', ')}`);
