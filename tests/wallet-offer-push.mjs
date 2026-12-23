import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { walletPushCustomer, offerPushAdmin } from '../src/lib/wallet-offers-push.js';
import { manualCustomer } from '../src/lib/manual-credit.js';
import { notifyWalletUsers } from '../src/lib/wallet-push.js';

// 1. Verify public/app-sw.js syntax and required Web Push handlers
const swSrc = readFileSync(new URL('../public/app-sw.js', import.meta.url), 'utf8');
new Function(swSrc); // syntax check
assert.ok(swSrc.includes("addEventListener('push'"), 'SW must handle push');
assert.ok(swSrc.includes("addEventListener('notificationclick'"), 'SW must handle notificationclick');
assert.ok(swSrc.includes("tag: 'gp-offer-' + item.id") && swSrc.includes('renotify: true'), 'SW must use unique per-offer tag with renotify');
assert.ok(swSrc.includes('wallet-push-pending') && swSrc.includes('wallet-push-delivered'), 'SW must sync pending & mark delivered');
assert.ok(swSrc.includes('setAppBadge') && swSrc.includes('gp-open-notice'), 'SW must update app badge & postMessage open-notice');

// 2. Minimal D1-compatible wrapper over node:sqlite DatabaseSync
function makeD1() {
  const raw = new DatabaseSync(':memory:');
  raw.exec(`
    CREATE TABLE gp_wallet_users (id TEXT PRIMARY KEY, created INTEGER NOT NULL);
    CREATE TABLE gp_wallet_support_codes (uid TEXT PRIMARY KEY, code TEXT NOT NULL UNIQUE, created INTEGER NOT NULL);
    CREATE TABLE gp_wallet_messages (id TEXT PRIMARY KEY, uid TEXT NOT NULL, credit_id TEXT, message TEXT NOT NULL, created INTEGER NOT NULL);
    CREATE TABLE gp_manual_credits (id TEXT PRIMARY KEY, uid TEXT NOT NULL, amount INTEGER NOT NULL, note TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending', created INTEGER NOT NULL, reviewed INTEGER);
  `);
  const wrapStmt = (q, args = []) => ({
    bind: (...nextArgs) => wrapStmt(q, nextArgs),
    run: async () => {
      const s = raw.prepare(q);
      const info = s.run(...args);
      return { success: true, meta: { changes: info.changes } };
    },
    first: async () => {
      const s = raw.prepare(q);
      return s.get(...args) ?? null;
    },
    all: async () => {
      const s = raw.prepare(q);
      return { results: s.all(...args) };
    },
  });
  return {
    raw,
    prepare: (q) => wrapStmt(q),
    batch: async (stmts) => {
      const out = [];
      for (const st of stmts) out.push(await st.all().catch(() => st.run()));
      return out;
    },
  };
}

const db = makeD1();
const sql = (q, ...args) => db.prepare(q).bind(...args);
const reply = (status, body = {}) => ({ status, body });
const limited = async () => false;

const uid1 = '11111111-1111-4111-8111-111111111111';
const uid2 = '22222222-2222-4222-8222-222222222222';
const now = Date.now();
await sql('INSERT INTO gp_wallet_users(id,created) VALUES(?,?)', uid1, now).run();
await sql('INSERT INTO gp_wallet_users(id,created) VALUES(?,?)', uid2, now).run();
await sql('INSERT INTO gp_wallet_support_codes(uid,code,created) VALUES(?,?,?)', uid1, '87654321', now).run();

// Generate real ephemeral P-256 VAPID keypair for testing
const kp = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
const jwk = await crypto.subtle.exportKey('jwk', kp.privateKey);
const rawPub = new Uint8Array(await crypto.subtle.exportKey('raw', kp.publicKey));
const vapidPublic = Buffer.from(rawPub).toString('base64url');
const env = { GP_VAPID_JWK: JSON.stringify(jwk), GP_VAPID_PUBLIC: vapidPublic };

// Mock global fetch to verify VAPID headers, TTL=604800, Urgency=high, and 410 pruning
const sentCalls = [];
const origFetch = globalThis.fetch;
globalThis.fetch = async (url, opts) => {
  sentCalls.push({ url, headers: opts.headers, method: opts.method, body: opts.body });
  if (String(url).includes('stale-device')) return new Response('', { status: 410 });
  return new Response('', { status: 201 });
};

