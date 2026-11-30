#!/usr/bin/env node
/**
 * Puts real API responses into the OpenAPI specs as response examples, and checks they stay real.
 *
 *   node scripts/openapi-examples.mjs           # capture: call every operation, write the responses
 *   node scripts/openapi-examples.mjs --check   # fail if any stored example no longer matches the API
 *
 * It starts the real API (apps/api/server.js) in this process with no database and no third-party
 * credentials, like e2e/api-server.mjs, and sends each operation the request its spec already
 * documents (parameter and request body examples). The response is stored as
 * responses[status].content['application/json'].examples.captured.
 *
 * Values that change on every call (times, generated keys and slugs, latency, random seeds) are found
 * by sending each request twice; --check ignores those and compares everything else. Arrays longer
 * than 5 items keep their first 3, and strings longer than 400 characters are cut; the example's
 * summary says what was shortened.
 *
 * Operations that need a database, Stripe, R2 or the internet can't be captured here. They're listed
 * when the script runs and keep their hand-written documentation.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CHECK = process.argv.includes('--check');
const SPECS = ['openapi.json', 'openapi-finance.json', 'openapi-geo.json', 'openapi-music.json', 'openapi-privacy.json', 'openapi-schema.json']
  .map((f) => path.join(ROOT, 'apps/api/public', f));
const WEB_COPY = path.join(ROOT, 'apps/web/public/openapi.json'); // must stay identical to the API copy
const METHODS = ['get', 'post', 'put', 'patch', 'delete'];
const MAX_ITEMS = 5;
const KEEP_ITEMS = 3;
const MAX_STRING = 400;

// Not captured, and why. These keep their hand-written documentation.
const NOT_CAPTURED = {
  'GET /items': 'reads the catalog from the database',
  'GET /affiliates': 'reads partner links from the database',
  'GET /ready': 'reports the database connection, which is absent here',
  'GET /health': 'reports the live database, cache and storage connections, which are absent here',
  'GET /api/storage/download/{filename}': 'redirects to file storage (R2), which needs credentials',
  'POST /api/checkout/portal': 'creates a Stripe billing session',
  'GET /v1/tools/opengraph': 'fetches a page from the internet',
  'GET /api/og/card': 'returns an SVG image, not JSON',
};

// --- Start the real API with no database or credentials (same as e2e/api-server.mjs) ---
for (const k of ['MONGODB_URI', 'MONGO_URI', 'REDIS_URL', 'REDIS_PUBLIC_URL', 'R2_ACCOUNT_ID', 'R2_BUCKET_NAME',
  'STRIPE_SECRET_KEY', 'STRIPE_WEBHOOK_SECRET', 'DISCORD_WEBHOOK_URL', 'BUTTONDOWN_API_KEY', 'STAFF_SECRET',
  'TURNSTILE_SECRET_KEY', 'RAPIDAPI_PROXY_SECRET', 'AWS_ACCESS_KEY_ID', 'AWS_SECRET_ACCESS_KEY', 'R2_ACCESS_KEY_ID',
  'R2_SECRET_ACCESS_KEY']) process.env[k] = '';
process.env.NODE_ENV = 'test';
process.env.PORT = process.env.EXAMPLES_PORT || '5097';
process.env.JWT_SECRET = 'examples_only_secret';
const quiet = console.log;
console.log = () => {};
console.info = () => {};
await import('../apps/api/server.js');
console.log = quiet;
const BASE = `http://127.0.0.1:${process.env.PORT}`;
await new Promise((r) => setTimeout(r, 300));

// --- Building requests from the spec ---
function exampleFromSchema(schema) {
  if (!schema) return undefined;
  if (schema.example !== undefined) return schema.example;
  if (schema.properties) {
    const out = {};
    for (const [k, v] of Object.entries(schema.properties)) {
      const e = exampleFromSchema(v);
      if (e !== undefined) out[k] = e;
    }
    return Object.keys(out).length ? out : undefined;
  }
  if (schema.default !== undefined) return schema.default;
  return undefined;
}
function paramValue(p) {
  if (p.example !== undefined) return p.example;
  if (p.examples) return Object.values(p.examples)[0]?.value;
  return p.schema?.example ?? p.schema?.default;
}
function bodyExample(op) {
  const c = op.requestBody?.content?.['application/json'];
  if (!c) return undefined;
  if (c.example !== undefined) return c.example;
  if (c.examples) return Object.values(c.examples)[0]?.value;
  return exampleFromSchema(c.schema);
}

async function call(method, url, body, headers = {}) {
  const res = await fetch(url, {
    method: method.toUpperCase(),
    redirect: 'manual',
    headers: { accept: 'application/json', ...(body !== undefined ? { 'content-type': 'application/json' } : {}), ...headers },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json;
  try { json = JSON.parse(text); } catch { json = undefined; }
  return { status: res.status, type: res.headers.get('content-type') || '', json };
}

// Operations that need something created first (a key, a short link)
async function setup(id, pathParams, headers) {
  if (id === 'POST /v1/games/leaderboard/submit' || id.includes('{key}')) {
    const made = await call('post', `${BASE}/v1/auth/keys`, { ownerEmail: 'examples@example.com', name: 'Docs example' });
    if (id.includes('{key}')) pathParams.key = made.json.data.apiKey;
    else headers['x-api-key'] = made.json.data.apiKey;
  }
  if (id.includes('{slug}')) {
    const made = await call('post', `${BASE}/v1/tools/shorten`, { targetUrl: 'https://dangling-dice-studios.com/beats', title: 'Dangling Beats' });
    pathParams.slug = made.json.data.slug;
  }
}

async function runOperation(p, method, op) {
  const pathParams = {};
  const query = new URLSearchParams();
  const headers = {};
  for (const prm of op.parameters || []) {
    const v = paramValue(prm);
    if (v === undefined) continue;
    if (prm.in === 'path') pathParams[prm.name] = v;
    if (prm.in === 'query') query.set(prm.name, String(v));
  }
  await setup(`${method.toUpperCase()} ${p}`, pathParams, headers);
  const urlPath = p.replace(/\{(\w+)\}/g, (_, k) => encodeURIComponent(pathParams[k] ?? 'example'));
  const qs = query.toString();
  return call(method, `${BASE}${urlPath}${qs ? `?${qs}` : ''}`, bodyExample(op), headers);
}

// --- Comparing and shortening ---
function shorten(value, at = '', notes = []) {
  if (Array.isArray(value)) {
    const items = value.length > MAX_ITEMS ? value.slice(0, KEEP_ITEMS) : value;
    if (value.length > MAX_ITEMS) notes.push(`${at || 'the response'} shows the first ${KEEP_ITEMS} of ${value.length} items`);
    return items.map((v, i) => shorten(v, `${at}[${i}]`, notes));
  }
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, shorten(v, at ? `${at}.${k}` : k, notes)]));
  }
  if (typeof value === 'string' && value.length > MAX_STRING) {
    notes.push(`${at} is cut to ${MAX_STRING} of ${value.length} characters`);
    return value.slice(0, MAX_STRING);
  }
  return value;
}
// API keys generated on the throwaway local server are valid nowhere, but they look like real keys
// to people and to secret scanners, so examples show a placeholder of zeros instead
const KEY_PATTERN = /dds_live_[0-9a-f]{48}/g;
function placeholderKeys(value, notes) {
  const text = JSON.stringify(value);
  if (!text.match(KEY_PATTERN)) return value; // match(), not test(): a /g regex's test() keeps state between calls
  notes.push('the generated API key is shown as zeros');
  return JSON.parse(text.replace(KEY_PATTERN, `dds_live_${'0'.repeat(48)}`));
}

// Paths whose values differ between two runs of the same request
function volatilePaths(a, b, at = '', out = new Set()) {
  if (a && b && typeof a === 'object' && typeof b === 'object' && Array.isArray(a) === Array.isArray(b)) {
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) volatilePaths(a[k], b[k], `${at}/${k}`, out);
  } else if (JSON.stringify(a) !== JSON.stringify(b)) out.add(at);
  return out;
}
// Fields that are generated or time-based. Some can repeat by chance within one run (latency, a
// clock that hasn't ticked), so they're ignored by name as well as by the two-run comparison.
const VARIES = new Set(['latencyMs', 'timestamp', 'time', 'createdAt', 'updatedAt', 'startedAt', 'scrapedAt',
  'lastClickedAt', 'lastUsedAt', 'quotaResetsAt', 'uptime', 'uptimeSeconds', 'avgResponseTimeMs', 'totalRequests',
  'id', 'slug', 'shortUrl', 'apiKey', 'key', 'serverSeed', 'serverSeedHash', 'nonce']);
// Random results, ignored for that operation only (a die can land the same twice by chance)
const VARIES_IN = {
  'POST /v1/games/dice/roll': new Set(['rolls', 'rollsDetail', 'sum', 'totalWithModifier', 'average']),
};
function mask(value, volatile, at = '', also = new Set()) {
  const name = at.split('/').pop();
  if (volatile.has(at) || VARIES.has(name) || also.has(name)) return '<varies>';
  if (value && typeof value === 'object') {
    const entries = Object.entries(value).map(([k, v]) => [k, mask(v, volatile, `${at}/${k}`, also)]);
    return Array.isArray(value) ? entries.map(([, v]) => v) : Object.fromEntries(entries);
  }
  return value;
}

// --- Run ---
const today = new Date().toISOString().slice(0, 10);
const problems = [];
const report = { captured: 0, notCaptured: new Map() };

for (const file of SPECS) {
  const spec = JSON.parse(fs.readFileSync(file, 'utf8'));
  for (const [p, ops] of Object.entries(spec.paths)) {
    for (const method of METHODS) {
      const op = ops[method];
      if (!op) continue;
      const id = `${method.toUpperCase()} ${p}`;
      if (NOT_CAPTURED[id]) {
        report.notCaptured.set(id, NOT_CAPTURED[id]);
        // An example captured earlier must not linger on an operation that's no longer captured
        for (const r of Object.values(op.responses || {})) {
          const media = r.content?.['application/json'];
          if (media?.examples?.captured) {
            if (CHECK) problems.push(`${path.basename(file)} ${id}: has a captured example but isn't captured (${NOT_CAPTURED[id]})`);
            else delete media.examples.captured;
            if (media.examples && !Object.keys(media.examples).length) delete media.examples;
          }
        }
        continue;
      }
      const first = await runOperation(p, method, op);
      const second = await runOperation(p, method, op);
      const label = `${path.basename(file)} ${id}`;
      if (first.status >= 300 || !first.type.includes('application/json') || first.json === undefined) {
        problems.push(`${label}: the documented request got ${first.status} ${first.type}, not a JSON success`);
        continue;
      }
      const notes = [];
      const value = placeholderKeys(shorten(first.json, '', notes), notes);
      const volatile = volatilePaths(placeholderKeys(shorten(first.json), []), shorten(second.json));
      const status = String(first.status);
      op.responses = op.responses || {};
      const resp = (op.responses[status] = op.responses[status] || { description: 'Success' });
      resp.content = resp.content || {};
      const media = (resp.content['application/json'] = resp.content['application/json'] || {});

      if (CHECK) {
        const stored = media.examples?.captured?.value;
        if (stored === undefined) {
          problems.push(`${label}: no captured response example (run node scripts/openapi-examples.mjs)`);
        } else if (JSON.stringify(mask(stored, volatile, '', VARIES_IN[id])) !== JSON.stringify(mask(value, volatile, '', VARIES_IN[id]))) {
          problems.push(`${label}: the API's response no longer matches the stored example (run node scripts/openapi-examples.mjs)`);
        }
      } else {
        delete media.example;
        media.examples = {
          captured: {
            summary: `Real response from the API, captured ${today}.${notes.length ? ` Shortened: ${notes.join('; ')}.` : ''}`,
            value,
          },
        };
      }
      report.captured++;
    }
  }
  if (!CHECK) {
    const text = JSON.stringify(spec, null, 2) + '\n';
    fs.writeFileSync(file, text);
    if (path.basename(file) === 'openapi.json') fs.writeFileSync(WEB_COPY, text);
  }
}

console.log(`${CHECK ? 'Checked' : 'Captured'} ${report.captured} operations across ${SPECS.length} specs.`);
console.log(`Not captured (${report.notCaptured.size}):`);
for (const [id, why] of report.notCaptured) console.log(`  ${id}: ${why}`);
if (problems.length) {
  console.error(`\n${problems.length} problem(s):\n  ${problems.join('\n  ')}`);
  process.exit(1);
}
process.exit(0);
