import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test_jwt_secret_key_2026';

const { default: apiRoutes } = await import('../routes/api.js');
const { default: v1Routes } = await import('../routes/v1Compute.js');
const { apiLimiter } = await import('../middleware/rateLimiter.js');
const { createApiKeyRecord } = await import('../models/ApiKey.js');

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/** Starts an app on a random local port and returns { base, close }. */
async function serve(mount) {
  const app = express();
  app.use(express.json());
  mount(app);
  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  return {
    base: `http://127.0.0.1:${server.address().port}`,
    close: () => new Promise((r) => server.close(r)),
  };
}

const post = (url, body, headers = {}) =>
  fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });

describe('Phase 1 API checks', () => {
  let app;
  let apiKey;

  before(async () => {
    // No rate limiter here so these requests don't use up the limiter test's budget
    app = await serve((a) => {
      a.use('/api', apiRoutes);
      a.use('/v1', v1Routes);
    });
    apiKey = (await createApiKeyRecord({ ownerEmail: 'tests@example.com', name: 'phase1' })).key;
  });

  after(async () => {
    delete process.env.RAPIDAPI_PROXY_SECRET;
    await app.close();
  });

  describe('Fake sandbox stays removed', () => {
    it('P1-SBX-01: POST /api/ui/sandbox/run returns 404', async () => {
      const res = await post(`${app.base}/api/ui/sandbox/run`, { code: 'console.log(1)' });
      assert.equal(res.status, 404);
    });

    it('P1-SBX-02: no sandbox flags are advertised', async () => {
      const res = await fetch(`${app.base}/api/ui/flags`);
      const text = await res.text();
      assert.ok(!/sandboxRunner|railwayMicroVMs|microvm/i.test(text), 'sandbox flags came back');
    });
  });

  // These returned made-up results (a fixed quadratic, fake scraped rows, an unqueued job, an echoed
  // prompt), so they were removed from the API and the spec.
  describe('Placeholder endpoints stay removed', () => {
    const removed = ['/v1/compute/calculator', '/v1/calculator', '/v1/compute/scraper', '/v1/scraper',
      '/v1/extract/scrape-job', '/v1/ai/leviathan-generate'];

    it('P1-STUB-01: POSTs to the removed endpoints return 404', async () => {
      for (const p of removed) {
        const res = await post(`${app.base}${p}`, { expression: '1+1', targetUrl: 'https://example.com', prompt: 'hi' });
        assert.equal(res.status, 404, p);
      }
    });

    it('P1-STUB-02: neither copy of the OpenAPI spec lists them', () => {
      for (const rel of ['../public/openapi.json', '../../web/public/openapi.json']) {
        const spec = JSON.parse(fs.readFileSync(path.join(__dirname, rel), 'utf8'));
        for (const p of ['/v1/compute/calculator', '/v1/compute/scraper', '/v1/extract/scrape-job', '/v1/ai/leviathan-generate']) {
          assert.ok(!spec.paths[p], `${rel} still lists ${p}`);
        }
      }
    });
  });

  describe('Leaderboard rejects scores it cannot trust', () => {
    const url = () => `${app.base}/v1/games/leaderboard/submit`;
    const good = { gameId: 'phase1_test', playerName: 'Tester', score: 1200, level: 3 };

    it('P1-LB-01: anonymous submissions are refused (401)', async () => {
      const res = await post(url(), good);
      assert.equal(res.status, 401);
    });

    it('P1-LB-02: faked RapidAPI headers do not grant access', async () => {
      const res = await post(url(), good, {
        'user-agent': 'RapidAPI/4.2',
        'x-rapidapi-user': 'someone',
        'x-rapidapi-proxy-secret': 'guess',
      });
      assert.equal(res.status, 401);
    });

    it('P1-LB-03: an unknown API key is refused (401)', async () => {
      const res = await post(url(), good, { 'x-api-key': 'dds_live_not_a_real_key' });
      assert.equal(res.status, 401);
    });

    it('P1-LB-04: forged or impossible scores are rejected (400)', async () => {
      const forged = [
        { ...good, score: -50 },
        { ...good, score: 12.5 },
        { ...good, score: 1e12 },
        { ...good, score: '999999' },
        { ...good, score: Number.MAX_SAFE_INTEGER },
        { ...good, level: 0 },
        { ...good, playerName: '<script>alert(1)</script>' },
        { ...good, playerName: 'x'.repeat(33) },
        { ...good, gameId: '../../etc' },
        { ...good, metadata: { blob: 'x'.repeat(5000) } },
        { gameId: 'phase1_test', playerName: 'NoScore' },
      ];
      for (const body of forged) {
        const res = await post(url(), body, { 'x-api-key': apiKey });
        assert.equal(res.status, 400, `expected 400 for ${JSON.stringify(body).slice(0, 80)}`);
      }
    });

    it('P1-LB-05: a keyed, sane submission is accepted but stored as unverified', async () => {
      const res = await post(url(), good, { 'x-api-key': apiKey });
      assert.equal(res.status, 200);
      const json = await res.json();
      assert.equal(json.data.submission.verified, false);
      assert.ok(json.data.topStandings.every((s) => s.verified === false));
    });

    it('P1-LB-06: RapidAPI is accepted only with the real proxy secret', async () => {
      process.env.RAPIDAPI_PROXY_SECRET = 'rapid_secret_for_tests';
      const wrong = await post(url(), good, { 'x-rapidapi-proxy-secret': 'rapid_secret_for_test' });
      assert.equal(wrong.status, 401);
      const right = await post(url(), good, { 'x-rapidapi-proxy-secret': 'rapid_secret_for_tests' });
      assert.equal(right.status, 200);
      delete process.env.RAPIDAPI_PROXY_SECRET;
    });

    it('P1-LB-07: reading standings stays public', async () => {
      const res = await fetch(`${app.base}/v1/games/leaderboard/phase1_test`);
      assert.equal(res.status, 200);
    });
  });

  describe('New API keys are always free', () => {
    it('P1-KEY-01: a tier in the request is ignored, so a paid tier can\'t be self-assigned', async () => {
      for (const tier of ['enterprise', 'ultra', 'pro', 'free', undefined]) {
        const res = await post(`${app.base}/v1/auth/keys`, { ownerEmail: 'tier-test@example.com', tier });
        assert.equal(res.status, 200);
        const { data } = await res.json();
        assert.equal(data.tier, 'free', `asked for ${tier}`);
        assert.equal(data.monthlyQuota, 100);
        assert.equal(data.rateLimitPerMin, 60);

        const lookup = await (await fetch(`${app.base}/v1/auth/keys/${data.apiKey}`)).json();
        assert.equal(lookup.data.tier, 'free');
      }
    });
  });

  describe('Anonymous /v1 calls are rate limited', () => {
    it('P1-RL-01: server.js puts planLimits in front of /v1 and /api/v1, apiLimiter in front of /api, and mounts /api/v1 first', () => {
      const server = fs.readFileSync(path.join(__dirname, '..', 'server.js'), 'utf8');
      for (const prefix of ['/v1', '/api/v1']) {
        assert.ok(server.includes(`app.use('${prefix}', planLimits,`), `${prefix} must be mounted behind planLimits`);
      }
      assert.ok(server.includes("app.use('/api', apiLimiter,"), '/api must be mounted behind apiLimiter');
      // Otherwise /api/v1 requests pass the per-IP limiter on /api first, and a paid key is held to it
      assert.ok(server.indexOf("app.use('/api/v1', planLimits,") < server.indexOf("app.use('/api', apiLimiter,"), '/api/v1 must be mounted before /api');
    });

    it('P1-RL-02: the 301st anonymous request in the window gets 429, and a fake X-Forwarded-For does not reset it', async () => {
      const limited = await serve((a) => a.use('/v1', apiLimiter, v1Routes));
      try {
        let last;
        for (let i = 0; i < 300; i++) {
          last = await fetch(`${limited.base}/v1/health`);
          assert.equal(last.status, 200, `request ${i + 1} should pass`);
          await last.arrayBuffer();
        }
        assert.ok(last.headers.get('ratelimit-limit') || last.headers.get('ratelimit'), 'expected RateLimit headers');

        const over = await fetch(`${limited.base}/v1/health`);
        assert.equal(over.status, 429);

        const spoofed = await fetch(`${limited.base}/v1/health`, { headers: { 'x-forwarded-for': '203.0.113.9' } });
        assert.equal(spoofed.status, 429, 'X-Forwarded-For must not give a new budget');
      } finally {
        await limited.close();
      }
    });
  });
});
