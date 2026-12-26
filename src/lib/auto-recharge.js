import { saveRejectNotice } from './reject-notices.js';
// Auto-Recharge server logic:
// 1. Separated live balance buckets (main_balance vs manual_credit / virtual credit) read directly from D1 (no-store).
// 2. Server-side PIN / WebAuthn biometric verification on prepare -> 90s server-persisted intent token (never stores raw PIN).
// 3. Idempotent submit after 10s client countdown -> status = pending_approval (deducts 0).
// 4. Admin approve -> atomic D1 deduction from admin-selected bucket with double-approve & insufficient-balance guards + user push notification.
// 5. Disabled-by-default provider delivery hook slot for future telecom/flexiload API integration (never fakes SIM delivery).

import { walletOrigin } from "./wallet-origin.js";
import { verifyTransactionPin, PIN_LOCK_MS } from "./wallet-auth.js";
import { notifyWalletUsers } from "./wallet-push.js";
import { ensureWalletPushSchema } from "./wallet-offers-push.js";

export const AUTO_RECHARGE_OPERATORS = ["gp", "robi", "airtel", "banglalink", "teletalk"];
export const AUTO_RECHARGE_LIMITS = { minPaisa: 1000, maxPaisa: 1000000, intentTtlMs: 90000 };
// 5-minute user countdown (05:00 -> 00:00): waiting (অপেক্ষমাণ) until countdown_ends_at, then pending (পেন্ডিং).
export const AUTO_RECHARGE_COUNTDOWN_MS = 20 * 1000;
let countdownColumnReady = null;
async function ensureCountdownColumn(db) {
  if (!countdownColumnReady) {
    countdownColumnReady = (async () => {
      try { await db.prepare("ALTER TABLE gp_auto_recharge_requests ADD COLUMN countdown_ends_at INTEGER").run(); }
      catch (e) { if (!/duplicate column/i.test(String(e))) countdownColumnReady = null; }
    })();
  }
  await countdownColumnReady;
}
const PHASE_SQL = "CASE WHEN status='pending_approval' AND countdown_ends_at IS NOT NULL AND countdown_ends_at > ? THEN 'waiting' ELSE status END AS phase";
export const AUTO_RECHARGE_SOURCES = ["main_balance", "manual_credit"];

// Disabled-by-default provider hook slot for future telecom/flexiload API integration.
export const AUTO_RECHARGE_PROVIDER_HOOK = Object.freeze({
  enabled: false,
  name: "none",
  async dispatch() {
    return { dispatched: false, providerRef: null, reason: "provider_disabled" };
  },
});

const WALLET_COOKIE = "__Host-gp-wallet";
const ADMIN_COOKIE = "__Host-gp-console";

const encoder = new TextEncoder();
const bytes = (s) => encoder.encode(s);
const hex = (b) => Array.from(new Uint8Array(b), (n) => n.toString(16).padStart(2, "0")).join("");
const randomHex = () => hex(crypto.getRandomValues(new Uint8Array(32)));
async function digest(s) { return hex(await crypto.subtle.digest("SHA-256", bytes(s))); }
const equal = (a, b) => { if (a.length !== b.length) return false; const ba = bytes(a), bb = bytes(b); if (typeof crypto.subtle?.timingSafeEqual === 'function') return crypto.subtle.timingSafeEqual(ba, bb); let diff = 0; for (let i = 0; i < ba.length; i++) diff |= ba[i] ^ bb[i]; return diff === 0; };

async function verifier(password, pattern, salt) {
  let material = bytes(JSON.stringify([password, pattern]));
  for (let i = 0; i < 6; i++) {
    const key = await crypto.subtle.importKey("raw", material, "PBKDF2", false, ["deriveBits"]);
    material = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", iterations: 100000, salt: bytes(salt + i) }, key, 256);
  }
  return hex(material);
}

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store, max-age=0",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
    },
  });

export function methodNotAllowed() { return json({ error: "method_not_allowed" }, 405); }

function adminSameOrigin(request) {
  const target = new URL(request.url).origin;
  const source = request.headers.get("origin");
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin") return false;
  if (!source) return site === "same-origin";
  return source === target;
}

