import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { walletAuth } from '../src/lib/wallet-auth.js';
import { AUTO_RECHARGE_COUNTDOWN_MS, handleWalletAutoRecharge, handleAdminAutoRecharge, getSeparatedBalances } from '../src/lib/auto-recharge.js';
import { ORDER_COUNTDOWN_MS, RECHARGE_COUNTDOWN_MS } from '../src/lib/order-countdown.js';

const ROOT = process.cwd();
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

// 1. Static assertions for GB-49
assert.equal(RECHARGE_COUNTDOWN_MS, 20000, 'Mobile recharge countdown is 20s');
assert.equal(AUTO_RECHARGE_COUNTDOWN_MS, 20000, 'Auto recharge countdown is 20s');
assert.equal(ORDER_COUNTDOWN_MS, 300000, 'Add Money / Send Money / Cash Out stay 5 minutes');

const walletAstro = read('src/pages/app/wallet.astro');
assert.ok(!walletAstro.includes('id="ar-countdown-cancel"'), 'User cancel button removed from Auto Recharge countdown');
assert.ok(walletAstro.includes('00:20') && walletAstro.includes('০০:২০'), 'Auto Recharge countdown starts at 00:20');
assert.ok(walletAstro.includes('.consent input[type="checkbox"]') && walletAstro.includes('accent-color:#b50d56'), 'Consent checkbox styled cleanly');

const ledgerUi = read('src/lib/ledger-ui.js');
assert.ok(ledgerUi.includes("'refresh-expired':'manual'"), 'Turnstile does not auto-refresh loop');
assert.ok(ledgerUi.includes("return 'client_invalid'"), 'Client-side validation errors do not reset Turnstile');
assert.ok(ledgerUi.includes('READ_CACHE_ACTIONS') && ledgerUi.includes('apiInFlight'), 'Wallet API deduplication + short SWR cache present');

const consoleAstro = read('src/pages/app/console.astro');
assert.ok(consoleAstro.includes('#16a34a') && consoleAstro.includes('#dc2626'), 'Admin Green Approve (#16a34a) and Red Reject (#dc2626) defined');

const arAdminJs = read('src/lib/auto-recharge-admin.js');
assert.ok(arAdminJs.includes('gp-btn-approve') && arAdminJs.includes('gp-btn-reject'), 'Auto Recharge admin uses Green Approve & Red Reject');
assert.ok(!arAdminJs.includes('ইউজারের ৫ মিনিটের কাউন্টডাউন শেষ হলে'), 'Admin 5-minute waiting lockout removed');

const mpAdminJs = read('src/lib/mobile-pack-admin.js');
assert.ok(mpAdminJs.includes('direct:true') && mpAdminJs.includes('gp-btn-approve') && mpAdminJs.includes('gp-btn-reject'), 'Internet Packs support direct 1-click Green Approve & Red Cancel');

const laJs = read('src/lib/ledger-admin.js');
assert.ok(laJs.includes("decision:'settle',direct:true") && laJs.includes('gp-btn-approve') && laJs.includes('gp-btn-reject'), 'Admin Review Board has direct Approve + Reject on external & recharge orders');

const swJs = read('public/app-sw.js');
assert.ok(swJs.includes("const ASSET_CACHE = 'gp-wallet-assets-v24';"), 'SW bumped to v21');

// 2. Functional D1 test: 3 consecutive distinct signups from the EXACT SAME IP/device with ZERO IP/device throttling
const raw = new DatabaseSync(':memory:');
raw.exec('PRAGMA foreign_keys = ON;');
for (const m of fs.readdirSync(path.join(ROOT, 'migrations')).filter((f) => f.endsWith('.sql')).sort()) {
  const sqlText = fs.readFileSync(path.join(ROOT, 'migrations', m), 'utf8');
  try { raw.exec(sqlText); } catch (e) { if (!/duplicate column/i.test(String(e))) throw e; }
}
const db = {
  prepare(q) {
    const stmt = raw.prepare(q);
    let args = [];
    const api = {
      bind(...a) { args = a; return api; },
      async first() { return stmt.get(...args) ?? null; },
      async all() { return { results: stmt.all(...args) }; },
      async run() { const r = stmt.run(...args); return { meta: { changes: r.changes } }; },
    };
    return api;
  },
  async batch(stmts) {
    raw.exec('BEGIN');
    try {
      const out = [];
      for (const s of stmts) out.push(await s.run());
      raw.exec('COMMIT');
      return out;
    } catch (e) { raw.exec('ROLLBACK'); throw e; }
  },
};

const sha = async (s) => Buffer.from(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))).toString('hex');
const sql = (q, ...a) => db.prepare(q).bind(...a);
const random = () => crypto.randomBytes(32).toString('hex');
const equal = (a, b) => a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));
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


const verifier = makeVerifier;
const reply = (status, data = {}) => ({ status, data });
const noopCookies = { get: () => undefined, set: () => {} };

