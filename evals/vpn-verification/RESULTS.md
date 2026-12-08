# Dangling Dice VPN — Live Verification Results

## Run 1: Live production gateways & DNS filtering (2026-12-08)

- **Live gateway, config & privacy checks:** **24 of 24 passed** across Atlanta (`us-east-1`), San Francisco (`us-west-1`), and London (`eu-west-1`).
- **Ad & tracker DNS filtering (`94.140.14.14`):** **72 of 100** known ad/tracker domains blocked; **50 of 50** everyday websites resolved normally with **0** false blocks.
- **Gateway readiness latency:** **251.3 ms** p50 / **358.3 ms** p95 across all three regions.

### Gateway, WireGuard Config & Privacy Checks

| Gateway | Check | Result | Detail |
|---|---|---|---|
| Atlanta | Node readiness & Curve25519 key | PASS | ready=true, id=us-east-1 (194 ms) |
| Atlanta | HSTS header & no cookies | PASS | HSTS active, 0 cookies |
| Atlanta | Guest .conf generation (AdGuard DNS) | PASS | Address=10.8.0.57/16, DNS=94.140.14.14, 94.140.15.15 (98 ms) |
| Atlanta | Guest .conf fresh keypair & unfiltered DNS toggle | PASS | unique keypair, DNS=1.1.1.1,1.0.0.1 |
| Atlanta | Leak-test diagnostics endpoint | PASS | client_ip detected, is_vpn_secured=false |
| Atlanta | Compliance attestation flags | PASS | no browsing/DNS/IP logs, 24h guest expiry |
| Atlanta | Stealth 443 WebSocket route reachable | PASS | HTTPS 443 /api/v1/stealth/ws active (HTTP 400 on plain GET) |
| San Francisco | Node readiness & Curve25519 key | PASS | ready=true, id=us-west-1 (251 ms) |
| San Francisco | HSTS header & no cookies | PASS | HSTS active, 0 cookies |
| San Francisco | Guest .conf generation (AdGuard DNS) | PASS | Address=10.8.0.16/16, DNS=94.140.14.14, 94.140.15.15 (77 ms) |
| San Francisco | Guest .conf fresh keypair & unfiltered DNS toggle | PASS | unique keypair, DNS=1.1.1.1,1.0.0.1 |
| San Francisco | Leak-test diagnostics endpoint | PASS | client_ip detected, is_vpn_secured=false |
| San Francisco | Compliance attestation flags | PASS | no browsing/DNS/IP logs, 24h guest expiry |
| San Francisco | Stealth 443 WebSocket route reachable | PASS | HTTPS 443 /api/v1/stealth/ws active (HTTP 400 on plain GET) |
| London | Node readiness & Curve25519 key | PASS | ready=true, id=eu-west-1 (358 ms) |
| London | HSTS header & no cookies | PASS | HSTS active, 0 cookies |
| London | Guest .conf generation (AdGuard DNS) | PASS | Address=10.8.0.6/16, DNS=94.140.14.14, 94.140.15.15 (113 ms) |
| London | Guest .conf fresh keypair & unfiltered DNS toggle | PASS | unique keypair, DNS=1.1.1.1,1.0.0.1 |
| London | Leak-test diagnostics endpoint | PASS | client_ip detected, is_vpn_secured=false |
| London | Compliance attestation flags | PASS | no browsing/DNS/IP logs, 24h guest expiry |
| London | Stealth 443 WebSocket route reachable | PASS | HTTPS 443 /api/v1/stealth/ws active (HTTP 400 on plain GET) |
| Registry | All 3 gateways advertised online in /api/v1/servers | PASS | online=us-east-1, us-west-1, eu-west-1 |
| Web | vpn.dangling-dice-studios.com live with no cookies | PASS | HTTP 200, 0 cookies |
| API | OpenAPI spec valid JSON | PASS | OpenAPI 3.1.0 |

### Ad & Tracker DNS Misses (Unblocked by AdGuard DNS)

- `googlesyndication.com` (returned 142.251.111.147, 142.251.111.105, 142.251.111.104, 142.251.111.103, 142.251.111.99, 142.251.111.106)
- `connect.facebook.net` (returned 57.144.78.128)
- `ads.twitter.com` (returned 172.66.0.227)
- `analytics.twitter.com` (returned 162.159.140.229, 172.66.0.227)
- `ads-sg.tiktok.com` (returned 69.192.139.90, 69.192.139.99, 69.192.139.96, 69.192.139.105)
- `log-va.tiktokv.com` (returned 69.192.139.107, 69.192.139.96, 69.192.139.99, 69.192.139.110, 69.192.139.111, 69.192.139.98, 69.192.139.97, 69.192.139.73, 69.192.139.92)
- `snap.licdn.com` (returned 104.89.170.185, 104.89.170.210, 104.89.170.138, 104.89.170.179, 104.89.170.163, 104.89.170.157)
- `ct.pinterest.com` (returned 146.75.124.84)
- `ads.pinterest.com` (returned 199.232.92.84)
- `bat.bing.com` (returned 150.171.27.10, 150.171.28.10)
- `c.bing.com` (returned 150.171.28.10, 150.171.27.10)
- `ads.yahoo.com` (returned 200.152.173.204, 200.152.173.205)
- `fls-na.amazon.com` (returned 44.217.239.77, 23.20.242.206, 174.129.31.100, 100.28.77.186, 3.218.221.213, 50.16.241.13, 44.194.126.76, 54.90.92.97)
- `rubiconproject.com` (returned 52.85.78.6, 52.85.78.110, 52.85.78.60, 52.85.78.45)
- `cdn.taboola.com` (returned 199.232.93.44)
- `scorecardresearch.com` (returned 13.249.74.108, 13.249.74.101, 13.249.74.73, 13.249.74.60)
- `sb.scorecardresearch.com` (returned 13.226.38.46, 13.226.38.67, 13.226.38.23, 13.226.38.124)
- `mixpanel.com` (returned 34.117.152.135)
- `api-js.mixpanel.com` (returned 35.190.25.25, 107.178.240.159, 130.211.34.183, 35.186.241.51)
- `amplitude.com` (returned 76.223.69.48, 13.248.219.127)
- `app.adjust.com` (returned 185.151.204.7, 185.151.204.9, 185.151.204.11, 185.151.204.8)
- `app.appsflyer.com` (returned 65.8.54.47, 65.8.54.30, 65.8.54.93, 65.8.54.18)
- `t.appsflyer.com` (returned 18.173.121.109, 18.173.121.82, 18.173.121.69, 18.173.121.30)
- `branch.io` (returned 65.8.54.107, 65.8.54.62, 65.8.54.3, 65.8.54.93)
- `firebaselogging-pa.googleapis.com` (returned 172.217.119.4, 172.217.116.4, 172.217.115.4, 172.217.117.4, 172.217.113.4, 172.217.118.4, 172.217.114.4, 172.217.112.4)
- `crashlyticsreports-pa.googleapis.com` (returned 142.251.179.102, 142.251.179.139, 142.251.179.101, 142.251.179.138, 142.251.179.113, 142.251.179.100)
- `inmobi.com` (returned 35.212.28.75)
- `mopub.com` (returned 34.111.170.5)

### Everyday Sites Affected (False Positives)

None — all 50 everyday domains resolved normally.

### What This Run Does Not Test

- First-party in-app ads served from the same domain as content (e.g., in-stream video ads) cannot be blocked by DNS filtering.
- Live WireGuard kernel packet throughput and Stealth Mode 443 behavior across commercial hotel, school, and airport captive portals.
- An independent third-party penetration test or court-tested no-log audit has not been conducted.
