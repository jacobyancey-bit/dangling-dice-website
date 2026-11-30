// Fetches a URL given by a user without letting it reach internal addresses (SSRF protection).
//
// A check on the URL's text isn't enough: a public hostname can resolve to a private address, its DNS
// answer can change between the check and the request, and a public page can redirect anywhere.
// So this resolves the host itself, refuses if any address it resolves to isn't public, connects to
// exactly the address it checked, and follows redirects by hand, checking every hop the same way.

import dns from 'node:dns';
import http from 'node:http';
import https from 'node:https';
import net from 'node:net';

// Addresses that must never be fetched: private, loopback, link-local (cloud metadata), carrier NAT,
// documentation, benchmarking, multicast and reserved ranges, and IPv6 forms that can carry them.
// Two lists: Node's BlockList treats IPv4 addresses as IPv4-mapped IPv6, so blocking ::ffff:0:0/96
// in a shared list would block every IPv4 address.
const BLOCKED_V4 = new net.BlockList();
const BLOCKED_V6 = new net.BlockList();
for (const [addr, prefix] of [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16],
  ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.88.99.0', 24], ['192.168.0.0', 16],
  ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 4], ['240.0.0.0', 4],
]) BLOCKED_V4.addSubnet(addr, prefix, 'ipv4');
for (const [addr, prefix] of [
  ['::', 128], ['::1', 128],
  ['::ffff:0:0', 96], // IPv4-mapped
  ['64:ff9b::', 96], ['64:ff9b:1::', 48], // NAT64
  ['100::', 64], ['2001::', 32], ['2001:db8::', 32], ['2002::', 16], // discard, Teredo, docs, 6to4
  ['fc00::', 7], ['fe80::', 10], ['fec0::', 10], ['ff00::', 8],
]) BLOCKED_V6.addSubnet(addr, prefix, 'ipv6');

/** True only for an IP address that is safe to fetch from (a public unicast address). */
export function isPublicAddress(ip) {
  const family = net.isIP(ip);
  if (family === 4) return !BLOCKED_V4.check(ip, 'ipv4');
  if (family === 6) return !BLOCKED_V6.check(ip, 'ipv6');
  return false;
}

export class UnsafeUrlError extends Error {}

/**
 * dns.lookup-compatible resolver that refuses hosts with any non-public address, so the socket can
 * only connect to an address that was checked. `resolve` and `isAllowed` can be replaced in tests.
 */
function guardedLookup({ resolve, isAllowed }) {
  return (hostname, options, callback) => {
    resolve(hostname, { all: true, verbatim: true }, (err, addresses) => {
      if (err) return callback(err);
      const list = Array.isArray(addresses) ? addresses : [{ address: addresses, family: net.isIP(addresses) }];
      const bad = list.find((a) => !isAllowed(a.address));
      if (!list.length || bad) {
        return callback(new UnsafeUrlError(`${hostname} resolves to a non-public address${bad ? ` (${bad.address})` : ''}.`));
      }
      if (options && options.all) return callback(null, list);
      return callback(null, list[0].address, list[0].family);
    });
  };
}

function checkUrl(raw, base, isAllowed) {
  let url;
  try {
    url = new URL(raw, base);
  } catch {
    throw new UnsafeUrlError('Not a valid URL.');
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new UnsafeUrlError('Only http and https URLs are allowed.');
  if (url.username || url.password) throw new UnsafeUrlError('URLs with credentials are not allowed.');
  const host = url.hostname.replace(/^\[|\]$/g, '');
  if (net.isIP(host) && !isAllowed(host)) throw new UnsafeUrlError(`${host} is not a public address.`);
  if (/^localhost$|\.localhost$|\.local$|\.internal$/i.test(host)) throw new UnsafeUrlError(`${host} is not a public host.`);
  return url;
}

function requestOnce(url, { lookup, timeoutMs, maxBytes, headers }) {
  return new Promise((resolve, reject) => {
    const mod = url.protocol === 'https:' ? https : http;
    const req = mod.request(url, { method: 'GET', headers, lookup, timeout: timeoutMs, agent: false }, (res) => {
      const chunks = [];
      let size = 0;
      res.on('data', (chunk) => {
        size += chunk.length;
        if (size > maxBytes) {
          res.destroy();
          chunks.push(chunk.subarray(0, Math.max(0, chunk.length - (size - maxBytes))));
          return;
        }
        chunks.push(chunk);
      });
      res.on('close', () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks).toString('utf8') }));
      res.on('error', reject);
    });
    req.on('timeout', () => req.destroy(new Error(`Timed out after ${timeoutMs} ms.`)));
    req.on('error', reject);
    req.end();
  });
}

/**
 * GETs a user-supplied URL as text. Refuses non-public destinations on every hop, follows up to
 * `maxRedirects` redirects, and reads at most `maxBytes`. Returns { url, status, headers, body }.
 */
export async function fetchPublicText(rawUrl, {
  timeoutMs = 5000,
  maxBytes = 1024 * 1024,
  maxRedirects = 5,
  headers = {},
  resolve = dns.lookup,
  isAllowed = isPublicAddress,
} = {}) {
  const lookup = guardedLookup({ resolve, isAllowed });
  const deadline = Date.now() + timeoutMs;
  let url = checkUrl(rawUrl, undefined, isAllowed);
  for (let hop = 0; ; hop++) {
    const remaining = deadline - Date.now();
    if (remaining <= 0) throw new Error(`Timed out after ${timeoutMs} ms.`);
    const res = await requestOnce(url, { lookup, timeoutMs: remaining, maxBytes, headers });
    if (res.status >= 300 && res.status < 400 && res.headers.location) {
      if (hop >= maxRedirects) throw new Error(`More than ${maxRedirects} redirects.`);
      url = checkUrl(res.headers.location, url, isAllowed);
      continue;
    }
    return { url: url.toString(), ...res };
  }
}