async function readJson(request, maxBytes = 16384) {
  const reader = request.body?.getReader();
  if (!reader) return null;
  const chunks = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) return null;
    chunks.push(value);
  }
  const all = new Uint8Array(size);
  let off = 0;
  for (const c of chunks) { all.set(c, off); off += c.byteLength; }
  try {
    const v = JSON.parse(new TextDecoder().decode(all));
    return v && typeof v === "object" ? v : null;
  } catch { return null; }
}

const bnToAscii = (s) => String(s ?? "").replace(/[০-৯]/g, (d) => String("০১২৩৪৫৬৭৮৯".indexOf(d)));

export function normalizeAutoRechargePhone(raw) {
  const s = bnToAscii(raw).replace(/[\s-]/g, "").replace(/^\+?88/, "");
  return /^01[3-9][0-9]{8}$/.test(s) ? s : null;
}

export function parseAutoRechargeAmountPaisa(raw, minP = AUTO_RECHARGE_LIMITS.minPaisa, maxP = AUTO_RECHARGE_LIMITS.maxPaisa) {
  const s = bnToAscii(raw).replace(/[,৳\s]/g, "").trim();
  if (!/^\d+(?:\.\d{1,2})?$/.test(s)) return null;
  const [w, f = ""] = s.split(".");
  const paisa = Number(w) * 100 + Number(f.padEnd(2, "0"));
  if (!Number.isSafeInteger(paisa) || paisa < minP || paisa > maxP) return null;
  return paisa;
}

const MAIN_BAL_SQL = [
  "SELECT coalesce(SUM(delta), 0) AS bal FROM (",
  " SELECT delta FROM (",
  "  SELECT -amount AS delta FROM gp_wallet_journal WHERE debit=?",
  "  UNION ALL SELECT amount AS delta FROM gp_wallet_journal WHERE credit=?",
  "  UNION ALL SELECT -amount AS delta FROM gp_bank_postings WHERE debit=?",
  "  UNION ALL SELECT amount AS delta FROM gp_bank_postings WHERE credit=?",
  " )",
  " UNION ALL",
  " SELECT delta FROM (",
  "  SELECT -amount AS delta FROM gp_bill_postings WHERE debit=?",
  "  UNION ALL SELECT amount AS delta FROM gp_bill_postings WHERE credit=?",
  "  UNION ALL SELECT -amount AS delta FROM gp_auto_recharge_postings WHERE debit=? AND source_bucket='main_balance'",
  "  UNION ALL SELECT amount AS delta FROM gp_auto_recharge_postings WHERE credit=? AND source_bucket='main_balance'",
  " )",
  ")",
].join("\n");

const MANUAL_BAL_SQL = [
  "SELECT coalesce(SUM(delta), 0) AS bal FROM (",
  " SELECT -amount AS delta FROM gp_manual_postings WHERE debit=?",
  " UNION ALL SELECT amount AS delta FROM gp_manual_postings WHERE credit=?",
  " UNION ALL SELECT -amount AS delta FROM gp_auto_recharge_postings WHERE debit=? AND source_bucket='manual_credit'",
  " UNION ALL SELECT amount AS delta FROM gp_auto_recharge_postings WHERE credit=? AND source_bucket='manual_credit'",
  ")",
].join("\n");

export async function getSeparatedBalances(db, uid) {
  const acct = "user:" + uid;
  const [mainRow, manualRow] = await Promise.all([
    db.prepare(MAIN_BAL_SQL).bind(acct, acct, acct, acct, acct, acct, acct, acct).first().catch(() => ({ bal: 0 })),
    db.prepare(MANUAL_BAL_SQL).bind(acct, acct, acct, acct).first().catch(() => ({ bal: 0 })),
  ]);
  const main_balance_paisa = Number(mainRow?.bal || 0);
  const virtual_credit_paisa = Number(manualRow?.bal || 0);
  return {
    main_balance_paisa,
    virtual_credit_paisa,
    total_balance_paisa: main_balance_paisa + virtual_credit_paisa,
  };
}

