import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import {
  AUTO_RECHARGE_OPERATORS,
  AUTO_RECHARGE_PROVIDER_HOOK,
  normalizeAutoRechargePhone,
  parseAutoRechargeAmountPaisa,
  getSeparatedBalances,
  handleWalletAutoRecharge,
  handleAdminAutoRecharge,
} from '../src/lib/auto-recharge.js';

const read = (p) => fs.readFileSync(p, 'utf8');

function wrapD1(rawDb) {
  const prep = (query) => {
    const stmt = rawDb.prepare(query);
    const makeBound = (args) => ({
      async first() { return stmt.get(...args) ?? null; },
      async all() { return { results: stmt.all(...args) }; },
      async run() {
        const info = stmt.run(...args);
        return { success: true, meta: { changes: Number(info.changes || 0), last_row_id: Number(info.lastInsertRowid || 0) } };
      },
    });
    return { bind(...args) { return makeBound(args); }, first() { return makeBound([]).first(); }, all() { return makeBound([]).all(); }, run() { return makeBound([]).run(); } };
  };
  return {
    prepare: prep,
    async batch(stmts) {
      rawDb.exec('BEGIN');
      try {
        const out = [];
        for (const s of stmts) out.push(await s.run());
        rawDb.exec('COMMIT');
        return out;
      } catch (e) {
        rawDb.exec('ROLLBACK');
        throw e;
      }
    },
  };
}

const raw = new DatabaseSync(':memory:');
for (const f of fs.readdirSync('migrations').filter((x) => x.endsWith('.sql')).sort()) {
  const txt = read('migrations/' + f);
  if (txt.includes('-- statement')) { for (const s of txt.split('-- statement')) if (s.trim()) raw.exec(s); }
  else raw.exec(txt);
}
const db = wrapD1(raw);

// Helper: exact same PBKDF2 verifier as src/pages/app/control.js
async function makeVerifier(password, pattern, salt) {
  const enc = new TextEncoder();
  let material = enc.encode(JSON.stringify([password, pattern]));
  for (let i = 0; i < 6; i++) {
    const key = await crypto.subtle.importKey('raw', material, 'PBKDF2', false, ['deriveBits']);
    material = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', iterations: 100000, salt: enc.encode(salt + i) }, key, 256);
  }
  return Array.from(new Uint8Array(material), (n) => n.toString(16).padStart(2, '0')).join('');
}

// 1. Validation & Bengali digit normalization
assert.deepEqual(AUTO_RECHARGE_OPERATORS, ['gp', 'robi', 'airtel', 'banglalink', 'teletalk']);
for (const op of AUTO_RECHARGE_OPERATORS) assert.ok(fs.existsSync('public/images/operators/' + op + '.png'), 'operator logo exists: ' + op);
assert.equal(normalizeAutoRechargePhone('01712345678'), '01712345678');
assert.equal(normalizeAutoRechargePhone('০১৭১২৩৪৫৬৭৮'), '01712345678');
assert.equal(normalizeAutoRechargePhone('+8801812-345678'), '01812345678');
assert.equal(normalizeAutoRechargePhone('01212345678'), null);
assert.equal(normalizeAutoRechargePhone('0171234'), null);
assert.equal(parseAutoRechargeAmountPaisa('100'), 10000);
assert.equal(parseAutoRechargeAmountPaisa('২৫০'), 25000);
assert.equal(parseAutoRechargeAmountPaisa('9'), null, 'below ৳10 rejected');
assert.equal(parseAutoRechargeAmountPaisa('10001'), null, 'above ৳10,000 rejected');
assert.equal(parseAutoRechargeAmountPaisa('-50'), null);

// 2. Disabled-by-default provider hook
assert.equal(AUTO_RECHARGE_PROVIDER_HOOK.enabled, false, 'provider hook disabled by default');
const hookRes = await AUTO_RECHARGE_PROVIDER_HOOK.dispatch();
assert.equal(hookRes.dispatched, false);

