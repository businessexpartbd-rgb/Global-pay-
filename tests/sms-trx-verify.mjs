import { registerHooks } from 'node:module';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
registerHooks({
  load(url, context, nextLoad) {
    if (url.includes('.sql?raw')) {
      const text = fs.readFileSync(fileURLToPath(url.split('?')[0]), 'utf8');
      return { format: 'module', shortCircuit: true, source: 'export default ' + JSON.stringify(text) + ';' };
    }
    return nextLoad(url, context);
  },
});
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { validateTrx, normalizeTrx } from '../src/lib/trx-validate.js';
import { parseSmsPayload } from '../src/lib/sms-parser.js';
import {
  ensureSmsSchema,
  ingestSms,
  recordTrxFailure,
  resetTrxFailure,
  checkCrossOrderDuplicate,
  smsVerifyAdmin,
} from '../src/lib/sms-verify.js';
const { mobilePackCustomer } = await import('../src/lib/mobile-packs.js');

const read = (p) => fs.readFileSync(p, 'utf8');

// Helper wrapper to adapt node:sqlite DatabaseSync to D1-like prepare/bind/first/all/run/batch API.
function wrapD1(rawDb) {
  const prep = (query) => {
    const stmt = rawDb.prepare(query);
    const makeBound = (args) => ({
      async first() { return stmt.get(...args) ?? null; },
      async all() { return { results: stmt.all(...args) }; },
      async run() {
        const info = stmt.run(...args);
        return { success: true, meta: { changes: Number(info.changes || 0) } };
      },
      _exec() { return stmt.run(...args); },
    });
    return {
      bind(...args) { return makeBound(args); },
      first() { return makeBound([]).first(); },
      all() { return makeBound([]).all(); },
      run() { return makeBound([]).run(); },
      _exec() { return makeBound([])._exec(); },
    };
  };
  return {
    prepare: prep,
    async batch(stmts) {
      const out = [];
      for (const s of stmts) out.push(await s.run());
      return out;
    },
  };
}

// ============================================================
// 1. Layer 1 — Strict Per-Provider TrxID Validation
// ============================================================
assert.equal(normalizeTrx('  de23p0yc09  '), 'DE23P0YC09');

// Reject junk, short, words, repeats, sequences, spaces/symbols
for (const bad of ['', '   ', 'IITRD', 'TEST123456', 'FAKE998877', 'DEMO123456', 'ADMIN99887', 'QWERTY1234', 'ASDFGH1234', 'DE23-P0YC0', 'DE23 P0YC0', 'AAAAAAAAAA', '1111111111', '1234567890', '0987654321', 'ABCDEFGHIJ', 'AABBBBBAAA', 'ABABABABAB']) {
  assert.equal(validateTrx(bad, 'bkash').ok, false, 'bKash should reject: ' + bad);
}
assert.equal(validateTrx('9876543210', 'bkash').ok, false, 'bKash must contain letter + digit');
assert.equal(validateTrx('ABCDEFGHJK', 'bkash').ok, false, 'bKash must contain digit');
assert.equal(validateTrx('DE23P0YC0', 'bkash').ok, false, 'bKash 9 chars rejected');
assert.equal(validateTrx('DE23P0YC091', 'bkash').ok, false, 'bKash 11 chars rejected');
assert.equal(validateTrx('DE23P0YC09', 'bkash').ok, true, 'Real bKash TrxID accepted');
assert.equal(validateTrx('BIK7A8G9XZ', 'bkash').ok, true, 'Real bKash TrxID 2 accepted');

assert.equal(validateTrx('72AB3CD4', 'nagad').ok, true, 'Real Nagad 8-char TxnID accepted');
assert.equal(validateTrx('72AB3CD', 'nagad').ok, false, 'Nagad 7-char rejected');
assert.equal(validateTrx('12345678', 'nagad').ok, false, 'Nagad pure sequence rejected');
assert.equal(validateTrx('98765432', 'nagad').ok, false, 'Nagad descending sequence rejected');

