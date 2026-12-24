/**
 * Template for the generated `dist/sw.js`. `plugins/serviceWorker.ts` replaces
 * the two placeholders at build time, so edit this file rather than the output.
 *
 * The precache holds the app shell (`/shell/index.html`), every screen chunk,
 * the catalogue and the core static files. It skips the OCR runtime, the
 * optional auth chunk (cached on demand so a stored session can restore
 * offline after first use), the root `index.html`, the landing `site/` folder,
 * the social card, source maps and host control files. A repeat visit paints
 * the shell and every screen from cache, and the app still opens offline
 * without making every user download the Supabase client or the landing page.
 * A new deploy changes the version, so the old cache is dropped on activate
 * and the next navigation gets the new shell.
 */
const VERSION = '__VERSION__';
const PRECACHE = __PRECACHE__;
const AUTH_CHUNKS = __AUTH_CHUNKS__;

const CACHE_PREFIX = 'trainer-companion-';
const CACHE = CACHE_PREFIX + VERSION;
const PRECACHED = new Set(PRECACHE);

// Fetch() has already decoded the body, but the host's response may still say
// `content-encoding: zstd` and carry the compressed length. Storing those
// headers makes the browser try to decode a decoded body when the cache is
// served, which fails navigation with net::ERR_FAILED. Store decoded bytes with
// honest headers instead; assets keep their content type and cache policy.
async function cacheable(response) {
  const headers = new Headers(response.headers);
  headers.delete('content-encoding');
  headers.delete('content-length');
  const body = await response.arrayBuffer();
  return new Response(body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      // `reload` skips the HTTP cache: the precache must hold this build, not
      // whatever the browser happened to keep from a previous deploy.
      for (const path of PRECACHE) {
        const response = await fetch(new Request(path, { cache: 'reload' }));
        if (!response.ok) throw new Error(`Could not precache ${path}: ${response.status}`);
        await cache.put(path, await cacheable(response));
      }
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys.filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE).map((key) => caches.delete(key)),
      );
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // A navigation is the app shell: answer from the precache so a repeat visit
  // never waits on a round trip. The browser still checks sw.js, and a changed
  // build installs a new cache that the next navigation picks up.
  if (request.mode === 'navigate') {
    // Auth callbacks must reach the Worker: it verifies the one-time code and
    // sets the HttpOnly session cookie. Serving the cached shell here would
    // make sign-in look successful while leaving the visitor signed out.
    if (url.pathname.startsWith('/auth/')) return;
    // The landing page and its images are not the app shell. Let the network
    // serve them so a returning app user still sees the current site at `/`.
    if (url.pathname === '/' || url.pathname.startsWith('/site/')) return;
    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE);
        const shell = await cache.match('/shell/index.html', { ignoreVary: true });
        return shell ?? fetch(request);
      })(),
    );
    return;
  }

  // The optional Supabase chunk is not precached for everyone. Cache it the
  // first time a stored session or account action asks for it so a later
  // offline launch can still restore the signed-in surface.
  if (AUTH_CHUNKS.includes(url.pathname)) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE);
        // Ignore Vary: the static host may vary on Accept-Encoding, while the
        // precache fetched every asset without that header.
        const hit = await cache.match(request, { ignoreVary: true });
        if (hit) return hit;
        const response = await fetch(request);
        if (response.ok) await cache.put(request, await cacheable(response.clone()));
        return response;
      })(),
    );
    return;
  }

  if (!PRECACHED.has(url.pathname)) return;
  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      const hit = await cache.match(request, { ignoreVary: true });
      return hit ?? fetch(request);
    })(),
  );
});
