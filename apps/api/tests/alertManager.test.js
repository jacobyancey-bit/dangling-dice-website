import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { alertEndpoint, sendErrorAlert } from '../utils/alertManager.js';

describe('Error alerts leave out query strings (apps/api/utils/alertManager.js)', () => {
  it('ALERT-01: the endpoint line is the method and path only', () => {
    assert.equal(alertEndpoint({ method: 'GET', originalUrl: '/v1/tools/qrcode?text=ann%40example.com&apiKey=dds_live_secret' }), 'GET /v1/tools/qrcode');
    assert.equal(alertEndpoint({ method: 'POST', originalUrl: '/v1/privacy/redact' }), 'POST /v1/privacy/redact');
    assert.equal(alertEndpoint({}), 'GET Internal');
  });

  it('ALERT-02: the Discord payload has no query string, API key or user text', async () => {
    const saved = { env: process.env.NODE_ENV, hook: process.env.DISCORD_WEBHOOK_URL, fetch: globalThis.fetch };
    let sent = null;
    process.env.NODE_ENV = 'production';
    process.env.DISCORD_WEBHOOK_URL = 'https://discord.example/webhook';
    globalThis.fetch = async (url, init) => {
      sent = init.body;
      return new Response(null, { status: 204 });
    };
    try {
      await sendErrorAlert({
        error: new Error('boom'),
        req: { method: 'GET', originalUrl: '/v1/tools/opengraph?url=https%3A%2F%2Fexample.com%2Fprivate&apiKey=dds_live_abc123', headers: {} },
      });
    } finally {
      process.env.NODE_ENV = saved.env;
      if (saved.hook === undefined) delete process.env.DISCORD_WEBHOOK_URL;
      else process.env.DISCORD_WEBHOOK_URL = saved.hook;
      globalThis.fetch = saved.fetch;
    }
    assert.ok(sent, 'an alert should have been sent');
    assert.match(sent, /GET \/v1\/tools\/opengraph/);
    for (const leak of ['?', 'apiKey', 'dds_live_abc123', 'example.com%2Fprivate']) {
      assert.ok(!sent.includes(leak), `alert contains ${leak}`);
    }
  });
});