assert.equal(validateTrx('4829103847', 'rocket').ok, true, 'Real Rocket 10-digit pure numeric TxnId accepted');
assert.equal(validateTrx('48291038', 'rocket').ok, true, 'Real Rocket 8-digit TxnId accepted');
assert.equal(validateTrx('1234567890', 'rocket').ok, false, 'Rocket sequential digits rejected');
assert.equal(validateTrx('4444455555', 'rocket').ok, false, 'Rocket 5+ repeats / <3 distinct rejected');

assert.equal(validateTrx('UP72K9M4X8Q2', 'upay').ok, true, 'Real Upay TrxID accepted');
assert.equal(validateTrx('IITRD', 'upay').ok, false, 'Upay IITRD rejected');

// ============================================================
// 2. Layer 2 — SMS Parser (all 4 providers + anti-outgoing)
// ============================================================
{
  const bk = parseSmsPayload({
    from: 'bKash',
    text: 'You have received Tk 550.00 from 01712345678. Fee Tk 0.00. Balance Tk 12,450.00. TrxID DE23P0YC09 at 24/12/2026 04:40',
  });
  assert.equal(bk.ok, true);
  assert.equal(bk.data.provider, 'bkash');
  assert.equal(bk.data.trx, 'DE23P0YC09');
  assert.equal(bk.data.amount, 55000);
  assert.equal(bk.data.sender, '01712345678');

  const ng = parseSmsPayload({
    from: 'NAGAD',
    text: 'Money Received. Amount: Tk 550.00 Sender: 01712345678 Ref: N/A TxnID: 72AB3CD4 Balance: Tk 2,500.00 24/12/2026 04:40',
  });
  assert.equal(ng.ok, true);
  assert.equal(ng.data.provider, 'nagad');
  assert.equal(ng.data.trx, '72AB3CD4');
  assert.equal(ng.data.amount, 55000);

  const rk = parseSmsPayload({
    from: '16216',
    text: 'Tk550.00 received from 018123456781. TxnId: 4829103847. Balance: Tk 1,234.56.',
  });
  assert.equal(rk.ok, true);
  assert.equal(rk.data.provider, 'rocket');
  assert.equal(rk.data.trx, '4829103847');
  assert.equal(rk.data.amount, 55000);

  const up = parseSmsPayload({
    from: 'upay',
    text: 'You have received Tk 550.00 from 01712345678. TrxID 12AB34CD56. Balance Tk 900.00.',
  });
  assert.equal(up.ok, true);
  assert.equal(up.data.provider, 'upay');
  assert.equal(up.data.trx, '12AB34CD56');
  assert.equal(up.data.amount, 55000);

  // Outgoing, OTP, promo must be ignored!
  const outSend = parseSmsPayload({
    from: 'bKash',
    text: 'Send Money Tk 550.00 to 01712345678 successful. Fee Tk 5.00. TrxID DE23P0YC99',
  });
  assert.equal(outSend.ok, false);
  assert.equal(outSend.ignored, true);

  const outCash = parseSmsPayload({
    from: 'bKash',
    text: 'Cash Out Tk 550.00 to 01712345678 successful. TrxID DE23P0YC88',
  });
  assert.equal(outCash.ok, false);
  assert.equal(outCash.ignored, true);

  const otp = parseSmsPayload({
    from: 'bKash',
    text: 'Your bKash verification code is 492817. Never share your OTP.',
  });
  assert.equal(otp.ok, false);
  assert.equal(otp.ignored, true);

  // Structured JSON mode
  const struct = parseSmsPayload({
    provider: 'bkash',
    trx_id: 'BIK7A8G9XZ',
    amount: 99,
    sender: '+8801712345678',
  });
  assert.equal(struct.ok, true);
  assert.equal(struct.data.amount, 9900);
  assert.equal(struct.data.sender, '01712345678');
}

