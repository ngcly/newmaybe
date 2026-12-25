import { createServer } from 'node:http';
import { existsSync, readFileSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import { buildSharedFonts } from './build-shared-fonts';

const publicRoot = resolve('apps/main/public');
if (!existsSync(join(publicRoot, 'fonts'))) {
  buildSharedFonts();
}

const MIME: Record<string, string> = {
  '.css': 'text/css; charset=utf-8',
  '.woff2': 'font/woff2',
};

const port = Number(process.env.FONTS_PORT || 4401);
createServer((req, res) => {
  const url = new URL(req.url || '/', `http://127.0.0.1:${port}`);
  if (url.pathname === '/') {
    res.writeHead(200, { 'Content-Type': 'text/plain' });
    res.end('ok');
    return;
  }
  const target = resolve(publicRoot, url.pathname.replace(/^\/+/, ''));
  if (!target.startsWith(join(publicRoot, 'fonts')) || !existsSync(target)) {
    res.writeHead(404);
    res.end('Not Found');
    return;
  }
  res.writeHead(200, {
    'Content-Type': MIME[extname(target)] || 'application/octet-stream',
    'Access-Control-Allow-Origin': '*',
  });
  res.end(readFileSync(target));
}).listen(port, '127.0.0.1');
