import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Route } from '../src/navigation';
import { routePath, SCAN_PATH } from '../src/navigation/paths';

const root = new URL('../', import.meta.url);
const read = (path: string) => readFileSync(new URL(path, root), 'utf8');

// A representative route for every name in the Route union. The Record is
// exhaustive on purpose: adding a route without teaching the hosting contract
// about it is a type error before it can become a production 307.
const routeCases: Record<Route['name'], Route> = {
  today: { name: 'today', key: 'test:today' },
  event: { name: 'event', key: 'test:event', eventId: 'winter' },
  box: { name: 'box', key: 'test:box' },
  pokemon: { name: 'pokemon', key: 'test:pokemon', pokemonId: 'pikachu__normal__t1' },
  triage: { name: 'triage', key: 'test:triage' },
  trash: { name: 'trash', key: 'test:trash' },
  dex: { name: 'dex', key: 'test:dex' },
  dexEntry: { name: 'dexEntry', key: 'test:dexEntry', dex: 25 },
  types: { name: 'types', key: 'test:types' },
  scans: { name: 'scans', key: 'test:scans' },
  raidHub: { name: 'raidHub', key: 'test:raidHub' },
  bosses: { name: 'bosses', key: 'test:bosses' },
  boss: { name: 'boss', key: 'test:boss', bossIdOrFormId: 'pikachu__normal__t1' },
  blog: { name: 'blog', key: 'test:blog' },
  parties: { name: 'parties', key: 'test:parties' },
  breakpoints: { name: 'breakpoints', key: 'test:breakpoints' },
  cups: { name: 'cups', key: 'test:cups' },
  cupCandidate: { name: 'cupCandidate', key: 'test:cupCandidate', cupId: 'great', pokemonId: 'pikachu' },
  chat: { name: 'chat', key: 'test:chat' },
  settings: { name: 'settings', key: 'test:settings' },
  account: { name: 'account', key: 'test:account' },
  data: { name: 'data', key: 'test:data' },
  pro: { name: 'pro', key: 'test:pro' },
  tools: { name: 'tools', key: 'test:tools' },
  catchCheck: { name: 'catchCheck', key: 'test:catchCheck' },
  huntBoard: { name: 'huntBoard', key: 'test:huntBoard' },
  tradeShelf: { name: 'tradeShelf', key: 'test:tradeShelf' },
  searchBuilder: { name: 'searchBuilder', key: 'test:searchBuilder' },
  eventChecklists: { name: 'eventChecklists', key: 'test:eventChecklists' },
  friends: { name: 'friends', key: 'test:friends' },
  meetups: { name: 'meetups', key: 'test:meetups' },
  relay: { name: 'relay', key: 'test:relay' },
  move: { name: 'move', key: 'test:move' },
};

describe('hosted routing contract', () => {
  it('serves every client route from the SPA shell', () => {
    const rules = read('web/_redirects')
      .split(/\r?\n/)
      .flatMap((line) => {
        const clean = line.trim();
        if (!clean || clean.startsWith('#')) return [];
        const [from, to, status] = clean.split(/\s+/);
        if (!from || !to || !status) return [];
        return [{ from, to, status }];
      });
    const covers = (path: string) =>
      rules.some(
        ({ from, to, status }) =>
          to === '/' &&
          status === '200' &&
          (from.endsWith('/*') ? path.startsWith(from.slice(0, -1)) : path === from),
      );

    for (const [name, route] of Object.entries(routeCases)) {
      const path = routePath(route, 'today');
      expect(covers(path), `${name} (${path})`).toBe(true);
      if (path !== '/') expect(covers(`${path}/`), `${name} (${path}/)`).toBe(true);
    }
    for (const path of [SCAN_PATH, '/demo', '/auth/callback', '/join/ABC123', '/party/ABC123']) {
      expect(covers(path), path).toBe(true);
    }
    for (const pattern of ['/dex/*', '/boss/*', '/event/*', '/join/*', '/party/*', '/tools/*']) {
      expect(
        rules.map((rule) => rule.from),
        pattern,
      ).toContain(pattern);
    }
    expect(covers('/definitely-not-a-route')).toBe(false);
  });

  it('never lets the fallback swallow a missing asset or an auth route', () => {
    const redirects = read('web/_redirects');
    expect(redirects).not.toMatch(/^\/\* /m);
    expect(redirects).not.toContain('/assets/');
    expect(redirects).not.toContain('/auth/freebuff');
  });

  it('serves the portfolio landing page at the root and keeps the app on /today', () => {
    const worker = read('deploy/worker.ts');
    expect(worker).toContain("if (url.pathname === '/')");
    expect(worker).toContain("for (const pathname of ['/site/', '/site/index.html'])");
    expect(worker).toContain("for (const pathname of ['/shell/', '/shell/index.html'])");
    expect(routePath(routeCases.today, 'today')).toBe('/today');
    expect(routePath(routeCases.today, 'today')).not.toBe('/');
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

  it('does not precache hosting control files or the landing site', () => {
    const generator = read('plugins/serviceWorker.ts');
    expect(generator).toContain("!path.startsWith('_')");
    expect(generator).toContain("!path.startsWith('site/')");
    expect(generator).toContain("writeFileSync(join(outDir, 'shell', 'index.html')");
    expect(generator).toContain("path !== 'index.html'");
    const worker = read('plugins/service-worker.js');
    const navigation = worker.indexOf("if (request.mode === 'navigate')");
    const shellResponse = worker.indexOf('event.respondWith', navigation);
    const landingBypass = worker.indexOf("if (url.pathname === '/' || url.pathname.startsWith('/site/')) return;");
    expect(landingBypass).toBeGreaterThan(navigation);
    expect(landingBypass).toBeLessThan(shellResponse);
  });

  it('stores decoded bodies without stale compression headers', () => {
    const worker = read('plugins/service-worker.js');
    expect(worker).toContain("headers.delete('content-encoding')");
    expect(worker).toContain("headers.delete('content-length')");
    expect(worker).toContain('await cacheable(response)');
    expect(worker).toContain('await cacheable(response.clone())');
    expect(worker).toContain("cache.match('/shell/index.html', { ignoreVary: true })");
  });
});
