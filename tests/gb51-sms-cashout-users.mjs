// GB-51: Smart Layer 2 SMS (real TrxID 76JPWW7W never blocked when SMS inbox empty),
// Pending Cash Out / Send Money + Congratulatory Confirmation Notices + Upgraded Admin User List.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { validateTrx } from '../src/lib/trx-validate.js';
import { parseSmsPayload } from '../src/lib/sms-parser.js';
import { ensureSmsSchema, ingestSms, sha256Hex } from '../src/lib/sms-verify.js';
import { manualAdmin } from '../src/lib/manual-credit.js';
import { saveRejectNotice, adminRejectNotices } from '../src/lib/reject-notices.js';

const read = (p) => fs.readFileSync(p, 'utf8');

// ---- 1. Static UI, Backend & SW v23 checks ----
assert.ok(read('public/app-sw.js').includes("gp-wallet-assets-v26"), 'SW bumped to v23');
assert.ok(read('src/components/WalletHomePopups.astro').includes('.gp-amount-presets'), 'Home Add Money popup has pill CSS');
assert.ok(read('src/lib/wallet-home-popups.js').includes('const isTrxErr'), 'Home Add Money popup avoids duplicate TrxID error text');
assert.ok(read('src/lib/ledger-admin.js').includes('arbCopyRow') && read('src/lib/ledger-admin.js').includes('নম্বর কপি'), 'Admin ledger cards have 1-tap নম্বর কপি');
assert.ok(read('src/lib/ledger-admin.js').includes('SMS অটো-ভেরিফায়েড ✓') && read('src/lib/ledger-admin.js').includes('SMS পাওয়া যায়নি'), 'Admin deposit cards show SMS match badge');
assert.ok(read('src/lib/console.js').includes('gp-user-card') && read('src/lib/console.js').includes('নম্বর কপি') && read('src/lib/console.js').includes('rich:true'), 'Admin User List & Live Notifications have নম্বর কপি and linked orders');
assert.ok(read('src/lib/reject-notice-wallet.js').includes('congrats-notice-board'), 'Wallet renders Congratulatory Confirmation Notice Board');

const ledgerSrc = read('src/lib/ledger.js');
assert.ok(!ledgerSrc.includes("return reply(422,{code:'sms_not_found'})"), 'ledger.js must NEVER hard-block valid TrxID with 422 sms_not_found');
assert.ok(ledgerSrc.includes('অভিনন্দন! আপনার ৳'), 'ledger.js must send warm Bengali অভিনন্দন! notice on approve/settle');
const mpSrc = read('src/lib/mobile-packs.js');
assert.ok(!mpSrc.includes("code:'sms_not_found'"), 'mobile-packs.js must NEVER hard-block valid TrxID with 422 sms_not_found');
assert.ok(mpSrc.includes('অভিনন্দন! আপনার ৳'), 'mobile-packs.js must send অভিনন্দন! notice on complete');
assert.ok(read('src/lib/auto-recharge.js').includes('অভিনন্দন! আপনার ৳'), 'auto-recharge.js must send অভিনন্দন! notice on approve');

// ---- 2. Layer 1 TrxID validation + Nagad SMS parser (real 76JPWW7W ৳10 + fake blockers) ----
assert.equal(validateTrx('76JPWW7W', 'nagad').ok, true, 'Real 8-char Nagad TrxID 76JPWW7W must pass');
assert.equal(validateTrx('11111111', 'nagad').ok, false, 'Repeated digits must fail');
assert.equal(validateTrx('TEST1234', 'nagad').ok, false, 'Dummy TEST1234 must fail');
assert.equal(validateTrx('ABCDEFGH', 'nagad').ok, false, 'Sequence ABCDEFGH must fail');

const pEn = parseSmsPayload({ from: 'NAGAD', text: 'Money Received. Amount: Tk 10.00 Sender: 01612392088 Ref: N/A TxnID: 76JPWW7W Balance: Tk 100.00 27/12/2026 00:07' });
assert.equal(pEn.ok, true);
assert.equal(pEn.data.trx, '76JPWW7W');
assert.equal(pEn.data.amount, 1000);

const pBn = parseSmsPayload({ from: 'NAGAD', text: 'ক্যাশ ইন সফল। পরিমাণ: ৳১০.০০ প্রেরক: 01612392088 ট্রানজ্যাকশন আইডি: 76JPWW7W' });
assert.equal(pBn.ok, true);
assert.equal(pBn.data.trx, '76JPWW7W');
assert.equal(pBn.data.amount, 1000);

