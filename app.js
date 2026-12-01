// app.js — Phantom Archive
// ES module; no external dependencies.

// ─── URL normalisation ────────────────────────────────────────────────────────

/**
 * Normalise user input to a full URL string safe for the CDX API.
 * Returns { ok: true, url: string } or { ok: false, reason: string }.
 */
export function normalizeURL(input) {
  const trimmed = (input || '').trim();
  if (!trimmed) {
    return { ok: false, reason: 'Please enter a URL or domain.' };
  }
  // Add HTTPS only to bare hostnames. Reject explicit unsupported schemes.
  const scheme = trimmed.match(/^([a-z][a-z\d+.-]*):/i);
  if (scheme && !/^https?$/i.test(scheme[1])) {
    return { ok: false, reason: 'Only http and https URLs are supported.' };
  }
  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : 'https://' + trimmed;
  let parsed;
  try {
    parsed = new URL(withScheme);
  } catch (_) {
    return { ok: false, reason: "That doesn't look like a valid URL." };
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { ok: false, reason: 'Only http and https URLs are supported.' };
  }
  if (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1' || parsed.hostname === '::1') {
    return { ok: false, reason: 'Please enter a public domain.' };
  }
  // Hostname must contain a dot (rejects bare words like "foo")
  if (!parsed.hostname.includes('.')) {
    return { ok: false, reason: 'Please enter a public domain.' };
  }
  return { ok: true, url: parsed.href };
}

// ─── CDX API ──────────────────────────────────────────────────────────────────

/**
 * Query the same-origin /api/search endpoint for a normalised URL.
 * Returns an array of capture objects (may be empty).
 * Throws descriptive Error on network/HTTP/parse failure.
 */
async function searchCDX(normalizedURL) {
  const endpoint = '/api/search?' + new URLSearchParams({ url: normalizedURL }).toString();

  let response;
  try {
    response = await fetch(endpoint);
  } catch (_) {
    throw new Error('You appear to be offline. Check your connection and try again.');
  }

  let body;
  try {
    body = await response.json();
  } catch (_) {
    throw new Error('Unexpected response from the search API. Try again.');
  }

  if (!response.ok) {
    throw new Error(body?.error || `Search failed (HTTP ${response.status}). Try again.`);
  }

  if (!Array.isArray(body?.captures)) {
    throw new Error('Unexpected response from the search API. Try again.');
  }

  return body.captures;
}

// ─── Date / aggregation helpers ───────────────────────────────────────────────

/**
 * Parse a CDX timestamp string "YYYYMMDDHHmmss" to a JS Date (UTC).
 */
function parseTimestamp(ts) {
  const year  = parseInt(ts.slice(0, 4),  10);
  const month = parseInt(ts.slice(4, 6),  10) - 1; // 0-indexed
  const day   = parseInt(ts.slice(6, 8),  10);
  const hour  = parseInt(ts.slice(8, 10), 10);
  const min   = parseInt(ts.slice(10, 12), 10);
  const sec   = parseInt(ts.slice(12, 14), 10);
  return new Date(Date.UTC(year, month, day, hour, min, sec));
}

/**
 * Format a Date to "Month D, YYYY" (e.g. "June 3, 2003").
 */
function formatDate(date) {
  return date.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    timeZone: 'UTC',
  });
}

/**
 * Build a year histogram from captures.
 * Returns [{ year: number, count: number }, …] sorted ascending by year.
 */
function buildHistogram(captures) {
  const counts = {};
  for (const c of captures) {
    const year = c.timestamp.slice(0, 4);
    counts[year] = (counts[year] || 0) + 1;
  }
  return Object.keys(counts)
    .sort()
    .map(year => ({ year: parseInt(year, 10), count: counts[year] }));
}

/**
 * Build a Wayback Machine snapshot URL.
 * Returns null if timestamp or original fail validation.
 */
