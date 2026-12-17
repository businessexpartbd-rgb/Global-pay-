# Wallet console

The existing Astro Worker serves /app/console/ and /app/control. Game zone opens the six-dot puzzle. Choose six distinct dots in order. The first owner needs that pattern, a primary email, matching passwords (12–128 characters) and the server setup token. Subsequent sign-ins verify both the pattern and password. No public admin link. A session bypasses the puzzle until revocation or expiry. Cookies are host-only, HttpOnly, Secure, SameSite Strict, with a sliding 400-day limit refreshed on active dashboard use. Use a single canonical host. Revoke all sessions before retiring a device.

## Deployment

1. From the repo root apply the additive schema to globalpay_db with npx wrangler d1 migrations apply globalpay_db --remote after checking the pending migration list. If gp_limits is missing, the first rate-limited request bootstraps the same additive v1 migration in one D1 batch. Wrangler migration tracking remains separate.
2. Set GP_SETUP_TOKEN as a Worker secret on globalpay-agency using at least 32 random bytes from a password manager. Use it once over HTTPS and remove it from Worker secrets after enrollment. Do not store credentials in the repo, URLs, logs or plain variables.
3. Generate a P-256 ECDSA VAPID pair privately. Set GP_VAPID_JWK to the private JWK JSON (sign usage) as a Worker secret and GP_VAPID_PUBLIC to the matching uncompressed raw public point in base64url. Keep this pair stable. The included provisioning script pipes the pair directly to Wrangler, so use only for initial provisioning with node scripts/provision-wallet-push.mjs --initial-provision. On a supported device open /app/console/ and enable alerts. iOS users should open the installed Home Screen web app. Each deployment host must forward API POST bodies, Origin, Set-Cookie, Cookie, and /app/console/sw.js unchanged, with no API caching or request body logging. Never rewrite all paths to wallet HTML.
4. Test Profile → Demo guest login and simulated Add money, Cash out, Referral. These are anonymous demo events only. No funds, personal account details, real user identity, referral rewards or balance changes. Activity rows are append-only via SQLite triggers. Restrict direct D1 administrative access and plan retention for event growth.

Push is a wake-up signal with no private payload. Only the latest 20 active subscribed sessions receive wake-ups. Supported push hosts are FCM, Mozilla and Apple. Pending event cursors are per session. Devices can receive a combined count on reconnect; the full feed remains available independent of push permission. Delivery is best effort. Network loss, browser restrictions, expired subscriptions, or missing keys can delay alerts. Toggle alerts off and back on after a subscription expires. On a failed push, the dashboard also synchronizes on open, reconnect and while visible. Check Worker CPU budget for password hashing before enabling production access.

## Local checks

Run npm ci and npm run build. Use an empty disposable local D1 database and apply migrations/0001_wallet_console.sql with Wrangler --local. Start Wrangler dev --local --port 8792 using the generated server config and a new local GP_SETUP_TOKEN. Set LOCAL_TEST_TOKEN to that same local-only value and run node tests/wallet.mjs once. The test creates a disposable owner and exercises rate limits. With another empty local instance on port 8794, run tests/wallet-mobile.py with Python Playwright, Chromium and LOCAL_TEST_TOKEN. Never use production secrets in tests.

## Separate wallet ledger (migration 0003)

The demo remains isolated; its anonymous rows never become money. The new wallet uses
random account IDs and password login, 30-day revocable host-only sessions, an
append-only paired debit/credit journal in integer poisha, and a separate customer
and owner authorization path. The admin uses the existing owner console.
The wallet is intentionally **disabled by default**. Before enabling any real funds,
verify provider authorization and applicable requirements, review reconciliation and
security, and back up D1. A manual workflow is not a provider integration.

1. Check pending migrations and apply migration 0003 against the existing D1 binding:
   `npx wrangler d1 migrations list globalpay_db --remote`, then
   `npx wrangler d1 migrations apply globalpay_db --remote`.
2. Only when authorized to handle funds, configure Worker variable
   `GP_WALLET_MODE=manual` on the existing deployment (keep the same D1 and routes).
   Without that variable the real-wallet endpoints return unavailable.
3. On the wallet origin open `/app/console/` using the existing owner account.
   Configure verified, authorized receiving numbers for bKash, Nagad and Rocket
   and enable each individually. No receiving numbers are prefilled. Keep the
   wallet subdomain proxy forwarding /app/wallet/ and /app/control and never
   caching their responses.
4. Open `/app/wallet/` on the same host. Save the generated wallet ID and password.
   Users enter the payment reference and amount; the owner checks actual provider
   records, including destination, sender, amount and exact deposit reference,
   before approving. A screenshot or a submitted reference is not proof.
5. Internal transfers post atomically. External payments and recharges reserve
   funds. Claim an item once; only a successful claim permits an operator to
   initiate the external action in the provider's authorized interface. If the
   claim response is uncertain, reconcile first; never retry an external payout
   just because the browser disconnected. Confirm with actual provider settlement
   reference and exact amount only after verification. Refund a pending/processing
   request only after verifying that the provider did not debit or deliver it.
   No callbacks, automatic payments or fabricated success statuses exist.
6. Reconcile provider records to clearing account balances daily. The journal is
   append-only but privileged D1 administrators can alter the database; restrict
   direct access. Owner push alerts reuse existing configured keys and sessions;
   customer history refreshes while visible. Customer IDs are not verified
   identities, there is no automated recovery or KYC, and the existing console
   is single-owner only, not a multi-operator production authorization system.
   Do not enable live custody before addressing these operational requirements.
7. Local tests: `python3 tests/ledger-sql.py`. Build using `npm ci && npm run build`.
   Use a fresh disposable local D1 database with all migrations applied
   and local Wrangler port 8796; pass `GP_WALLET_MODE:manual` and a locally
   generated `GP_SETUP_TOKEN` as Wrangler --var values, then
   `LOCAL_TEST_TOKEN=<same local-only token> node tests/ledger-api.mjs`.
   Never use remote production credentials or databases for these tests.
