import http from 'k6/http';
import { check } from 'k6';
import { Counter, Trend } from 'k6/metrics';

/**
 * Dangling Dice API load & rate-limit verification script (k6).
 *
 * Usage:
 *   k6 run -e BASE_URL=http://127.0.0.1:5000 evals/load-and-security/k6-api-load.js
 *   k6 run -e BASE_URL=https://api.dangling-dice-studios.com evals/load-and-security/k6-api-load.js
 *
 * Two phases, run in order:
 *   1. steady_api       A fixed arrival rate (default 4 iterations/s for 30 s). Each iteration calls GET /live
 *                       and one /v1 compute endpoint (alternating redact and schema). 120 /v1 calls stay inside
 *                       the anonymous budget (300 per 15 min per IP), so the latency figures are for real
 *                       responses rather than fast 429s. Only 2xx responses count towards p95.
 *   2. rate_limit_probe A single client then sends PROBE_REQUESTS (default 250) /v1 requests back to back,
 *                       enough to use up the rest of the budget. It passes only if at least one 429 comes back
 *                       and nothing returns 5xx, so it fails if the limiter is missing or falls over.
 *
 * Run it from a fresh IP window (or restart the local API) so earlier traffic doesn't use up the budget.
 * With API_KEY set, requests use that key's plan instead (per-minute limit + monthly quota). A free key's
 * monthly quota is 100 requests, so this run would use it up.
 */
const BASE_URL = __ENV.BASE_URL || 'http://127.0.0.1:5000';
const API_KEY = __ENV.API_KEY || '';
const STEADY_RATE = Number(__ENV.STEADY_RATE || 4);
const STEADY_SECONDS = Number(__ENV.STEADY_SECONDS || 30);
const PROBE_REQUESTS = Number(__ENV.PROBE_REQUESTS || 250);

const v1Latency = new Trend('v1_ok_duration', true);
const liveLatency = new Trend('live_ok_duration', true);
const probe429 = new Counter('probe_429');
const probe2xx = new Counter('probe_2xx');
const steady429 = new Counter('steady_429');
const serverErrors = new Counter('server_errors_5xx');

export const options = {
  scenarios: {
    steady_api: {
      executor: 'constant-arrival-rate',
      rate: STEADY_RATE,
      timeUnit: '1s',
      duration: `${STEADY_SECONDS}s`,
      preAllocatedVUs: 10,
      maxVUs: 20,
      exec: 'steadyApiTraffic',
    },
    rate_limit_probe: {
      executor: 'per-vu-iterations',
      vus: 1,
      iterations: PROBE_REQUESTS,
      startTime: `${STEADY_SECONDS + 2}s`,
      maxDuration: '3m',
      exec: 'rateLimitBurst',
    },
  },
  thresholds: {
    v1_ok_duration: ['p(95)<250'],
    live_ok_duration: ['p(95)<250'],
    steady_429: ['count==0'],
    probe_429: ['count>0'],
    server_errors_5xx: ['count==0'],
    'checks{scenario:steady_api}': ['rate>0.99'],
  },
  summaryTrendStats: ['avg', 'min', 'med', 'p(90)', 'p(95)', 'p(99)', 'max'],
};

function authHeaders() {
  const h = { 'Content-Type': 'application/json' };
  if (API_KEY) h['x-api-key'] = API_KEY;
  return h;
}

function countErrors(res) {
  if (res.status >= 500) serverErrors.add(1);
}

export function steadyApiTraffic() {
  const liveRes = http.get(`${BASE_URL}/live`);
  countErrors(liveRes);
  if (liveRes.status === 200) liveLatency.add(liveRes.timings.duration);
  check(liveRes, { 'GET /live is 200': (r) => r.status === 200 });

  // Alternate between the two compute endpoints so the /v1 total stays at one call per iteration
  const useRedact = __ITER % 2 === 0;
  const res = useRedact
    ? http.post(
        `${BASE_URL}/v1/privacy/redact`,
        JSON.stringify({ text: 'Contact alice@example.com or 555-234-5678.' }),
        { headers: authHeaders(), tags: { endpoint: 'redact' } }
      )
    : http.post(
        `${BASE_URL}/v1/schema/infer`,
        JSON.stringify({ jsonInput: '{"id":1,"name":"demo","tags":["a","b"]}', rootName: 'Demo' }),
        { headers: authHeaders(), tags: { endpoint: 'schema' } }
      );
  countErrors(res);
  if (res.status === 429) steady429.add(1);
  if (res.status >= 200 && res.status < 300) v1Latency.add(res.timings.duration, { endpoint: useRedact ? 'redact' : 'schema' });
  check(res, { 'POST /v1 compute is 200': (r) => r.status === 200 });
}

export function rateLimitBurst() {
  const res = http.post(
    `${BASE_URL}/v1/schema/infer`,
    JSON.stringify({ jsonInput: '{"ok":true}', rootName: 'Ping' }),
    { headers: authHeaders(), responseCallback: http.expectedStatuses({ min: 200, max: 299 }, 429) }
  );
  countErrors(res);
  if (res.status === 429) probe429.add(1);
  if (res.status >= 200 && res.status < 300) probe2xx.add(1);
  check(res, {
    'burst returns 200 or 429 (never 5xx)': (r) => r.status === 200 || r.status === 429,
    '429 carries RateLimit headers': (r) => r.status !== 429 || Boolean(r.headers['Ratelimit'] || r.headers['Ratelimit-Limit'] || r.headers['Retry-After']),
  });
}
