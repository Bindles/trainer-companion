import { describe, expect, it } from 'vitest';
import {
  freebuffSignInUrl,
  freebuffSignOut,
  loadFreebuffSession,
  profileFromFreebuffUser,
} from '../src/auth/freebuff-session';

describe('Freebuff profile mapping', () => {
  it('keeps the stable subject and profile fields', () => {
    expect(
      profileFromFreebuffUser({
        sub: 'user-123',
        email: ' ash@pallet.town ',
        name: ' Ash Ketchum ',
        picture: 'https://example.com/ash.png',
      }),
    ).toEqual({
      id: 'user-123',
      email: 'ash@pallet.town',
      name: 'Ash Ketchum',
      avatarUrl: 'https://example.com/ash.png',
      provider: 'freebuff',
      createdAt: null,
      lastSignInAt: null,
    });
  });

  it('falls back to a readable email local part, then Trainer', () => {
    expect(profileFromFreebuffUser({ sub: 'u1', email: 'misty.water@cerulean.gym' }).name).toBe(
      'Misty Water',
    );
    expect(profileFromFreebuffUser({ sub: 'u2' }).name).toBe('Trainer');
    expect(profileFromFreebuffUser({ sub: 'u3', name: '   ', email: '   ' })).toMatchObject({
      name: 'Trainer',
      email: null,
      avatarUrl: null,
    });
  });

  it('bounds a long provider name to the trainer profile limit', () => {
    const profile = profileFromFreebuffUser({ sub: 'u4', name: 'A'.repeat(80) });
    expect(profile.name).toHaveLength(28);
  });
});

describe('Freebuff sign-in URL', () => {
  it('always returns the same-origin Worker route', () => {
    expect(freebuffSignInUrl()).toBe('/auth/freebuff/signin?returnTo=%2Faccount');
    expect(freebuffSignInUrl('/box')).toBe('/auth/freebuff/signin?returnTo=%2Fbox');
  });

  it('rejects absolute and protocol-relative return paths', () => {
    expect(freebuffSignInUrl('https://evil.example/steal')).toBe(
      '/auth/freebuff/signin?returnTo=%2Faccount',
    );
    expect(freebuffSignInUrl('//evil.example/steal')).toBe(
      '/auth/freebuff/signin?returnTo=%2Faccount',
    );
  });
});

describe('Freebuff session client', () => {
  it('reads a signed-out session and asks for a fresh same-origin response', async () => {
    let request: Request | undefined;
    const fetcher = (async (input: RequestInfo | URL, init?: RequestInit) => {
      request = new Request(new URL(String(input), 'https://site.example'), init);
      return Response.json({ user: null });
    }) as typeof fetch;

    await expect(loadFreebuffSession(fetcher)).resolves.toBeNull();
    expect(request?.url).toBe('https://site.example/auth/freebuff/session');
    expect(request?.headers.get('accept')).toBe('application/json');
    expect(request?.cache).toBe('no-store');
  });

  it('does not turn a missing or broken auth mount into a signed-out state', async () => {
    const notMounted = (async () => new Response('', { status: 404 })) as typeof fetch;
    const broken = (async () => new Response('', { status: 500 })) as typeof fetch;

    await expect(loadFreebuffSession(notMounted)).rejects.toThrow(/not mounted/);
    await expect(loadFreebuffSession(broken)).rejects.toThrow(/could not be loaded/);
  });
});

describe('Freebuff sign-out client', () => {
  it('posts a same-origin form and returns only after the server accepts it', async () => {
    let request: Request | undefined;
    const fetcher = (async (input: RequestInfo | URL, init?: RequestInit) => {
      request = new Request(new URL(String(input), 'https://site.example'), init);
      // fetch follows the server's 303 to /account; the client sees that final
      // response, so an accepted sign-out is a normal 2xx here.
      return new Response(null, { status: 200 });
    }) as typeof fetch;

    await expect(freebuffSignOut(fetcher)).resolves.toBeUndefined();
    expect(request?.method).toBe('POST');
    expect(request?.url).toBe('https://site.example/auth/freebuff/signout');
    expect(request?.headers.get('content-type')).toBe('application/x-www-form-urlencoded');
    await expect(request?.text()).resolves.toBe('returnTo=%2Faccount');
  });

  it('reports a rejected sign-out instead of pretending the session ended', async () => {
    const rejected = (async () => new Response('', { status: 403 })) as typeof fetch;
    await expect(freebuffSignOut(rejected)).rejects.toThrow(/could not be ended/);
  });
});
