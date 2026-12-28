# Dangling Dice VPN — Live Verification Results

## Run 1: Live production gateways & DNS filtering (2026-12-28)

- **Live gateway, config & privacy checks:** **15 of 24 passed** across Atlanta (`us-east-1`), San Francisco (`us-west-1`), and London (`eu-west-1`).
- **Ad & tracker DNS filtering (`94.140.14.14`):** **72 of 100** known ad/tracker domains blocked; **50 of 50** everyday websites resolved normally with **0** false blocks.
- **Gateway readiness latency:** **331.5 ms** p50 / **493.3 ms** p95 across all three regions.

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
| San Francisco | Node readiness & Curve25519 key | PASS | ready=true, id=us-west-1 (166 ms) |
| San Francisco | HSTS header & no cookies | PASS | HSTS active, 0 cookies |
| San Francisco | Guest .conf generation (AdGuard DNS) | PASS | Address=10.8.0.142/32, DNS=94.140.14.14, 94.140.15.15 (27 ms) |
| San Francisco | Guest .conf fresh keypair & unfiltered DNS toggle | PASS | unique keypair, DNS=1.1.1.1,1.0.0.1 |
| San Francisco | Leak-test diagnostics endpoint | PASS | client_ip detected, is_vpn_secured=false |
| San Francisco | Compliance attestation flags | PASS | no browsing/DNS/IP logs, 24h guest expiry |
| San Francisco | Stealth 443 WebSocket route reachable | PASS | HTTPS 443 /api/v1/stealth/ws active (HTTP 400 on plain GET) |
| London | Node readiness & Curve25519 key | PASS | ready=true, id=eu-west-1 (493 ms) |
| London | HSTS header & no cookies | PASS | HSTS active, 0 cookies |
| London | Guest .conf generation (AdGuard DNS) | PASS | Address=10.8.0.12/32, DNS=94.140.14.14, 94.140.15.15 (144 ms) |
| London | Guest .conf fresh keypair & unfiltered DNS toggle | PASS | unique keypair, DNS=1.1.1.1,1.0.0.1 |
| London | Leak-test diagnostics endpoint | PASS | client_ip detected, is_vpn_secured=false |
| London | Compliance attestation flags | PASS | no browsing/DNS/IP logs, 24h guest expiry |
| London | Stealth 443 WebSocket route reachable | PASS | HTTPS 443 /api/v1/stealth/ws active (HTTP 400 on plain GET) |
| Registry | All 3 gateways advertised online in /api/v1/servers | FAIL | Unexpected token '<', "<!DOCTYPE "... is not valid JSON |
| Web | vpn.dangling-dice-studios.com live with no cookies | FAIL | HTTP 403, 0 cookies |
| API | OpenAPI spec valid JSON | FAIL | Unexpected token '<', "<!DOCTYPE "... is not valid JSON |

### Ad & Tracker DNS Misses (Unblocked by AdGuard DNS)

- `googlesyndication.com` (returned 74.125.138.99, 74.125.138.106, 74.125.138.104, 74.125.138.105, 74.125.138.103, 74.125.138.147)
- `connect.facebook.net` (returned 57.144.204.128)
- `ads.twitter.com` (returned 162.159.140.229)
- `analytics.twitter.com` (returned 172.66.0.227)
- `ads-sg.tiktok.com` (returned 23.193.200.113, 23.193.200.92, 23.193.200.89, 23.193.200.88, 23.193.200.95, 23.193.200.70, 23.193.200.90, 23.193.200.69)
- `log-va.tiktokv.com` (returned 23.193.200.73, 23.193.200.82, 23.193.200.88, 23.193.200.111, 23.193.200.79, 23.193.200.68, 23.193.200.91, 23.193.200.109, 23.193.200.104)
- `snap.licdn.com` (returned 23.216.5.221, 23.216.5.211)
- `ct.pinterest.com` (returned 151.101.128.84, 151.101.192.84, 151.101.0.84, 151.101.64.84)
- `ads.pinterest.com` (returned 151.101.192.84, 151.101.0.84, 151.101.64.84, 151.101.128.84)
- `bat.bing.com` (returned 150.171.28.10, 150.171.27.10)
- `c.bing.com` (returned 150.171.28.10, 150.171.27.10)
- `ads.yahoo.com` (returned 209.73.190.11, 209.73.190.12)
- `fls-na.amazon.com` (returned 100.52.88.118, 52.201.29.218, 3.217.157.71, 52.22.225.44, 32.194.10.11, 35.172.23.24, 100.51.14.158, 34.206.66.243)
- `rubiconproject.com` (returned 13.227.47.33, 13.227.47.97, 13.227.47.65, 13.227.47.31)
- `cdn.taboola.com` (returned 151.101.129.44, 151.101.193.44, 151.101.1.44, 151.101.65.44)
- `scorecardresearch.com` (returned 54.192.100.31, 54.192.100.3, 54.192.100.47, 54.192.100.89)
- `sb.scorecardresearch.com` (returned 13.227.47.3, 13.227.47.126, 13.227.47.109, 13.227.47.38)
- `mixpanel.com` (returned 34.117.152.135)
- `api-js.mixpanel.com` (returned 130.211.34.183, 35.186.241.51, 35.190.25.25, 107.178.240.159)
- `amplitude.com` (returned 76.223.69.48, 13.248.219.127)
- `app.adjust.com` (returned 185.151.204.15, 185.151.204.9, 185.151.204.8, 185.151.204.11)
- `app.appsflyer.com` (returned 13.227.47.50, 13.227.47.17, 13.227.47.43, 13.227.47.2)
- `t.appsflyer.com` (returned 54.192.100.83, 54.192.100.42, 54.192.100.65, 54.192.100.104)
- `branch.io` (returned 54.192.100.69, 54.192.100.104, 54.192.100.27, 54.192.100.11)
- `firebaselogging-pa.googleapis.com` (returned 172.217.117.4, 172.217.112.4, 172.217.116.4, 172.217.115.4, 172.217.118.4, 172.217.119.4, 172.217.114.4, 172.217.113.4)
- `crashlyticsreports-pa.googleapis.com` (returned 64.233.176.139, 64.233.176.138, 64.233.176.101, 64.233.176.113, 64.233.176.100, 64.233.176.102)
- `inmobi.com` (returned 35.212.28.75)
- `mopub.com` (returned 34.111.170.5)

### Everyday Sites Affected (False Positives)

None — all 50 everyday domains resolved normally.

### What This Run Does Not Test

- First-party in-app ads served from the same domain as content (e.g., in-stream video ads) cannot be blocked by DNS filtering.
- Live WireGuard kernel packet throughput and Stealth Mode 443 behavior across commercial hotel, school, and airport captive portals.
- An independent third-party penetration test or court-tested no-log audit has not been conducted.
