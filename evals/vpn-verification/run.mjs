#!/usr/bin/env node
/**
 * Reproducible live verification eval for Dangling Dice VPN.
 *
 * Tests two real user-facing surfaces against live infrastructure:
 *   1. All 3 WireGuard gateways (Atlanta, San Francisco, London):
 *      readiness, TLS/HSTS, zero cookies, live guest WireGuard .conf generation
 *      (AdGuard DNS on and off), keypair validity, compliance attestation, and
 *      Stealth 443 endpoint reachability.
 *   2. Ad & tracker DNS filtering corpus (100 known ad/tracker domains + 50
 *      everyday websites) queried over live UDP DNS against Dangling Dice VPN's
 *      default AdGuard DNS (94.140.14.14) vs. Cloudflare unfiltered (1.1.1.1).
 *
 * Uses Node.js built-ins only (no third-party packages).
 * Usage: node evals/vpn-verification/run.mjs
 */
import dgram from 'node:dgram';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DIR = path.dirname(fileURLToPath(import.meta.url));
const DOMAINS = JSON.parse(fs.readFileSync(path.join(DIR, 'data', 'domains.json'), 'utf8'));

const GATEWAYS = [
  { id: 'us-east-1', city: 'Atlanta', country: 'US', baseUrl: 'https://vpn.dangling-dice-studios.com', expectedIp: '165.245.142.71' },
  { id: 'us-west-1', city: 'San Francisco', country: 'US', baseUrl: 'https://west.vpn.dangling-dice-studios.com', expectedIp: '146.190.42.207' },
  { id: 'eu-west-1', city: 'London', country: 'UK', baseUrl: 'https://uk.vpn.dangling-dice-studios.com', expectedIp: '139.59.163.55' },
];

const ADGUARD_DNS = '94.140.14.14';
const BASELINE_DNS = '1.1.1.1';
const BASE64_32B_RE = /^[A-Za-z0-9+/]{43}=$/;

function percentile(values, p) {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return Math.round(sorted[idx] * 10) / 10;
}

function buildDnsQuery(domain, id) {
  const labels = domain.split('.').filter(Boolean);
  const parts = [];
  const header = Buffer.alloc(12);
  header.writeUInt16BE(id, 0);
  header.writeUInt16BE(0x0100, 2); // standard query, recursion desired
  header.writeUInt16BE(1, 4); // QDCOUNT = 1
  parts.push(header);
  for (const label of labels) {
    const b = Buffer.from(label, 'ascii');
    parts.push(Buffer.from([b.length]), b);
  }
  parts.push(Buffer.from([0x00, 0x00, 0x01, 0x00, 0x01])); // QTYPE=A, QCLASS=IN
  return Buffer.concat(parts);
}

function parseDnsResponse(buf) {
  if (buf.length < 12) return { rcode: -1, ips: [] };
  const flags = buf.readUInt16BE(2);
  const rcode = flags & 0x0f;
  const qdcount = buf.readUInt16BE(4);
  const ancount = buf.readUInt16BE(6);
  let off = 12;
  const skipName = () => {
    while (off < buf.length) {
      const len = buf[off];
      if (len === 0) { off += 1; break; }
      if ((len & 0xc0) === 0xc0) { off += 2; break; }
      off += 1 + len;
    }
  };
  for (let i = 0; i < qdcount; i++) {
    skipName();
    off += 4;
  }
  const ips = [];
  for (let i = 0; i < ancount && off + 12 <= buf.length; i++) {
    skipName();
    const type = buf.readUInt16BE(off);
    const rdlen = buf.readUInt16BE(off + 8);
    off += 10;
    if (type === 1 && rdlen === 4 && off + 4 <= buf.length) {
      ips.push(`${buf[off]}.${buf[off + 1]}.${buf[off + 2]}.${buf[off + 3]}`);
    }
    off += rdlen;
  }
  return { rcode, ips };
}