function snapshotURL(capture) {
  const { timestamp, original } = capture;
  if (!/^\d{14}$/.test(timestamp)) return null;
  if (!original.startsWith('http://') && !original.startsWith('https://')) return null;
  return `https://web.archive.org/web/${timestamp}/${original}`;
}

// ─── UI helpers ───────────────────────────────────────────────────────────────

const $ = id => document.getElementById(id);

function showLoading() {
  $('loading').classList.remove('hidden');
  $('results').classList.add('hidden');
  $('no-results').classList.add('hidden');
  $('api-error').classList.add('hidden');
}

function hideLoading() {
  $('loading').classList.add('hidden');
}

function showError(msg) {
  const el = $('error-msg');
  el.textContent = msg;
  el.classList.remove('hidden');
}

function clearError() {
  const el = $('error-msg');
  el.textContent = '';
  el.classList.add('hidden');
}

function showResults(captures) {
  // Sort ascending by timestamp
  const sorted = [...captures].sort((a, b) =>
    a.timestamp < b.timestamp ? -1 : a.timestamp > b.timestamp ? 1 : 0
  );

  // Summary
  const earliest = formatDate(parseTimestamp(sorted[0].timestamp));
  const latest   = formatDate(parseTimestamp(sorted[sorted.length - 1].timestamp));
  $('results-summary').innerHTML =
    `<span><strong>${sorted.length.toLocaleString()}</strong> captures</span>` +
    `<span>Earliest: <strong>${earliest}</strong></span>` +
    `<span>Latest: <strong>${latest}</strong></span>`;

  // Histogram
  const histogram = buildHistogram(sorted);
  const maxCount  = Math.max(...histogram.map(h => h.count));
  const histEl = $('year-histogram');
  histEl.innerHTML = '';
  for (const { year, count } of histogram) {
    const pct = Math.max(1, Math.round(count / maxCount * 100));
    const row = document.createElement('div');
    row.className = 'histogram-row';
    row.innerHTML =
      `<span class="histogram-label">${year}</span>` +
      `<div class="histogram-bar-wrap">` +
        `<div class="histogram-bar" style="width:${pct}%" title="${count} capture${count === 1 ? '' : 's'} in ${year}"></div>` +
      `</div>` +
      `<span class="histogram-count">${count}</span>`;
    histEl.appendChild(row);
  }

  // Capture list
  const listEl = $('capture-list');
  listEl.innerHTML = '';
  for (const capture of sorted) {
    const href = snapshotURL(capture);
    if (!href) continue;                       // skip rows that failed validation
    const date = formatDate(parseTimestamp(capture.timestamp));
    const li = document.createElement('li');

    const a = document.createElement('a');
    a.href = href;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.className = 'capture-link';
    a.textContent = date;                      // safe: formatted date string only

    const badge = document.createElement('span');
    badge.className = 'capture-status';
    badge.textContent = capture.statuscode;    // safe: textContent, not innerHTML

    li.appendChild(a);
    li.appendChild(badge);
    listEl.appendChild(li);
  }

  $('results').classList.remove('hidden');
  $('no-results').classList.add('hidden');
  $('api-error').classList.add('hidden');
}

function showNoResults() {
  $('no-results').classList.remove('hidden');
  $('results').classList.add('hidden');
  $('api-error').classList.add('hidden');
}

function showAPIError(msg) {
  $('api-error-msg').textContent = msg;
  $('api-error').classList.remove('hidden');
  $('results').classList.add('hidden');
  $('no-results').classList.add('hidden');
}

// ─── Form wiring ─────────────────────────────────────────────────────────────

let lastSearchInput = null;

async function runSearch(raw) {
  clearError();

  const norm = normalizeURL(raw);
  if (!norm.ok) {
    showError(norm.reason);
    return;
  }

  lastSearchInput = raw;
  showLoading();
  try {
    const captures = await searchCDX(norm.url);
    if (captures.length === 0) {
      showNoResults();
    } else {
      showResults(captures);
    }
  } catch (err) {
    showAPIError(err.message);
  } finally {
    hideLoading();
  }
}