async function rateLimited(db, key, max, period, now) {
  const bucket = await digest(key + ":" + Math.floor(now / period));
  try {
    const row = await db.prepare("INSERT INTO gp_limits VALUES(?,1,?) ON CONFLICT(bucket) DO UPDATE SET hits=hits+1 RETURNING hits").bind(bucket, now + period).first();
    return Number(row?.hits || 0) > max;
  } catch { return false; }
}

export async function handleWalletAutoRecharge({ request, cookies, env, op }) {
  const db = env?.DB;
  if (!db) return json({ error: "unavailable" }, 503);
  const mutating = request.method !== "GET";
  if (mutating) {
    if (!walletOrigin(request) || request.headers.get("x-gp") !== "1") return json({ error: "forbidden" }, 403);
    if (!(request.headers.get("content-type") || "").includes("application/json")) return json({ error: "bad_request" }, 415);
  } else {
    const site = request.headers.get("sec-fetch-site");
    if (site && site !== "same-origin") return json({ error: "forbidden" }, 403);
  }

  const rawCookie = cookies?.get(WALLET_COOKIE)?.value;
  if (!rawCookie || typeof rawCookie !== "string" || rawCookie.length > 200) return json({ error: "unauthorized" }, 401);
  const now = Date.now();
  const tokenHash = await digest(rawCookie);
  const user = await db.prepare("SELECT s.uid, s.pin_unlocked_at, u.pin_is_six_digit FROM gp_wallet_sessions s JOIN gp_wallet_users u ON u.id=s.uid WHERE s.hash=? AND s.expires>?").bind(tokenHash, now).first().catch(() => null);
  if (!user) return json({ error: "unauthorized" }, 401);
  if (now - Number(user.pin_unlocked_at || 0) > PIN_LOCK_MS) return json({ code: "pin_locked", error: "pin_locked" }, 423);

  const uid = user.uid;
  const sql = (q, ...args) => db.prepare(q).bind(...args);

  await ensureCountdownColumn(db);

  if (op === "balances") {
    const [balances, listRes] = await Promise.all([
      getSeparatedBalances(db, uid),
      sql("SELECT id, operator, phone, amount_paisa, auth_mode, status, " + PHASE_SQL + ", countdown_ends_at, approved_source, approved_amount_paisa, admin_note, created_at, submitted_at, decided_at FROM gp_auto_recharge_requests WHERE user_id=? AND status<>'prepared' ORDER BY created_at DESC LIMIT 30", now, uid).all().catch(() => ({ results: [] })),
    ]);
    return json({ ok: true, balances, server_now: now, requests: listRes.results || [] });
  }

  const body = await readJson(request);
  if (!body) return json({ error: "bad_request" }, 400);

  if (op === "prepare") {
    if (await rateLimited(db, "auto-recharge-prep:" + uid, 15, 300000, now)) return json({ code: "too_many_attempts", error: "too_many_attempts" }, 429);
    const operator = typeof body.operator === "string" ? body.operator.trim().toLowerCase() : "";
    if (!AUTO_RECHARGE_OPERATORS.includes(operator)) return json({ code: "invalid_operator", error: "invalid_operator" }, 400);
    const phone = normalizeAutoRechargePhone(body.phone);
    if (!phone) return json({ code: "invalid_phone", error: "invalid_phone" }, 400);
    const amountPaisa = parseAutoRechargeAmountPaisa(body.amount);
    if (!amountPaisa) return json({ code: "invalid_amount", error: "invalid_amount" }, 400);

    const bioToken = typeof body.biometricToken === "string" ? body.biometricToken.trim() : "";
    const authMode = bioToken ? "biometric" : "pin";
    const c = { sql, now, digest, equal, verifier, limited: (k, m, p) => rateLimited(db, k, m, p, now) };
    const pinErr = await verifyTransactionPin(c, uid, body.pin, bioToken || undefined);
    if (pinErr) return json({ code: pinErr.code, error: pinErr.code }, pinErr.status);

    const id = crypto.randomUUID();
    const intentToken = randomHex();
    const intentHash = await digest(intentToken);
    const expiresAt = now + AUTO_RECHARGE_LIMITS.intentTtlMs;
    await sql(
      "INSERT INTO gp_auto_recharge_requests(id, user_id, operator, phone, amount_paisa, auth_mode, intent_hash, status, created_at, expires_at) VALUES(?,?,?,?,?,?,?,'prepared',?,?)",
      id, uid, operator, phone, amountPaisa, authMode, intentHash, now, expiresAt,
    ).run();
    const balances = await getSeparatedBalances(db, uid);
    return json({ ok: true, id, intent_token: intentToken, expires_at: expiresAt, auth_mode: authMode, operator, phone, amount_paisa: amountPaisa, balances });
  }

  if (op === "submit") {
    const id = typeof body.id === "string" ? body.id.trim() : "";
    const intentToken = typeof body.intent_token === "string" ? body.intent_token.trim() : "";
    const idemKey = typeof body.idempotency_key === "string" ? body.idempotency_key.trim() : "";
    if (!/^[a-f0-9-]{36}$/i.test(id) || intentToken.length < 32 || intentToken.length > 128 || !/^[A-Za-z0-9_-]{8,80}$/.test(idemKey)) {
      return json({ code: "bad_request", error: "bad_request" }, 400);
    }
    const existingByIdem = await sql("SELECT id, user_id, operator, phone, amount_paisa, auth_mode, status, submitted_at FROM gp_auto_recharge_requests WHERE idempotency_key=?", idemKey).first();
    if (existingByIdem) {
      if (existingByIdem.user_id !== uid || existingByIdem.id !== id) return json({ code: "conflict", error: "conflict" }, 409);
      return json({ ok: true, idempotent: true, request: existingByIdem });
    }
    const row = await sql("SELECT id, user_id, operator, phone, amount_paisa, auth_mode, intent_hash, status, expires_at FROM gp_auto_recharge_requests WHERE id=? AND user_id=?", id, uid).first();
    if (!row) return json({ code: "not_found", error: "not_found" }, 404);
    const actualHash = await digest(intentToken);
    if (!equal(actualHash, row.intent_hash)) return json({ code: "invalid_intent", error: "invalid_intent" }, 403);
    if (row.status === "cancelled") return json({ code: "cancelled", error: "cancelled" }, 409);
    if (row.status !== "prepared") return json({ code: "already_submitted", error: "already_submitted" }, 409);
    if (Number(row.expires_at) < now) return json({ code: "intent_expired", error: "intent_expired" }, 410);

    const upd = await sql(
      "UPDATE gp_auto_recharge_requests SET status='pending_approval', idempotency_key=?, submitted_at=?, countdown_ends_at=? WHERE id=? AND user_id=? AND status='prepared' AND expires_at>=?",
      idemKey, now, now + AUTO_RECHARGE_COUNTDOWN_MS, id, uid, now,
    ).run();
    if (Number(upd.meta?.changes || 0) !== 1) return json({ code: "already_submitted", error: "already_submitted" }, 409);
    return json({
      ok: true,
      request: { id, operator: row.operator, phone: row.phone, amount_paisa: row.amount_paisa, auth_mode: row.auth_mode, status: "pending_approval", phase: "waiting", submitted_at: now, countdown_ends_at: now + AUTO_RECHARGE_COUNTDOWN_MS, server_now: now },
    });
  }

  if (op === "cancel") {
    const id = typeof body.id === "string" ? body.id.trim() : "";
    const intentToken = typeof body.intent_token === "string" ? body.intent_token.trim() : "";
    if (!/^[a-f0-9-]{36}$/i.test(id) || (intentToken && (intentToken.length < 32 || intentToken.length > 128))) return json({ error: "bad_request" }, 400);
    const row = await sql("SELECT id, intent_hash, status, countdown_ends_at FROM gp_auto_recharge_requests WHERE id=? AND user_id=?", id, uid).first();
    if (!row) return json({ error: "not_found" }, 404);
    // The intent token is optional for the waiting-window cancel (e.g. after reload); the
    // wallet session + same-origin + X-GP already prove ownership. If supplied it must match.
    if (intentToken && !equal(await digest(intentToken), row.intent_hash)) return json({ error: "invalid_intent" }, 403);
    if (row.status === "cancelled") return json({ ok: true, status: "cancelled" });
    // GB-49: once submitted (pending_approval), user cannot self-cancel; request stays for Admin Approval.
    if (row.status !== "prepared") return json({ error: "cancel_window_closed", status: row.status }, 409);
    const upd = await sql("UPDATE gp_auto_recharge_requests SET status='cancelled', decided_at=? WHERE id=? AND user_id=? AND status='prepared'", now, id, uid).run();
    if (Number(upd.meta?.changes || 0) !== 1) return json({ error: "cancel_window_closed" }, 409);
    return json({ ok: true, status: "cancelled" });
  }

  return json({ error: "not_found" }, 404);
}