// 3. Seed wallet user + session + separated balances (Main = 500 BDT, Virtual/Manual credit = 200 BDT)
const uid = crypto.randomUUID();
const salt = 'test-salt-gb33';
const ver = await makeVerifier('123456', 'wallet-v1', salt);
const now = Date.now();
raw.prepare('INSERT INTO gp_wallet_users(id,salt,verifier,created,pin_is_six_digit) VALUES(?,?,?,?,1)').run(uid, salt, ver, now);
const walletSid = 'wallet-sid-gb33';
const walletHash = crypto.createHash('sha256').update(walletSid).digest('hex');
raw.prepare('INSERT INTO gp_wallet_sessions(hash,uid,expires,pin_unlocked_at) VALUES(?,?,?,?)').run(walletHash, uid, now + 3600_000, now);

// Seed Main balance (500 BDT = 50000 paisa) via gp_wallet_journal + Virtual/Manual credit (200 BDT = 20000 paisa) via gp_manual_credits/postings
raw.prepare("INSERT OR REPLACE INTO gp_wallet_channel_entries(id,provider,destination,account_type,enabled,changed) VALUES('ch-bkash-test','bkash','01700000000','personal',1,?)").run(now);
raw.prepare("INSERT OR REPLACE INTO gp_wallet_channels(provider,destination,account_type,enabled,changed) VALUES('bkash','01700000000','personal',1,?)").run(now);
const depOrder = crypto.randomUUID();
raw.prepare("INSERT INTO gp_wallet_orders(id,uid,nonce,created,kind,provider,destination,sender,trx,plan,amount,fee,destination_type) VALUES(?,?,?,?,'deposit','bkash','01700000000','01711111111','TRX999','',50000,0,'personal')").run(depOrder, uid, 'n1', now);
raw.prepare("INSERT INTO gp_wallet_journal(order_id,phase,debit,credit,amount,created) VALUES(?,'approve','clearing:bkash',?,50000,?)").run(depOrder, 'user:' + uid, now);
const manId = crypto.randomUUID();
raw.prepare("INSERT INTO gp_manual_credits(id,uid,amount,status,note,created,reviewed,reviewer) VALUES(?,?,20000,'pending','promo',?,NULL,NULL)").run(manId, uid, now);
raw.prepare("UPDATE gp_manual_credits SET status='approved', reviewed=?, reviewer='owner' WHERE id=?").run(now, manId);

const b0 = await getSeparatedBalances(db, uid);
assert.equal(b0.main_balance_paisa, 50000, 'Main balance = 500 BDT');
assert.equal(b0.virtual_credit_paisa, 20000, 'Virtual/Manual credit = 200 BDT');
assert.equal(b0.total_balance_paisa, 70000, 'Total = 700 BDT');

const adminSid = 'admin-sid-gb33';
const adminHash = crypto.createHash('sha256').update(adminSid).digest('hex');
raw.prepare('INSERT INTO gp_sessions(hash,expires) VALUES(?,?)').run(adminHash, now + 3600_000);

const wCookies = (v) => ({ get: (n) => (n === '__Host-gp-wallet' && v ? { value: v } : undefined) });
const aCookies = (v) => ({ get: (n) => (n === '__Host-gp-console' && v ? { value: v } : undefined) });
const W_ORIGIN = 'https://wallet.globalpay.agency';
const A_ORIGIN = 'https://admin.globalpay.agency';
const mkReq = (origin, method, path, body, { gp = true, site = 'same-origin', hdrOrigin = origin } = {}) => {
  const h = { 'sec-fetch-site': site };
  if (hdrOrigin) h.origin = hdrOrigin;
  if (gp) h['x-gp'] = '1';
  if (body !== undefined) h['content-type'] = 'application/json';
  return new Request(origin + path, { method, headers: h, body: body !== undefined ? JSON.stringify(body) : undefined });
};

