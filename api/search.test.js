// api/search.test.js — Phantom Archive
// Run with: node --test api/search.test.js

import { describe, it, before } from 'node:test';
import assert from 'node:assert/strict';

// ── Helpers ──────────────────────────────────────────────────────────────────

// Minimal fake response
function fakeResponse(status, body) {
  return {
    ok:   status >= 200 && status < 300,
    status,
    json: async () => body,
  };
}

// Minimal fake req/res pair
function makeReqRes(method, url, query) {
  const fakeReq = { method, url, query };
  let captured = null;
  const fakeRes = {
    _status: 200,
    status(code) { this._status = code; return this; },
    setHeader() { return this; },
    json(body) { captured = { status: this._status, body }; },
    get result() { return captured; },
  };
  return { fakeReq, fakeRes };
}

// ── Import handler with injected fetch ───────────────────────────────────────
// api/search.js calls the bare `fetch` global (globalThis.fetch).
// We override globalThis.fetch in each test that needs network interception.

let handlerModule;

before(async () => {
  handlerModule = await import('./search.js');
});

// ── URL validation (via handler 400 responses) ────────────────────────────────

describe('handler: URL validation', () => {
  it('returns 400 for missing url', async () => {
    const { fakeReq, fakeRes } = makeReqRes('GET', '/api/search', {});
    await handlerModule.default(fakeReq, fakeRes);
    assert.equal(fakeRes.result.status, 400);
    assert.match(fakeRes.result.body.error, /[Mm]issing/);
  });

  it('returns 400 for empty url', async () => {
    const { fakeReq, fakeRes } = makeReqRes('GET', '/api/search', { url: '' });
    await handlerModule.default(fakeReq, fakeRes);
    assert.equal(fakeRes.result.status, 400);
  });

  it('returns 400 for ftp scheme', async () => {
    const { fakeReq, fakeRes } = makeReqRes('GET', '/api/search', { url: 'ftp://example.com' });
    await handlerModule.default(fakeReq, fakeRes);
    assert.equal(fakeRes.result.status, 400);
    assert.match(fakeRes.result.body.error, /http/i);
  });

  it('returns 400 for localhost', async () => {
    const { fakeReq, fakeRes } = makeReqRes('GET', '/api/search', { url: 'http://localhost/path' });
    await handlerModule.default(fakeReq, fakeRes);
    assert.equal(fakeRes.result.status, 400);
  });

  it('returns 400 for 192.168.x private IP', async () => {
    const { fakeReq, fakeRes } = makeReqRes('GET', '/api/search', { url: 'http://192.168.1.1/path' });
    await handlerModule.default(fakeReq, fakeRes);
    assert.equal(fakeRes.result.status, 400);
  });

  it('returns 400 for 10.x private IP', async () => {
    const { fakeReq, fakeRes } = makeReqRes('GET', '/api/search', { url: 'http://10.0.0.1/path' });
    await handlerModule.default(fakeReq, fakeRes);
    assert.equal(fakeRes.result.status, 400);
  });

  it('returns 400 for URL with credentials', async () => {
    const { fakeReq, fakeRes } = makeReqRes('GET', '/api/search', { url: 'http://user:pass@example.com' });
    await handlerModule.default(fakeReq, fakeRes);
    assert.equal(fakeRes.result.status, 400);
  });

  it('returns 405 for POST', async () => {
    const { fakeReq, fakeRes } = makeReqRes('POST', '/api/search', { url: 'http://example.com' });
    await handlerModule.default(fakeReq, fakeRes);
    assert.equal(fakeRes.result.status, 405);
  });
});

// ── CDX row parsing (via handler 200 responses with fake fetch) ───────────────

describe('handler: CDX row parsing', () => {
  it('returns empty captures for header-only response', async () => {
    globalThis.fetch = async () => fakeResponse(200, [
      ['timestamp', 'original', 'statuscode', 'mimetype', 'digest'],
    ]);
    const { fakeReq, fakeRes } = makeReqRes('GET', '/api/search', { url: 'https://example.com' });
    await handlerModule.default(fakeReq, fakeRes);
    assert.equal(fakeRes.result.status, 200);
    assert.deepEqual(fakeRes.result.body.captures, []);
  });

  it('parses a valid CDX response into captures', async () => {
    globalThis.fetch = async () => fakeResponse(200, [
      ['timestamp', 'original', 'statuscode', 'mimetype', 'digest'],
      ['20030603120000', 'http://example.com/', '200', 'text/html', 'ABC123'],
    ]);
    const { fakeReq, fakeRes } = makeReqRes('GET', '/api/search', { url: 'https://example.com' });
    await handlerModule.default(fakeReq, fakeRes);
    assert.equal(fakeRes.result.status, 200);
    assert.equal(fakeRes.result.body.captures.length, 1);
    assert.equal(fakeRes.result.body.captures[0].timestamp, '20030603120000');
    assert.equal(fakeRes.result.body.captures[0].original, 'http://example.com/');
  });

  it('skips rows with bad timestamps', async () => {
    globalThis.fetch = async () => fakeResponse(200, [
      ['timestamp', 'original', 'statuscode', 'mimetype', 'digest'],
      ['BADTIME00000000', 'http://example.com/', '200', 'text/html', 'ABC123'],
      ['20030603120000',  'http://example.com/page', '200', 'text/html', 'DEF456'],
    ]);
    const { fakeReq, fakeRes } = makeReqRes('GET', '/api/search', { url: 'https://example.com' });
    await handlerModule.default(fakeReq, fakeRes);
    assert.equal(fakeRes.result.body.captures.length, 1);
    assert.equal(fakeRes.result.body.captures[0].timestamp, '20030603120000');
  });

  it('skips rows with non-http original', async () => {
    globalThis.fetch = async () => fakeResponse(200, [
      ['timestamp', 'original', 'statuscode', 'mimetype', 'digest'],
      ['20030603120000', 'javascript:alert(1)', '200', 'text/html', 'ABC123'],
      ['20030703120000', 'http://example.com/', '200', 'text/html', 'DEF456'],
    ]);
    const { fakeReq, fakeRes } = makeReqRes('GET', '/api/search', { url: 'https://example.com' });
    await handlerModule.default(fakeReq, fakeRes);
    assert.equal(fakeRes.result.body.captures.length, 1);
    assert.equal(fakeRes.result.body.captures[0].original, 'http://example.com/');
  });

  it('returns 502 when upstream returns non-200', async () => {
    globalThis.fetch = async () => fakeResponse(503, {});
    const { fakeReq, fakeRes } = makeReqRes('GET', '/api/search', { url: 'https://example.com' });
    await handlerModule.default(fakeReq, fakeRes);
    assert.equal(fakeRes.result.status, 502);
    assert.match(fakeRes.result.body.error, /503/);
  });

  it('returns 502 when fetch throws (network error)', async () => {
    globalThis.fetch = async () => { throw new Error('network fail'); };
    const { fakeReq, fakeRes } = makeReqRes('GET', '/api/search', { url: 'https://example.com' });
    await handlerModule.default(fakeReq, fakeRes);
    assert.equal(fakeRes.result.status, 502);
  });
});
