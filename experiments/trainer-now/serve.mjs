import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';

const root = join(import.meta.dirname, 'dist');
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
};

export function startServer(port = 8899) {
  return Bun.serve({
    port,
    hostname: '127.0.0.1',
    fetch(request) {
      const url = new URL(request.url);
      const pathname = decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname);
      const file = normalize(join(root, pathname));
      if (!file.startsWith(root) || !existsSync(file) || !statSync(file).isFile()) {
        return new Response('not found', { status: 404 });
      }
      const accept = request.headers.get('accept-encoding') ?? '';
      const headers = {
        'content-type': MIME[extname(file)] ?? 'application/octet-stream',
        'cache-control': 'no-store',
        vary: 'accept-encoding',
      };
      if (file.endsWith('.json') && accept.includes('br') && existsSync(`${file}.br`)) {
        headers['content-encoding'] = 'br';
        return new Response(Bun.file(`${file}.br`), { headers });
      }
      const body = readFileSync(file);
      if (body.length > 1024 && accept.includes('gzip')) {
        headers['content-encoding'] = 'gzip';
        return new Response(Bun.gzipSync(body), { headers });
      }
      return new Response(body, { headers });
    },
  });
}

if (import.meta.main) {
  const server = startServer(Number(process.env.PORT ?? 8899));
  console.log(`Trainer Now on ${server.url}`);
}