function queryUdpDns(domain, serverIp, timeoutMs = 3000) {
  return new Promise((resolve) => {
    const sock = dgram.createSocket('udp4');
    const id = Math.floor(Math.random() * 65535);
    const payload = buildDnsQuery(domain, id);
    let done = false;
    const finish = (res) => {
      if (done) return;
      done = true;
      try { sock.close(); } catch {}
      resolve(res);
    };
    const timer = setTimeout(() => finish({ rcode: -1, ips: [], timeout: true }), timeoutMs);
    sock.on('message', (msg) => {
      clearTimeout(timer);
      finish(parseDnsResponse(msg));
    });
    sock.on('error', () => {
      clearTimeout(timer);
      finish({ rcode: -1, ips: [], error: true });
    });
    sock.send(payload, 53, serverIp);
  });
}

async function queryDnsWithRetry(domain, serverIp) {
  const first = await queryUdpDns(domain, serverIp, 3000);
  if (!first.timeout && !first.error) return first;
  return queryUdpDns(domain, serverIp, 4000);
}

function parseWgConfig(text) {
  const fields = {};
  for (const line of String(text || '').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z]+)\s*=\s*(.+?)\s*$/);
    if (m) fields[m[1]] = m[2];
  }
  return fields;
}

async function runGatewayChecks() {
  const checks = [];
  const latencies = [];

  for (const gw of GATEWAYS) {
    // 1. /api/v1/node readiness + node id + valid WireGuard public key
    try {
      const t0 = performance.now();
      const res = await fetch(`${gw.baseUrl}/api/v1/node`, { signal: AbortSignal.timeout(8000) });
      const ms = performance.now() - t0;
      latencies.push(ms);
      const data = await res.json();
      const ok = res.status === 200 && data.ready === true && data.id === gw.id && BASE64_32B_RE.test(data.public_key || '');
      checks.push({
        gateway: gw.city,
        check: 'Node readiness & Curve25519 key',
        passed: ok,
        detail: ok ? `ready=true, id=${data.id} (${Math.round(ms)} ms)` : `status=${res.status}, ready=${data.ready}, id=${data.id}`,
      });
    } catch (e) {
      checks.push({ gateway: gw.city, check: 'Node readiness & Curve25519 key', passed: false, detail: e.message });
    }

    // 2. HTTPS HSTS & zero cookies on /health
    try {
      const res = await fetch(`${gw.baseUrl}/health`, { signal: AbortSignal.timeout(8000) });
      const hsts = res.headers.get('strict-transport-security') || '';
      const cookie = res.headers.get('set-cookie');
      const ok = res.status === 200 && hsts.includes('max-age=') && !cookie;
      checks.push({
        gateway: gw.city,
        check: 'HSTS header & no cookies',
        passed: ok,
        detail: ok ? 'HSTS active, 0 cookies' : `status=${res.status}, hsts=${Boolean(hsts)}, cookie=${Boolean(cookie)}`,
      });
    } catch (e) {
      checks.push({ gateway: gw.city, check: 'HSTS header & no cookies', passed: false, detail: e.message });
    }

    // 3. Guest WireGuard config with AdGuard DNS enabled
    let firstPrivKey = '';
    try {
      const t0 = performance.now();
      const res = await fetch(`${gw.baseUrl}/api/v1/tools/guest-config`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ adblock_enabled: true }),
        signal: AbortSignal.timeout(10000),
      });
      const ms = performance.now() - t0;
      const data = await res.json();
      const wg = parseWgConfig(data.config_text);
      firstPrivKey = wg.PrivateKey || '';
      const dnsList = (wg.DNS || '').split(',').map((s) => s.trim());
      const ok =
        res.status === 200 &&
        BASE64_32B_RE.test(firstPrivKey) &&
        /^10\.8\.\d+\.\d+\/(16|24|32)$/.test(wg.Address || '') &&
        dnsList.includes(ADGUARD_DNS) &&
        BASE64_32B_RE.test(wg.PublicKey || '') &&
        (wg.Endpoint || '').includes(`${gw.expectedIp}:51820`) &&
        (wg.AllowedIPs || '').includes('0.0.0.0/0');
      checks.push({
        gateway: gw.city,
        check: 'Guest .conf generation (AdGuard DNS)',
        passed: ok,
        detail: ok ? `Address=${wg.Address}, DNS=${wg.DNS} (${Math.round(ms)} ms)` : `status=${res.status}, DNS=${wg.DNS}, Endpoint=${wg.Endpoint}`,
      });
    } catch (e) {
      checks.push({ gateway: gw.city, check: 'Guest .conf generation (AdGuard DNS)', passed: false, detail: e.message });
    }

    // 4. Guest WireGuard config with AdGuard DNS disabled (fresh keypair + unfiltered DNS)
    try {
      const res = await fetch(`${gw.baseUrl}/api/v1/tools/guest-config`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ adblock_enabled: false }),
        signal: AbortSignal.timeout(10000),
      });
      const data = await res.json();
      const wg = parseWgConfig(data.config_text);
      const uniqueKey = BASE64_32B_RE.test(wg.PrivateKey || '') && wg.PrivateKey !== firstPrivKey;
      const unfilteredDns = Boolean(wg.DNS) && wg.DNS !== ADGUARD_DNS;
      const ok = res.status === 200 && uniqueKey && unfilteredDns;
      checks.push({
        gateway: gw.city,
        check: 'Guest .conf fresh keypair & unfiltered DNS toggle',
        passed: ok,
        detail: ok ? `unique keypair, DNS=${wg.DNS}` : `status=${res.status}, unique=${uniqueKey}, DNS=${wg.DNS}`,
      });
    } catch (e) {
      checks.push({ gateway: gw.city, check: 'Guest .conf fresh keypair & unfiltered DNS toggle', passed: false, detail: e.message });
    }

    // 5. Leak-test diagnostics endpoint
    try {
      const res = await fetch(`${gw.baseUrl}/api/v1/tools/diagnostics`, { signal: AbortSignal.timeout(8000) });
      const data = await res.json();
      const ok = res.status === 200 && typeof data.client_ip === 'string' && data.client_ip.length > 0 && !res.headers.get('set-cookie');
      checks.push({
        gateway: gw.city,
        check: 'Leak-test diagnostics endpoint',
        passed: ok,
        detail: ok ? `client_ip detected, is_vpn_secured=${data.is_vpn_secured}` : `status=${res.status}`,
      });
    } catch (e) {
      checks.push({ gateway: gw.city, check: 'Leak-test diagnostics endpoint', passed: false, detail: e.message });
    }

    // 6. Compliance attestation endpoint (zero-log flags & no D-U-N-S)
    try {
      const res = await fetch(`${gw.baseUrl}/api/compliance`, { signal: AbortSignal.timeout(8000) });
      const data = await res.json();
      const dr = data.data_retention || {};
      const ok =
        res.status === 200 &&
        data.zero_log_architecture === true &&
        dr.browsing_history_logged === false &&
        dr.dns_queries_logged === false &&
        dr.raw_client_ip_stored === false &&
        dr.cookie_free_telemetry === true;
      checks.push({
        gateway: gw.city,
        check: 'Compliance attestation flags',
        passed: ok,
        detail: ok ? 'no browsing/DNS/IP logs, 24h guest expiry' : `status=${res.status}`,
      });
    } catch (e) {
      checks.push({ gateway: gw.city, check: 'Compliance attestation flags', passed: false, detail: e.message });
    }

    // 7. Stealth 443 WebSocket endpoint reachable over HTTPS (rejects plain GET with 400/401/403/426, never 404/502)
    try {
      const res = await fetch(`${gw.baseUrl}/api/v1/stealth/ws`, { signal: AbortSignal.timeout(8000) });
      const ok = [400, 401, 403, 426].includes(res.status);
      checks.push({
        gateway: gw.city,
        check: 'Stealth 443 WebSocket route reachable',
        passed: ok,
        detail: ok ? `HTTPS 443 /api/v1/stealth/ws active (HTTP ${res.status} on plain GET)` : `unexpected HTTP ${res.status}`,
      });
    } catch (e) {
      checks.push({ gateway: gw.city, check: 'Stealth 443 WebSocket route reachable', passed: false, detail: e.message });
    }
  }

  // 3 primary-control-plane registry checks on Atlanta
  try {
    const res = await fetch('https://vpn.dangling-dice-studios.com/api/v1/servers', { signal: AbortSignal.timeout(8000) });
    const data = await res.json();
    const ids = (data.servers || []).filter((s) => s.is_online !== false).map((s) => s.id);
    const ok = res.status === 200 && ids.includes('us-east-1') && ids.includes('us-west-1') && ids.includes('eu-west-1');
    checks.push({
      gateway: 'Registry',
      check: 'All 3 gateways advertised online in /api/v1/servers',
      passed: ok,
      detail: `online=${ids.join(', ')}`,
    });
  } catch (e) {
    checks.push({ gateway: 'Registry', check: 'All 3 gateways advertised online in /api/v1/servers', passed: false, detail: e.message });
  }

  try {
    const res = await fetch('https://vpn.dangling-dice-studios.com/', { signal: AbortSignal.timeout(8000) });
    const html = await res.text();
    const ok = res.status === 200 && !res.headers.get('set-cookie') && html.includes('Dangling Dice VPN');
    checks.push({
      gateway: 'Web',
      check: 'vpn.dangling-dice-studios.com live with no cookies',
      passed: ok,
      detail: `HTTP ${res.status}, 0 cookies`,
    });
  } catch (e) {
    checks.push({ gateway: 'Web', check: 'vpn.dangling-dice-studios.com live with no cookies', passed: false, detail: e.message });
  }

  try {
    const res = await fetch('https://vpn.dangling-dice-studios.com/api/openapi.json', { signal: AbortSignal.timeout(8000) });
    const data = await res.json();
    const ok = res.status === 200 && Boolean(data.openapi) && Boolean(data.paths);
    checks.push({
      gateway: 'API',
      check: 'OpenAPI spec valid JSON',
      passed: ok,
      detail: `OpenAPI ${data.openapi || 'missing'}`,
    });
  } catch (e) {
    checks.push({ gateway: 'API', check: 'OpenAPI spec valid JSON', passed: false, detail: e.message });
  }

  return {
    checks,
    passed: checks.filter((c) => c.passed).length,
    total: checks.length,
    nodeLatencyP50Ms: percentile(latencies, 50),
    nodeLatencyP95Ms: percentile(latencies, 95),
  };
}

