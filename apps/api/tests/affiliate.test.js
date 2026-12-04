import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { redirectPartner, getPartnerDirectory } from '../controllers/affiliateController.js';

describe('🛡️ Partner Attribution & Privacy Redirect Suite', () => {
  it('AFF-01: Successfully redirects /go/atlas with 302 and safe tracking UTMs', () => {
    let statusCode = null;
    let redirectLocation = null;
    const headers = {};

    const req = {
      params: { slug: 'atlas' },
      query: { src: 'mongo_tool' },
    };

    const res = {
      setHeader(name, value) {
        headers[name] = value;
      },
      redirect(code, location) {
        statusCode = code;
        redirectLocation = location;
      },
    };

    redirectPartner(req, res);

    assert.equal(statusCode, 302, 'Should issue a 302 temporary redirect');
    assert.ok(redirectLocation, 'Must provide redirect Location header');
    assert.match(redirectLocation, /mongodb\.com/i, 'Location must point to verified partner domain');
    assert.match(redirectLocation, /utm_source=danglingdice/i, 'Must attach safe attribution utm_source');
    assert.match(redirectLocation, /utm_campaign=mongo_tool/i, 'Must attach sanitized subID');
    assert.equal(headers['Referrer-Policy'], 'strict-origin-when-cross-origin');
    assert.equal(headers['Cache-Control'], 'no-store, max-age=0');
  });

  it('AFF-01b: Retired /go/media slug is no longer a partner redirect', () => {
    let statusCode = null;
    let redirectLocation = null;
    const req = { params: { slug: 'media' }, query: { src: 'main_hub' } };
    const res = {
      setHeader() {},
      status(code) { statusCode = code; return this; },
      redirect(code, location) { statusCode = code; redirectLocation = location; },
      json() { return this; },
      send() { return this; },
    };
    redirectPartner(req, res);
    assert.ok(!/media\.dangling-dice-studios\.com/i.test(redirectLocation || ''), 'must not redirect to the retired media subdomain');
  });

  it('AFF-01c: Successfully redirects /go/gear-truthear-red with 302 to verified gear destination', () => {
    let statusCode = null;
    let redirectLocation = null;

    const req = {
      params: { slug: 'gear-truthear-red' },
      query: { src: 'gaming_hub' },
    };

    const res = {
      setHeader() {},
      redirect(code, location) {
        statusCode = code;
        redirectLocation = location;
      },
    };

    redirectPartner(req, res);

    assert.equal(statusCode, 302);
    assert.match(redirectLocation, /amazon/i);
  });

  it('AFF-01d: Successfully redirects /go/gear-jbl-680nc with 302 to Amazon link', () => {
    let statusCode = null;
    let redirectLocation = null;

    const req = {
      params: { slug: 'gear-jbl-680nc' },
      query: { src: 'beats_hub' },
    };

    const res = {
      setHeader() {},
      redirect(code, location) {
        statusCode = code;
        redirectLocation = location;
      },
    };

    redirectPartner(req, res);

    assert.equal(statusCode, 302);
    assert.match(redirectLocation, /amazon|amzn/i);
  });

  it('AFF-02: Returns 404 for unrecognized partner slug', () => {
    let statusCode = null;
    let jsonBody = null;

    const req = {
      params: { slug: 'unrecognized_partner_xyz' },
      query: {},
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

    redirectPartner(req, res);

    assert.equal(statusCode, 404);
    assert.equal(jsonBody?.success, false);
  });

  it('AFF-03: Returns active partner directory at /api/affiliates with enriched metadata', () => {
    let statusCode = null;
    let jsonBody = null;

    const req = {};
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

    getPartnerDirectory(req, res);

    assert.equal(statusCode, 200);
    assert.equal(jsonBody?.success, true);
    assert.ok(Array.isArray(jsonBody?.data));
    assert.ok(jsonBody.data.length >= 5, 'Should return at least 5 studio partners');
    assert.ok(jsonBody.data.some((p) => p.slug === 'atlas'));
    assert.ok(
      jsonBody.data.every((p) => typeof p.description === 'string' && typeof p.perkBadge === 'string' && typeof p.icon === 'string'),
      'Each partner must contain description, perkBadge, and icon'
    );
  });

  function runRedirectWithEnv(slug, envVar, envValue, src = 'tools_page') {
    const previous = process.env[envVar];
    const warnings = [];
    const originalWarn = console.warn;
    console.warn = (...args) => warnings.push(args.join(' '));

    let statusCode = null;
    let redirectLocation = null;
    const headers = {};

    try {
      if (envValue === undefined) {
        delete process.env[envVar];
      } else {
        process.env[envVar] = envValue;
      }

      const req = { params: { slug }, query: { src } };
      const res = {
        setHeader(name, value) {
          headers[name] = value;
        },
        redirect(code, location) {
          statusCode = code;
          redirectLocation = location;
        },
      };

      redirectPartner(req, res);
    } finally {
      console.warn = originalWarn;
      if (previous === undefined) {
        delete process.env[envVar];
      } else {
        process.env[envVar] = previous;
      }
    }

    return { statusCode, redirectLocation, headers, warnings };
  }

  const ENV_PARTNER_CASES = [
    {
      id: 'AFF-04',
      slug: 'distrokid',
      envVar: 'AFFILIATE_DISTROKID_URL',
      configuredUrl: 'https://distrokid.com/vip/seven/test-fixture-id',
      expectedConfiguredMatch: /distrokid\.com\/vip\/seven\/test-fixture-id/i,
      expectedFallbackHost: 'distrokid.com',
      expectedFallbackPath: '/',
    },
    {
      id: 'AFF-05',
      slug: 'digitalocean',
      envVar: 'AFFILIATE_DIGITALOCEAN_URL',
      configuredUrl:
        'https://www.digitalocean.com/?refcode=testref123&utm_source=badge&utm_medium=Referral_Program&utm_campaign=Referral_Invite',
      expectedConfiguredMatch: /refcode=testref123/i,
      expectedPreservedUtm: 'badge',
      expectedFallbackHost: 'www.digitalocean.com',
      expectedFallbackPath: '/',
    },
    {
      id: 'AFF-06',
      slug: 'sweetwater',
      envVar: 'AFFILIATE_SWEETWATER_URL',
      configuredUrl: 'https://sweetwater.sjv.io/c/test-partner/test-campaign/1234',
      expectedConfiguredMatch: /sweetwater\.sjv\.io\/c\/test-partner\/test-campaign\/1234/i,
      expectedFallbackHost: 'www.sweetwater.com',
      expectedFallbackPath: '/',
    },
    {
      id: 'AFF-07',
      slug: 'namecheap',
      envVar: 'AFFILIATE_NAMECHEAP_URL',
      configuredUrl: 'https://namecheap.pxf.io/c/test-partner/test-campaign/5678',
      expectedConfiguredMatch: /namecheap\.pxf\.io\/c\/test-partner\/test-campaign\/5678/i,
      expectedFallbackHost: 'www.namecheap.com',
      expectedFallbackPath: '/',
    },
    {
      id: 'AFF-08',
      slug: 'atlas',
      envVar: 'AFFILIATE_ATLAS_URL',
      configuredUrl: 'https://www.mongodb.com/cloud/atlas/register?tck=test_partner_123',
      expectedConfiguredMatch: /tck=test_partner_123/i,
      expectedFallbackHost: 'www.mongodb.com',
      expectedFallbackPath: '/cloud/atlas/register',
    },
  ];

  for (const tc of ENV_PARTNER_CASES) {
    it(`${tc.id}: /go/${tc.slug} uses ${tc.envVar} when set and falls back with warning when missing`, () => {
      // 1. Configured env var: redirects with affiliate URL preserved and zero warnings
      const configured = runRedirectWithEnv(tc.slug, tc.envVar, tc.configuredUrl);
      assert.equal(configured.statusCode, 302);
      assert.match(configured.redirectLocation, tc.expectedConfiguredMatch);
      assert.equal(configured.warnings.length, 0, `Expected no warning when ${tc.envVar} is set`);
      assert.equal(configured.headers['Referrer-Policy'], 'strict-origin-when-cross-origin');
      assert.equal(configured.headers['Cache-Control'], 'no-store, max-age=0');

      const configuredParsed = new URL(configured.redirectLocation);
      if (tc.expectedPreservedUtm) {
        assert.equal(
          configuredParsed.searchParams.get('utm_source'),
          tc.expectedPreservedUtm,
          'Must preserve partner-supplied utm_source instead of overwriting it'
        );
      } else {
        assert.equal(configuredParsed.searchParams.get('utm_source'), 'danglingdice');
        assert.equal(configuredParsed.searchParams.get('utm_medium'), 'affiliate');
        assert.equal(configuredParsed.searchParams.get('utm_campaign'), 'tools_page');
      }

      // 2. Missing env var: falls back to current bare URL and logs a warning
      const fallback = runRedirectWithEnv(tc.slug, tc.envVar, undefined);
      assert.equal(fallback.statusCode, 302);
      const fallbackParsed = new URL(fallback.redirectLocation);
      assert.equal(fallbackParsed.hostname, tc.expectedFallbackHost);
      assert.equal(fallbackParsed.pathname, tc.expectedFallbackPath);
      assert.equal(fallbackParsed.searchParams.get('utm_source'), 'danglingdice');
      assert.equal(fallbackParsed.searchParams.get('utm_campaign'), 'tools_page');
      assert.equal(fallback.warnings.length, 1, `Expected warning when ${tc.envVar} is missing`);
      assert.match(fallback.warnings[0], new RegExp(tc.envVar));
      assert.match(fallback.warnings[0], new RegExp(`/go/${tc.slug}`));
    });
  }

  it('AFF-09: Rejects non-https or malformed affiliate env URLs and falls back safely with warning', () => {
    const jsScheme = runRedirectWithEnv('distrokid', 'AFFILIATE_DISTROKID_URL', 'javascript:alert(1)');
    assert.equal(jsScheme.statusCode, 302);
    assert.equal(new URL(jsScheme.redirectLocation).hostname, 'distrokid.com');
    assert.equal(jsScheme.warnings.length, 1);
    assert.match(jsScheme.warnings[0], /AFFILIATE_DISTROKID_URL/);

    const malformed = runRedirectWithEnv('namecheap', 'AFFILIATE_NAMECHEAP_URL', 'not a valid url');
    assert.equal(malformed.statusCode, 302);
    assert.equal(new URL(malformed.redirectLocation).hostname, 'www.namecheap.com');
    assert.equal(malformed.warnings.length, 1);
    assert.match(malformed.warnings[0], /AFFILIATE_NAMECHEAP_URL/);
  });
});
