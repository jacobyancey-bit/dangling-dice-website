# Dangling Dice VPN — Live Verification Results

## Run 1: Live production gateways & DNS filtering (2026-12-21)

- **Live gateway, config & privacy checks:** **15 of 24 passed** across Atlanta (`us-east-1`), San Francisco (`us-west-1`), and London (`eu-west-1`).
- **Ad & tracker DNS filtering (`94.140.14.14`):** **72 of 100** known ad/tracker domains blocked; **50 of 50** everyday websites resolved normally with **0** false blocks.
- **Gateway readiness latency:** **186.7 ms** p50 / **495.7 ms** p95 across all three regions.

### Gateway, WireGuard Config & Privacy Checks

| Gateway | Check | Result | Detail |
|---|---|---|---|
| Atlanta | Node readiness & Curve25519 key | FAIL | Unexpected token '<', "<!DOCTYPE "... is not valid JSON |
| Atlanta | HSTS header & no cookies | FAIL | status=403, hsts=true, cookie=false |
| Atlanta | Guest .conf generation (AdGuard DNS) | FAIL | Unexpected token '<', "<!DOCTYPE "... is not valid JSON |
| Atlanta | Guest .conf fresh keypair & unfiltered DNS toggle | FAIL | Unexpected token '<', "<!DOCTYPE "... is not valid JSON |
| Atlanta | Leak-test diagnostics endpoint | FAIL | Unexpected token '<', "<!DOCTYPE "... is not valid JSON |
| Atlanta | Compliance attestation flags | FAIL | Unexpected token '<', "<!DOCTYPE "... is not valid JSON |
| Atlanta | Stealth 443 WebSocket route reachable | PASS | HTTPS 443 /api/v1/stealth/ws active (HTTP 403 on plain GET) |
| San Francisco | Node readiness & Curve25519 key | PASS | ready=true, id=us-west-1 (111 ms) |
| San Francisco | HSTS header & no cookies | PASS | HSTS active, 0 cookies |
| San Francisco | Guest .conf generation (AdGuard DNS) | PASS | Address=10.8.0.101/32, DNS=94.140.14.14, 94.140.15.15 (23 ms) |
| San Francisco | Guest .conf fresh keypair & unfiltered DNS toggle | PASS | unique keypair, DNS=1.1.1.1,1.0.0.1 |
| San Francisco | Leak-test diagnostics endpoint | PASS | client_ip detected, is_vpn_secured=false |
| San Francisco | Compliance attestation flags | PASS | no browsing/DNS/IP logs, 24h guest expiry |
| San Francisco | Stealth 443 WebSocket route reachable | PASS | HTTPS 443 /api/v1/stealth/ws active (HTTP 400 on plain GET) |
| London | Node readiness & Curve25519 key | PASS | ready=true, id=eu-west-1 (496 ms) |
| London | HSTS header & no cookies | PASS | HSTS active, 0 cookies |
| London | Guest .conf generation (AdGuard DNS) | PASS | Address=10.8.0.9/32, DNS=94.140.14.14, 94.140.15.15 (166 ms) |
| London | Guest .conf fresh keypair & unfiltered DNS toggle | PASS | unique keypair, DNS=1.1.1.1,1.0.0.1 |
| London | Leak-test diagnostics endpoint | PASS | client_ip detected, is_vpn_secured=false |
| London | Compliance attestation flags | PASS | no browsing/DNS/IP logs, 24h guest expiry |
| London | Stealth 443 WebSocket route reachable | PASS | HTTPS 443 /api/v1/stealth/ws active (HTTP 400 on plain GET) |
| Registry | All 3 gateways advertised online in /api/v1/servers | FAIL | Unexpected token '<', "<!DOCTYPE "... is not valid JSON |
| Web | vpn.dangling-dice-studios.com live with no cookies | FAIL | HTTP 403, 0 cookies |
| API | OpenAPI spec valid JSON | FAIL | Unexpected token '<', "<!DOCTYPE "... is not valid JSON |

