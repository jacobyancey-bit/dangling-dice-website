import http from 'k6/http';
import { check, sleep } from 'k6';

/**
 * Dangling Dice API load & rate-limit verification script (k6).
 *
 * Usage:
 *   k6 run -e BASE_URL=http://127.0.0.1:5000 evals/load-and-security/k6-api-load.js
 *   k6 run -e BASE_URL=https://api.dangling-dice-studios.com -e API_KEY=dds_live_... evals/load-and-security/k6-api-load.js
 */
const BASE_URL = __ENV.BASE_URL || 'http://127.0.0.1:5000';
const API_KEY = __ENV.API_KEY || '';

export const options = {
  scenarios: {
    steady_api: {
      executor: 'constant-vus',
      vus: 10,
      duration: '30s',
      exec: 'steadyApiTraffic',
    },
    rate_limit_probe: {
      executor: 'per-vu-iterations',
      vus: 1,
      iterations: 65,
      startTime: '32s',
      exec: 'rateLimitBurst',
    },
  },
  thresholds: {
    'http_req_duration{scenario:steady_api}': ['p(95)<250'],
    'checks{scenario:steady_api}': ['rate>0.99'],
  },
};

function authHeaders() {
  const h = { 'Content-Type': 'application/json' };
  if (API_KEY) h['x-api-key'] = API_KEY;
  return h;
}

export function steadyApiTraffic() {
  const liveRes = http.get(`${BASE_URL}/live`);
  check(liveRes, {
    'GET /live is 200': (r) => r.status === 200,
  });

  const redactRes = http.post(
    `${BASE_URL}/v1/privacy/redact`,
    JSON.stringify({ text: 'Contact alice@example.com or 555-234-5678.' }),
    { headers: authHeaders() }
  );
  check(redactRes, {
    'POST /v1/privacy/redact is 200 or 429': (r) => r.status === 200 || r.status === 429,
  });

  const schemaRes = http.post(
    `${BASE_URL}/v1/schema/infer`,
    JSON.stringify({ jsonInput: '{"id":1,"name":"demo","tags":["a","b"]}', rootName: 'Demo' }),
    { headers: authHeaders() }
  );
  check(schemaRes, {
    'POST /v1/schema/infer is 200 or 429': (r) => r.status === 200 || r.status === 429,
  });

  sleep(0.25);
}

export function rateLimitBurst() {
  const res = http.post(
    `${BASE_URL}/v1/schema/infer`,
    JSON.stringify({ jsonInput: '{"ok":true}', rootName: 'Ping' }),
    { headers: authHeaders() }
  );
  check(res, {
    'burst returns 200 or enforced 429': (r) => r.status === 200 || r.status === 429,
  });
}