// ============================================================
// 3. Full D1 Integration: Webhook, Matching, Atomic Claim, 3-Strike, Cross-Order Dup, Admin
// ============================================================
const rawDb = new DatabaseSync(':memory:');
rawDb.exec("CREATE TABLE gp_wallet_orders (id TEXT PRIMARY KEY, kind TEXT, provider TEXT, trx TEXT, status TEXT DEFAULT 'pending')");
rawDb.exec("CREATE TABLE gp_sessions (hash TEXT PRIMARY KEY, expires INTEGER NOT NULL)");
rawDb.exec("CREATE TABLE gp_admin_notifications (id INTEGER PRIMARY KEY AUTOINCREMENT, created INTEGER, kind TEXT, title TEXT, detail TEXT, amount INTEGER, actor TEXT)");
rawDb.exec("CREATE TABLE gp_wallet_channel_entries (id TEXT PRIMARY KEY, provider TEXT, destination TEXT, enabled INTEGER, changed INTEGER, account_type TEXT)");
rawDb.exec("INSERT INTO gp_wallet_channel_entries VALUES ('c-bkash','bkash','01345120369',1,0,'personal'),('c-nagad','nagad','01745926249',1,0,'personal')");
rawDb.exec(read('migrations/0034_mobile_pack_orders.sql').replaceAll('-- statement', ''));
rawDb.exec(read('migrations/0035_wallet_push_offers.sql').replaceAll('-- statement', ''));
rawDb.exec(read('migrations/0036_mobile_pack_catalog.sql').replaceAll('-- statement', ''));
rawDb.exec(read('migrations/0037_sms_trx_verification.sql').replaceAll('-- statement', ''));
rawDb.exec("INSERT OR IGNORE INTO gp_mobile_pack_config(pack,channel) VALUES ('gb-100','c-bkash')");
rawDb.exec("INSERT INTO gp_sessions(hash,expires) VALUES ('admin-hash', 9999999999999)");

const db = wrapD1(rawDb);
const sql = (q, ...args) => db.prepare(q).bind(...args);
const reply = (status, body = {}) => ({ status, body });
const limited = async () => false;
const now = Date.now();

await ensureSmsSchema(db);

// Admin generates webhook secret (returned once, only hash stored in D1)
const rotRes = await smsVerifyAdmin({ b: { action: 'ledger-sms-secret-rotate' }, db, sql, now, reply, hash: 'admin-hash' });
assert.equal(rotRes.status, 200);
assert.ok(rotRes.body.secret && rotRes.body.secret.length === 64);
const webhookSecret = rotRes.body.secret;
const dbSettings = rawDb.prepare('SELECT enforce_mode, secret_hash, secret_hint FROM gp_sms_settings WHERE id=1').get();
assert.equal(dbSettings.enforce_mode, 'off', 'Strict mode defaults to off');
assert.notEqual(dbSettings.secret_hash, webhookSecret, 'Plaintext secret never stored in D1');
assert.equal(dbSettings.secret_hint, '••••' + webhookSecret.slice(-4));

// Webhook auth checks
assert.equal((await ingestSms({ db, env: {}, payload: {}, secret: '', now })).status, 401);
assert.equal((await ingestSms({ db, env: {}, payload: {}, secret: 'wrong-secret-0000000000', now })).status, 401);

// Valid incoming SMS ingest + idempotent duplicate + ignored outgoing
const ing1 = await ingestSms({
  db, env: {}, secret: webhookSecret, now,
  payload: { from: 'bKash', text: 'You have received Tk 99.00 from 01711112222. Fee Tk 0.00. Balance Tk 5,000.00. TrxID DE23P0YC09 at 24/12/2026 04:40' },
});
assert.equal(ing1.status, 200);
assert.equal(ing1.body.ok, true);
assert.equal(ing1.body.duplicate, false);
assert.equal(ing1.body.amount, 9900);

const ingDup = await ingestSms({
  db, env: {}, secret: webhookSecret, now,
  payload: { from: 'bKash', text: 'You have received Tk 99.00 from 01711112222. Fee Tk 0.00. Balance Tk 5,000.00. TrxID DE23P0YC09 at 24/12/2026 04:40' },
});
assert.equal(ingDup.status, 200);
assert.equal(ingDup.body.duplicate, true);

const ingOut = await ingestSms({
  db, env: {}, secret: webhookSecret, now,
  payload: { from: 'bKash', text: 'Send Money Tk 99.00 to 01711112222 successful. TrxID DE23P0YC77' },
});
assert.equal(ingOut.status, 200);
assert.equal(ingOut.body.ignored, true);