### Ad & Tracker DNS Misses (Unblocked by AdGuard DNS)

- `googlesyndication.com` (returned 74.125.197.106, 74.125.197.105, 74.125.197.147, 74.125.197.103, 74.125.197.104, 74.125.197.99)
- `connect.facebook.net` (returned 57.144.222.128)
- `ads.twitter.com` (returned 162.159.140.229)
- `analytics.twitter.com` (returned 162.159.140.229, 172.66.0.227)
- `ads-sg.tiktok.com` (returned 23.49.251.53, 23.49.251.54, 23.49.251.48, 23.49.251.45, 23.49.251.44, 23.49.251.68, 23.49.251.49)
- `log-va.tiktokv.com` (returned 104.77.150.163, 104.77.150.139, 104.77.150.177, 104.77.150.181, 104.77.150.150, 104.77.150.143, 104.77.150.151, 104.77.150.166, 104.77.150.179)
- `snap.licdn.com` (returned 23.219.36.100, 23.219.36.107)
- `ct.pinterest.com` (returned 23.44.201.185, 23.44.201.180, 23.44.201.181)
- `ads.pinterest.com` (returned 151.101.64.84, 151.101.128.84, 151.101.192.84, 151.101.0.84)
- `bat.bing.com` (returned 150.171.28.10, 150.171.27.10)
- `c.bing.com` (returned 150.171.27.10, 150.171.28.10)
- `ads.yahoo.com` (returned 209.73.190.11, 209.73.190.12)
- `fls-na.amazon.com` (returned 32.194.191.126, 35.175.129.226, 35.169.136.139, 32.201.104.232, 100.29.240.232, 52.201.29.218, 32.198.228.127, 54.80.220.224)
- `rubiconproject.com` (returned 52.84.20.5, 52.84.20.92, 52.84.20.4, 52.84.20.39)
- `cdn.taboola.com` (returned 151.101.65.44, 151.101.129.44, 151.101.193.44, 151.101.1.44)
- `scorecardresearch.com` (returned 54.192.100.3, 54.192.100.31, 54.192.100.47, 54.192.100.89)
- `sb.scorecardresearch.com` (returned 3.166.96.16, 3.166.96.11, 3.166.96.92, 3.166.96.97)
- `mixpanel.com` (returned 34.117.152.135)
- `api-js.mixpanel.com` (returned 107.178.240.159, 35.186.241.51, 35.190.25.25, 130.211.34.183)
- `amplitude.com` (returned 13.248.219.127, 76.223.69.48)
- `app.adjust.com` (returned 185.151.204.15, 185.151.204.7, 185.151.204.8, 185.151.204.9)
- `app.appsflyer.com` (returned 13.227.47.50, 13.227.47.17, 13.227.47.2, 13.227.47.43)
- `t.appsflyer.com` (returned 54.192.100.65, 54.192.100.104, 54.192.100.83, 54.192.100.42)
- `branch.io` (returned 108.157.150.38, 108.157.150.114, 108.157.150.118, 108.157.150.101)
- `firebaselogging-pa.googleapis.com` (returned 172.217.116.4, 172.217.117.4, 172.217.113.4, 172.217.119.4, 172.217.114.4, 172.217.115.4, 172.217.112.4, 172.217.118.4)
- `crashlyticsreports-pa.googleapis.com` (returned 74.125.197.113, 74.125.197.138, 74.125.197.100, 74.125.197.101, 74.125.197.139, 74.125.197.102)
- `inmobi.com` (returned 35.212.28.75)
- `mopub.com` (returned 34.111.170.5)

### Everyday Sites Affected (False Positives)

None — all 50 everyday domains resolved normally.

### What This Run Does Not Test

- First-party in-app ads served from the same domain as content (e.g., in-stream video ads) cannot be blocked by DNS filtering.
- Live WireGuard kernel packet throughput and Stealth Mode 443 behavior across commercial hotel, school, and airport captive portals.
- An independent third-party penetration test or court-tested no-log audit has not been conducted.
