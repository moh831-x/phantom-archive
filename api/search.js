// api/search.js — Phantom Archive
// Vercel serverless handler: proxies Internet Archive CDX API.
// Zero external dependencies.

/**
 * Validate a target URL supplied by the user.
 * Returns { ok: true, url: string } or { ok: false, reason: string }.
 */
function validateTargetURL(raw) {
  if (!raw || typeof raw !== 'string') {
    return { ok: false, reason: 'Missing url parameter.' };
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: false, reason: 'Missing url parameter.' };
  }
  // Must have an explicit http/https scheme — the proxy does not add one
  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch (_) {
    return { ok: false, reason: 'Invalid URL.' };
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { ok: false, reason: 'Only http and https URLs are supported.' };
  }
  // Reject credentials in URL
  if (parsed.username || parsed.password) {
    return { ok: false, reason: 'URL must not contain credentials.' };
  }
  const host = parsed.hostname.toLowerCase();
  // Reject localhost and loopback
  if (host === 'localhost' || host === '127.0.0.1' || host === '::1') {
    return { ok: false, reason: 'URL must be a public domain.' };
  }
  // Reject private/reserved IPv4 ranges (10.x, 172.16-31.x, 192.168.x, 169.254.x)
  const ipv4 = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4) {
    const [, a, b] = ipv4.map(Number);
    if (
      a === 10 ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 169 && b === 254)
    ) {
      return { ok: false, reason: 'URL must be a public domain.' };
    }
  }
  // Hostname must contain a dot (rejects bare words)
  if (!host.includes('.') && !/^\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(host)) {
    return { ok: false, reason: 'URL must be a public domain.' };
  }
  return { ok: true, url: parsed.href };
}

/**
 * Parse CDX JSON rows into capture objects.
 * Skips rows with invalid timestamps or non-http originals.
 * Caps results at 1000.
 */
function parseCDXRows(rows) {
  if (!Array.isArray(rows) || rows.length < 2) return [];
  const [headers, ...data] = rows;
  if (!Array.isArray(headers)) return [];
  const idx = {};
  headers.forEach((h, i) => { idx[h] = i; });

  const required = ['timestamp', 'original', 'statuscode', 'mimetype', 'digest'];
  for (const field of required) {
    if (idx[field] === undefined) return [];
  }

  const captures = [];
  for (const row of data) {
    if (!Array.isArray(row)) continue;
    const timestamp = String(row[idx.timestamp] ?? '');
    const original  = String(row[idx.original]  ?? '');
    // Safety: skip rows with invalid timestamp or non-http original
    if (!/^\d{14}$/.test(timestamp)) {
      console.warn('[phantom-archive] Skipped row: bad timestamp', timestamp);
      continue;
    }
    if (!original.startsWith('http://') && !original.startsWith('https://')) {
      console.warn('[phantom-archive] Skipped row: bad original', original);
      continue;
    }
    captures.push({
      timestamp,
      original,
      statuscode: String(row[idx.statuscode] ?? ''),
      mimetype:   String(row[idx.mimetype]   ?? ''),
      digest:     String(row[idx.digest]     ?? ''),
    });
    if (captures.length >= 1000) break;
  }
  return captures;
}

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    res.status(405).json({ error: 'Method not allowed.' });
    return;
  }

  // Support both Vercel (req.query) and plain Node (parse from req.url)
  let rawURL;
  if (req.query && req.query.url !== undefined) {
    rawURL = req.query.url;
  } else {
    try {
      rawURL = new URL(req.url, 'http://localhost').searchParams.get('url') ?? '';
    } catch (_) {
      rawURL = '';
    }
  }

  const validation = validateTargetURL(rawURL);
  if (!validation.ok) {
    res.status(400).json({ error: validation.reason });
    return;
  }

  const params = new URLSearchParams({
    url:    validation.url,
    output: 'json',
    fl:     'timestamp,original,statuscode,mimetype,digest',
    limit:  '1000',
  });
  const cdxURL =
    'https://web.archive.org/cdx/search/cdx?' +
    params.toString() +
    '&filter=statuscode:200' +
    '&filter=mimetype:text/html' +
    '&collapse=digest';

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 30_000);

  let upstream;
  try {
    upstream = await fetch(cdxURL, { signal: controller.signal });
  } catch (err) {
    clearTimeout(timer);
    const msg = err.name === 'AbortError'
      ? 'Upstream request timed out. Try again.'
      : 'Upstream request failed. Try again.';
    res.status(502).json({ error: msg });
    return;
  }
  clearTimeout(timer);

  if (!upstream.ok) {
    res.status(502).json({
      error: `Internet Archive returned HTTP ${upstream.status}. Try again shortly.`,
    });
    return;
  }

  let rows;
  try {
    rows = await upstream.json();
  } catch (_) {
    res.status(502).json({ error: 'Unexpected response from Internet Archive. Try again.' });
    return;
  }

  const captures = parseCDXRows(rows);
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'no-store');
  res.status(200).json({ captures });
}
