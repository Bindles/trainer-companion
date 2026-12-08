import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const root = new URL('../', import.meta.url);
const read = (path: string) => readFileSync(new URL(path, root), 'utf8');

describe('hosted routing contract', () => {
  it('serves every client route from the SPA shell', () => {
    const redirects = read('web/_redirects');
    for (const path of [
      '/account',
      '/today',
      '/box',
      '/raids',
      '/battle',
      '/chat',
      '/more',
      '/scan',
      '/types',
      '/scans',
      '/dex',
      '/data',
      '/pro',
      '/raid-hub',
      '/auth/callback',
      '/tools',
      '/tools/events',
    ]) {
      expect(redirects).toContain(`${path} / 200`);
    }
    for (const pattern of ['/dex/*', '/boss/*', '/event/*', '/join/*', '/party/*', '/tools/*']) {
      expect(redirects).toContain(`${pattern} / 200`);
    }
  });

  it('never lets the fallback swallow a missing asset or an auth route', () => {
    const redirects = read('web/_redirects');
    expect(redirects).not.toMatch(/^\/\* /m);
    expect(redirects).not.toContain('/assets/');
    expect(redirects).not.toContain('/auth/freebuff');
  });

  it('keeps Workers asset 404s real instead of enabling its SPA fallback', () => {
    const manifest = JSON.parse(read('deploy/manifest.json')) as { spa: boolean; assetsDirectory: string };
    expect(manifest.spa).toBe(false);
    expect(manifest.assetsDirectory).toBe('../dist');

    const wrangler = read('deploy/wrangler.jsonc');
    expect(wrangler).toContain('"html_handling": "none"');
    expect(wrangler).toContain('"not_found_handling": "none"');
    expect(wrangler).toContain('"run_worker_first": true');
  });
});

describe('service worker auth boundary', () => {
  it('lets auth navigations reach the Worker before serving the cached shell', () => {
    const worker = read('plugins/service-worker.js');
    const authBypass = worker.indexOf("if (url.pathname.startsWith('/auth/')) return;");
    const navigation = worker.indexOf("if (request.mode === 'navigate')");
    const shellResponse = worker.indexOf('event.respondWith', navigation);
    expect(authBypass).toBeGreaterThan(navigation);
    expect(authBypass).toBeLessThan(shellResponse);
  });

  it('does not precache hosting control files', () => {
    const generator = read('plugins/serviceWorker.ts');
    expect(generator).toContain("!path.startsWith('_')");
  });

  it('stores decoded bodies without stale compression headers', () => {
    const worker = read('plugins/service-worker.js');
    expect(worker).toContain("headers.delete('content-encoding')");
    expect(worker).toContain("headers.delete('content-length')");
    expect(worker).toContain('await cacheable(response)');
    expect(worker).toContain('await cacheable(response.clone())');
    expect(worker).toContain("cache.match('/index.html', { ignoreVary: true })");
  });
});
