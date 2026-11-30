import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { fileURLToPath } from 'node:url';
import { API_TIER_CONFIG } from '../models/ApiKey.js';
import { errorHandler, notFound } from '../middleware/errorHandler.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');
const page = read('apps/dev/limits.html');
const n = (v) => v.toLocaleString('en-US');

// The page states what the code does. These checks tie each figure to the code it describes, so
// changing a limit without updating the page fails here.
describe('Dev site: /limits matches the code (apps/dev/limits.html)', () => {
  it('LIM-01: each plan row matches API_TIER_CONFIG', () => {
    for (const tier of ['free', 'pro', 'ultra']) {
      const cfg = API_TIER_CONFIG[tier];
      const row = (page.match(new RegExp(`<tr data-tier="${tier}">(.*?)</tr>`)) || [])[1];
      assert.ok(row, `no row for ${tier}`);
      const cells = [...row.matchAll(/<td>(.*?)<\/td>/g)].map((m) => m[1]);
      assert.equal(cells[0], cfg.priceUsd === 0 ? '$0' : `$${cfg.priceUsd} a month`, tier);
      assert.equal(cells[1], n(cfg.monthlyQuota), tier);
      assert.equal(cells[2], n(cfg.rateLimitPerMin), tier);
    }
  });

  it('LIM-02: the no-key limit, body size, request list and link-preview caps match the code', () => {
    const limiter = read('apps/api/middleware/rateLimiter.js');
    assert.match(limiter, /windowMs: 15 \* 60 \* 1000,\s*max: 300,/);
    assert.ok(page.includes('300 per 15 minutes, per IP address'));

    const server = read('apps/api/server.js');
    assert.match(server, /express\.json\(\{\s*limit: '250kb'/);
    assert.match(server, /express\.urlencoded\(\{ extended: true, limit: '250kb' \}\)/);
    assert.ok(page.includes('up to 250 KB'));

    assert.match(read('apps/api/middleware/analytics.js'), /const MAX_RECENT_HISTORY = 20;/);
    assert.ok(page.includes('the last 20 requests'));

    const tools = read('apps/api/engines/tools.js');
    assert.match(tools, /timeoutMs: 5000,\s*maxBytes: 1024 \* 1024,/);
    assert.match(read('apps/api/utils/safeFetch.js'), /maxRedirects = 5,/);
    assert.ok(page.includes('within 5 seconds; only its first 1 MB is read, with up to 5 redirects'));
  });

  it('LIM-03: no page offers overage billing, which does not exist', () => {
    for (const rel of ['apps/dev/index.html', 'apps/dev/limits.html']) {
      assert.ok(!/overage request/i.test(read(rel)), `${rel} still prices overage requests`);
    }
    assert.ok(page.includes("There's no overage billing."));
  });

  it('LIM-04: the page is linked from the Dev home page and listed in the sitemap', () => {
    assert.ok(read('apps/dev/index.html').includes('href="/limits"'));
    assert.ok(read('apps/dev/public/sitemap.xml').includes('https://dev.dangling-dice-studios.com/limits'));
  });
});

describe('Error statuses (apps/api/middleware/errorHandler.js)', () => {
  it('LIM-05: an oversized body gets 413 and malformed JSON gets 400, not 500', async () => {
    const app = express();
    app.use(express.json({ limit: '250kb' }));
    app.post('/x', (req, res) => res.json({ ok: true }));
    app.use(notFound);
    app.use(errorHandler);
    const server = await new Promise((resolve) => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
    const url = `http://127.0.0.1:${server.address().port}/x`;
    try {
      const big = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ t: 'x'.repeat(300 * 1024) }) });
      assert.equal(big.status, 413);
      const bad = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"t": ' });
      assert.equal(bad.status, 400);
      const ok = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"t": 1}' });
      assert.equal(ok.status, 200);
      const missing = await fetch(url.replace('/x', '/nope'));
      assert.equal(missing.status, 404);
    } finally {
      await new Promise((r) => server.close(r));
    }
  });
});