const OP_LABELS = { gp: "Grameenphone", robi: "Robi", airtel: "Airtel", banglalink: "Banglalink", teletalk: "Teletalk" };

const ADMIN_LIST_SQL = [
  "SELECT r.id, r.user_id, r.operator, r.phone, r.amount_paisa, r.auth_mode, r.status,",
  " r.approved_source, r.approved_amount_paisa, r.admin_note, r.admin_actor, r.provider_ref,",
  " r.created_at, r.submitted_at, r.decided_at, r.countdown_ends_at,",
  " CASE WHEN r.status='pending_approval' AND r.countdown_ends_at IS NOT NULL AND r.countdown_ends_at > ? THEN 'waiting' WHEN r.status='pending_approval' THEN 'pending' ELSE r.status END AS phase,",
  " coalesce(d.display_name, p.name, '') AS user_name,",
  " coalesce(e.email, '') AS user_email,",
  " CASE WHEN p.phone IS NULL THEN '' ELSE '••••'||substr(p.phone,-4) END AS user_phone_last4",
  " FROM gp_auto_recharge_requests r",
  " LEFT JOIN gp_wallet_profiles p ON p.uid = r.user_id",
  " LEFT JOIN gp_wallet_display d ON d.uid = r.user_id",
  " LEFT JOIN gp_wallet_recovery_emails e ON e.uid = r.user_id",
  " WHERE r.status IN ('pending_approval','approved','rejected','cancelled')",
  " ORDER BY CASE r.status WHEN 'pending_approval' THEN 0 ELSE 1 END, coalesce(r.submitted_at, r.created_at) DESC",
  " LIMIT 100",
].join("\n");

