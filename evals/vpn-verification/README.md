# Dangling Dice VPN Live Verification Eval (`evals/vpn-verification`)

Reproducible black-box verification suite for **Dangling Dice VPN**, using only Node.js built-ins.

## Run it
```bash
node evals/vpn-verification/run.mjs
```

## What it checks
1. **All 3 live WireGuard gateways** (`Atlanta`, `San Francisco`, `London`):
   - `/api/v1/node` readiness and valid 32-byte Curve25519 public key.
   - HTTPS HSTS header and zero `Set-Cookie` headers on `/health` and `/`.
   - Live `POST /api/v1/tools/guest-config` provisioning with AdGuard DNS enabled (`94.140.14.14`) and disabled (fresh keypair + unfiltered DNS), verifying valid WireGuard `.conf` syntax and `10.8.x.y/32` tunnel allocation.
   - Live `/api/v1/tools/diagnostics` leak-test response and `/api/compliance` no-log attestation flags.
   - Live HTTPS 443 `/stealth/ws` WebSocket route reachability.
2. **Ad & tracker DNS filtering** (`data/domains.json`):
   - Queries **100 known ad/tracker domains** and **50 everyday sites** via live UDP DNS against Dangling Dice VPN's default AdGuard DNS (`94.140.14.14`) alongside Cloudflare (`1.1.1.1`) as an unfiltered baseline.

See [RESULTS.md](RESULTS.md) for the latest dated run and every pass/miss.