// Ingest a wrong-amount SMS for mismatch test
await ingestSms({
  db, env: {}, secret: webhookSecret, now,
  payload: { from: 'bKash', text: 'You have received Tk 50.00 from 01711112222. Fee Tk 0.00. Balance Tk 5,050.00. TrxID BK9M4X2P8Q at 24/12/2026 04:41' },
});

// Create a mobile pack checkout order (gb-100 = ৳99 = 9900 paisa)
const co = await mobilePackCustomer({
  b: { action: 'wallet-mobile-pack-checkout', pack: 'gb-100', network: 'gp', phone: '01712345678' },
  db, sql, uid: 'user-1', now, reply, limited,
});
assert.equal(co.status, 200);
const orderId = co.body.order.id;
assert.equal(co.body.order.amount, 9900);

// 3-strike non-blocking warning test!
const f1 = await mobilePackCustomer({ b: { action: 'wallet-mobile-pack-submit', id: orderId, trx: 'IITRD' }, db, sql, uid: 'user-1', now, reply, limited });
assert.equal(f1.status, 400);
assert.equal(f1.body.fail_count, 1);
assert.equal(f1.body.warned, false);

const f2 = await mobilePackCustomer({ b: { action: 'wallet-mobile-pack-submit', id: orderId, trx: 'FAKE123456' }, db, sql, uid: 'user-1', now, reply, limited });
assert.equal(f2.status, 400);
assert.equal(f2.body.fail_count, 2);
assert.equal(f2.body.warned, false);

let notifCount = rawDb.prepare("SELECT count(*) AS n FROM gp_wallet_notifications WHERE uid='user-1'").get().n;
assert.equal(notifCount, 0, 'No warning notification before 3rd consecutive failure');

// 3rd failure triggers warning notification, STILL does NOT block!
const f3 = await mobilePackCustomer({ b: { action: 'wallet-mobile-pack-submit', id: orderId, trx: '1234567890' }, db, sql, uid: 'user-1', now, reply, limited });
assert.equal(f3.status, 400);
assert.equal(f3.body.fail_count, 3);
assert.equal(f3.body.warned, true);
notifCount = rawDb.prepare("SELECT count(*) AS n FROM gp_wallet_notifications WHERE uid='user-1' AND section='mobile'").get().n;
assert.equal(notifCount, 1, '3rd failure creates non-blocking warning notification in mobile section');

// Amount mismatch SMS returns 409
const mis = await mobilePackCustomer({ b: { action: 'wallet-mobile-pack-submit', id: orderId, trx: 'BK9M4X2P8Q' }, db, sql, uid: 'user-1', now, reply, limited });
assert.equal(mis.status, 409);
assert.equal(mis.body.code, 'amount_mismatch');

// User is NOT blocked! 5th attempt with real matching SMS succeeds & resets fail_count to 0!
const okSub = await mobilePackCustomer({ b: { action: 'wallet-mobile-pack-submit', id: orderId, trx: 'DE23P0YC09' }, db, sql, uid: 'user-1', now, reply, limited });
assert.equal(okSub.status, 200);
assert.equal(okSub.body.sms_verified, true);
assert.equal(okSub.body.order.sms_verified, 1);
const resetRow = rawDb.prepare("SELECT fail_count FROM gp_trx_fail_counts WHERE uid='user-1' AND pack='gb-100'").get();
assert.equal(resetRow.fail_count, 0, 'Valid submit resets fail counter to 0');

// Double-spend reuse of DE23P0YC09 on another user's order returns 409 payment_used
const co2 = await mobilePackCustomer({
  b: { action: 'wallet-mobile-pack-checkout', pack: 'gb-100', network: 'gp', phone: '01799998888' },
  db, sql, uid: 'user-2', now, reply, limited,
});
const reuse = await mobilePackCustomer({ b: { action: 'wallet-mobile-pack-submit', id: co2.body.order.id, trx: 'DE23P0YC09' }, db, sql, uid: 'user-2', now, reply, limited });
assert.equal(reuse.status, 409);
assert.equal(reuse.body.code, 'payment_used');

