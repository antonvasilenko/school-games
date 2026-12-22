#!/usr/bin/env node
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

const ROOT = import.meta.dirname;
const PORT = Number(process.env.PORT ?? 3000);
const RELOAD_SCRIPT = `<script>new EventSource('/__reload').onmessage=()=>location.reload()</script>`;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
};

const clients = new Set();

const server = http.createServer((req, res) => {
  let pathname;
  try {
    pathname = decodeURIComponent(new URL(req.url || '/', 'http://127.0.0.1').pathname);
  } catch {
    res.writeHead(400).end('Bad Request');
    return;
  }

  if (pathname === '/__reload') {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
    });
    res.write(':\n\n');
    clients.add(res);
    req.on('close', () => clients.delete(res));
    return;
  }

  const rel = pathname.replace(/^\/+/, '');
  let filePath = path.resolve(ROOT, rel || 'index.html');
  if (filePath !== ROOT && !filePath.startsWith(ROOT + path.sep)) {
    res.writeHead(403).end('Forbidden');
    return;
  }

  try {
    if (fs.statSync(filePath).isDirectory()) filePath = path.join(filePath, 'index.html');
    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME[ext] || 'application/octet-stream';
    const headers = { 'Content-Type': contentType, 'Cache-Control': 'no-store' };

    if (ext === '.html') {
      const html = fs.readFileSync(filePath, 'utf8');
      const idx = html.lastIndexOf('</body>');
      const injected = idx >= 0
        ? html.slice(0, idx) + RELOAD_SCRIPT + html.slice(idx)
        : html + RELOAD_SCRIPT;
      res.writeHead(200, headers).end(injected);
      return;
    }

    res.writeHead(200, headers);
    fs.createReadStream(filePath).pipe(res);
  } catch (err) {
    res.writeHead(err?.code === 'ENOENT' ? 404 : 500).end(err?.code === 'ENOENT' ? 'Not Found' : 'Server Error');
  }
});

let timer = null;
const watcher = fs.watch(ROOT, { recursive: true }, (_event, filename) => {
  if (!filename || filename.split(path.sep).some((part) => part.startsWith('.'))) return;
  clearTimeout(timer);
  timer = setTimeout(() => {
    for (const res of clients) res.write('data: reload\n\n');
  }, 100);
});

const shutdown = () => {
  clearTimeout(timer);
  watcher.close();
  for (const res of clients) res.end();
  server.close(() => process.exit(0));
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

server.listen(PORT, '127.0.0.1', () => {
  const { port } = server.address();
  console.log(`http://127.0.0.1:${port}`);
});
