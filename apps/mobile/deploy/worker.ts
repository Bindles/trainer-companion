import { createFreebuffAuth, isSameOriginRequest } from '@freebuff/auth';

interface Env {
  ASSETS: { fetch(request: Request): Promise<Response> };
  FREEBUFF_CLIENT_ID: string;
  FREEBUFF_ISSUER?: string;
  APP_ORIGIN: string;
}

let auth: ReturnType<typeof createFreebuffAuth> | undefined;
let app:
  | ((request: Request, env: Env) => Promise<Response>)
  | undefined;

/**
 * The static SPA plus the same-origin Freebuff auth routes. Freebuff's wrap
 * runs before assets so /auth/freebuff/* is never swallowed by the SPA.
 */
function setup(env: Env) {
  auth ??= createFreebuffAuth({
    clientId: env.FREEBUFF_CLIENT_ID,
    issuer: env.FREEBUFF_ISSUER,
    baseUrl: env.APP_ORIGIN,
    // The local Worker uses the development client on loopback. Deployed
    // environments always pass the exact https APP_ORIGIN, so this is false.
    allowInsecureLocalhost: /^http:\/\/(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/.test(env.APP_ORIGIN),
  });
  const signedIn = auth;

  app ??= signedIn.wrap(async (request: Request, runtimeEnv: Env) => {
    const url = new URL(request.url);

    if (url.pathname === '/api/health') {
      return Response.json(
        { ok: true, app: 'trainer-companion', auth: 'freebuff' },
        { headers: { 'Cache-Control': 'no-store' } },
      );
    }

    if (url.pathname === '/api/me') {
      if (!isSameOriginRequest(request, runtimeEnv.APP_ORIGIN)) {
        return new Response(null, { status: 403 });
      }
      const user = await signedIn.getUser(request);
      if (!user) {
        return Response.json({ error: 'Sign in required' }, { status: 401 });
      }
      return Response.json(
        { user },
        { headers: { 'Cache-Control': 'private, no-store' } },
      );
    }

    if (url.pathname.startsWith('/api/')) {
      return Response.json({ error: 'Not found' }, { status: 404 });
    }

    // `/` is the portfolio site. App routes (`/today`, `/demo`, `/box`) keep
    // the SPA shell below. Serve the landing page when it is present so a
    // build without the site folder still falls back to the app.
    if (url.pathname === '/') {
      // Sites redirects `/site/index.html` to the directory URL `/site/`.
      // Local Wrangler with `html_handling: none` serves the file path
      // directly, so try both shapes and return the first HTML page.
      for (const pathname of ['/site/', '/site/index.html']) {
        const landing = new URL(request.url);
        landing.pathname = pathname;
        const page = await runtimeEnv.ASSETS.fetch(new Request(landing, request));
        if (page.ok && (page.headers.get('content-type') ?? '').includes('text/html')) return page;
      }
    }

    const response = await runtimeEnv.ASSETS.fetch(request);
    const extensionless = !/\.[a-z0-9]+$/i.test(url.pathname);
    if (!extensionless) return response;
    // Sites' asset router can answer an unknown extensionless route with a
    // redirect to / before our fallback runs. Treat both that redirect and a
    // plain 404 as "render the SPA shell"; hashed asset misses stay real 404s.
    const assetMiss =
      response.status === 404 || (response.status >= 300 && response.status < 400);
    if (!assetMiss) return response;

    // Client-side routes such as /account, /box and /join/ABC123 are rendered
    // by the SPA. Serve the shell while keeping the auth routes above intact.
    // Use the `shell/` copy, not `index.html`: Sites redirects `/index.html`
    // to `/`, and `/` now serves the portfolio landing page. Sites serves
    // `/shell/`; local Wrangler (html_handling: none) serves the file path.
    for (const pathname of ['/shell/', '/shell/index.html']) {
      const shell = new URL(request.url);
      shell.pathname = pathname;
      shell.search = '';
      const page = await runtimeEnv.ASSETS.fetch(new Request(shell, request));
      if (page.ok && (page.headers.get('content-type') ?? '').includes('text/html')) return page;
    }
    return response;
  });

  return app;
}

export default {
  fetch(request: Request, env: Env): Promise<Response> {
    return setup(env)(request, env);
  },
};
