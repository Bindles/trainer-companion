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
    const shell = new URL(request.url);
    shell.pathname = '/index.html';
    shell.search = '';
    return runtimeEnv.ASSETS.fetch(new Request(shell, request));
  });

  return app;
}

export default {
  fetch(request: Request, env: Env): Promise<Response> {
    return setup(env)(request, env);
  },
};
