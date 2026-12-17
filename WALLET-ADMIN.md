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

## Phone verification and passkeys (migration 0004)

Apply the new additive migration to the existing D1 database before onboarding:
`npx wrangler d1 migrations list globalpay_db --remote` and
`npx wrangler d1 migrations apply globalpay_db --remote`.
Existing wallet IDs/passwords and monetary balances remain unchanged. Users can
sign in with their original ID and verify/link a mobile number without creating
a replacement wallet. New unverified wallet registration is blocked.

For real SMS delivery, create a Twilio Verify service that can send to the
intended Bangladeshi numbers. Set the following **Worker secrets** privately
in the Cloudflare dashboard (never commit or paste the values in chat):

- GP_VERIFY_ACCOUNT_SID: Twilio account SID
- GP_VERIFY_AUTH_TOKEN: corresponding Twilio auth token
- GP_VERIFY_SERVICE_SID: Verify service SID

Use an authorized account with the relevant geographic SMS permissions and
service limits. Verify service must send SMS and accept the OTP check API.
Without valid settings, registration fails closed and does not claim an OTP
was sent. The Worker sends the mobile number and code only to Verify, rate-limits
requests and checks, and consumes an approved verification once in D1. The
test suite mocks provider responses in the local emulator only; it never sends SMS.

Passkeys use WebAuthn with user verification required and discoverable credentials.
They are scoped to the exact HTTPS browser hostname (wallet.globalpay.agency,
globalpay.agency or www.globalpay.agency). The wallet proxy must preserve
the original Origin and same-origin cookies. Register from account security using
your password after verifying your mobile. Device fingerprints/facial images
never reach the server; a supported device may use its PIN instead. Old browsers
can continue with a password. Passkeys can be removed after password confirmation.
The name and phone check verifies mobile ownership, not official identity/e-KYC.
Keep existing live-money activation safeguards; review the applicable identity
requirements independently before accepting funds. Do not publish credentials.

Tests: npm ci; npm run build; python3 tests/ledger-sql.py; node tests/ledger-worker.mjs.
The local Worker suite checks OTP rejection, confirmed signup, duplicate phone
and replay rejection, password login, cryptographic WebAuthn with a synthetic key,
and the previous monetary invariants. Live SMS, physical device authentication,
and remote migrations require separate deployment verification.

### Wallet human verification (Cloudflare Turnstile)
Create a **Managed** Turnstile widget in the Cloudflare dashboard for
`wallet.globalpay.agency` (and `globalpay.agency` / `www.globalpay.agency` if serving the wallet there).
On the **globalpay-agency** Worker (the Astro origin), set the public text variable
`GP_TURNSTILE_SITE_KEY` and the encrypted secret `GP_TURNSTILE_SECRET_KEY`.
Do not put the secret in GitHub source or frontend JavaScript. Preserve these bindings on redeploy.
The wallet proxy must forward the Origin header and allow the wallet page's CSP for
`challenges.cloudflare.com`. No additional database migration is needed.
Password signup, password login (including legacy ID), and password reset
fail closed until verified through Siteverify. Passkey login is unchanged.
Passwords accept 8–128 characters without composition requirements.

### Signed-in dashboard and announcement images

Apply migration `0006_wallet_dashboard.sql` to the existing D1 database before
deploying the dashboard change. For the existing Worker configuration:
`npx wrangler d1 migrations apply globalpay_db --remote`.
No additional binding is required. The authenticated customer's editable display
name is separate from the verified profile name. Static compressed WebP avatars
are private to the authenticated wallet; banner images are visible to signed-in
wallets. The owner console's **Wallet banner slider** supports five numbered
slots, replacement and removal. Source JPG/PNG/WebP images are converted in
browser, stripped of metadata and size-limited; only the resulting bounded WebP
is stored in D1. History uses the actual ledger and a sequence cursor.
Unsupported payment services remain explicitly unavailable. The balance display
conceals after five seconds or when leaving the tab; no balance cache is stored.

### Provider types, ten promotional banners and QR wallet transfer

Apply migration `0007_wallet_qr_channels.sql` after the earlier migrations:
`npx wrangler d1 migrations apply globalpay_db --remote`.
Existing payment numbers are preserved but not offered for new deposits until
the owner explicitly sets **Personal** or **Agent** and enables the number.
The account type is recorded with new deposit orders; old transactions are
unchanged. External payout/recharge remains pending/reserved until confirmed
by the owner using actual provider records. The banner manager now supports
ten slots, a three-second loop, reduced-motion preferences and bounded WebP
uploads. Published promotional images may also appear on the public app.
QRs encode only `globalpay:wallet:v1:<wallet UUID>` (or a manually pasted
UUID). Camera frames and uploaded QR images are processed locally, not sent
to third parties. Internal transfers resolve the registered recipient, show
their name and actual phone-verification status, require password confirmation,
and post atomically using the existing journal and nonce. Receipt retrieval is
restricted to the sender/recipient; the owner's existing ledger lists transfers.
This is not an external bKash/Nagad/Rocket QR-payment integration.

Vendored QR code uses jsQR (Apache-2.0, source blob
99ea9df26907009e5553233ffe03c529c1521739) and qrcode-generator (MIT,
source blob df13f829bf41f36b82f0ed85751ed3b4c39cfeb8), with an ES module
wrapper and the respective licenses in src/vendor. Both libraries load on
demand, with no third-party network calls for scanning.

### Unified signed-in home and QR navigation

An active, unexpired wallet session visiting the public app home is redirected
to the authenticated wallet home (private, no-store). The displayed name and
avatar open Profile directly; the balance button independently reveals the
server-provided balance for five seconds. Profile edits continue to use the
existing authenticated display customization API. The fixed five-item
navigation centers QR scan; the home and Offers views reuse the existing
admin-managed banner component.

The camera and image reader recognize an EMV merchant-presented BD QR envelope
with a valid CRC. This is format detection only, not merchant authentication.
No merchant QR is routed into the internal wallet transfer or external payout
queue. The existing number-based external requests remain manually settled
with admin records. Actual interoperable QR payments/receipts require a
connected issuer/acquirer or supported payment-provider integration; the
Global Pay UUID receive QR is internal-only. No new database migration.