// ---- 3. D1 SQLite test for SMS ingest + Pending Cash Out trigger + Upgraded Admin User List (rich:true) + Reject Notice ----
const raw = new DatabaseSync(':memory:');
const wrap = (q, args = []) => ({
  bind(...a) { return wrap(q, a); },
  async first() { return raw.prepare(q).get(...args) ?? null; },
  async all() { return { results: raw.prepare(q).all(...args) }; },
  async run() { const r = raw.prepare(q).run(...args); return { meta: { changes: r.changes } }; },
});
const db = {
  prepare(q) { return wrap(q); },
  async batch(stmts) { const out = []; for (const st of stmts) out.push(await st.run()); return out; },
};
const sql = (q, ...a) => db.prepare(q).bind(...a);
const reply = (status, body = {}) => ({ status, body });
const limited = async () => false;
const now = Date.now();

raw.exec(read('migrations/0001_wallet_console.sql'));
raw.exec(read('migrations/0003_wallet_ledger.sql'));
raw.exec('CREATE TABLE IF NOT EXISTS gp_wallet_profiles (uid TEXT PRIMARY KEY, name TEXT NOT NULL, phone TEXT NOT NULL, created INTEGER NOT NULL, updated INTEGER NOT NULL)');
raw.exec('CREATE TABLE IF NOT EXISTS gp_manual_credits (id TEXT PRIMARY KEY, uid TEXT NOT NULL, amount INTEGER NOT NULL, status TEXT NOT NULL, note TEXT, created INTEGER NOT NULL, reviewed INTEGER)');
raw.exec('CREATE TABLE IF NOT EXISTS gp_manual_postings (id INTEGER PRIMARY KEY AUTOINCREMENT, credit_id TEXT, uid TEXT NOT NULL, debit TEXT NOT NULL, credit TEXT NOT NULL, amount INTEGER NOT NULL, created INTEGER NOT NULL)');
raw.exec('CREATE TABLE IF NOT EXISTS gp_wallet_international_banks (id TEXT PRIMARY KEY, bank_name TEXT, country TEXT)');
raw.exec('CREATE TABLE IF NOT EXISTS gp_wallet_banners (id TEXT PRIMARY KEY, title TEXT)');
raw.exec('ALTER TABLE gp_wallet_orders ADD COLUMN fee INTEGER NOT NULL DEFAULT 0');
raw.exec('ALTER TABLE gp_wallet_orders ADD COLUMN destination_type TEXT NOT NULL DEFAULT ""');
raw.exec('DROP TRIGGER IF EXISTS gp_wallet_on_order');
raw.exec("CREATE TRIGGER gp_wallet_post_order AFTER INSERT ON gp_wallet_orders BEGIN INSERT INTO gp_wallet_journal(order_id,phase,debit,credit,amount,created) SELECT NEW.id,'hold','user:'||NEW.uid,'clearing:'||NEW.provider,NEW.amount+NEW.fee,NEW.created WHERE NEW.kind IN ('external','recharge'); END");
raw.exec('CREATE TABLE IF NOT EXISTS gp_wallet_payout_meta (order_id TEXT PRIMARY KEY, flow TEXT NOT NULL, account_type TEXT NOT NULL, created INTEGER NOT NULL)');
raw.exec('ALTER TABLE gp_wallet_orders ADD COLUMN countdown_ends_at INTEGER');
raw.exec('DROP VIEW IF EXISTS gp_wallet_order_state');
raw.exec("CREATE VIEW gp_wallet_order_state AS SELECT o.*, CASE WHEN o.kind='internal' THEN 'completed' WHEN a.action='approve' OR a.action='settle' THEN 'completed' WHEN a.action='reject' THEN 'rejected' WHEN a.action='refund' THEN 'refunded' WHEN a.action='claim' THEN 'processing' ELSE 'pending' END AS status FROM gp_wallet_orders o LEFT JOIN gp_wallet_actions a ON a.seq=(SELECT max(seq) FROM gp_wallet_actions WHERE order_id=o.id)");
raw.exec('CREATE TABLE IF NOT EXISTS gp_wallet_display (uid TEXT PRIMARY KEY, display_name TEXT, avatar TEXT)');
raw.exec('CREATE TABLE IF NOT EXISTS gp_wallet_recovery_emails (uid TEXT PRIMARY KEY, email TEXT)');
raw.exec('CREATE TABLE IF NOT EXISTS gp_wallet_referrals (uid TEXT PRIMARY KEY, code TEXT)');
await ensureSmsSchema(db);

