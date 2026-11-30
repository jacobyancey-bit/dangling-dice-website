import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { fetchPublicText, isPublicAddress, UnsafeUrlError } from '../utils/safeFetch.js';
import { scrapeOpenGraph } from '../engines/tools.js';

// Two local servers stand in for the internet: 127.0.0.1 plays a public site and 127.0.0.2 an internal
// service. In these tests only 127.0.0.1 counts as public, and a fake DNS maps test hostnames to them.
const PUBLIC_IP = '127.0.0.1';
const INTERNAL_IP = '127.0.0.2';
const isAllowed = (ip) => ip === PUBLIC_IP;

function startServer(host, handler) {
  return new Promise((resolve) => {
    const server = http.createServer(handler);
    server.listen(0, host, () => resolve(server));
  });
}

describe('SSRF-safe fetching (apps/api/utils/safeFetch.js)', () => {
  let site;
  let internal;
  let internalHits = 0;
  let sitePort;
  let internalPort;
  let dnsAnswers;
  let resolveCalls;

  const resolve = (hostname, options, cb) => {
    resolveCalls++;
    const answer = dnsAnswers[hostname];
    if (!answer) return cb(Object.assign(new Error(`ENOTFOUND ${hostname}`), { code: 'ENOTFOUND' }));
    const list = (typeof answer === 'function' ? answer() : answer).map((address) => ({ address, family: 4 }));
    return cb(null, list);
  };
  const opts = (extra = {}) => ({ resolve, isAllowed, timeoutMs: 3000, ...extra });

  before(async () => {
    internal = await startServer(INTERNAL_IP, (req, res) => {
      internalHits++;
      res.end('<html><head><title>internal secrets</title></head></html>');
    });
    internalPort = internal.address().port;
    site = await startServer(PUBLIC_IP, (req, res) => {
      const to = {
        '/to-internal-ip': `http://${INTERNAL_IP}:${internalPort}/`,
        '/to-internal-name': `http://internal.test:${internalPort}/`,
        '/to-metadata': 'http://169.254.169.254/latest/meta-data/',
        '/to-relative': '/page',
        '/loop': '/loop',
      }[req.url];
      if (to) {
        res.writeHead(302, { location: to });
        return res.end();
      }
      if (req.url === '/big') return res.end('x'.repeat(50000));
      res.setHeader('content-type', 'text/html');
      return res.end('<html><head><title>Public page</title><meta property="og:image" content="/img.png"></head></html>');
    });
    sitePort = site.address().port;
  });

  after(async () => {
    await new Promise((r) => site.close(r));
    await new Promise((r) => internal.close(r));
  });

  const reset = () => {
    internalHits = 0;
    resolveCalls = 0;
    dnsAnswers = { 'public.test': [PUBLIC_IP], 'internal.test': [INTERNAL_IP], 'mixed.test': [PUBLIC_IP, INTERNAL_IP] };
  };

  it('SSRF-01: only public unicast addresses are allowed', () => {
    for (const ip of ['8.8.8.8', '1.1.1.1', '93.184.216.34', '2606:4700:4700::1111']) {
      assert.equal(isPublicAddress(ip), true, ip);
    }
    for (const ip of ['127.0.0.1', '10.1.2.3', '172.16.0.1', '172.31.255.255', '192.168.1.1', '169.254.169.254',
      '100.64.0.1', '0.0.0.0', '224.0.0.1', '255.255.255.255', '198.18.0.1', '::', '::1', '::ffff:127.0.0.1',
      '::ffff:169.254.169.254', 'fe80::1', 'fd00::1', 'fc00::1', '64:ff9b::a9fe:a9fe', '2002:7f00:1::', 'ff02::1',
      '', 'example.com']) {
      assert.equal(isPublicAddress(ip), false, ip);
    }
  });

  it('SSRF-02: a public host is fetched', async () => {
    reset();
    const res = await fetchPublicText(`http://public.test:${sitePort}/`, opts());
    assert.equal(res.status, 200);
    assert.match(res.body, /Public page/);
  });

  it('SSRF-03: a redirect to an internal IP is refused, and the internal service is never contacted', async () => {
    reset();
    await assert.rejects(fetchPublicText(`http://public.test:${sitePort}/to-internal-ip`, opts()), UnsafeUrlError);
    await assert.rejects(fetchPublicText(`http://public.test:${sitePort}/to-metadata`, opts()), UnsafeUrlError);
    assert.equal(internalHits, 0);
  });

  it('SSRF-04: a redirect to a hostname that resolves to an internal IP is refused', async () => {
    reset();
    await assert.rejects(fetchPublicText(`http://public.test:${sitePort}/to-internal-name`, opts()), UnsafeUrlError);
    assert.equal(internalHits, 0);
  });

  it('SSRF-05: a hostname with any internal address among its answers is refused', async () => {
    reset();
    await assert.rejects(fetchPublicText(`http://internal.test:${internalPort}/`, opts()), UnsafeUrlError);
    await assert.rejects(fetchPublicText(`http://mixed.test:${internalPort}/`, opts()), UnsafeUrlError);
    assert.equal(internalHits, 0);
  });

  it('SSRF-06: DNS rebinding: the connection uses the address that was checked, resolved once', async () => {
    reset();
    let calls = 0;
    dnsAnswers['rebind.test'] = () => (calls++ === 0 ? [PUBLIC_IP] : [INTERNAL_IP]);
    const res = await fetchPublicText(`http://rebind.test:${sitePort}/`, opts());
    assert.match(res.body, /Public page/);
    assert.equal(resolveCalls, 1);
    assert.equal(internalHits, 0);
  });

  it('SSRF-07: IP literals, other schemes and credentials are refused before any request', async () => {
    reset();
    for (const url of [`http://${INTERNAL_IP}:${internalPort}/`, 'http://[::1]/', 'http://169.254.169.254/',
      'file:///etc/passwd', 'gopher://public.test/', `http://user:pass@public.test:${sitePort}/`, 'http://localhost/']) {
      await assert.rejects(fetchPublicText(url, opts()), UnsafeUrlError, url);
    }
    assert.equal(resolveCalls, 0);
    assert.equal(internalHits, 0);
  });

  it('SSRF-08: relative redirects are followed, redirect loops stop, and the body is capped', async () => {
    reset();
    const rel = await fetchPublicText(`http://public.test:${sitePort}/to-relative`, opts());
    assert.equal(rel.url, `http://public.test:${sitePort}/page`);
    await assert.rejects(fetchPublicText(`http://public.test:${sitePort}/loop`, opts({ maxRedirects: 3 })), /More than 3 redirects/);
    const big = await fetchPublicText(`http://public.test:${sitePort}/big`, opts({ maxBytes: 1000 }));
    assert.equal(big.body.length, 1000);
  });

  it('SSRF-09: with the real address policy, loopback is refused even through a name', async () => {
    reset();
    await assert.rejects(fetchPublicText(`http://public.test:${sitePort}/`, { resolve }), UnsafeUrlError);
  });

  it('SSRF-11: real DNS: "localhost." (trailing dot) passed the old hostname check and fetched a local page; now refused', async () => {
    reset();
    await assert.rejects(scrapeOpenGraph(`http://localhost.:${sitePort}/`), UnsafeUrlError);
  });

  it('SSRF-10: scrapeOpenGraph uses it: a public page works, a redirect to an internal address does not', async () => {
    reset();
    const og = await scrapeOpenGraph(`http://public.test:${sitePort}/to-relative`, opts());
    assert.equal(og.title, 'Public page');
    assert.equal(og.image, `http://public.test:${sitePort}/img.png`);
    await assert.rejects(scrapeOpenGraph(`http://public.test:${sitePort}/to-internal-ip`, opts()), UnsafeUrlError);
    assert.equal(internalHits, 0);
  });
});