// 4. Unauthenticated & CSRF rejections
let res = await handleWalletAutoRecharge({ request: mkReq(W_ORIGIN, 'POST', '/api/wallet/auto-recharge/prepare', { operator: 'gp', phone: '01712345678', amount: '100', pin: '123456' }), cookies: wCookies(null), env: { DB: db }, op: 'prepare' });
assert.equal(res.status, 401);
res = await handleWalletAutoRecharge({ request: mkReq(W_ORIGIN, 'POST', '/api/wallet/auto-recharge/prepare', {}, { gp: false }), cookies: wCookies(walletSid), env: { DB: db }, op: 'prepare' });
assert.equal(res.status, 403);
res = await handleAdminAutoRecharge({ request: mkReq(A_ORIGIN, 'GET', '/api/admin/auto-recharge'), cookies: aCookies(null), env: { DB: db }, op: 'list' });
assert.equal(res.status, 401);
res = await handleAdminAutoRecharge({ request: mkReq(A_ORIGIN, 'GET', '/api/admin/auto-recharge', undefined, { hdrOrigin: 'https://evil.test', site: 'cross-site' }), cookies: aCookies(adminSid), env: { DB: db }, op: 'list' });
assert.equal(res.status, 403);

// 5. Wallet prepare: wrong PIN rejected; valid PIN returns verified intent_token
res = await handleWalletAutoRecharge({ request: mkReq(W_ORIGIN, 'POST', '/api/wallet/auto-recharge/prepare', { operator: 'gp', phone: '০১৭১২৩৪৫৬৭৮', amount: '১০০', pin: '000000' }), cookies: wCookies(walletSid), env: { DB: db }, op: 'prepare' });
assert.equal(res.status, 403);
assert.equal((await res.json()).code, 'wrong_pin');

res = await handleWalletAutoRecharge({ request: mkReq(W_ORIGIN, 'POST', '/api/wallet/auto-recharge/prepare', { operator: 'gp', phone: '০১৭১২৩৪৫৬৭৮', amount: '১০০', pin: '123456' }), cookies: wCookies(walletSid), env: { DB: db }, op: 'prepare' });
assert.equal(res.status, 200);
const prep1 = await res.json();
assert.equal(prep1.ok, true);
assert.equal(prep1.auth_mode, 'pin');
assert.equal(prep1.phone, '01712345678');
assert.equal(prep1.amount_paisa, 10000);
assert.ok(prep1.intent_token.length >= 64);

// Cancel during 10s countdown leaves balance completely untouched
res = await handleWalletAutoRecharge({ request: mkReq(W_ORIGIN, 'POST', '/api/wallet/auto-recharge/cancel', { id: prep1.id, intent_token: prep1.intent_token }), cookies: wCookies(walletSid), env: { DB: db }, op: 'cancel' });
assert.equal(res.status, 200);
assert.deepEqual(await getSeparatedBalances(db, uid), b0, 'cancel deducts 0');
// Submitting a cancelled intent fails 409
res = await handleWalletAutoRecharge({ request: mkReq(W_ORIGIN, 'POST', '/api/wallet/auto-recharge/submit', { id: prep1.id, intent_token: prep1.intent_token, idempotency_key: 'idem_cancel_1' }), cookies: wCookies(walletSid), env: { DB: db }, op: 'submit' });
assert.equal(res.status, 409);

// 6. Biometric prepare + submit + idempotent replay (deducts 0 on submit)
const bioTok = 'bio-token-secret-valid-1234567890';
const bioHash = crypto.createHash('sha256').update(bioTok).digest('hex');
raw.prepare("INSERT INTO gp_wallet_passkey_challenges(hash,uid,purpose,challenge,origin,session_hash,expires) VALUES(?,?,'tx_verified','verified','https://wallet.globalpay.agency',?,?)").run(bioHash, uid, walletHash, now + 60000);
res = await handleWalletAutoRecharge({ request: mkReq(W_ORIGIN, 'POST', '/api/wallet/auto-recharge/prepare', { operator: 'robi', phone: '01812345678', amount: '150', biometricToken: bioTok }), cookies: wCookies(walletSid), env: { DB: db }, op: 'prepare' });
assert.equal(res.status, 200);
const prep2 = await res.json();
assert.equal(prep2.auth_mode, 'biometric');

// Expired intent rejected with 410
raw.prepare('UPDATE gp_auto_recharge_requests SET expires_at=? WHERE id=?').run(now - 1000, prep2.id);
res = await handleWalletAutoRecharge({ request: mkReq(W_ORIGIN, 'POST', '/api/wallet/auto-recharge/submit', { id: prep2.id, intent_token: prep2.intent_token, idempotency_key: 'idem_exp_2' }), cookies: wCookies(walletSid), env: { DB: db }, op: 'submit' });
assert.equal(res.status, 410);
raw.prepare('UPDATE gp_auto_recharge_requests SET expires_at=? WHERE id=?').run(now + 60000, prep2.id);

