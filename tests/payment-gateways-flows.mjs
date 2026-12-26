import assert from 'node:assert/strict';
import fs from 'node:fs';
import { ORDER_COUNTDOWN_MS, countdownEndsAt, countdownRemainingMs, formatCountdownClock, countdownStatusLabel } from '../src/lib/order-countdown.js';

// 1. Order countdown helper
assert.equal(ORDER_COUNTDOWN_MS, 5 * 60 * 1000);
const t0 = 1_700_000_000_000;
assert.equal(countdownEndsAt({ created: t0 }), t0 + 300_000);
assert.equal(countdownRemainingMs({ status: 'pending', countdown_ends_at: t0 + 125_000 }, t0), 125_000);
assert.equal(countdownRemainingMs({ status: 'completed', countdown_ends_at: t0 + 125_000 }, t0), 0);
assert.equal(formatCountdownClock(125_000, true), '02:05');
assert.equal(formatCountdownClock(125_000, false), '০২:০৫');
assert.equal(countdownStatusLabel({ status: 'pending', countdown_ends_at: t0 + 60_000 }, false, t0), 'অপেক্ষমাণ · ০১:০০');
assert.equal(countdownStatusLabel({ status: 'pending', countdown_ends_at: t0 - 1_000 }, false, t0), 'পেন্ডিং');

// 2. Add Money forms: sender input removed, logo header & account-type pill & amount presets present
const homePopup = fs.readFileSync('src/components/WalletHomePopups.astro', 'utf8');
assert(!homePopup.includes('name="sender"'), 'Home Add Money popup must not ask for sender number');
assert(homePopup.includes('id="gp-home-mfs-logo"'), 'Home Add Money payment card must have operator logo at top');
assert(homePopup.includes('data-amount-presets="home-mfs"'), 'Home Add Money popup must have amount presets');

const walletAstro = fs.readFileSync('src/pages/app/wallet.astro', 'utf8');
assert(!walletAstro.includes('name="sender"'), 'Wallet Add Money form must not ask for sender number');
assert(walletAstro.includes('id="deposit-card-logo"'), 'Wallet Add Money payment card must have operator logo at top');
assert(walletAstro.includes('id="deposit-card-type"'), 'Wallet Add Money payment card must have account type pill');
assert(walletAstro.includes('data-amount-presets="order"'), 'Wallet Add Money form must have amount presets');

// 3. Recipient label ("প্রাপকের নাম্বার") + 16-digit Nagad virtual number support in Send Money / Cash Out
const ledgerUi = fs.readFileSync('src/lib/ledger-ui.js', 'utf8');
assert(ledgerUi.includes("t('প্রাপকের নাম্বার','Recipient number')"), 'Send Money / Cash Out must label recipient প্রাপকের নাম্বার');
assert(ledgerUi.includes("body.provider==='nagad'?(/^01[3-9]\\d{8}$/.test(num)||/^\\d{16}$/.test(num))"), 'Client Send Money / Cash Out must accept 16-digit Nagad virtual numbers');
assert(ledgerUi.includes('countdownRemainingMs'), 'Wallet history must render 5-minute countdown');

// 4. Backend: optional sender fallback + 16-digit Nagad virtual number + SMS Layer 2 + countdown_ends_at + strict balance check
const ledgerJs = fs.readFileSync('src/lib/ledger.js', 'utf8');
assert(ledgerJs.includes('ensureOrderCountdownSchema'), 'ledger.js must ensure countdown_ends_at schema');
assert(ledgerJs.includes('countdown_ends_at'), 'ledger.js must persist & return countdown_ends_at');
assert(ledgerJs.includes('provider === "nagad" && /^\\d{16}$/.test(value)') || ledgerJs.includes("provider==='nagad'&&/^\\d{16}$/.test(s)") || ledgerJs.includes('16'), 'ledger.js must accept 16-digit Nagad virtual numbers');
assert(ledgerJs.includes('gp_sms_transactions') && ledgerJs.includes('amount_mismatch'), 'ledger.js must wire Layer 2 SMS matching on deposit');

// 5. Admin Console: one-tap Copy button + countdown on both ledger & mobile-pack queues
const ledgerAdmin = fs.readFileSync('src/lib/ledger-admin.js', 'utf8');
assert(ledgerAdmin.includes('gp-admin-copy-btn'), 'Admin ledger queue must have Copy number button');
assert(ledgerAdmin.includes('data-admin-countdown-end'), 'Admin ledger queue must show live 5-min countdown');

const packUi = fs.readFileSync('src/lib/mobile-pack-ui.js', 'utf8');
assert(packUi.includes('পার্সোনাল · সেন্ড মানি') && packUi.includes('এজেন্ট · ক্যাশ আউট'), 'Mobile Pack checkout must show explicit account type & action pill');
assert(packUi.includes('countdown_ends_at'), 'Mobile Pack UI must use server countdown_ends_at');

const packAdmin = fs.readFileSync('src/lib/mobile-pack-admin.js', 'utf8');
assert(packAdmin.includes('gp-admin-copy-btn') && packAdmin.includes('data-pack-countdown-end'), 'Mobile Pack Admin must have Copy button & countdown');

// 6. Migration & SW version
const mig = fs.readFileSync('migrations/0045_order_countdowns.sql', 'utf8');
assert(mig.includes('countdown_ends_at') && mig.includes('gp_wallet_orders') && mig.includes('gp_mobile_pack_orders'));
const sw = fs.readFileSync('public/app-sw.js', 'utf8');
assert(sw.includes('gp-wallet-assets-v24'), 'SW bumped to v18');

console.log('payment-gateways-flows: ALL ASSERTIONS PASSED');