document.getElementById('search-form').addEventListener('submit', e => {
  e.preventDefault();
  runSearch(document.getElementById('url-input').value);
});

document.getElementById('demo-btn').addEventListener('click', () => {
  document.getElementById('url-input').value = 'geocities.com';
  runSearch('geocities.com');
});

document.getElementById('retry-btn').addEventListener('click', () => {
  if (lastSearchInput !== null) {
    runSearch(lastSearchInput);
  }
});

// ─── Self-tests (run once at module load) ────────────────────────────────────

function runSelfTests() {
  const cases = [
    ['example.com',              true,  'https://example.com/'],
    ['https://example.com/path', true,  'https://example.com/path'],
    ['http://example.com',       true,  'http://example.com/'],
    ['',                         false, 'Please enter'],
    ['   ',                      false, 'Please enter'],
    ['not a url !!',             false, 'valid URL'],
    ['ftp://example.com',        false, 'http and https'],
    ['localhost',                false, 'public domain'],
    ['https://localhost',        false, 'public domain'],
    ['https://nohost',           false, 'public domain'],  // no dot in hostname
  ];

  let passed = 0;
  let failed = 0;

  for (const [input, expectedOk, fragment] of cases) {
    const result = normalizeURL(input);
    const okMatch = result.ok === expectedOk;
    const fragMatch = expectedOk
      ? (result.url || '').includes(fragment)
      : (result.reason || '').includes(fragment);
    if (okMatch && fragMatch) {
      passed++;
    } else {
      failed++;
      console.warn(
        `FAIL normalizeURL(${JSON.stringify(input)}):`,
        result,
        `— expected ok=${expectedOk} containing "${fragment}"`
      );
    }
  }

  // parseTimestamp + formatDate
  const d = parseTimestamp('20030603120000');
  const formatted = formatDate(d);
  if (formatted === 'June 3, 2003') {
    passed++;
  } else {
    failed++;
    console.warn('FAIL formatDate:', JSON.stringify(formatted), '(expected "June 3, 2003")');
  }

  // snapshotURL
  const snap = snapshotURL({ timestamp: '20030603120000', original: 'http://example.com/' });
  const expectedSnap = 'https://web.archive.org/web/20030603120000/http://example.com/';
  if (snap === expectedSnap) {
    passed++;
  } else {
    failed++;
    console.warn('FAIL snapshotURL:', snap, '(expected', expectedSnap, ')');
  }

  // snapshotURL — bad timestamp → null
  const snapBadTs = snapshotURL({ timestamp: 'badts', original: 'http://example.com/' });
  if (snapBadTs === null) {
    passed++;
  } else {
    failed++;
    console.warn('FAIL snapshotURL bad timestamp:', snapBadTs, '(expected null)');
  }

  // snapshotURL — non-http original → null
  const snapBadOrig = snapshotURL({ timestamp: '20030603120000', original: 'javascript:alert(1)' });
  if (snapBadOrig === null) {
    passed++;
  } else {
    failed++;
    console.warn('FAIL snapshotURL bad original:', snapBadOrig, '(expected null)');
  }

  // buildHistogram
  const mockCaptures = [
    { timestamp: '20030101000000' },
    { timestamp: '20030601000000' },
    { timestamp: '20040101000000' },
  ];
  const hist = buildHistogram(mockCaptures);
  if (
    hist.length === 2 &&
    hist[0].year === 2003 && hist[0].count === 2 &&
    hist[1].year === 2004 && hist[1].count === 1
  ) {
    passed++;
  } else {
    failed++;
    console.warn('FAIL buildHistogram:', JSON.stringify(hist));
  }

  console.log(`Phantom Archive self-tests: ${passed} passed, ${failed} failed.`);
}

try { runSelfTests(); } catch (e) { console.error('Self-test error:', e); }
