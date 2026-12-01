// server.js — Phantom Archive local development server
// Serves static files from the project root and handles /api/search.
// Usage: node server.js  (then open http://localhost:4173)
// Zero external dependencies.

import { createServer }                    from 'node:http';
import { readFile }                        from 'node:fs/promises';
import { extname, join, resolve, relative } from 'node:path';
import { fileURLToPath }                   from 'node:url';
import { default as apiHandler }           from './api/search.js';

const __dirname = fileURLToPath(new URL('.', import.meta.url));
const ROOT      = resolve(__dirname);
const PORT      = process.env.PORT ? Number(process.env.PORT) : 4173;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css':  'text/css; charset=utf-8',
  '.js':   'text/javascript; charset=utf-8',
  '.json': 'application/json',
  '.ico':  'image/x-icon',
  '.png':  'image/png',
  '.svg':  'image/svg+xml',
};

const server = createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);

  // ── API route ──────────────────────────────────────────────────────────────
  if (url.pathname === '/api/search') {
    // Parse query from URL
    const query = {};
    url.searchParams.forEach((v, k) => { query[k] = v; });

    const fakeReq = {
      method: req.method,
      url:    req.url,
      query,
    };

    let _status = 200;
    const _extraHeaders = {};
    const fakeRes = {
      status(code) { _status = code; return this; },
      setHeader(k, v) { _extraHeaders[k] = v; return this; },
      json(body) {
        const data = JSON.stringify(body);
        res.writeHead(_status, {
          'Content-Type':   _extraHeaders['Content-Type']  || 'application/json',
          'Cache-Control':  _extraHeaders['Cache-Control'] || 'no-store',
          'Content-Length': Buffer.byteLength(data),
        });
        res.end(data);
      },
    };

    try {
      await apiHandler(fakeReq, fakeRes);
    } catch (err) {
      if (!res.headersSent) {
        const data = JSON.stringify({ error: 'Internal server error.' });
        res.writeHead(500, {
          'Content-Type':   'application/json',
          'Content-Length': Buffer.byteLength(data),
        });
        res.end(data);
      }
    }
    return;
  }

  // ── Static files ───────────────────────────────────────────────────────────
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    const data = JSON.stringify({ error: 'Method not allowed.' });
    res.writeHead(405, {
      'Content-Type':   'application/json',
      'Content-Length': Buffer.byteLength(data),
    });
    res.end(data);
    return;
  }

  let pathname = url.pathname;
  if (pathname === '/' || pathname === '') pathname = '/index.html';

  // Safety: resolve path and ensure it stays inside ROOT
  const full = resolve(join(ROOT, pathname));
  if (!full.startsWith(ROOT + '/') && full !== ROOT) {
    const data = JSON.stringify({ error: 'Forbidden.' });
    res.writeHead(403, { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) });
    res.end(data);
    return;
  }
  // Extra guard: reject any path that escapes root via relative segments
  const rel = relative(ROOT, full);
  if (rel.startsWith('..')) {
    const data = JSON.stringify({ error: 'Forbidden.' });
    res.writeHead(403, { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) });
    res.end(data);
    return;
  }

  let fileData;
  try {
    fileData = await readFile(full);
  } catch (err) {
    if (err.code === 'ENOENT') {
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      res.end('Not found');
    } else {
      res.writeHead(500, { 'Content-Type': 'text/plain' });
      res.end('Internal server error');
    }
    return;
  }

  const ext  = extname(full);
  const mime = MIME[ext] || 'application/octet-stream';
  res.writeHead(200, {
    'Content-Type':   mime,
    'Cache-Control':  'no-store',
    'Content-Length': fileData.length,
  });
  res.end(req.method === 'HEAD' ? undefined : fileData);
});

server.listen(PORT, () => {
  console.log(`Phantom Archive running at http://localhost:${PORT}`);
});
