import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test_jwt_secret_key_2026';

const { default: v1Routes } = await import('../routes/v1Compute.js');
const { default: apiRoutes } = await import('../routes/api.js');
const { apiLimiter } = await import('../middleware/rateLimiter.js');
const { planLimits } = await import('../middleware/planLimits.js');
const { createApiKeyRecord, findApiKeyRecord, revokeApiKeyRecord, currentUsagePeriod } = await import('../models/ApiKey.js');

// Wired the way server.js is: /v1 and /api/v1 behind planLimits, /api/v1 before /api
async function serve() {
  const app = express();
  app.set('trust proxy', false);
  app.use(express.json());
  app.use('/v1', planLimits, v1Routes);
  app.use('/api/v1', planLimits, v1Routes);
  app.use('/api', apiLimiter, apiRoutes);
  const server = await new Promise((resolve) => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
  return { base: `http://127.0.0.1:${server.address().port}`, close: () => new Promise((r) => server.close(r)) };
}

const redact = (base, key, prefix = '/v1') => fetch(`${base}${prefix}/privacy/redact`, {
  method: 'POST',
  headers: { 'content-type': 'application/json', ...(key ? { 'x-api-key': key } : {}) },
  body: JSON.stringify({ text: 'mail ann@example.com' }),
});
async function burst(n, send) {
  const statuses = [];
  for (let i = 0; i < n; i++) {
    const res = await send();
    statuses.push(res.status);
    await res.arrayBuffer();
  }
  return statuses;
}
const newKey = (tier, email = `${tier}@example.com`) => createApiKeyRecord({ ownerEmail: email, tier }).then((k) => k.key);

describe('API plan limits (apps/api/middleware/planLimits.js)', () => {
  let app;
  before(async () => { app = await serve(); });
  after(async () => {
    delete process.env.RAPIDAPI_PROXY_SECRET;
    await app.close();
  });

  it('PLAN-01: a free key gets 60 requests a minute on the privacy API, which never checked keys before', async () => {
    const key = await newKey('free', 'plan01@example.com');
    const statuses = await burst(61, () => redact(app.base, key));
    assert.deepEqual(statuses.slice(0, 60), Array(60).fill(200));
    assert.equal(statuses[60], 429);
    const over = await (await redact(app.base, key)).json();
    assert.equal(over.error, 'RateLimited');
    assert.equal(over.rateLimitPerMin, 60);
  });

  it('PLAN-02: a Pro key gets 300 a minute, not the free 60', async () => {
    const key = await newKey('pro', 'plan02@example.com');
    const statuses = await burst(120, () => redact(app.base, key));
    assert.ok(statuses.every((s) => s === 200), `got ${statuses.filter((s) => s !== 200).length} rejections`);
    const res = await redact(app.base, key);
    assert.equal(res.headers.get('ratelimit-limit') || res.headers.get('ratelimit')?.match(/limit=(\d+)/)?.[1], '300');
  });

  it('PLAN-03: an Ultra key is not held to the 300-per-15-minutes per-IP limit, including on /api/v1', async () => {
    const key = await newKey('ultra', 'plan03@example.com');
    const statuses = await burst(310, () => redact(app.base, key, '/api/v1'));
    assert.ok(statuses.every((s) => s === 200), `got ${statuses.filter((s) => s !== 200).length} rejections`);
  });

  it('PLAN-04: every keyed request counts against the monthly quota, once, on every endpoint', async () => {
    const key = await newKey('pro', 'plan04@example.com');
    await burst(3, () => redact(app.base, key)); // privacy: no route-level key check
    await burst(2, () => fetch(`${app.base}/v1/music/scale?root=C`, { headers: { 'x-api-key': key } })); // has optionalApiKey too
    const record = await findApiKeyRecord(key);
    assert.equal(record.requestsThisMonth, 5);
    const lookup = await (await fetch(`${app.base}/v1/auth/keys/${key}`)).json();
    assert.equal(lookup.data.requestsThisMonth, 5);
    assert.equal(lookup.data.remainingQuota, 4995);
    assert.equal(lookup.data.rateLimitPerMin, 300);
  });

  it('PLAN-05: at the monthly quota the key gets 429 QuotaExceeded with the reset date', async () => {
    const key = await newKey('free', 'plan05@example.com');
    const record = await findApiKeyRecord(key);
    record.requestsThisMonth = 99;
    assert.equal((await redact(app.base, key)).status, 200);
    const res = await redact(app.base, key);
    assert.equal(res.status, 429);
    const body = await res.json();
    assert.equal(body.error, 'QuotaExceeded');
    assert.equal(res.headers.get('x-quota-remaining'), '0');
    assert.match(body.resetsAt, /^\d{4}-\d{2}-01T00:00:00\.000Z$/);
    assert.equal(record.requestsThisMonth, 100, 'rejected requests are not counted');
  });

  it('PLAN-06: the monthly count starts again in a new month', async () => {
    const key = await newKey('free', 'plan06@example.com');
    const record = await findApiKeyRecord(key);
    record.usagePeriod = '2000-01';
    record.requestsThisMonth = 100; // last month's count, at the quota
    const res = await redact(app.base, key);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('x-quota-remaining'), '99');
    assert.equal(record.usagePeriod, currentUsagePeriod());
    assert.equal(record.requestsThisMonth, 1);
  });

  it('PLAN-07: an invalid or revoked key gets 401 instead of the anonymous limit', async () => {
    assert.equal((await redact(app.base, 'dds_live_not_a_real_key')).status, 401);
    const key = await newKey('free', 'plan07@example.com');
    await revokeApiKeyRecord(key);
    const res = await redact(app.base, key);
    assert.equal(res.status, 401);
    assert.equal((await res.json()).error, 'InvalidApiKey');
  });

  it('PLAN-08: requests through RapidAPI (valid proxy secret) skip these limits; a wrong secret does not', async () => {
    process.env.RAPIDAPI_PROXY_SECRET = 'test-proxy-secret';
    const statuses = await burst(320, () => fetch(`${app.base}/v1/privacy/redact`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-rapidapi-proxy-secret': 'test-proxy-secret' },
      body: JSON.stringify({ text: 'x' }),
    }));
    assert.ok(statuses.every((s) => s === 200), `got ${statuses.filter((s) => s !== 200).length} rejections`);
    const wrong = await fetch(`${app.base}/v1/privacy/redact`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-rapidapi-proxy-secret': 'guess', 'x-api-key': 'dds_live_nope' },
      body: JSON.stringify({ text: 'x' }),
    });
    assert.equal(wrong.status, 401);
  });
});
