import { brotliCompressSync, constants } from 'node:zlib';
import { createHash } from 'node:crypto';
import { copyFileSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const root = import.meta.dirname;
const out = join(root, 'dist');
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

const result = await Bun.build({
  entrypoints: [join(root, 'src/app.ts')],
  outdir: out,
  target: 'browser',
  format: 'esm',
  minify: true,
  sourcemap: 'none',
  naming: 'app.js',
});

if (!result.success) {
  for (const log of result.logs) console.error(log);
  process.exit(1);
}

copyFileSync(join(root, 'index.html'), join(out, 'index.html'));
const source = join(root, '..', '..', 'apps', 'mobile', 'assets', 'bundle.v1.json');
const full = JSON.parse(readFileSync(source, 'utf8'));
const forms = new Map(full.forms.map((form) => [form.id, form]));
const compact = {
  meta: { sampleRotation: full.meta.sampleRotation, counts: full.meta.counts },
  bosses: full.bosses
    .slice()
    .sort((a, b) => a.tier - b.tier || b.bossCp - a.bossCp)
    .slice(0, 8)
    .map((boss) => {
      const form = forms.get(boss.formId);
      return {
        name: form?.nameEn ?? boss.formId,
        type1: form?.type1 ?? '',
        type2: form?.type2 ?? '',
        tier: boss.tier,
        cp: boss.bossCp,
        startsAt: boss.startsAt,
        endsAt: boss.endsAt,
      };
    }),
  events: full.events
    .slice()
    .sort((a, b) => b.startsAt - a.startsAt)
    .slice(0, 4)
    .map((event) => ({
      name: event.nameEn,
      startsAt: event.startsAt,
      endsAt: event.endsAt,
      bonuses: event.bonuses.slice(0, 2),
    })),
  // A search-only index: dex, names and types, not IDs, moves or stats.
  forms: full.forms.map((form) => [form.dex, form.nameEn, form.nameJa, form.type1, form.type2 ?? '']),
};
const catalogue = Buffer.from(JSON.stringify(compact));
writeFileSync(join(out, 'now.json'), catalogue);
writeFileSync(
  join(out, 'now.json.br'),
  brotliCompressSync(catalogue, {
    params: {
      [constants.BROTLI_PARAM_QUALITY]: 11,
      [constants.BROTLI_PARAM_SIZE_HINT]: catalogue.length,
    },
  }),
);

const version = createHash('sha256')
  .update(readFileSync(join(out, 'app.js')))
  .update(readFileSync(join(out, 'index.html')))
  .update(catalogue)
  .digest('hex')
  .slice(0, 12);
const sw = `const CACHE='trainer-now-${version}';
const ASSETS=['/','/app.js','/now.json'];
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(ASSETS)).then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith('trainer-now-')&&key!==CACHE).map(key=>caches.delete(key)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',event=>{if(event.request.method!=='GET')return;const url=new URL(event.request.url);if(url.origin!==self.location.origin)return;event.respondWith(caches.match(event.request).then(hit=>hit||fetch(event.request)));});
`;
writeFileSync(join(out, 'sw.js'), sw);

const appBytes = statSync(join(out, 'app.js')).size;
const htmlBytes = statSync(join(out, 'index.html')).size;
const brBytes = statSync(join(out, 'now.json.br')).size;
console.log(`Trainer Now build: app.js ${(appBytes / 1024).toFixed(1)} KiB, index.html ${(htmlBytes / 1024).toFixed(1)} KiB, now.json ${(catalogue.length / 1024).toFixed(1)} KiB raw / ${(brBytes / 1024).toFixed(1)} KiB brotli, cache ${version}`);
