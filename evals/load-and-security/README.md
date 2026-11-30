# API Load Testing (k6) & OWASP ZAP Baseline Scan

Reproducible Phase 2D verification harness for `apps/api`.

## 1. k6 Load & Rate-Limit Test
Install [k6](https://k6.io/docs/get-started/installation/), then run against a local or staging instance:

```bash
# Local database-free API
node e2e/api-server.mjs &
k6 run -e BASE_URL=http://127.0.0.1:5000 evals/load-and-security/k6-api-load.js

# Live API (anonymous; run in a fresh 15-minute window)
k6 run -e BASE_URL=https://api.dangling-dice-studios.com evals/load-and-security/k6-api-load.js
```

What it checks:
- `steady_api`: 4 iterations/s for 30 s, each calling `GET /live` and one `/v1` compute endpoint; 120 `/v1` calls stay inside the anonymous 300-per-15-min budget so p95 (`< 250 ms`, 2xx only) measures real responses.
- `rate_limit_probe`: 250 back-to-back `/v1` requests; passes only if `429 Too Many Requests` appears and nothing returns `5xx`.

Latest results: [RESULTS.md](RESULTS.md).

## 2. OWASP ZAP Baseline Scan
Trigger the GitHub Actions workflow **OWASP ZAP Baseline Scan** (`.github/workflows/security-baseline.yml`) manually via **Actions -> OWASP ZAP Baseline Scan -> Run workflow**, or run locally with Docker:

```bash
docker run --rm -t ghcr.io/zaproxy/zaproxy:stable zap-baseline.py \
  -t https://dev.dangling-dice-studios.com \
  -m 3
```
