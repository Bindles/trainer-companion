import { describe, expect, it } from 'vitest';
import {
  SMOKE_ROUTES,
  checkProduction,
  firstScriptAsset,
  normalizeBaseUrl,
  type SmokeCheck,
} from './smoke-production';

const BASE = 'https://example.test';
const ROOT_HTML = [
  '<!doctype html><html><head>',
  '<script type="module" crossorigin src="/assets/app-abc.js"></script>',
  '</head><body><div id="root"></div></body></html>',
].join('');
const LANDING_HTML =
  '<!doctype html><html><head><title>Trainer Companion</title></head>' +
  '<body data-site="trainer-companion"><a href="/demo">Open demo</a></body></html>';

interface FakeResponse {
  status?: number;
  body?: string;
  contentType?: string;
  location?: string;
}

type FakeHandler = (url: URL, init?: RequestInit) => FakeResponse | Promise<FakeResponse>;

function toResponse(spec: FakeResponse): Response {
  const headers = new Headers();
  headers.set('content-type', spec.contentType ?? 'text/plain; charset=utf-8');
  if (spec.location) headers.set('location', spec.location);
  return new Response(spec.body ?? '', { status: spec.status ?? 200, headers });
}

function fakeFetch(handler: FakeHandler): typeof fetch {
  return (async (input: RequestInfo | URL, init?: RequestInit) => {
    const raw =
      typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    return toResponse(await handler(new URL(raw), init));
  }) as typeof fetch;
}

const ROUTE_SET = new Set<string>(SMOKE_ROUTES);

/** A deployment where every check passes. */
function allPass(url: URL, init?: RequestInit): FakeResponse {
  const path = url.pathname;
  if (path === '/api/health') {
    return {
      body: JSON.stringify({ ok: true, app: 'trainer-companion' }),
      contentType: 'application/json; charset=utf-8',
    };
  }
  if (path === '/api/me') {
    const origin = new Headers(init?.headers).get('origin');
    return { status: origin === BASE ? 401 : 403 };
  }
  if (path === '/assets/app-abc.js') {
    return { body: 'console.log("app")', contentType: 'text/javascript; charset=utf-8' };
  }
  if (path === '/sw.js') {
    return { body: 'self.addEventListener("fetch", () => {})', contentType: 'text/javascript' };
  }
  if (path === '/assets/nope-000.js') {
    return { status: 404, body: 'not found', contentType: 'text/plain' };
  }
  if (path === '/') {
    return { body: LANDING_HTML, contentType: 'text/html; charset=utf-8' };
  }
  if (ROUTE_SET.has(path)) {
    return { body: ROOT_HTML, contentType: 'text/html; charset=utf-8' };
  }
  return { status: 404, body: 'not found' };
}

function find(result: { checks: SmokeCheck[] }, name: string): SmokeCheck {
  const check = result.checks.find((entry) => entry.name === name);
  if (!check) throw new Error(`no check named ${name}`);
  return check;
}

describe('normalizeBaseUrl', () => {
  it('keeps an origin and drops a trailing slash or path', () => {
    expect(normalizeBaseUrl('https://example.test/')).toBe('https://example.test');
    expect(normalizeBaseUrl('https://example.test/some/path')).toBe('https://example.test');
  });

  it('refuses a non-http value', () => {
    expect(normalizeBaseUrl('file:///tmp/index.html')).toBeNull();
    expect(normalizeBaseUrl('not a url')).toBeNull();
  });
});

describe('firstScriptAsset', () => {
  it('reads the hashed module script, not the modulepreload link', () => {
    const html =
      '<link rel="modulepreload" href="/assets/runtime.js">' +
      '<script type="module" src="/assets/index-abc.js"></script>';
    expect(firstScriptAsset(html)).toBe('/assets/index-abc.js');
  });

  it('returns null when the shell names no script', () => {
    expect(firstScriptAsset('<div id="root"></div>')).toBeNull();
  });
});