try {
  // 3. Subscribe two devices for uid1 (one healthy, one stale 410)
  const epGood = 'https://fcm.googleapis.com/fcm/send/good-device-token';
  const epStale = 'https://fcm.googleapis.com/fcm/send/stale-device-token';
  const kRes = await walletPushCustomer({ b: { action: 'wallet-push-key' }, env, db, sql, uid: uid1, now, reply, limited });
  assert.equal(kRes.status, 200);
  assert.equal(kRes.body.publicKey, vapidPublic);

  const sub1 = await walletPushCustomer({ b: { action: 'wallet-push-subscribe', endpoint: epGood, p256dh: 'abc', auth: 'def' }, env, db, sql, uid: uid1, now, reply, limited });
  assert.equal(sub1.status, 200);
  const sub2 = await walletPushCustomer({ b: { action: 'wallet-push-subscribe', endpoint: epStale }, env, db, sql, uid: uid1, now, reply, limited });
  assert.equal(sub2.status, 200);

  // 4. Admin sends 3 items: 2 to 'offers' (one broadcast, one targeted by 8-digit support code), 1 to 'mobile'
  const send1 = await offerPushAdmin({
    b: { action: 'ledger-offer-push-send', target: 'all', section: 'offers', category: 'অফার', title: 'অফার ১', summary: '১০% ক্যাশব্যাক', details: 'বিস্তারিত অফার ১' },
    env, db, sql, now: now + 1, reply, hash: 'admin', limited,
  });
  assert.equal(send1.status, 200);
  assert.equal(send1.body.recipients, 2);
  assert.equal(send1.body.push.attempted, 2);
  assert.equal(send1.body.push.sent, 1);
  assert.equal(send1.body.push.pruned, 1);

  // Verify VAPID headers & TTL=604800 & Urgency=high & no Topic collapse
  assert.equal(sentCalls.length, 2);
  assert.equal(sentCalls[0].headers.TTL, '604800');
  assert.equal(sentCalls[0].headers.Urgency, 'high');
  assert.equal(sentCalls[0].headers.Topic, undefined);
  assert.ok(sentCalls[0].headers.Authorization.startsWith('vapid t='));

  // Stale 410 endpoint must be pruned from gp_wallet_push_subs
  const remSubs = await sql('SELECT endpoint FROM gp_wallet_push_subs WHERE uid=?', uid1).all();
  assert.deepEqual(remSubs.results.map(r => r.endpoint), [epGood]);

  const send2 = await offerPushAdmin({
    b: { action: 'ledger-offer-push-send', target: '87654321', section: 'offers', title: 'অফার ২', summary: 'বোনাস পয়েন্ট', details: 'বিস্তারিত অফার ২' },
    env, db, sql, now: now + 2, reply, hash: 'admin', limited,
  });
  assert.equal(send2.status, 200);
  assert.equal(send2.body.recipients, 1);
  assert.equal(send2.body.push.sent, 1);

  const send3 = await offerPushAdmin({
    b: { action: 'ledger-offer-push-send', target: uid1, section: 'mobile', title: 'নতুন ডাটা প্যাক', summary: '৫ জিবি ৯৯ টাকা', details: 'বিস্তারিত ডাটা প্যাক' },
    env, db, sql, now: now + 3, reply, hash: 'admin', limited,
  });
  assert.equal(send3.status, 200);

  // 5. Verify unread counts: total=3, offers=2, mobile=1
  const st0 = await manualCustomer({ b: { action: 'wallet-notice-status' }, db, sql, uid: uid1, reply, now });
  assert.equal(st0.body.unread, true);
  assert.equal(st0.body.count, 3);
  assert.deepEqual(st0.body.counts, { offers: 2, mobile: 1 });

  // 6. Verify SW pending fetch returns all 3 undelivered items, then delivered deduplicates them
  const pend1 = await walletPushCustomer({ b: { action: 'wallet-push-pending' }, env, db, sql, uid: uid1, now, reply, limited });
  assert.equal(pend1.body.items.length, 3);
  assert.equal(pend1.body.unreadCount, 3);
  const ids = pend1.body.items.map(i => i.id);

  await walletPushCustomer({ b: { action: 'wallet-push-delivered', ids }, env, db, sql, uid: uid1, now: now + 10, reply, limited });
  const pend2 = await walletPushCustomer({ b: { action: 'wallet-push-pending' }, env, db, sql, uid: uid1, now: now + 11, reply, limited });
  assert.equal(pend2.body.items.length, 0);

  // 7. Verify per-item read decrements badge accurately: 3 -> 2 -> 1 -> 0
  const r1 = await manualCustomer({ b: { action: 'wallet-notice-read', notificationIds: [ids[0]] }, db, sql, uid: uid1, reply, now: now + 20 });
  assert.equal(r1.body.count, 2);
  assert.deepEqual(r1.body.counts, { offers: 1, mobile: 1 });

  const r2 = await manualCustomer({ b: { action: 'wallet-notice-read', notificationIds: [ids[1]] }, db, sql, uid: uid1, reply, now: now + 21 });
  assert.equal(r2.body.count, 1);
  assert.deepEqual(r2.body.counts, { mobile: 1 });

  const r3 = await manualCustomer({ b: { action: 'wallet-notice-read', notificationIds: [ids[2]] }, db, sql, uid: uid1, reply, now: now + 22 });
  assert.equal(r3.body.count, 0);
  assert.equal(r3.body.unread, false);

  // 8. Verify admin list returns all 3 sent campaigns
  const listRes = await offerPushAdmin({ b: { action: 'ledger-offer-push-list' }, env, db, sql, now, reply, hash: 'admin', limited });
  assert.equal(listRes.status, 200);
  assert.equal(listRes.body.items.length, 3);
  assert.equal(listRes.body.subscribedDevices, 1);

  console.log('Wallet offer push notifications, section badges, VAPID signing, 410 pruning & read-decrement tests passed');
} finally {
  globalThis.fetch = origFetch;
}