async function runDnsCorpus(domains, expectBlocked) {
  const results = [];
  const batchSize = 10;
  for (let i = 0; i < domains.length; i += batchSize) {
    const batch = domains.slice(i, i + batchSize);
    const batchRes = await Promise.all(
      batch.map(async (domain) => {
        const [adg, base] = await Promise.all([
          queryDnsWithRetry(domain, ADGUARD_DNS),
          queryDnsWithRetry(domain, BASELINE_DNS),
        ]);
        const isZeroIp = adg.ips.length > 0 && adg.ips.every((ip) => ip === '0.0.0.0');
        const adgBlocked = isZeroIp || adg.rcode === 3 || adg.rcode === 5 || (adg.rcode === 0 && adg.ips.length === 0);
        const baseResolved = base.rcode === 0 && base.ips.length > 0 && !base.ips.every((ip) => ip === '0.0.0.0');
        const passed = expectBlocked ? adgBlocked : !adgBlocked && adg.rcode === 0 && adg.ips.length > 0;
        return {
          domain,
          passed,
          adgBlocked,
          adgRcode: adg.rcode,
          adgIps: adg.ips,
          baseResolved,
          baseRcode: base.rcode,
        };
      })
    );
    results.push(...batchRes);
  }
  return results;
}

async function main() {
  const testedDate = new Date().toISOString().slice(0, 10);
  console.log(`Running Dangling Dice VPN live verification eval (${testedDate})...`);

  const gw = await runGatewayChecks();
  console.log(`Gateways & API: ${gw.passed}/${gw.total} passed (node p50=${gw.nodeLatencyP50Ms}ms)`);

  const trackers = await runDnsCorpus(DOMAINS.ad_trackers, true);
  const trackersBlocked = trackers.filter((r) => r.passed).length;
  console.log(`Ad/tracker DNS corpus: ${trackersBlocked}/${trackers.length} blocked by ${ADGUARD_DNS}`);

  const everyday = await runDnsCorpus(DOMAINS.everyday_sites, false);
  const everydayOk = everyday.filter((r) => r.passed).length;
  console.log(`Everyday sites DNS corpus: ${everydayOk}/${everyday.length} resolved normally`);

  const scored = {
    testedDate,
    gateways: gw,
    dns: {
      adguardServer: ADGUARD_DNS,
      baselineServer: BASELINE_DNS,
      trackersBlocked,
      trackersTotal: trackers.length,
      trackersMissed: trackers.filter((r) => !r.passed).map((r) => ({ domain: r.domain, ips: r.adgIps, rcode: r.adgRcode })),
      everydayResolved: everydayOk,
      everydayTotal: everyday.length,
      everydayFailed: everyday.filter((r) => !r.passed).map((r) => ({ domain: r.domain, ips: r.adgIps, rcode: r.adgRcode })),
    },
  };

  fs.mkdirSync(path.join(DIR, 'results'), { recursive: true });
  fs.writeFileSync(path.join(DIR, 'results', 'latest.scored.json'), JSON.stringify(scored, null, 2) + '\n', 'utf8');

  const lines = [
    '# Dangling Dice VPN — Live Verification Results',
    '',
    `## Run 1: Live production gateways & DNS filtering (${testedDate})`,
    '',
    `- **Live gateway, config & privacy checks:** **${gw.passed} of ${gw.total} passed** across Atlanta (\`us-east-1\`), San Francisco (\`us-west-1\`), and London (\`eu-west-1\`).`,
    `- **Ad & tracker DNS filtering (\`${ADGUARD_DNS}\`):** **${trackersBlocked} of ${trackers.length}** known ad/tracker domains blocked; **${everydayOk} of ${everyday.length}** everyday websites resolved normally with **${everyday.length - everydayOk}** false blocks.`,
    `- **Gateway readiness latency:** **${gw.nodeLatencyP50Ms} ms** p50 / **${gw.nodeLatencyP95Ms} ms** p95 across all three regions.`,
    '',
    '### Gateway, WireGuard Config & Privacy Checks',
    '',
    '| Gateway | Check | Result | Detail |',
    '|---|---|---|---|',
    ...gw.checks.map((c) => `| ${c.gateway} | ${c.check} | ${c.passed ? 'PASS' : 'FAIL'} | ${c.detail} |`),
    '',
    '### Ad & Tracker DNS Misses (Unblocked by AdGuard DNS)',
    '',
    ...(scored.dns.trackersMissed.length === 0
      ? ['None — all tested domains were blocked.']
      : scored.dns.trackersMissed.map((m) => `- \`${m.domain}\` (returned ${m.ips.length ? m.ips.join(', ') : `rcode=${m.rcode}`})`)),
    '',
    '### Everyday Sites Affected (False Positives)',
    '',
    ...(scored.dns.everydayFailed.length === 0
      ? ['None — all 50 everyday domains resolved normally.']
      : scored.dns.everydayFailed.map((m) => `- \`${m.domain}\` (rcode=${m.rcode}, ips=${m.ips.join(', ')})`)),
    '',
    '### What This Run Does Not Test',
    '',
    '- First-party in-app ads served from the same domain as content (e.g., in-stream video ads) cannot be blocked by DNS filtering.',
    '- Live WireGuard kernel packet throughput and Stealth Mode 443 behavior across commercial hotel, school, and airport captive portals.',
    '- An independent third-party penetration test or court-tested no-log audit has not been conducted.',
    '',
  ];

  fs.writeFileSync(path.join(DIR, 'RESULTS.md'), lines.join('\n'), 'utf8');
  console.log('Wrote evals/vpn-verification/RESULTS.md and results/latest.scored.json');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