// Valid submit -> pending_approval, deducts 0
res = await handleWalletAutoRecharge({ request: mkReq(W_ORIGIN, 'POST', '/api/wallet/auto-recharge/submit', { id: prep2.id, intent_token: prep2.intent_token, idempotency_key: 'idem_ok_2' }), cookies: wCookies(walletSid), env: { DB: db }, op: 'submit' });
assert.equal(res.status, 200);
assert.equal((await res.json()).request.status, 'pending_approval');
assert.deepEqual(await getSeparatedBalances(db, uid), b0, 'submit deducts 0 before admin approval');
// Idempotent replay succeeds
res = await handleWalletAutoRecharge({ request: mkReq(W_ORIGIN, 'POST', '/api/wallet/auto-recharge/submit', { id: prep2.id, intent_token: prep2.intent_token, idempotency_key: 'idem_ok_2' }), cookies: wCookies(walletSid), env: { DB: db }, op: 'submit' });
assert.equal(res.status, 200);
assert.equal((await res.json()).idempotent, true);

// GB-41: right after submit the request is waiting (5-minute countdown); admin cannot decide yet
{
  const row = raw.prepare('SELECT status, submitted_at, countdown_ends_at FROM gp_auto_recharge_requests WHERE id=?').get(prep2.id);
  assert.equal(row.status, 'pending_approval');
  assert.ok(row.countdown_ends_at - row.submitted_at === 300000, 'countdown deadline = submit + 5 minutes');
  const early = await handleAdminAutoRecharge({ request: mkReq(A_ORIGIN, 'POST', '/api/admin/auto-recharge/' + prep2.id + '/approve', { source_bucket: 'main_balance' }), cookies: aCookies(adminSid), env: { DB: db }, op: 'approve', id: prep2.id });
  assert.equal(early.status, 409);
  assert.equal((await early.json()).error, 'still_waiting');
  const wl = await (await handleWalletAutoRecharge({ request: mkReq(W_ORIGIN, 'GET', '/api/wallet/auto-recharge'), cookies: wCookies(walletSid), env: { DB: db }, op: 'balances' })).json();
  assert.equal(wl.requests.find((r) => r.id === prep2.id)?.phase, 'waiting', 'user sees অপেক্ষমাণ during countdown');
  // Cancel during waiting window (no intent token needed after reload) deducts 0
  res = await handleWalletAutoRecharge({ request: mkReq(W_ORIGIN, 'POST', '/api/wallet/auto-recharge/prepare', { operator: 'gp', phone: '01712345678', amount: '100', pin: '123456' }), cookies: wCookies(walletSid), env: { DB: db }, op: 'prepare' });
  const prepC = await res.json();
  await handleWalletAutoRecharge({ request: mkReq(W_ORIGIN, 'POST', '/api/wallet/auto-recharge/submit', { id: prepC.id, intent_token: prepC.intent_token, idempotency_key: 'idem_wait_c' }), cookies: wCookies(walletSid), env: { DB: db }, op: 'submit' });
  res = await handleWalletAutoRecharge({ request: mkReq(W_ORIGIN, 'POST', '/api/wallet/auto-recharge/cancel', { id: prepC.id }), cookies: wCookies(walletSid), env: { DB: db }, op: 'cancel' });
  assert.equal(res.status, 200, 'cancel while waiting');
  assert.equal(raw.prepare('SELECT status FROM gp_auto_recharge_requests WHERE id=?').get(prepC.id).status, 'cancelled');
  assert.deepEqual(await getSeparatedBalances(db, uid), b0, 'waiting cancel deducts 0');
  // Fast-forward: countdown elapsed -> pending, admin can validate
  raw.prepare("UPDATE gp_auto_recharge_requests SET countdown_ends_at=? WHERE status='pending_approval'").run(Date.now() - 1000);
  const wl2 = await (await handleWalletAutoRecharge({ request: mkReq(W_ORIGIN, 'GET', '/api/wallet/auto-recharge'), cookies: wCookies(walletSid), env: { DB: db }, op: 'balances' })).json();
  assert.equal(wl2.requests.find((r) => r.id === prep2.id)?.phase, 'pending_approval', 'becomes পেন্ডিং at 00:00');
  res = await handleWalletAutoRecharge({ request: mkReq(W_ORIGIN, 'POST', '/api/wallet/auto-recharge/cancel', { id: prep2.id }), cookies: wCookies(walletSid), env: { DB: db }, op: 'cancel' });
  assert.equal(res.status, 409, 'cancel closed after countdown');
}
// Balance limit: main 0 but virtual credit covers amount (৳100) and up to ৳10,000 is accepted
{
  res = await handleWalletAutoRecharge({ request: mkReq(W_ORIGIN, 'POST', '/api/wallet/auto-recharge/prepare', { operator: 'airtel', phone: '01612345678', amount: '10000', pin: '123456' }), cookies: wCookies(walletSid), env: { DB: db }, op: 'prepare' });
  assert.equal(res.status, 200, '৳10,000 accepted');
  res = await handleWalletAutoRecharge({ request: mkReq(W_ORIGIN, 'POST', '/api/wallet/auto-recharge/prepare', { operator: 'airtel', phone: '01612345678', amount: '10001', pin: '123456' }), cookies: wCookies(walletSid), env: { DB: db }, op: 'prepare' });
  assert.equal(res.status, 400, 'above ৳10,000 rejected');
}

