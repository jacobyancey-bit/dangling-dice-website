# API Load Testing (k6) & OWASP ZAP Baseline Scan

Reproducible Phase 2D verification harness for `apps/api`.

## 1. k6 Load & Rate-Limit Test
Install [k6](https://k6.io/docs/get-started/installation/), then run against a local or staging instance:

```bash
# Local database-free API
node e2e/api-server.mjs &
k6 run -e BASE_URL=http://127.0.0.1:5000 evals/load-and-security/k6-api-load.js

# Live API (pass a free-tier API key)
k6 run -e BASE_URL=https://api.dangling-dice-studios.com -e API_KEY=dds_live_... evals/load-and-security/k6-api-load.js
```

What it checks:
- `steady_api`: 10 virtual users for 30 s across `GET /live`, `POST /v1/privacy/redact`, and `POST /v1/schema/infer` (`p95 < 250 ms`).
- `rate_limit_probe`: 65 back-to-back requests to confirm per-minute rate limiting returns `429 Too Many Requests` cleanly instead of `5xx`.

## 2. OWASP ZAP Baseline Scan
Trigger the GitHub Actions workflow **OWASP ZAP Baseline Scan** (`.github/workflows/security-baseline.yml`) manually via **Actions -> OWASP ZAP Baseline Scan -> Run workflow**, or run locally with Docker:

```bash
docker run --rm -t ghcr.io/zaproxy/zaproxy:stable zap-baseline.py \
  -t https://dev.dangling-dice-studios.com \
  -m 3
```
