// Layer 2 SMS TrxID verification: schema, authenticated webhook ingest, 3-strike non-blocking warning, and admin controls.
import { parseSmsPayload, normalizePhone } from './sms-parser.js';
import { notifyWalletUsers } from './wallet-push.js';
import { ensureWalletPushSchema } from './wallet-offers-push.js';

const encoder = new TextEncoder();

export async function sha256Hex(str) {
  const buf = await crypto.subtle.digest('SHA-256', encoder.encode(String(str)));
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');
}

export function timingSafeEqualStr(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length || a.length === 0) return false;
  const ab = encoder.encode(a);
  const bb = encoder.encode(b);
  if (ab.length !== bb.length) return false;
  if (typeof crypto.subtle?.timingSafeEqual === 'function') {
    return crypto.subtle.timingSafeEqual(ab, bb);
  }
  let diff = 0;
  for (let i = 0; i < ab.length; i++) diff |= ab[i] ^ bb[i];
  return diff === 0;
}

export async function ensureSmsSchema(db) {
  await db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS gp_sms_transactions (
      id TEXT PRIMARY KEY,
      provider TEXT NOT NULL CHECK(provider IN ('bkash','nagad','rocket','upay')),
      trx TEXT NOT NULL,
      amount INTEGER NOT NULL,
      sender TEXT NOT NULL DEFAULT '',
      receiver TEXT NOT NULL DEFAULT '',
      fee INTEGER NOT NULL DEFAULT 0,
      balance INTEGER NOT NULL DEFAULT 0,
      sms_time TEXT NOT NULL DEFAULT '',
      raw_text TEXT NOT NULL DEFAULT '',
      sender_id TEXT NOT NULL DEFAULT '',
      is_test INTEGER NOT NULL DEFAULT 0,
      received_at INTEGER NOT NULL,
      used_order_type TEXT,
      used_order_id TEXT,
      used_at INTEGER,
      UNIQUE(provider, trx)
    )`),
    db.prepare('CREATE INDEX IF NOT EXISTS gp_sms_tx_lookup ON gp_sms_transactions(provider, trx, is_test, used_order_id)'),
    db.prepare('CREATE INDEX IF NOT EXISTS gp_sms_tx_recent ON gp_sms_transactions(received_at DESC)'),
    db.prepare(`CREATE TABLE IF NOT EXISTS gp_sms_settings (
      id INTEGER PRIMARY KEY CHECK(id = 1),
      enforce_mode TEXT NOT NULL DEFAULT 'off' CHECK(enforce_mode IN ('off','strict')),
      secret_hash TEXT NOT NULL DEFAULT '',
      secret_hint TEXT NOT NULL DEFAULT '',
      updated_at INTEGER NOT NULL DEFAULT 0
    )`),
    db.prepare("INSERT OR IGNORE INTO gp_sms_settings(id, enforce_mode, secret_hash, secret_hint, updated_at) VALUES (1, 'off', '', '', 0)"),
    db.prepare(`CREATE TABLE IF NOT EXISTS gp_trx_fail_counts (
      uid TEXT NOT NULL,
      pack TEXT NOT NULL,
      fail_count INTEGER NOT NULL DEFAULT 0,
      last_failed_at INTEGER NOT NULL DEFAULT 0,
      last_notified_at INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY(uid, pack)
    )`),
  ]);

  // Idempotently ensure sms_verified & sms_tx_id columns exist on gp_mobile_pack_orders.
  const cols = await db.prepare('PRAGMA table_info(gp_mobile_pack_orders)').all().catch(() => ({ results: [] }));
  const names = new Set((cols.results || []).map((c) => c.name));
  if (names.size > 0) {
    if (!names.has('sms_verified')) {
      await db.prepare('ALTER TABLE gp_mobile_pack_orders ADD COLUMN sms_verified INTEGER NOT NULL DEFAULT 0').run().catch(() => {});
    }
    if (!names.has('sms_tx_id')) {
      await db.prepare('ALTER TABLE gp_mobile_pack_orders ADD COLUMN sms_tx_id TEXT').run().catch(() => {});
    }
  }
}

export async function getSmsSettings(db) {
  await ensureSmsSchema(db);
  const row = await db.prepare('SELECT enforce_mode, secret_hash, secret_hint, updated_at FROM gp_sms_settings WHERE id=1').first();
  return row || { enforce_mode: 'off', secret_hash: '', secret_hint: '', updated_at: 0 };
}

export async function ingestSms({ db, env, payload, secret, now = Date.now() }) {
  await ensureSmsSchema(db);
  const token = typeof secret === 'string' ? secret.trim() : '';
  if (!token || token.length < 16 || token.length > 256) {
    return { status: 401, body: { error: 'unauthorized' } };
  }
  const settings = await getSmsSettings(db);
  const suppliedHash = await sha256Hex(token);
  let authorized = false;
  if (settings.secret_hash && timingSafeEqualStr(suppliedHash, settings.secret_hash)) {
    authorized = true;
  } else if (env?.GP_SMS_WEBHOOK_SECRET && typeof env.GP_SMS_WEBHOOK_SECRET === 'string') {
    const envHash = await sha256Hex(env.GP_SMS_WEBHOOK_SECRET.trim());
    if (timingSafeEqualStr(suppliedHash, envHash)) authorized = true;
  }
  if (!authorized) {
    return { status: 401, body: { error: 'unauthorized' } };
  }

  const parsed = parseSmsPayload(payload);
  if (!parsed.ok) {
    return { status: 200, body: { ok: true, ignored: true, reason: parsed.reason } };
  }

  const d = parsed.data;
  const id = crypto.randomUUID();
  const res = await db
    .prepare(`INSERT OR IGNORE INTO gp_sms_transactions
      (id, provider, trx, amount, sender, receiver, fee, balance, sms_time, raw_text, sender_id, is_test, received_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    .bind(id, d.provider, d.trx, d.amount, d.sender, d.receiver, d.fee, d.balance, d.sms_time, d.raw_text, d.sender_id, d.is_test, now)
    .run();
  const inserted = (res?.meta?.changes ?? 1) > 0;
  return {
    status: 200,
    body: {
      ok: true,
      duplicate: !inserted,
      id: inserted ? id : undefined,
      provider: d.provider,
      trx: d.trx,
      amount: d.amount,
    },
  };
}

export async function recordTrxFailure({ db, sql, env, uid, pack, now = Date.now(), waitUntil = null }) {
  await ensureSmsSchema(db);
  const row = await sql(
    `INSERT INTO gp_trx_fail_counts(uid, pack, fail_count, last_failed_at, last_notified_at)
     VALUES (?, ?, 1, ?, 0)
     ON CONFLICT(uid, pack) DO UPDATE SET fail_count = gp_trx_fail_counts.fail_count + 1, last_failed_at = excluded.last_failed_at
     RETURNING fail_count`,
    uid, pack, now
  ).first();
  const failCount = Number(row?.fail_count || 1);
  const warned = failCount > 0 && failCount % 3 === 0;
  if (warned) {
    const job = (async () => {
      await ensureWalletPushSchema(db);
      await sql('UPDATE gp_trx_fail_counts SET last_notified_at=? WHERE uid=? AND pack=?', now, uid, pack).run();
      await sql(
        `INSERT INTO gp_wallet_notifications(id, uid, section, title, summary, details, category, cta_label, cta_url, created, delivered, read_at)
         VALUES (?, ?, 'mobile', ?, ?, ?, ?, '', '', ?, 0, 0)`,
        crypto.randomUUID(),
        uid,
        'ভুল ট্রানজ্যাকশন আইডি সতর্কতা',
        'পরপর ৩ বার ভুল TrxID দেওয়া হয়েছে',
        'সফল পেমেন্ট ও সঠিক ট্রানজ্যাকশন আইডি (TrxID) দিলেই আপনি প্যাকেজটি নিতে পারবেন। অনুগ্রহ করে সঠিক পেমেন্ট করে আসল TrxID দিন—পরপর ৩ বার ভুল TrxID দিলে এই প্যাকটি নেওয়ার জন্য ২৪ ঘণ্টা ব্লক করা হতে পারে।',
        'পেমেন্ট সতর্কতা',
        now
      ).run();
      if (env) await notifyWalletUsers(env, db, [uid], now);
    })().catch(() => console.error('3-strike warning notification failed'));
    if (typeof waitUntil === 'function') waitUntil(job);
    else await job;
  }
  return { fail_count: failCount, warned };
}

export async function resetTrxFailure(sql, uid, pack) {
  await sql('UPDATE gp_trx_fail_counts SET fail_count=0 WHERE uid=? AND pack=?', uid, pack).run().catch(() => {});
}

export async function checkCrossOrderDuplicate({ sql, trx, excludePackOrderId = '' }) {
  const safe = async (fn) => { try { return await fn(); } catch { return null; } };
  const [packRow, walletRow, smsUsedRow] = await Promise.all([
    safe(() => excludePackOrderId
      ? sql("SELECT id FROM gp_mobile_pack_orders WHERE trx=? AND status<>'rejected' AND id<>? LIMIT 1", trx, excludePackOrderId).first()
      : sql("SELECT id FROM gp_mobile_pack_orders WHERE trx=? AND status<>'rejected' LIMIT 1", trx).first()),
    safe(async () => {
      try { return await sql("SELECT id FROM gp_wallet_order_state WHERE trx=? AND status<>'rejected' LIMIT 1", trx).first(); }
      catch { return await sql("SELECT id FROM gp_wallet_orders WHERE trx=? AND kind='deposit' LIMIT 1", trx).first(); }
    }),
    safe(() => sql('SELECT id FROM gp_sms_transactions WHERE trx=? AND used_order_id IS NOT NULL LIMIT 1', trx).first()),
  ]);
  return Boolean(packRow || walletRow || smsUsedRow);
}

export function receiverMatchesChannels(smsReceiver, channelDestinations) {
  const r = normalizePhone(smsReceiver);
  if (!r) return true; // Most Bangladesh MFS SMS do not include receiver phone number.
  const set = new Set((channelDestinations || []).map((d) => normalizePhone(d)).filter(Boolean));
  if (!set.size) return true;
  return set.has(r);
}

const SAMPLE_SMS = {
  bkash: (trx) => ({
    from: 'bKash',
    text: `You have received Tk 99.00 from 01712345678. Fee Tk 0.00. Balance Tk 12,450.00. TrxID ${trx} at 24/12/2026 04:40`,
  }),
  nagad: (trx) => ({
    from: 'NAGAD',
    text: `Money Received. Amount: Tk 99.00 Sender: 01712345678 Ref: N/A TxnID: ${trx} Balance: Tk 2,500.00 24/12/2026 04:40`,
  }),
  rocket: (trx) => ({
    from: '16216',
    text: `Tk99.00 received from 018123456781. TxnId: ${trx}. Balance: Tk 1,234.56.`,
  }),
  upay: (trx) => ({
    from: 'upay',
    text: `You have received Tk 99.00 from 01712345678. TrxID ${trx}. Balance Tk 900.00.`,
  }),
};

function randomSampleTrx(provider) {
  const alpha = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const digits = '23456789';
  const pick = (pool, n) => {
    const buf = new Uint8Array(n);
    crypto.getRandomValues(buf);
    return Array.from(buf, (v) => pool[v % pool.length]).join('');
  };
  if (provider === 'nagad') return pick(digits, 2) + pick(alpha, 2) + pick(digits, 2) + pick(alpha, 2);
  if (provider === 'rocket') return pick(digits, 10);
  if (provider === 'upay') return pick(alpha, 3) + pick(digits, 4) + pick(alpha, 3);
  return pick(alpha, 2) + pick(digits, 2) + pick(alpha, 2) + pick(digits, 2) + pick(alpha, 2);
}

export async function smsVerifyAdmin({ b, db, sql, now, reply, hash }) {
  await ensureSmsSchema(db);
  const authed = await sql('SELECT 1 AS ok FROM gp_sessions WHERE hash=? AND expires>?', hash, now).first();
  if (!authed) return reply(401);

  if (b.action === 'ledger-sms-status') {
    const [settings, counts, recent] = await Promise.all([
      getSmsSettings(db),
      sql('SELECT sum(CASE WHEN is_test=0 THEN 1 ELSE 0 END) AS real_count, sum(CASE WHEN is_test=1 THEN 1 ELSE 0 END) AS test_count FROM gp_sms_transactions').first(),
      sql('SELECT id, provider, trx, amount, sender, receiver, sms_time, sender_id, is_test, received_at, used_order_type, used_order_id, used_at FROM gp_sms_transactions ORDER BY received_at DESC LIMIT 40').all(),
    ]);
    return reply(200, {
      enforce_mode: settings.enforce_mode,
      has_secret: Boolean(settings.secret_hash),
      secret_hint: settings.secret_hint || '',
      updated_at: settings.updated_at || 0,
      real_count: Number(counts?.real_count || 0),
      test_count: Number(counts?.test_count || 0),
      recent: recent.results || [],
    });
  }

  if (b.action === 'ledger-sms-toggle') {
    const mode = b.enforce_mode === 'strict' ? 'strict' : 'off';
    await sql('UPDATE gp_sms_settings SET enforce_mode=?, updated_at=? WHERE id=1', mode, now).run();
    return reply(200, { ok: true, enforce_mode: mode });
  }

  if (b.action === 'ledger-sms-secret-rotate') {
    const buf = crypto.getRandomValues(new Uint8Array(32));
    const secret = Array.from(buf, (n) => n.toString(16).padStart(2, '0')).join('');
    const secretHash = await sha256Hex(secret);
    const hint = '••••' + secret.slice(-4);
    await sql('UPDATE gp_sms_settings SET secret_hash=?, secret_hint=?, updated_at=? WHERE id=1', secretHash, hint, now).run();
    // Returned ONCE in HTTP response; never stored in plaintext in D1.
    return reply(200, { ok: true, secret, secret_hint: hint, has_secret: true });
  }

  if (b.action === 'ledger-sms-test') {
    const provider = ['bkash', 'nagad', 'rocket', 'upay'].includes(b.provider) ? b.provider : 'bkash';
    const sample = SAMPLE_SMS[provider](randomSampleTrx(provider));
    const parsed = parseSmsPayload({ ...sample, is_test: 1 });
    if (!parsed.ok) return reply(400, { code: 'sample_parse_failed' });
    const d = parsed.data;
    const id = crypto.randomUUID();
    await sql(
      `INSERT OR IGNORE INTO gp_sms_transactions
       (id, provider, trx, amount, sender, receiver, fee, balance, sms_time, raw_text, sender_id, is_test, received_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`,
      id, d.provider, d.trx, d.amount, d.sender, d.receiver, d.fee, d.balance, d.sms_time, d.raw_text, d.sender_id, now
    ).run();
    return reply(200, { ok: true, sample: { id, ...d } });
  }

  if (b.action === 'ledger-sms-clear-tests') {
    await sql('DELETE FROM gp_sms_transactions WHERE is_test=1').run();
    return reply(200, { ok: true });
  }

  return reply(400);
}
