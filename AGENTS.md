# AGENTS.md — rules for AI coding agents (ChatGPT, etc.)

Read this before changing, deploying or configuring anything for Global Pay.

## Architecture (single everything)

- **Single repository:** `businessexpartbd-rgb/Global-pay-`, branch `main`.
- **Single Cloudflare Worker:** `globalpay-agency` (Astro + `@astrojs/cloudflare`).
  Cloudflare **Workers Builds** automatically builds and deploys every push to `main`
  (`npm run build`, then `npx wrangler deploy`). No manual or API upload is needed.
- **Single D1 database:** `globalpay_db` (binding `DB`). Migrations live in `migrations/`.
- **All four custom domains are declared in `wrangler.jsonc` and served by `globalpay-agency`:**
  - `globalpay.agency` and `www.globalpay.agency` — public website.
  - `wallet.globalpay.agency` — wallet app. `/` shows the wallet app home (same page as `/app/`),
    and wallet pages link the standalone manifest `/wallet.webmanifest` (scope `/`).
    Host routing lives in `src/middleware.js`.
  - `admin.globalpay.agency` — admin panel (stealth calculator console). Host routing lives in `src/middleware.js`.

## STRICT RULES

1. **Never create, modify, or deploy to a separate `globalpay-wallet` Worker**, and never use the
   `globalpay_wallet_db` database. The wallet hostname belongs to `globalpay-agency`.
2. **Never upload or deploy a Worker through the Cloudflare API, dashboard upload, or a local
   `wrangler deploy` outside `main`.** Commit and push to `main`; Workers Builds deploys it.
3. Never remove or rename any of the four custom domains in `wrangler.jsonc`.
4. Never change the Worker `name` (`globalpay-agency`) or the D1 database (`globalpay_db`).
5. Never put secrets in the repository. Secrets are Worker secrets on `globalpay-agency`.
6. Never add geo, IP, ASN or country blocks or challenge pages for visitors.
7. Do not change page URLs, titles, H1 wording, the footer address or the admin panel unless the owner asks.
8. Never force-push.

## Checks before pushing

```sh
npm ci
node tests/architecture.mjs
python3 tests/ledger-sql.py
node tests/wallet-qr.mjs
npm run build
GP_MOBILE_FIXTURE=1 node tests/ledger-worker.mjs
```

GitHub Actions (`.github/workflows/ci.yml`) runs the same checks on every push to `main`.

## Wallet home screen file

- The live wallet home screen at `wallet.globalpay.agency/` (and `/app/`) is rendered by
  **`src/pages/app/index.astro`** (service grid: `.gp-service` tiles, "আরও দেখুন" button).
  `src/pages/app/wallet.astro` is the signed-in wallet dashboard at `/app/wallet/`, NOT the home screen.
  Before editing any wallet screen, confirm which file renders it via `src/middleware.js`.
