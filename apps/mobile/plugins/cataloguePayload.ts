import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { brotliCompressSync, constants } from 'node:zlib';
import type { Plugin } from 'vite';

/**
 * Writes a brotli twin next to the hashed catalogue asset, e.g.
 * `bundle.v1-<hash>.json.br`.
 *
 * The app fetches the JSON URL; a host that understands precompressed variants
 * answers with `Content-Encoding: br`, so the wire is ~61 KiB instead of the
 * ~83 KiB gzipped JSON. The twin is what makes that possible: browsers do not
 * expose brotli through `DecompressionStream`, so decompressing in app code
 * would need a wasm decoder larger than the saving.
 */
export function catalogueBrotli(): Plugin {
  let outDir = '';

  return {
    name: 'trainer-companion:catalogue-brotli',
    apply: 'build',
    configResolved(config) {
      outDir = resolve(config.root, config.build.outDir);
    },
    closeBundle() {
      const assets = join(outDir, 'assets');
      if (!existsSync(assets)) return;
      for (const name of readdirSync(assets)) {
        if (!/^bundle\.v1.*\.json$/.test(name)) continue;
        const source = readFileSync(join(assets, name));
        const compressed = brotliCompressSync(source, {
          params: {
            [constants.BROTLI_PARAM_QUALITY]: 11,
            [constants.BROTLI_PARAM_SIZE_HINT]: source.length,
          },
        });
        writeFileSync(join(assets, `${name}.br`), compressed);
        console.log(`catalogue payload: ${name}.br (${(compressed.length / 1024).toFixed(1)} KiB brotli)`);

        // Start the catalogue fetch while the entry bundle is still arriving.
        // A <link rel=preload> is not reliably reused by Chromium for a fetch()
        // with a different credentials mode, so hand the app the same promise
        // instead: one request, started before the entry has parsed.
        const indexPath = join(outDir, 'index.html');
        if (existsSync(indexPath)) {
          const html = readFileSync(indexPath, 'utf8');
          const href = `/assets/${name}`;
          if (!html.includes(href)) {
            writeFileSync(
              indexPath,
              html.replace(
                '</head>',
                `    <script>performance.mark("tc:catalogue-start");window.__TC_CATALOGUE__=fetch(${JSON.stringify(href)},{credentials:"omit"}).then(function(r){if(!r.ok)throw new Error("catalogue "+r.status);return r.text()});window.__TC_CATALOGUE__.catch(function(){});</script>\n  </head>`,
              ),
            );
          }
        }
      }
    },
  };
}