// Cross-order duplicate against gp_wallet_orders
rawDb.prepare("INSERT INTO gp_wallet_orders(id,kind,provider,trx,status) VALUES('w1','deposit','bkash','BK8W3Q7N2M','pending')").run();
assert.equal(await checkCrossOrderDuplicate({ sql, trx: 'BK8W3Q7N2M' }), true);
const dupWallet = await mobilePackCustomer({ b: { action: 'wallet-mobile-pack-submit', id: co2.body.order.id, trx: 'BK8W3Q7N2M' }, db, sql, uid: 'user-2', now, reply, limited });
assert.equal(dupWallet.status, 409);
assert.equal(dupWallet.body.code, 'payment_used');

// Strict mode ON rejects unmatched valid TrxID with 422 sms_not_found
const togOn = await smsVerifyAdmin({ b: { action: 'ledger-sms-toggle', enforce_mode: 'strict' }, db, sql, now, reply, hash: 'admin-hash' });
assert.equal(togOn.body.enforce_mode, 'strict');
const strictMiss = await mobilePackCustomer({ b: { action: 'wallet-mobile-pack-submit', id: co2.body.order.id, trx: 'BK6H9R3V5N' }, db, sql, uid: 'user-2', now, reply, limited });
assert.equal(strictMiss.status, 422);
assert.equal(strictMiss.body.code, 'sms_not_found');

// Strict mode OFF accepts unmatched valid TrxID into manual queue (sms_verified: false)
await smsVerifyAdmin({ b: { action: 'ledger-sms-toggle', enforce_mode: 'off' }, db, sql, now, reply, hash: 'admin-hash' });
const offOk = await mobilePackCustomer({ b: { action: 'wallet-mobile-pack-submit', id: co2.body.order.id, trx: 'BK6H9R3V5N' }, db, sql, uid: 'user-2', now, reply, limited });
assert.equal(offOk.status, 200);
assert.equal(offOk.body.sms_verified, false);

// Admin test SMS & clear tests
const tSms = await smsVerifyAdmin({ b: { action: 'ledger-sms-test', provider: 'nagad' }, db, sql, now, reply, hash: 'admin-hash' });
assert.equal(tSms.status, 200);
assert.equal(tSms.body.sample.is_test, 1);
const stBefore = await smsVerifyAdmin({ b: { action: 'ledger-sms-status' }, db, sql, now, reply, hash: 'admin-hash' });
assert.equal(stBefore.body.test_count, 1);
assert.ok(stBefore.body.real_count >= 2);
await smsVerifyAdmin({ b: { action: 'ledger-sms-clear-tests' }, db, sql, now, reply, hash: 'admin-hash' });
const stAfter = await smsVerifyAdmin({ b: { action: 'ledger-sms-status' }, db, sql, now, reply, hash: 'admin-hash' });
assert.equal(stAfter.body.test_count, 0);

// ============================================================
// 4. UI & Admin Panel Markup / CSS Guards
// ============================================================
const walletHtml = read('src/pages/app/wallet.astro');
const consoleHtml = read('src/pages/app/console.astro');
const packAdminJs = read('src/lib/mobile-pack-admin.js');
assert.ok(walletHtml.includes('@keyframes gp-trx-shake'), 'Shake keyframes present');
assert.ok(walletHtml.includes('prefers-reduced-motion'), 'Reduced motion guard present');
assert.ok(walletHtml.includes('recharge-pack-trx-notice'), 'Notice box present');
assert.ok(walletHtml.includes('পরপর ৩ বার ভুল TrxID দিলে'), 'Bengali 3-strike notice present');
assert.ok(consoleHtml.includes('id="sms-verify-admin"'), 'SMS verify admin section present');
assert.ok(consoleHtml.includes('/api/sms-verify/ingest'), 'Webhook URL shown in Admin');
assert.ok(packAdminJs.includes('SMS ভেরিফায়েড') && packAdminJs.includes('ম্যানুয়াল চেক'), 'Admin pack order SMS badge present');

console.log('Layer 1 + Layer 2 SMS TrxID Auto-Verification & non-blocking 3-strike tests passed!');
