import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  createCheckoutSession,
  createApiSubscriptionSession,
  createApiSubscriptionSessionHandler,
  createPortalSession,
  handleWebhook,
  createHandleWebhook,
  getOrderBySessionId,
  getMyOrders,
} from '../controllers/checkoutController.js';
import Item from '../models/Item.js';
import Order from '../models/Order.js';
import { createApiKeyRecord, findApiKeyRecord, upgradeApiKeyTier } from '../models/ApiKey.js';

function createTestEventStore() {
  const processed = new Set();
  return {
    processed,
    async hasProcessed(eventId) {
      return processed.has(eventId);
    },
    async recordProcessed(eventId) {
      processed.add(eventId);
    },
  };
}

function createMockRes() {
  const out = { statusCode: null, body: null };
  const res = {
    status(code) {
      out.statusCode = code;
      return this;
    },
    json(data) {
      out.body = data;
      return this;
    },
    send(data) {
      out.body = data;
      return this;
    },
  };
  return { res, out };
}

describe('💳 Stripe Checkout & Monetization Engine Suite', () => {
  describe('Validation & Boundary Checks', () => {
    it('CHK-01: Rejects session creation missing itemId with 400', async () => {
      let statusCode = null;
      let jsonBody = null;

      const req = {
        body: { customerEmail: 'creator@test.com' },
      };
      const res = {
        status(code) {
          statusCode = code;
          return this;
        },
        json(data) {
          jsonBody = data;
          return this;
        },
      };

      await createCheckoutSession(req, res, () => {});
      assert.equal(statusCode, 400);
      assert.equal(jsonBody?.success, false);
      assert.match(jsonBody?.message, /Item ID is required/i);
    });

    it('CHK-02: Rejects session creation missing customerEmail with 400', async () => {
      let statusCode = null;
      let jsonBody = null;

      const req = {
        body: { itemId: '679000000000000000000001' },
      };
      const res = {
        status(code) {
          statusCode = code;
          return this;
        },
        json(data) {
          jsonBody = data;
          return this;
        },
      };

      await createCheckoutSession(req, res, () => {});
      assert.equal(statusCode, 400);
      assert.equal(jsonBody?.success, false);
      assert.match(jsonBody?.message, /Customer email is required/i);
    });

    it('CHK-03: Rejects session creation for non-existent item with 404', async () => {
      let statusCode = null;
      let jsonBody = null;

      // Stub Item.findById to simulate item not found in DB
      const originalFindById = Item.findById;
      Item.findById = async () => null;

      try {
        const req = {
          body: {
            itemId: '000000000000000000000000',
            customerEmail: 'creator@test.com',
          },
        };
        const res = {
          status(code) {
            statusCode = code;
            return this;
          },
          json(data) {
            jsonBody = data;
            return this;
          },
        };

        await createCheckoutSession(req, res, () => {});
        assert.equal(statusCode, 404);
        assert.equal(jsonBody?.success, false);
      } finally {
        Item.findById = originalFindById;
      }
    });
  });

  describe('Webhook & Order Tracking', () => {
    it('CHK-04: Returns 404 for unknown order session ID', async () => {
      let statusCode = null;
      let jsonBody = null;

      const originalFindOne = Order.findOne;
      Order.findOne = () => ({
        populate: async () => null,
      });

      try {
        const req = {
          params: { sessionId: 'cs_test_nonexistent_session' },
        };
        const res = {
          status(code) {
            statusCode = code;
            return this;
          },
          json(data) {
            jsonBody = data;
            return this;
          },
        };

        await getOrderBySessionId(req, res, () => {});
        assert.equal(statusCode, 404);
        assert.equal(jsonBody?.success, false);
      } finally {
        Order.findOne = originalFindOne;
      }
    });

    it('CHK-05: Returns list of orders from /api/orders', async () => {
      let statusCode = null;
      let jsonBody = null;

      const originalFind = Order.find;
      Order.find = () => ({
        sort: () => ({
          populate: async () => [
            {
              _id: '679000000000000000000010',
              customerEmail: 'buyer@test.com',
              amountTotal: 25.0,
            },
          ],
        }),
      });

      try {
        const req = { user: { _id: '679000000000000000000001', role: 'admin' }, query: {} };
        const res = {
          status(code) {
            statusCode = code;
            return this;
          },
          json(data) {
            jsonBody = data;
            return this;
          },
        };

        await getMyOrders(req, res, () => {});
        assert.equal(statusCode, 200);
        assert.equal(jsonBody?.success, true);
        assert.ok(Array.isArray(jsonBody?.data));
        assert.equal(jsonBody.data.length, 1);
      } finally {
        Order.find = originalFind;
      }
    });

    it('CHK-06: Rejects createApiSubscriptionSession missing customerEmail with 400', async () => {
      let statusCode = null;
      let jsonBody = null;

      const req = { body: { tier: 'pro' } };
      const res = {
        status(code) {
          statusCode = code;
          return this;
        },
        json(data) {
          jsonBody = data;
          return this;
        },
      };

      await createApiSubscriptionSession(req, res, () => {});
      assert.equal(statusCode, 400);
      assert.equal(jsonBody?.success, false);
      assert.match(jsonBody?.message, /Customer email is required/i);
    });

    it('CHK-07: Rejects createApiSubscriptionSession with invalid tier with 400', async () => {
      let statusCode = null;
      let jsonBody = null;

      const req = { body: { customerEmail: 'dev@test.com', tier: 'invalid_tier_99' } };
      const res = {
        status(code) {
          statusCode = code;
          return this;
        },
        json(data) {
          jsonBody = data;
          return this;
        },
      };

      await createApiSubscriptionSession(req, res, () => {});
      assert.equal(statusCode, 400);
      assert.equal(jsonBody?.success, false);
      assert.match(jsonBody?.message, /Invalid subscription tier/i);
    });

    it('CHK-08: Fulfills API key upgrade to ULTRA tier upon Stripe webhook completion', async () => {
      const keyDoc = await createApiKeyRecord({
        ownerEmail: 'ultra-buyer@test.com',
        tier: 'free',
      });
      assert.equal(keyDoc.tier, 'free');
      assert.equal(keyDoc.monthlyQuota, 100);

      let responseStatus = null;
      let responseBody = null;

      const mockReq = {
        headers: {},
        body: {
          type: 'checkout.session.completed',
          data: {
            object: {
              id: 'cs_test_api_sub_123',
              metadata: {
                type: 'api_subscription',
                tier: 'ultra',
                apiKey: keyDoc.key,
              },
            },
          },
        },
      };

      const mockRes = {
        status(code) {
          responseStatus = code;
          return this;
        },
        json(data) {
          responseBody = data;
          return this;
        },
        send(data) {
          responseBody = data;
          return this;
        },
      };

      await handleWebhook(mockReq, mockRes, () => {});

      assert.equal(responseStatus, 200);
      assert.equal(responseBody?.received, true);

      // Verify key is now upgraded to ULTRA with 25,000 monthly quota
      const updated = await findApiKeyRecord(keyDoc.key);
      assert.ok(updated);
      assert.equal(updated.tier, 'ultra');
      assert.equal(updated.monthlyQuota, 25000);
      assert.equal(updated.rateLimitPerMin, 1200);
    });

    it('CHK-09: Billing portal returns the Stripe login link and never looks up customers', async () => {
      let jsonBody = null;
      const res = {
        status() { return this; },
        json(data) { jsonBody = data; return this; },
      };
      // Even with a guessed email/customerId, no portal session is created server-side
      createPortalSession({ body: { email: 'victim@example.com', customerId: 'cus_guess' } }, res);
      assert.equal(jsonBody?.success, true);
      const url = new URL(jsonBody.url);
      assert.equal(url.origin, 'https://billing.stripe.com');
      assert.ok(url.pathname.startsWith('/p/login/'), 'must be the email-verified login page, not a session URL');
      assert.equal(url.searchParams.get('prefilled_email'), 'victim@example.com');
      assert.ok(!jsonBody.url.includes('cus_guess'));
    });

    it('CHK-10: Portal login link ignores invalid emails and untrusted env overrides', async () => {
      const { getPortalLoginUrl } = await import('../controllers/checkoutController.js');
      assert.ok(!getPortalLoginUrl('not-an-email').includes('prefilled_email'));
      assert.ok(!getPortalLoginUrl(undefined).includes('prefilled_email'));
      const prev = process.env.STRIPE_PORTAL_LOGIN_URL;
      try {
        process.env.STRIPE_PORTAL_LOGIN_URL = 'https://evil.example/p/login/x';
        assert.ok(getPortalLoginUrl().startsWith('https://billing.stripe.com/p/login/'));
      } finally {
        if (prev === undefined) delete process.env.STRIPE_PORTAL_LOGIN_URL;
        else process.env.STRIPE_PORTAL_LOGIN_URL = prev;
      }
    });
  });

  describe('Developer API Recurring Subscriptions & Webhook Lifecycle', () => {
    it('CHK-11: Returns 503 when recurring Stripe Price env var is missing (never falls back to payment mode)', async () => {
      const prev = process.env.STRIPE_PRICE_API_PRO;
      delete process.env.STRIPE_PRICE_API_PRO;
      let stripeCalled = false;

      const handler = createApiSubscriptionSessionHandler({
        stripeFactory: () => ({
          checkout: {
            sessions: {
              create: async () => {
                stripeCalled = true;
                return { id: 'cs_should_not_run', url: 'https://checkout.stripe.com/x' };
              },
            },
          },
        }),
      });

      try {
        const { res, out } = createMockRes();
        await handler({ body: { customerEmail: 'dev@test.com', tier: 'pro' } }, res, (err) => {
          throw err;
        });
        assert.equal(out.statusCode, 503);
        assert.equal(out.body?.success, false);
        assert.match(out.body?.message, /STRIPE_PRICE_API_PRO/);
        assert.equal(stripeCalled, false);
      } finally {
        if (prev !== undefined) process.env.STRIPE_PRICE_API_PRO = prev;
      }
    });

    it('CHK-12: Creates mode=subscription checkout linked by client_reference_id & metadata.apiKey (never email)', async () => {
      const prev = process.env.STRIPE_PRICE_API_PRO;
      process.env.STRIPE_PRICE_API_PRO = 'price_test_pro_monthly';
      let capturedPayload = null;

      const existingKey = await createApiKeyRecord({
        ownerEmail: 'sub-dev@test.com',
        tier: 'free',
      });

      const handler = createApiSubscriptionSessionHandler({
        stripeFactory: () => ({
          checkout: {
            sessions: {
              create: async (payload) => {
                capturedPayload = payload;
                return { id: 'cs_sub_123', url: 'https://checkout.stripe.com/c/pay/cs_sub_123' };
              },
            },
          },
        }),
      });

      try {
        const { res, out } = createMockRes();
        await handler(
          { body: { customerEmail: 'sub-dev@test.com', tier: 'pro', apiKey: existingKey.key } },
          res,
          (err) => {
            throw err;
          }
        );

        assert.equal(out.statusCode, 200);
        assert.equal(out.body?.success, true);
        assert.equal(out.body?.data?.apiKey, existingKey.key);
        assert.ok(capturedPayload);
        assert.equal(capturedPayload.mode, 'subscription');
        assert.deepEqual(capturedPayload.allowed_payment_method_types, ['card']);
        assert.equal(capturedPayload.payment_method_types, undefined);
        assert.equal(capturedPayload.client_reference_id, existingKey.key);
        assert.deepEqual(capturedPayload.line_items, [{ price: 'price_test_pro_monthly', quantity: 1 }]);
        assert.equal(capturedPayload.metadata.apiKey, existingKey.key);
        assert.equal(capturedPayload.subscription_data.metadata.apiKey, existingKey.key);
        assert.equal(capturedPayload.metadata.ownerEmail, undefined);
      } finally {
        if (prev === undefined) delete process.env.STRIPE_PRICE_API_PRO;
        else process.env.STRIPE_PRICE_API_PRO = prev;
      }
    });

    it('CHK-13: Handles full subscription lifecycle (grant, past_due keeping paid tier, renew, unpaid downgrade, active restore, cancel)', async () => {
      const eventStore = createTestEventStore();
      const webhook = createHandleWebhook({ eventStore });
      const keyDoc = await createApiKeyRecord({ ownerEmail: 'lifecycle@test.com', tier: 'free' });
      const subId = 'sub_lifecycle_001';

      // 1. Grant via checkout.session.completed (linked via client_reference_id)
      {
        const { res, out } = createMockRes();
        await webhook(
          {
            headers: {},
            body: {
              id: 'evt_grant_001',
              type: 'checkout.session.completed',
              data: {
                object: {
                  id: 'cs_live_001',
                  client_reference_id: keyDoc.key,
                  customer: 'cus_lifecycle_001',
                  subscription: subId,
                  metadata: { type: 'api_subscription', tier: 'pro' },
                },
              },
            },
          },
          res
        );
        assert.equal(out.statusCode, 200);
        const granted = await findApiKeyRecord(keyDoc.key);
        assert.equal(granted.tier, 'pro');
        assert.equal(granted.monthlyQuota, 5000);
        assert.equal(granted.stripeSubscriptionId, subId);
        assert.equal(granted.subscriptionStatus, 'active');
      }

      // 2. Failed payment -> marks past_due while KEEPING paid tier during Stripe retries
      {
        const { res, out } = createMockRes();
        await webhook(
          {
            headers: {},
            body: {
              id: 'evt_fail_001',
              type: 'invoice.payment_failed',
              data: { object: { subscription: subId } },
            },
          },
          res
        );
        assert.equal(out.statusCode, 200);
        const pastDue = await findApiKeyRecord(keyDoc.key);
        assert.equal(pastDue.subscriptionStatus, 'past_due');
        assert.equal(pastDue.tier, 'pro');
        assert.equal(pastDue.monthlyQuota, 5000);
      }

      // 3. Renewal / retry payment succeeds -> returns to active on paid tier
      {
        const { res, out } = createMockRes();
        await webhook(
          {
            headers: {},
            body: {
              id: 'evt_paid_001',
              type: 'invoice.paid',
              data: { object: { subscription: subId } },
            },
          },
          res
        );
        assert.equal(out.statusCode, 200);
        const renewed = await findApiKeyRecord(keyDoc.key);
        assert.equal(renewed.subscriptionStatus, 'active');
        assert.equal(renewed.tier, 'pro');
        assert.equal(renewed.monthlyQuota, 5000);
      }

      // 4. Subscription moves to unpaid -> downgrades to free
      {
        const { res, out } = createMockRes();
        await webhook(
          {
            headers: {},
            body: {
              id: 'evt_unpaid_001',
              type: 'customer.subscription.updated',
              data: { object: { id: subId, status: 'unpaid' } },
            },
          },
          res
        );
        assert.equal(out.statusCode, 200);
        const unpaid = await findApiKeyRecord(keyDoc.key);
        assert.equal(unpaid.subscriptionStatus, 'unpaid');
        assert.equal(unpaid.tier, 'free');
        assert.equal(unpaid.monthlyQuota, 100);
        assert.equal(unpaid.rateLimitPerMin, 60);
      }

      // 5. Subscription returns to active -> restores paid tier & quota
      {
        const { res, out } = createMockRes();
        await webhook(
          {
            headers: {},
            body: {
              id: 'evt_reactivated_001',
              type: 'customer.subscription.updated',
              data: { object: { id: subId, status: 'active' } },
            },
          },
          res
        );
        assert.equal(out.statusCode, 200);
        const restored = await findApiKeyRecord(keyDoc.key);
        assert.equal(restored.subscriptionStatus, 'active');
        assert.equal(restored.tier, 'pro');
        assert.equal(restored.monthlyQuota, 5000);
        assert.equal(restored.rateLimitPerMin, 300);
      }

      // 6. Subscription deleted -> downgrades to free + canceled
      {
        const { res, out } = createMockRes();
        await webhook(
          {
            headers: {},
            body: {
              id: 'evt_deleted_001',
              type: 'customer.subscription.deleted',
              data: { object: { id: subId } },
            },
          },
          res
        );
        assert.equal(out.statusCode, 200);
        const canceled = await findApiKeyRecord(keyDoc.key);
        assert.equal(canceled.subscriptionStatus, 'canceled');
        assert.equal(canceled.tier, 'free');
        assert.equal(canceled.monthlyQuota, 100);
      }
    });

    it('CHK-14: Records event ID only after handler succeeds (retries work after 500; duplicates are skipped)', async () => {
      const eventStore = createTestEventStore();
      let calls = 0;
      let shouldFail = true;

      const webhook = createHandleWebhook({
        eventStore,
        keyOps: {
          upgradeApiKeyTier: async () => {
            calls += 1;
            if (shouldFail) throw new Error('transient DB outage');
            return { tier: 'pro' };
          },
          markSubscriptionPastDue: async () => null,
          markSubscriptionRenewed: async () => null,
          syncSubscriptionStatus: async () => null,
          cancelSubscriptionApiKey: async () => null,
        },
      });

      const req = {
        headers: {},
        body: {
          id: 'evt_retry_test_001',
          type: 'checkout.session.completed',
          data: {
            object: {
              client_reference_id: 'dds_live_retry',
              subscription: 'sub_retry_001',
              metadata: { type: 'api_subscription', tier: 'pro' },
            },
          },
        },
      };

      // First delivery fails -> HTTP 500 and event ID is NOT recorded
      const first = createMockRes();
      await webhook(req, first.res);
      assert.equal(first.out.statusCode, 500);
      assert.equal(eventStore.processed.has('evt_retry_test_001'), false);
      assert.equal(calls, 1);

      // Stripe retries after transient error clears -> HTTP 200 and event ID IS recorded
      shouldFail = false;
      const second = createMockRes();
      await webhook(req, second.res);
      assert.equal(second.out.statusCode, 200);
      assert.equal(second.out.body?.duplicate, undefined);
      assert.equal(eventStore.processed.has('evt_retry_test_001'), true);
      assert.equal(calls, 2);

      // Duplicate delivery -> skipped cleanly with duplicate: true
      const third = createMockRes();
      await webhook(req, third.res);
      assert.equal(third.out.statusCode, 200);
      assert.equal(third.out.body?.duplicate, true);
      assert.equal(calls, 2);
    });

    it('CHK-15: Verifies Stripe webhook signatures when STRIPE_WEBHOOK_SECRET is configured', async () => {
      const prevSecret = process.env.STRIPE_WEBHOOK_SECRET;
      process.env.STRIPE_WEBHOOK_SECRET = 'whsec_test_sig_check';
      const eventStore = createTestEventStore();

      const webhook = createHandleWebhook({
        eventStore,
        stripeFactory: () => ({
          webhooks: {
            constructEvent(rawBody, sig, secret) {
              if (sig !== 'valid_sig' || secret !== 'whsec_test_sig_check') {
                throw new Error('No signatures found matching the expected signature for payload');
              }
              return JSON.parse(rawBody.toString('utf8'));
            },
          },
        }),
      });

      try {
        const payload = JSON.stringify({
          id: 'evt_sig_001',
          type: 'customer.subscription.deleted',
          data: { object: { id: 'sub_nonexistent' } },
        });

        const bad = createMockRes();
        await webhook({ headers: { 'stripe-signature': 'tampered' }, rawBody: Buffer.from(payload) }, bad.res);
        assert.equal(bad.out.statusCode, 400);

        const good = createMockRes();
        await webhook({ headers: { 'stripe-signature': 'valid_sig' }, rawBody: Buffer.from(payload) }, good.res);
        assert.equal(good.out.statusCode, 200);
        assert.equal(eventStore.processed.has('evt_sig_001'), true);
      } finally {
        if (prevSecret === undefined) delete process.env.STRIPE_WEBHOOK_SECRET;
        else process.env.STRIPE_WEBHOOK_SECRET = prevSecret;
      }
    });

    it('CHK-16: Grandfathered one-time Pro purchasers (stripeSubscriptionId=null) are never touched by subscription webhooks', async () => {
      const eventStore = createTestEventStore();
      const webhook = createHandleWebhook({ eventStore });

      // Existing one-time buyer who upgraded before recurring subscriptions existed
      const legacyKey = await createApiKeyRecord({ ownerEmail: 'legacy@test.com', tier: 'free' });
      await upgradeApiKeyTier({ key: legacyKey.key, tier: 'pro' });
      const before = await findApiKeyRecord(legacyKey.key);
      assert.equal(before.tier, 'pro');
      assert.equal(before.stripeSubscriptionId, null);

      // Fire failed payment, unpaid update, and deletion events (including blank/other sub IDs and same customer email)
      const events = [
        { id: 'evt_gf_1', type: 'invoice.payment_failed', data: { object: { subscription: '', customer_email: 'legacy@test.com' } } },
        { id: 'evt_gf_2', type: 'customer.subscription.updated', data: { object: { id: 'sub_other_999', status: 'canceled' } } },
        { id: 'evt_gf_3', type: 'customer.subscription.deleted', data: { object: { id: '' } } },
      ];
      for (const evt of events) {
        const { res, out } = createMockRes();
        await webhook({ headers: {}, body: evt }, res);
        assert.equal(out.statusCode, 200);
      }

      const after = await findApiKeyRecord(legacyKey.key);
      assert.equal(after.tier, 'pro');
      assert.equal(after.monthlyQuota, 5000);
      assert.equal(after.isActive, true);
    });
  });

  describe('Stripe API compatibility', () => {
    it('CHK-17: Checkout Sessions never send payment_method_types (rejected by Stripe API 2026-09-30+)', async () => {
      const { readFile } = await import('node:fs/promises');
      const src = await readFile(new URL('../controllers/checkoutController.js', import.meta.url), 'utf8');
      const code = src.replace(/\/\/.*$/gm, '');
      assert.ok(!/(?<!allowed_)\bpayment_method_types\s*:/.test(code), 'use allowed_payment_method_types instead');
      const sessionCreates = (code.match(/checkout\.sessions\.create\(/g) || []).length;
      const allowed = (code.match(/allowed_payment_method_types\s*:/g) || []).length;
      assert.equal(allowed, sessionCreates, 'every Checkout Session must set allowed_payment_method_types');
    });
  });
});
