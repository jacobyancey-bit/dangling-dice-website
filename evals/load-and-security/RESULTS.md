# API Load & Rate-Limit Test — Results

**Run date:** 30 November 2026 · **Tool:** k6 v1.4.2 · **Script:** [`k6-api-load.js`](k6-api-load.js)

## Summary

| | Production (`api.dangling-dice-studios.com`) | Local (database-free, `e2e/api-server.mjs`) |
|---|---|---|
| Requests sent | 490 | 492 |
| 5xx responses | **0** | **0** |
| Anonymous `/v1` budget (300 per 15 min per IP) | **Held:** 300 succeeded, then 429 | **Held:** 300 succeeded, then 429 |
| 429s returned by the probe | 70 of 250 | 71 of 250 |
| 429s carry `RateLimit` headers | Yes (all) | Yes (all) |
| `/v1` compute p95 (2xx only) | **297 ms** ✗ (target < 250 ms) | 1.5 ms ✓ |
| `GET /live` p95 | 269 ms ✗ | 0.7 ms ✓ |
| Median `/v1` / median `/live` | 186 ms / 179 ms | 1.0 ms / 0.5 ms |

## What this shows

**Rate limiting works in production.** During the steady phase, all 120 compute calls succeeded with no 429s. The probe then sent 250 requests back to back: 180 succeeded, which used up exactly the 300-request anonymous budget, and the other 70 came back as clean `429 Too Many Requests` with `RateLimit-*` headers. Nothing returned 5xx. Counting through Cloudflare was per client, not shared: the limit applied to the test machine's IP, not to every visitor behind the same edge.

**The production latency target was missed, and the network is why.** The production p95 for `/v1` was 297 ms against a 250 ms target. `GET /live` does no work and reached a p95 of 269 ms, with a floor of 126 ms. So almost all of the time is the round trip from the test client, through Cloudflare, to the Render origin. The redactor and schema converter add roughly 5–30 ms on top (medians 186 ms vs 179 ms). The local run shows the same compute finishing in about 1–2 ms.

We're publishing the miss as measured rather than moving the target. A fair end-to-end target for a single-region API is "p95 within about 50 ms of `/live` from the same client." By that measure this run passes (297 vs 269 ms).

## Test design

1. **`steady_api`**: a fixed 4 iterations per second for 30 s. Each iteration calls `GET /live` and one compute endpoint, alternating between `POST /v1/privacy/redact` and `POST /v1/schema/infer`. That makes 120 `/v1` calls, which fit inside the anonymous budget, so the latency figures are for real responses rather than fast 429s. Only 2xx responses count towards p95.
2. **`rate_limit_probe`**: one client then sends 250 `/v1` requests back to back. It passes only if at least one 429 comes back and nothing returns 5xx. If the limiter were missing or crashed under load, this phase would fail.

Thresholds: `/v1` and `/live` p95 < 250 ms, zero 429s during the steady phase, more than zero 429s from the probe, zero 5xx overall.

## Limits of this test

- It was one client, on a home internet connection in the US. Users far from the Render region will see higher latency, and users close to it will see lower.
- Only anonymous (per-IP) limits were tested. The per-key plan limits (60 / 300 / 1,200 / 3,000 per minute and the monthly quotas) are covered by the API's automated tests, not by this run. A free key's monthly quota is 100 requests, so this script would use it up.
- The load was modest (about 6 requests per second). This test shows the limiter holds and the service stays up. It is not a capacity test.

## Reproduce

```bash
# Production (use a fresh 15-minute window; your IP will be rate-limited for the rest of it)
k6 run -e BASE_URL=https://api.dangling-dice-studios.com evals/load-and-security/k6-api-load.js

# Local
node e2e/api-server.mjs &
k6 run -e BASE_URL=http://127.0.0.1:5000 evals/load-and-security/k6-api-load.js
```
