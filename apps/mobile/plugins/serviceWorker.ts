import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, posix, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Plugin } from 'vite';
import { hasScriptExtension, isOptionalAuthChunk } from './authChunks';

const TEMPLATE = fileURLToPath(new URL('./service-worker.js', import.meta.url));
const SW_FILE = 'sw.js';


function walk(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(path));
    else if (entry.isFile()) out.push(path);
  }
  return out;
}

/**
 * Emits `sw.js` after Vite has written the build.
 *
 * The list is taken from the finished directory rather than the bundle so it
 * includes the HTML entry and anything another plugin copied into place. The
 * OCR runtime stays out: it is large, and only a scan needs it. The optional
 * auth chunks stay out too: users who never sign in should not download them.
 */
export function serviceWorker(): Plugin {
  let outDir = '';

  return {
    name: 'trainer-companion:service-worker',
    apply: 'build',
    configResolved(config) {
      outDir = resolve(config.root, config.build.outDir);
    },
    // `writeBundle` runs after Vite has written the output directory. Reading
    // it in `closeBundle` only appeared to work while a previous build's files
    // were still on disk; a clean dist failed with "index.html is missing".
    writeBundle() {
      const indexPath = join(outDir, 'index.html');
      if (!statSync(indexPath).isFile()) {
        throw new Error('service worker: dist/index.html is missing, so there is no shell to precache');
      }
      // Sites redirects `/index.html` to `/`, which now serves the portfolio
      // landing page. Keep a `/shell/index.html` copy for the service worker
      // cache and the Worker's SPA fallback. Sites serves `/shell/`; local
      // Wrangler (html_handling: none) serves the file path directly.
      mkdirSync(join(outDir, 'shell'), { recursive: true });
      writeFileSync(join(outDir, 'shell', 'index.html'), readFileSync(indexPath));
      const allFiles = walk(outDir).map((path) =>
        relative(outDir, path).split(sep).join(posix.sep),
      );
      // Detect the optional auth chunk by content, so a Vite filename change
      // cannot silently put 60 KiB of Supabase back into every user's precache.
      const authChunks = allFiles.filter(
        (path) =>
          hasScriptExtension(path) &&
          isOptionalAuthChunk(path, readFileSync(join(outDir, path), 'utf8')),
      );
      const authPaths = new Set(authChunks);
      const files = allFiles
        .filter(
          (path) =>
            path !== SW_FILE &&
            // Asset routing rules are read by the host, not fetched by the page.
            !path.startsWith('_') &&
            !path.endsWith('.map') &&
            // The brotli twin is chosen by the host, never fetched by the app.
            !path.endsWith('.br') &&
            !path.startsWith('ocr/') &&
            // The share card is fetched by link crawlers, not by the app shell;
            // precaching it would add ~280 KiB decoded for no offline benefit.
            path !== 'social-preview.png' &&
            // The portfolio site at `/` is outside the app shell and its demo.
            !path.startsWith('site/') &&
            // `/index.html` redirects to the landing page on Sites; the worker
            // caches the identical `/shell/index.html` copy instead.
            path !== 'index.html' &&
            !authPaths.has(path),
        )
        .sort();
      if (!files.includes('shell/index.html')) {
        throw new Error('service worker: dist/shell/index.html is missing, so there is no shell to precache');
      }

      const urls = files.map((path) => `/${path}`);
      const shell = readFileSync(join(outDir, 'shell', 'index.html'));
      const template = readFileSync(TEMPLATE, 'utf8');
      const version = createHash('sha256')
        .update(urls.join('\n'))
        .update(shell)
        // A change to the worker's own install/fetch logic must produce a new
        // cache too, not only a new script that reuses the old cache name.
        .update(template)
        .digest('hex')
        .slice(0, 12);

      const optionalUrls = authChunks.map((path) => `/${path}`);
      const source = template
        .replace('__VERSION__', version)
        .replace('__PRECACHE__', JSON.stringify(urls, null, 2))
        .replace('__AUTH_CHUNKS__', JSON.stringify(optionalUrls, null, 2));
      writeFileSync(join(outDir, SW_FILE), source);

      const appScripts = files.filter((path) => hasScriptExtension(path));
      const bytes = appScripts.reduce((sum, path) => sum + statSync(join(outDir, path)).size, 0);
      console.log(
        `service worker: v${version} precaches ${urls.length} files (${appScripts.length} scripts, ${(bytes / 1024).toFixed(1)} KiB raw); ${optionalUrls.length} optional auth chunk(s) cached on demand`,
      );
    },
  };
}