// 7. Admin list shows separated balances; Admin approve deducts atomically from selected bucket; double-approve blocked
res = await handleAdminAutoRecharge({ request: mkReq(A_ORIGIN, 'GET', '/api/admin/auto-recharge'), cookies: aCookies(adminSid), env: { DB: db }, op: 'list' });
assert.equal(res.status, 200);
const listData = await res.json();
assert.equal(listData.counts.pending_approval, 1);
assert.equal(listData.requests[0].balances.main_balance_paisa, 50000);
assert.equal(listData.requests[0].balances.virtual_credit_paisa, 20000);

// Reject insufficient selected bucket (virtual credit has 200 BDT, trying 250 BDT fails 409)
res = await handleAdminAutoRecharge({ request: mkReq(A_ORIGIN, 'POST', '/api/admin/auto-recharge/' + prep2.id + '/approve', { source_bucket: 'manual_credit', approved_amount_paisa: 25000 }), cookies: aCookies(adminSid), env: { DB: db }, op: 'approve', id: prep2.id });
assert.equal(res.status, 409);
assert.equal((await res.json()).error, 'insufficient_bucket_balance');
assert.deepEqual(await getSeparatedBalances(db, uid), b0, 'failed approve deducts 0');

// Approve from main_balance (150 BDT = 15000 paisa)
res = await handleAdminAutoRecharge({ request: mkReq(A_ORIGIN, 'POST', '/api/admin/auto-recharge/' + prep2.id + '/approve', { source_bucket: 'main_balance', approved_amount_paisa: 15000, admin_note: 'ok' }), cookies: aCookies(adminSid), env: { DB: db }, op: 'approve', id: prep2.id });
assert.equal(res.status, 200);
const b1 = await getSeparatedBalances(db, uid);
assert.equal(b1.main_balance_paisa, 35000, 'Main balance deducted by 150 BDT');
assert.equal(b1.virtual_credit_paisa, 20000, 'Virtual credit untouched');
assert.equal(b1.total_balance_paisa, 55000);
// Double-approve rejected with 409
res = await handleAdminAutoRecharge({ request: mkReq(A_ORIGIN, 'POST', '/api/admin/auto-recharge/' + prep2.id + '/approve', { source_bucket: 'main_balance', approved_amount_paisa: 15000 }), cookies: aCookies(adminSid), env: { DB: db }, op: 'approve', id: prep2.id });
assert.equal(res.status, 409);
assert.equal((await getSeparatedBalances(db, uid)).total_balance_paisa, 55000, 'no double deduction');

