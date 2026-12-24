import { createServer, type Server } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { extname, join, resolve, sep } from 'node:path';
import { gzipSync } from 'node:zlib';

export const DIST = resolve(process.env.E2E_DIST ?? 'apps/mobile/dist');

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.wasm': 'application/wasm',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

/** Serve the build like a static host: no cache, gzip, brotli, SPA fallback. */
export async function startStaticServer(root = DIST): Promise<{ server: Server; origin: string }> {
  const server = createServer(async (request, response) => {
    const pathname = decodeURIComponent(new URL(request.url ?? '/', 'http://localhost').pathname);
    const candidate = resolve(join(root, pathname));
    const landing = join(root, 'site', 'index.html');
    const file =
      pathname === '/' && existsSync(landing)
        ? landing
        : candidate.startsWith(root + sep) && existsSync(candidate) && statSync(candidate).isFile()
          ? candidate
          : join(root, 'index.html');
    const body = await readFile(file);
    response.setHeader('Content-Type', MIME[extname(file)] ?? 'application/octet-stream');
    response.setHeader('Cache-Control', 'no-store');
    const acceptEncoding = request.headers['accept-encoding'] ?? '';
    const brotliPath = `${file}.br`;
    if (extname(file) === '.json' && acceptEncoding.includes('br') && existsSync(brotliPath)) {
      response.setHeader('Content-Encoding', 'br');
      response.setHeader('Vary', 'Accept-Encoding');
      response.end(readFileSync(brotliPath));
    } else if (acceptEncoding.includes('gzip')) {
      response.setHeader('Content-Encoding', 'gzip');
      response.end(gzipSync(body, { level: 9 }));
    } else {
      response.end(body);
    }
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  const address = server.address();
  if (address === null || typeof address === 'string') throw new Error('could not bind the static server');
  return { server, origin: `http://127.0.0.1:${address.port}` };
}