describe('checkProduction', () => {
  it('passes every check against a healthy deployment', async () => {
    const result = await checkProduction(BASE, { fetchImpl: fakeFetch(allPass) });
    expect(result.ok).toBe(true);
    // The landing page plus one route check per SPA route plus health, script,
    // service worker, same-origin session, foreign-origin session and 404.
    expect(result.checks).toHaveLength(SMOKE_ROUTES.length + 7);
    expect(result.checks.every((check) => check.ok)).toBe(true);
    expect(find(result, 'route / (landing)').detail).toContain('landing marker present');
    expect(find(result, 'route /today').detail).toContain('root present');
    expect(find(result, 'route /demo').ok).toBe(true);
    expect(find(result, 'hashed script asset').detail).toContain('app-abc.js');
  });

  it('fails when the root serves the app shell instead of the landing page', async () => {
    const result = await checkProduction(BASE, {
      fetchImpl: fakeFetch((url, init) =>
        url.pathname === '/'
          ? { body: ROOT_HTML, contentType: 'text/html; charset=utf-8' }
          : allPass(url, init),
      ),
    });
    const failed = find(result, 'route / (landing)');
    expect(failed.ok).toBe(false);
    expect(failed.detail).toContain('landing marker');
    expect(result.checks.filter((check) => !check.ok)).toHaveLength(1);
  });

  it('fails a route that returns 500 without hiding the other routes', async () => {
    const result = await checkProduction(BASE, {
      fetchImpl: fakeFetch((url, init) =>
        url.pathname === '/box'
          ? { status: 500, body: 'boom', contentType: 'text/html' }
          : allPass(url, init),
      ),
    });
    expect(result.ok).toBe(false);
    const failed = find(result, 'route /box');
    expect(failed.ok).toBe(false);
    expect(failed.detail).toContain('500');
    expect(result.checks.filter((check) => !check.ok)).toHaveLength(1);
  });

  it('fails a route that redirects instead of serving the shell', async () => {
    const result = await checkProduction(BASE, {
      fetchImpl: fakeFetch((url, init) =>
        url.pathname === '/friends'
          ? { status: 307, location: '/', body: '' }
          : allPass(url, init),
      ),
    });
    const failed = find(result, 'route /friends');
    expect(failed.ok).toBe(false);
    expect(failed.detail).toContain('307');
  });

  it('fails a route whose HTML has no root element', async () => {
    const result = await checkProduction(BASE, {
      fetchImpl: fakeFetch((url, init) =>
        url.pathname === '/meetups'
          ? { body: '<html><body><p>maintenance</p></body></html>', contentType: 'text/html' }
          : allPass(url, init),
      ),
    });
    const failed = find(result, 'route /meetups');
    expect(failed.ok).toBe(false);
    expect(failed.detail).toContain('root');
  });

  it('fails when a foreign origin is not refused', async () => {
    const result = await checkProduction(BASE, {
      fetchImpl: fakeFetch((url, init) => {
        if (url.pathname === '/api/me' && new Headers(init?.headers).get('origin') !== BASE) {
          return { status: 200, body: '{"user":null}' };
        }
        return allPass(url, init);
      }),
    });
    const failed = find(result, 'api me foreign-origin');
    expect(failed.ok).toBe(false);
    expect(failed.detail).toContain('200');
    expect(failed.detail).toContain('403');
  });

  it('fails when an unknown asset returns the SPA shell', async () => {
    const result = await checkProduction(BASE, {
      fetchImpl: fakeFetch((url, init) =>
        url.pathname === '/assets/nope-000.js'
          ? { status: 200, body: ROOT_HTML, contentType: 'text/html' }
          : allPass(url, init),
      ),
    });
    const failed = find(result, 'unknown asset is a real 404');
    expect(failed.ok).toBe(false);
    expect(failed.detail).toContain('200');
  });

  it('fails one check, not the whole run, when a request rejects', async () => {
    const result = await checkProduction(BASE, {
      fetchImpl: fakeFetch((url, init) => {
        if (url.pathname === '/api/health') throw new Error('connection refused');
        return allPass(url, init);
      }),
    });
    expect(result.ok).toBe(false);
    const failed = find(result, 'api health');
    expect(failed.ok).toBe(false);
    expect(failed.detail).toContain('network error');
    expect(failed.detail).toContain('connection refused');
    expect(result.checks.filter((check) => !check.ok)).toHaveLength(1);
  });

  it('reports an invalid base URL instead of throwing', async () => {
    const result = await checkProduction('not a url', { fetchImpl: fakeFetch(allPass) });
    expect(result.ok).toBe(false);
    expect(result.checks).toHaveLength(1);
    expect(result.checks[0]?.name).toBe('base URL');
  });
});