// 8. Admin reject deducts 0
res = await handleWalletAutoRecharge({ request: mkReq(W_ORIGIN, 'POST', '/api/wallet/auto-recharge/prepare', { operator: 'airtel', phone: '01612345678', amount: '50', pin: '123456' }), cookies: wCookies(walletSid), env: { DB: db }, op: 'prepare' });
const prep3 = await res.json();
await handleWalletAutoRecharge({ request: mkReq(W_ORIGIN, 'POST', '/api/wallet/auto-recharge/submit', { id: prep3.id, intent_token: prep3.intent_token, idempotency_key: 'idem_rej_3' }), cookies: wCookies(walletSid), env: { DB: db }, op: 'submit' });
raw.prepare("UPDATE gp_auto_recharge_requests SET countdown_ends_at=? WHERE id=?").run(Date.now() - 1000, prep3.id);
res = await handleAdminAutoRecharge({ request: mkReq(A_ORIGIN, 'POST', '/api/admin/auto-recharge/' + prep3.id + '/reject', { admin_note: 'duplicate' }), cookies: aCookies(adminSid), env: { DB: db }, op: 'reject', id: prep3.id });
assert.equal(res.status, 200);
assert.equal((await res.json()).deducted_paisa, 0);
assert.equal((await getSeparatedBalances(db, uid)).total_balance_paisa, 55000, 'reject deducts 0');

// 9. UI & CSS checks: generic icon, hidden scrollbar, 10s countdown, zero innerHTML, middleware allowlist
const walletAstro = read('src/pages/app/wallet.astro');
const arUi = read('src/lib/auto-recharge-ui.js');
const arAdmin = read('src/lib/auto-recharge-admin.js');
const consoleAstro = read('src/pages/app/console.astro');
assert.ok(walletAstro.includes('id="auto-recharge-open"'));
assert.ok(walletAstro.includes('class="service-line-icon gp-ar-icon"'), 'new generic Global Pay icon present');
assert.ok(walletAstro.includes('scrollbar-width:none;-ms-overflow-style:none') && walletAstro.includes('::-webkit-scrollbar{display:none}'), 'stray scrollbar hidden');
assert.ok(walletAstro.includes('grid-template-columns:repeat(3,minmax(0,1fr))'), '3 cards fit cleanly in 360px');
assert.ok(walletAstro.includes('id="auto-recharge-dialog"') && walletAstro.includes('id="ar-countdown-num"') && walletAstro.includes('id="ar-countdown-cancel"'));
assert.ok(arUi.includes('window.gpRequestTxAuth') && arUi.includes('COUNTDOWN_SEC = 300'));
for (const [name, src] of [['auto-recharge-ui.js', arUi], ['auto-recharge-admin.js', arAdmin]]) {
  assert.ok(!/innerHTML|insertAdjacentHTML|outerHTML|document\.write/.test(src), name + ' must not use innerHTML');
}
assert.ok(consoleAstro.includes('data-admin-nav="auto-recharge-admin"') && consoleAstro.includes('id="auto-recharge-admin"'));
assert.ok(read('src/middleware.js').includes("/api/admin/auto-recharge"));
assert.ok(read('public/app-sw.js').includes('gp-wallet-assets-v14'));

// GB-41 UI: PIN sheet stacks above Auto Recharge <dialog>, 5-minute copy, sticky unclipped header, Airtel logo
{
  const tx = read('src/lib/tx-pin-modal.js');
  assert.ok(tx.includes('dialog[open]') && tx.includes('host.appendChild(e.modal)'), 'tx PIN modal moves into open dialog top layer');
  assert.ok(walletAstro.includes('৫ মিনিট') && !walletAstro.includes('১০ সেকেন্ড'), '5-minute copy');
  assert.ok(walletAstro.includes('.ar-head{display:flex;align-items:center;justify-content:space-between;gap:8px;position:sticky;top:0'), 'sticky header');
  assert.ok(arUi.includes('/submit') && arUi.includes('countdown_ends_at'), 'submit right after verification; countdown from server deadline');
  assert.ok(read('migrations/0044_auto_recharge_countdown.sql').includes('countdown_ends_at'));
  assert.ok(read('public/app-sw.js').includes('gp-wallet-assets-v14'), 'SW v13');
}
console.log('auto-recharge: all checks passed');