const uid = '51b875c0-e9af-4be9-aed5-e1b0e553a1ac';
raw.prepare('INSERT INTO gp_wallet_users(id,salt,verifier,created) VALUES(?,?,?,?)').run(uid, 's', 'v', now);
raw.prepare('INSERT INTO gp_wallet_profiles(uid,name,phone,created,updated) VALUES(?,?,?,?,?)').run(uid, 'Hannan', '+8801612392088', now, now);
raw.prepare("INSERT INTO gp_wallet_channels(provider,destination,enabled,changed) VALUES('nagad','01700000000',1,?)").run(now);

// Seed approved deposit ৳50 so balance is 5000 paisa
const depId = crypto.randomUUID();
raw.prepare("INSERT INTO gp_wallet_orders(id,uid,nonce,created,kind,provider,destination,sender,trx,plan,amount,fee,destination_type) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)")
  .run(depId, uid, crypto.randomUUID(), now, 'deposit', 'nagad', '01700000000', '01612392088', '76JPWW7W', '', 5000, 0, 'personal');
raw.prepare("INSERT INTO gp_wallet_actions(order_id,action,reference,actor,created) VALUES(?,?,?,?,?)").run(depId, 'approve', '76JPWW7W', 'owner', now + 1);

// Insert Cash Out ৳10 (fee 5 paisa) -> MUST stay pending in gp_wallet_order_state and hold 1005 paisa!
const coId = crypto.randomUUID();
raw.prepare("INSERT INTO gp_wallet_orders(id,uid,nonce,created,kind,provider,destination,sender,trx,plan,amount,fee,destination_type) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)")
  .run(coId, uid, crypto.randomUUID(), now + 2, 'external', 'nagad', '01890484355', '', '', '', 1000, 5, '');
raw.prepare("INSERT INTO gp_wallet_payout_meta(order_id,flow,account_type,created) VALUES(?,?,?,?)").run(coId, 'cashout', 'personal', now + 2);

const coState = raw.prepare('SELECT status FROM gp_wallet_order_state WHERE id=?').get(coId);
assert.equal(coState.status, 'pending', 'Cash Out must stay pending until Admin approves');
const balAfterCo = raw.prepare('SELECT balance FROM gp_wallet_balances WHERE account=?').get('user:' + uid);
assert.equal(balAfterCo.balance, 3995, 'Cash Out must hold amount + 0.5% fee (5000 - 1005 = 3995)');

// Admin User List (rich: true) searched by name 'Hannan' & by phone '01612392088'
const resByName = await manualAdmin({ b: { action: 'ledger-manual-users', query: 'Hannan', rich: true }, sql, db, now, reply, hash: 'adm', limited });
assert.equal(resByName.status, 200);
assert.equal(resByName.body.users.length, 1);
const u = resByName.body.users[0];
assert.equal(u.phone, '+8801612392088');
assert.equal(u.real_balance, 3995);
assert.equal(u.pending_count, 1);
assert.equal(u.recent_orders.length, 2);
assert.equal(u.recent_orders[0].id, coId, 'Pending Cash Out appears first in user recent_orders');

const resByPhone = await manualAdmin({ b: { action: 'ledger-manual-users', query: '01612392088', rich: true }, sql, db, now, reply, hash: 'adm', limited });
assert.equal(resByPhone.body.users.length, 1);

// SMS ingest test for 76JPWW7W
const secret = 'test-webhook-secret-1234567890abcdef';
raw.prepare('UPDATE gp_sms_settings SET secret_hash=? WHERE id=1').run(await sha256Hex(secret));
const ing = await ingestSms({ db, env: {}, secret, now, payload: { from: 'NAGAD', text: 'Money Received. Amount: Tk 10.00 Sender: 01612392088 TxnID: 76JPWW7W Balance: Tk 100.00' } });
assert.equal(ing.status, 200);
assert.equal(ing.body.trx, '76JPWW7W');

// Rejection notice saved for rejected order
await saveRejectNotice(db, sql, now + 5, { kind: 'external', target_id: coId, reason: 'ভুল নম্বর' });
const rn = await adminRejectNotices({ b: { action: 'ledger-reject-notices' }, db, sql, now: now + 6, reply });
assert.equal(rn.body.notices[0].reason, 'ভুল নম্বর');

console.log('PASS tests/gb51-sms-cashout-users.mjs');