const SAME_IP = '203.0.113.42';
const createdUids = [];
for (let i = 1; i <= 3; i++) {
  const phone = `0179900000${i}`;
  const email = `multi${i}@example.com`;
  const names = ['', 'Rahim Uddin', 'Karim Hasan', 'Salma Begum'];
  const res = await walletAuth({
    b: { action: 'wallet-easy-signup', name: names[i], phone, email, password: '123456', confirm: '123456', accepted: true },
    token: '',
    db, sql, cookies: noopCookies, env: {}, now: Date.now() + i, reply,
    digest: sha, random, verifier, equal,
    limited: async () => { throw new Error('signup must not invoke rate limiter'); },
    ip: SAME_IP,
    request: new Request('https://wallet.globalpay.agency/app/control', { method: 'POST', headers: { origin: 'https://wallet.globalpay.agency', 'cf-connecting-ip': SAME_IP } }),
  });
  assert.equal(res.status, 200, `Signup #${i} from same IP must succeed`);
  assert.ok(res.data.id, `Signup #${i} returned uid`);
  createdUids.push(res.data.id);
}
assert.equal(new Set(createdUids).size, 3, 'All 3 consecutive signups created distinct accounts');
const count = raw.prepare('SELECT COUNT(*) AS n FROM gp_wallet_profiles').get().n;
assert.equal(count, 3, 'All 3 distinct accounts persisted in D1');

// 3. Functional test: Auto Recharge immediate Admin approval from BOTH main_balance AND virtual_credit (no still_waiting block)
const uid = createdUids[0];
const now = Date.now();
const walletSid = 'w_sid_gb49_' + random().slice(0, 12);
const adminSid = 'a_sid_gb49_' + random().slice(0, 12);
raw.prepare('INSERT INTO gp_wallet_sessions(hash,uid,expires,pin_unlocked_at) VALUES(?,?,?,?)').run(await sha(walletSid), uid, now + 86400000, now);
raw.prepare('INSERT INTO gp_sessions(hash,expires) VALUES(?,?)').run(await sha(adminSid), now + 86400000);
raw.prepare("INSERT OR REPLACE INTO gp_wallet_channel_entries(id,provider,destination,account_type,enabled,changed) VALUES('ch-bkash-test','bkash','01700000000','personal',1,?)").run(now);
raw.prepare("INSERT OR REPLACE INTO gp_wallet_channels(provider,destination,account_type,enabled,changed) VALUES('bkash','01700000000','personal',1,?)").run(now);
const depOrder = crypto.randomUUID();
raw.prepare("INSERT INTO gp_wallet_orders(id,uid,nonce,created,kind,provider,destination,sender,trx,plan,amount,fee,destination_type) VALUES(?,?,?,?,'deposit','bkash','01700000000','01711111111','TRX999','',50000,0,'personal')").run(depOrder, uid, 'n1', now);
raw.prepare("INSERT INTO gp_wallet_journal(order_id,phase,debit,credit,amount,created) VALUES(?,'approve','clearing:bkash',?,50000,?)").run(depOrder, 'user:' + uid, now);
const manId = crypto.randomUUID();
raw.prepare("INSERT INTO gp_manual_credits(id,uid,amount,status,note,created,reviewed,reviewer) VALUES(?,?,30000,'pending','promo',?,NULL,NULL)").run(manId, uid, now);
raw.prepare("UPDATE gp_manual_credits SET status='approved', reviewed=?, reviewer='owner' WHERE id=?").run(now, manId);

const mkReq = (origin, method, p, body) => new Request(origin + p, {
  method,
  headers: { origin, 'content-type': 'application/json', 'x-gp': '1' },
  body: body ? JSON.stringify(body) : undefined,
});
const wCookies = { get: (k) => (k === '__Host-gp-wallet' ? { value: walletSid } : undefined) };
const aCookies = { get: (k) => (k === '__Host-gp-console' ? { value: adminSid } : undefined) };

// Prepare & submit Auto Recharge #1 -> immediately approve from virtual_credit (alias of manual_credit)
let r = await handleWalletAutoRecharge({ request: mkReq('https://wallet.globalpay.agency', 'POST', '/api/wallet/auto-recharge/prepare', { operator: 'gp', phone: '01711112222', amount: '100', pin: '123456' }), cookies: wCookies, env: { DB: db }, op: 'prepare' });
assert.equal(r.status, 200);
const p1 = await r.json();
r = await handleWalletAutoRecharge({ request: mkReq('https://wallet.globalpay.agency', 'POST', '/api/wallet/auto-recharge/submit', { id: p1.id, intent_token: p1.intent_token, idempotency_key: 'gb49_idem_001' }), cookies: wCookies, env: { DB: db }, op: 'submit' });
assert.equal(r.status, 200);
// Admin approves immediately (during 20s window) using virtual_credit alias
r = await handleAdminAutoRecharge({ request: mkReq('https://admin.globalpay.agency', 'POST', '/api/admin/auto-recharge/' + p1.id + '/approve', { source_bucket: 'virtual_credit', approved_amount_paisa: 10000 }), cookies: aCookies, env: { DB: db }, op: 'approve', id: p1.id });
assert.equal(r.status, 200, 'Admin can approve immediately from virtual_credit without still_waiting block');
const balsAfter = await getSeparatedBalances(db, uid);
assert.equal(balsAfter.main_balance_paisa, 50000, 'Main balance untouched when virtual_credit selected');
assert.equal(balsAfter.virtual_credit_paisa, 20000, 'Virtual credit deducted by ৳100');

// 4. Direct 1-click Internet Pack approve/reject from pending (verified in src/lib/mobile-packs.js)
const mpServer = read('src/lib/mobile-packs.js');
assert.ok(mpServer.includes("const isDirect=b.direct===true&&(b.decision==='complete'||b.decision==='reject');"), 'Server supports direct 1-click pending -> completed/rejected');
assert.ok(mpServer.includes("status IN ('pending','processing')"), 'Direct review accepts both pending and processing orders');

console.log('signup-recharge-admin ok');