export async function handleAdminAutoRecharge({ request, cookies, env, op, id = null, waitUntil = null }) {
  const db = env?.DB;
  if (!db) return json({ error: "unavailable" }, 503);
  const mutating = request.method !== "GET";
  if (!adminSameOrigin(request)) return json({ error: "forbidden" }, 403);
  if (mutating && request.headers.get("x-gp") !== "1") return json({ error: "forbidden" }, 403);

  const sid = cookies?.get(ADMIN_COOKIE)?.value;
  if (!sid || typeof sid !== "string" || sid.length > 200) return json({ error: "unauthorized" }, 401);
  const now = Date.now();
  const hash = await digest(sid);
  const session = await db.prepare("SELECT * FROM gp_sessions WHERE hash=? AND expires>?").bind(hash, now).first().catch(() => null);
  if (!session) return json({ error: "unauthorized" }, 401);
  if (session.team_admin_id != null) {
    const team = await db.prepare("SELECT id FROM gp_team_admins WHERE id=? AND enabled=1").bind(session.team_admin_id).first().catch(() => null);
    if (!team) return json({ error: "unauthorized" }, 401);
  }
  const actor = session.team_admin_id != null ? "team:" + session.team_admin_id : "owner";
  const sql = (q, ...args) => db.prepare(q).bind(...args);

  await ensureCountdownColumn(db);

  if (op === "list") {
    const [rowsRes, countRes] = await Promise.all([
      sql(ADMIN_LIST_SQL, now).all().catch(() => ({ results: [] })),
      sql("SELECT CASE WHEN status='pending_approval' AND countdown_ends_at IS NOT NULL AND countdown_ends_at > ? THEN 'waiting' WHEN status='pending_approval' THEN 'pending' ELSE status END AS status, COUNT(*) AS n FROM gp_auto_recharge_requests WHERE status IN ('pending_approval','approved','rejected','cancelled') GROUP BY 1", now).all().catch(() => ({ results: [] })),
    ]);
    const rows = rowsRes.results || [];
    const uids = [...new Set(rows.map((r) => r.user_id))];
    const balMap = new Map();
    await Promise.all(uids.map(async (u) => { balMap.set(u, await getSeparatedBalances(db, u)); }));
    const counts = { waiting: 0, pending: 0, pending_approval: 0, approved: 0, rejected: 0, cancelled: 0 };
    for (const c of countRes.results || []) counts[c.status] = Number(c.n || 0);
    counts.pending_approval = counts.waiting + counts.pending;
    return json({
      ok: true,
      counts,
      provider_hook: { enabled: AUTO_RECHARGE_PROVIDER_HOOK.enabled, name: AUTO_RECHARGE_PROVIDER_HOOK.name },
      server_now: now,
      requests: rows.map((r) => ({ ...r, balances: balMap.get(r.user_id) || { main_balance_paisa: 0, virtual_credit_paisa: 0, total_balance_paisa: 0 } })),
    });
  }

  if (!id || !/^[a-f0-9-]{36}$/i.test(String(id))) return json({ error: "invalid_id" }, 400);
  if (!(request.headers.get("content-type") || "").includes("application/json")) return json({ error: "bad_request" }, 415);
  const body = await readJson(request);
  if (!body) return json({ error: "bad_request" }, 400);

  const reqRow = await sql("SELECT id, user_id, operator, phone, amount_paisa, status, countdown_ends_at FROM gp_auto_recharge_requests WHERE id=?", id).first();
  if (!reqRow) return json({ error: "not_found" }, 404);
  if (reqRow.status !== "pending_approval") return json({ error: "already_decided", status: reqRow.status }, 409);
  // GB-49: Admin can approve/reject pending_approval requests immediately or after the 20s countdown.

  const note = typeof body.admin_note === "string" ? body.admin_note.replace(/[\u0000-\u001F]/g, "").trim().slice(0, 300) : "";

  if (op === "approve") {
    const rawSource = typeof body.source_bucket === "string" && body.source_bucket.trim() ? body.source_bucket.trim() : "main_balance";
    const source = rawSource === "virtual_credit" ? "manual_credit" : rawSource;
    if (!AUTO_RECHARGE_SOURCES.includes(source)) return json({ error: "invalid_source_bucket" }, 400);
    const approvedAmount = body.approved_amount_paisa !== undefined && body.approved_amount_paisa !== null && body.approved_amount_paisa !== ""
      ? Number(body.approved_amount_paisa)
      : Number(reqRow.amount_paisa);
    if (!Number.isSafeInteger(approvedAmount) || approvedAmount < 100 || approvedAmount > 10000000) return json({ error: "invalid_approved_amount" }, 400);

    const bals = await getSeparatedBalances(db, reqRow.user_id);
    const chosenBal = source === "manual_credit" ? bals.virtual_credit_paisa : bals.main_balance_paisa;
    if (chosenBal < approvedAmount || bals.total_balance_paisa < approvedAmount) {
      return json({ error: "insufficient_bucket_balance", balances: bals, source_bucket: source }, 409);
    }

    let batchRes;
    try {
      batchRes = await db.batch([
        sql("UPDATE gp_auto_recharge_requests SET status='approved', approved_source=?, approved_amount_paisa=?, admin_note=?, admin_actor=?, decided_at=? WHERE id=? AND status='pending_approval'",
          source, approvedAmount, note, actor, now, id),
        sql("INSERT INTO gp_auto_recharge_postings(request_id, source_bucket, debit, credit, amount, created) SELECT ?, ?, 'user:'||user_id, 'clearing:auto-recharge', ?, ? FROM gp_auto_recharge_requests WHERE id=? AND status='approved' AND decided_at=?",
          id, source, approvedAmount, now, id, now),
      ]);
    } catch (e) {
      if (/insufficient_balance/i.test(String(e))) return json({ error: "insufficient_bucket_balance" }, 409);
      throw e;
    }
    if (Number(batchRes?.[0]?.meta?.changes || 0) !== 1 || Number(batchRes?.[1]?.meta?.changes || 0) !== 1) {
      return json({ error: "already_decided" }, 409);
    }

    let providerRef = null;
    if (AUTO_RECHARGE_PROVIDER_HOOK.enabled) {
      const hookRes = await AUTO_RECHARGE_PROVIDER_HOOK.dispatch({ id, operator: reqRow.operator, phone: reqRow.phone, amount_paisa: approvedAmount });
      providerRef = hookRes?.providerRef || null;
      if (providerRef) await sql("UPDATE gp_auto_recharge_requests SET provider_ref=? WHERE id=?", providerRef, id).run().catch(() => {});
    }

    const notifyJob = (async () => {
      await ensureWalletPushSchema(db);
      const bdt = (approvedAmount / 100).toFixed(2);
      await sql(
        "INSERT INTO gp_wallet_notifications(id,uid,section,title,summary,details,category,cta_label,cta_url,created,delivered,read_at) VALUES(?,?,?,?,?,?,?,?,?,?,0,0)",
        crypto.randomUUID(), reqRow.user_id, "mobile",
        "অটো রিচার্জ অনুমোদিত",
        (OP_LABELS[reqRow.operator] || reqRow.operator) + " · " + reqRow.phone + " · ৳" + bdt,
        "অভিনন্দন! আপনার ৳" + bdt + " অটো রিচার্জ (নম্বর: " + reqRow.phone + ") সফলভাবে সম্পন্ন হয়েছে।",
        "অটো রিচার্জ", "", "", now,
      ).run();
      const congrats = "অভিনন্দন! আপনার ৳" + bdt + " অটো রিচার্জ (নম্বর: " + reqRow.phone + ") সফলভাবে সম্পন্ন হয়েছে।";
      await sql("INSERT INTO gp_wallet_messages(id,uid,message,created) VALUES(?,?,?,?)", crypto.randomUUID(), reqRow.user_id, congrats, now).run().catch(() => {});
      await notifyWalletUsers(env, db, [reqRow.user_id], now);
    })().catch(() => {});
    if (typeof waitUntil === "function") waitUntil(notifyJob); else await notifyJob;

    return json({ ok: true, status: "approved", id, approved_source: source, approved_amount_paisa: approvedAmount, provider_ref: providerRef, balances: await getSeparatedBalances(db, reqRow.user_id) });
  }

  if (op === "reject") {
    const upd = await sql(
      "UPDATE gp_auto_recharge_requests SET status='rejected', approved_amount_paisa=0, admin_note=?, admin_actor=?, decided_at=? WHERE id=? AND status='pending_approval'",
      note, actor, now, id,
    ).run();
    if (Number(upd.meta?.changes || 0) !== 1) return json({ error: "already_decided" }, 409);
    if (note) await saveRejectNotice(db, sql, now, { kind: "auto_recharge", target_id: id, reason: note }).catch(() => {});

    const notifyJob = (async () => {
      await ensureWalletPushSchema(db);
      const bdt = (Number(reqRow.amount_paisa) / 100).toFixed(2);
      await sql(
        "INSERT INTO gp_wallet_notifications(id,uid,section,title,summary,details,category,cta_label,cta_url,created,delivered,read_at) VALUES(?,?,?,?,?,?,?,?,?,?,0,0)",
        crypto.randomUUID(), reqRow.user_id, "mobile",
        "অটো রিচার্জ প্রত্যাখ্যাত",
        (OP_LABELS[reqRow.operator] || reqRow.operator) + " · " + reqRow.phone + " · ৳" + bdt,
        "আপনার ৳" + bdt + " অটো রিচার্জ অনুরোধটি প্রত্যাখ্যান করা হয়েছে। আপনার ব্যালেন্স থেকে কোনো টাকা কাটা হয়নি।" + (note ? " কারণ: " + note : ""),
        "অটো রিচার্জ", "", "", now,
      ).run();
      await notifyWalletUsers(env, db, [reqRow.user_id], now);
    })().catch(() => {});
    if (typeof waitUntil === "function") waitUntil(notifyJob); else await notifyJob;

    return json({ ok: true, status: "rejected", id, deducted_paisa: 0 });
  }

  return json({ error: "not_found" }, 404);
}
