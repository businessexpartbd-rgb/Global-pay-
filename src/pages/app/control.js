import { saveRejectNotice } from "../../lib/reject-notices.js";
import {
  ensureRequests,
  guestRequest,
  ownerRequests,
} from "../../lib/requests.js";
import { customerLedger, ownerLedger } from "../../lib/ledger.js";
import { validateTurnstile } from "../../lib/wallet-turnstile.js";
import initialSchema from "../../../migrations/0001_wallet_console.sql?raw";
import { walletOrigin } from "../../lib/wallet-origin.js";
import {
  emailConfigured,
  normalizeEmail,
  sendEmail,
  OTP_TTL_MS,
} from "../../lib/wallet-email.js";
import { env } from "cloudflare:workers";
import { notify, allowed } from "../../lib/wallet-push.js";

const bytes = (s) => new TextEncoder().encode(s);
const hex = (b) =>
  Array.from(new Uint8Array(b), (n) => n.toString(16).padStart(2, "0")).join(
    "",
  );
const random = () => hex(crypto.getRandomValues(new Uint8Array(32)));
const digest = async (s) =>
  hex(await crypto.subtle.digest("SHA-256", bytes(s)));
const equal = (a, b) =>
  a.length === b.length && crypto.subtle.timingSafeEqual(bytes(a), bytes(b));
const sixDigit = () => {
  const buf = new Uint32Array(1),
    limit = Math.floor(0x100000000 / 1000000) * 1000000;
  let n;
  do {
    crypto.getRandomValues(buf);
    n = buf[0];
  } while (n >= limit);
  return String(n % 1000000).padStart(6, "0");
};

async function verifier(password, pattern, salt) {
  let material = bytes(JSON.stringify([password, pattern]));
  // Workers caps iterations per invocation.
  for (let i = 0; i < 6; i++) {
    const key = await crypto.subtle.importKey(
      "raw",
      material,
      "PBKDF2",
      false,
      ["deriveBits"],
    );
    material = await crypto.subtle.deriveBits(
      {
        name: "PBKDF2",
        hash: "SHA-256",
        iterations: 100000,
        salt: bytes(salt + i),
      },
      key,
      256,
    );
  }
  return hex(material);
}

// The calculator gate is distinct from the account's email/password login.
async function matchesCalculatorGate(account, code) {
  if (!account || !/^[0-9]{5,18}$/.test(code)) return false;
  if (!account.gate) return code === "12345"; // pre-migration legacy account only
  return equal(await digest(account.salt + code), account.gate);
}

async function verifyOwnerCode(code, owner) {
  if (!owner || typeof code !== "string" || code.length < 5 || code.length > 128)
    return false;
  const v2 = await verifier(code, "calc-v2", owner.salt);
  if (equal(v2, owner.verifier)) return true;
  const v1 = await verifier(code, "12369", owner.salt);
  return equal(v1, owner.verifier);
}

function adminVerifyEmail(code) {
  const safeCode = String(code).replace(/[^0-9]/g, "");
  const subject =
    "Global Pay · অ্যাডমিন ইমেইল যাচাই কোড / Admin email verification: " +
    safeCode;
  const text = [
    "Global Pay Admin",
    "",
    "আপনার অ্যাডমিন ইমেইল যাচাইয়ের ৬ সংখ্যার কোড:",
    safeCode,
    "",
    "এই কোডটির মেয়াদ ৫ মিনিট।",
    "---",
    "Your 6-digit admin email verification code:",
    safeCode,
    "",
    "This code expires in 5 minutes.",
  ].join("\n");
  const html = `<!doctype html><html lang="bn"><meta charset="utf-8"><body style="margin:0;padding:24px;background:#0f172a;color:#f8fafc;font-family:system-ui,sans-serif;"><div style="max-width:460px;margin:auto;background:#1e293b;border-radius:16px;padding:28px;border:1px solid #334155;"><h2 style="margin:0 0 12px;color:#34d399;">Global Pay · ইমেইল যাচাই</h2><p style="margin:0 0 16px;color:#cbd5e1;">আপনার অ্যাডমিন ইমেইল যাচাই করতে নিচের ৬ সংখ্যার কোডটি ব্যবহার করুন (মেয়াদ ৫ মিনিট):</p><div style="background:#0f172a;border:2px dashed #10b981;border-radius:12px;padding:16px;text-align:center;font-family:monospace;font-size:36px;letter-spacing:10px;color:#6ee7b7;font-weight:700;">${safeCode}</div><p style="margin:16px 0 0;font-size:13px;color:#94a3b8;">Your 6-digit admin email verification code. Expires in 5 minutes.</p></div></body></html>`;
  return { subject, text, html };
}

const reply = (status, data = {}) =>
  Response.json(data, {
    status,
    headers: {
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Cross-Origin-Resource-Policy": "same-origin",
    },
  });

const admin = "__Host-gp-console",
  guest = "__Host-gp-demo",
  life = 365 * 86400, // persistent session renewed on authenticated use
  CALC_UNLOCK_MS = 120_000;

// The calculator unlock lease is tied to the HttpOnly authenticated session,
// never to a shared PIN, browser storage, or an IP address.
async function ensureCalcLease(db) {
  await db.prepare("CREATE TABLE IF NOT EXISTS gp_admin_calc_lease (session_hash TEXT PRIMARY KEY, unlock_until INTEGER NOT NULL DEFAULT 0)").run();
}
async function ensureCalcReload(db){
  await db.prepare("CREATE TABLE IF NOT EXISTS gp_admin_calc_reload (session_hash TEXT PRIMARY KEY, nonce_hash TEXT NOT NULL, old_until INTEGER NOT NULL, expires INTEGER NOT NULL)").run();
}
async function ensureAdminContacts(db){
  await db.prepare("CREATE TABLE IF NOT EXISTS gp_admin_contacts (account_id TEXT PRIMARY KEY, phone TEXT NOT NULL, created INTEGER NOT NULL)").run();
}
async function ensureAdminInvites(db) {
  await db.prepare("CREATE TABLE IF NOT EXISTS gp_admin_invites (digest TEXT PRIMARY KEY, email TEXT NOT NULL, expires INTEGER NOT NULL, used INTEGER NOT NULL DEFAULT 0)").run();
}
// One-time recovery for the primary owner's forgotten calculator PIN. The first
// 12345 from the owner's own signed-in session clears the stored PIN (12345 then
// works until a new one is saved). The marker row stops it from ever repeating.
async function resetOwnerPinOnce(db, now) {
  await db.prepare("CREATE TABLE IF NOT EXISTS gp_admin_pin_reset (id INTEGER PRIMARY KEY, done INTEGER NOT NULL)").run();
  const first = await db.prepare("INSERT OR IGNORE INTO gp_admin_pin_reset(id,done) VALUES(1,?) RETURNING id").bind(now).first();
  if (first) await db.prepare("UPDATE gp_owner SET gate='' WHERE id=1").run();
  return !!first;
}
async function grantCalcLease(db, sessionHash, now) {
  const unlockUntil = now + CALC_UNLOCK_MS;
  await ensureCalcReload(db);
  await db.batch([
    db.prepare("DELETE FROM gp_admin_calc_reload WHERE session_hash=?").bind(sessionHash),
    db.prepare("INSERT INTO gp_admin_calc_lease(session_hash,unlock_until) VALUES(?,?) ON CONFLICT(session_hash) DO UPDATE SET unlock_until=excluded.unlock_until").bind(sessionHash,unlockUntil),
  ]);
  return unlockUntil;
}

export async function POST({ request, cookies, locals }) {
  try {
    if (
      !walletOrigin(request) ||
      request.headers.get("content-type") !== "application/json" ||
      request.headers.get("x-gp") !== "1"
    )
      return reply(403);
    const maxBody = 196608;
    if (Number(request.headers.get("content-length")) > maxBody)
      return reply(413);
    const reader = request.body?.getReader();
    if (!reader) return reply(400);
    const decoder = new TextDecoder();
    let raw = "",
      received = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      received += value.byteLength;
      if (received > maxBody) {
        await reader.cancel();
        return reply(413);
      }
      raw += decoder.decode(value, { stream: true });
    }
    raw += decoder.decode();
    const b = JSON.parse(raw),
      now = Date.now(),
      db = env.DB;
    const sql = (q, ...args) => db.prepare(q).bind(...args);
    const cookie = (name, value, sameSite = "strict") =>
      cookies.set(name, value, {
        secure: true,
        httpOnly: true,
        sameSite,
        path: "/",
        maxAge: value ? life : 0,
      });
    const adminCookie = (value) => cookie(admin, value, "lax");
    const log = (kind, actor = "owner", amount = null) =>
      sql(
        "INSERT INTO gp_events(created,kind,actor,amount) VALUES(?,?,?,?)",
        now,
        kind,
        actor,
        amount,
      );
    const limited = async (key, max, period) => {
      const bucket = await digest(key + ":" + Math.floor(now / period));
      const hit = () =>
        sql(
          "INSERT INTO gp_limits VALUES(?,1,?) ON CONFLICT(bucket) DO UPDATE SET hits=hits+1 RETURNING hits",
          bucket,
          now + period,
        ).first();
      const row = await hit().catch(async (error) => {
        if (!/no such table: (?:main\.)?gp_limits\b/i.test(String(error)))
          throw error;
        const statements = initialSchema.trim().split(/;\s*(?=CREATE )/);
        await db.batch(statements.map((statement) => db.prepare(statement)));
        return hit();
      });
      return row.hits > max;
    };
    const ip = request.headers.get("cf-connecting-ip") || "local";
    const push = async () => {
      const job = notify(env, db, now).catch(() =>
        console.error("Wallet push unavailable"),
      );
      if (locals.cfContext) locals.cfContext.waitUntil(job);
      else await job;
    };
    const a = b.action;
    // Additive only: existing accounts, sessions, balances and transactions are
    // not altered when the calculator lease table is created on old D1 installs.
    if (["calc-unlock","admin-session","calc-lock","calc-reload","calc-keepalive","setup"].includes(a)) await ensureCalcLease(db);
    // Apply the additive team PIN column safely on existing D1 installations.
    // The SQL migration remains the canonical schema for fresh deployments.
    if (["calc-unlock","setup","owner-change-calculator-code"].includes(a)) {
      const cols=await sql("PRAGMA table_info(gp_team_admins)").all();
      if(cols.results?.length && !cols.results.some(col=>col.name==="gate")){
        try{await db.prepare("ALTER TABLE gp_team_admins ADD COLUMN gate TEXT NOT NULL DEFAULT ''").run();}
        catch(error){if(!/duplicate column name/i.test(String(error)))throw error;}
      }
    }
    if (
      received > 32768 &&
      !["wallet-display-save", "ledger-banner-save", "ledger-bank-save", "ledger-terms-save"].includes(a)
    )
      return reply(413);
    if (
      raw.length > 4096 &&
      ![
        "wallet-passkey-register",
        "wallet-passkey-login",
        "wallet-passkey-unlock",
        "wallet-passkey-tx-verify",
        "wallet-display-save",
        "ledger-bank-save",
        "ledger-banner-save",
        "ledger-offer-push-send",
        "ledger-terms-save",
      ].includes(a)
    )
      return reply(413);
    if (typeof a === "string" && a.startsWith("wallet-"))
      return await customerLedger({
        b,
        env,
        sql,
        db,
        cookies,
        now,
        reply,
        digest,
        random,
        verifier,
        equal,
        limited,
        ip,
        push,
        request,
        waitUntil: (job) => (locals.cfContext ? locals.cfContext.waitUntil(job) : undefined),
      });

    if (["demo", "submit", "mine"].includes(a)) {
      if (await limited("demo-global", 300, 60000)) return reply(429);
      const hash = await digest(cookies.get(guest)?.value || "");
      const who = await sql(
        "SELECT alias FROM gp_guests WHERE hash=? AND expires>?",
        hash,
        now,
      ).first();
      if (a !== "demo") {
        if (!who) return reply(401);
        await ensureRequests(db);
        return await guestRequest({ b, who: who.alias, sql, reply, push, now });
      }
      if (b.kind === "login") {
        const id = random(),
          alias = who?.alias || random().slice(0, 12);
        await db.batch([
          sql(
            "INSERT OR REPLACE INTO gp_guests VALUES(?,?,?)",
            await digest(id),
            alias,
            now + 86400000,
          ),
          log("login", alias),
        ]);
        cookie(guest, id);
      } else {
        if (!who) return reply(401);
        if (!["deposit", "withdrawal", "referral"].includes(b.kind))
          return reply(400);
        const amount = b.kind === "referral" ? null : b.amount;
        if (
          b.kind !== "referral" &&
          (!Number.isSafeInteger(amount) || amount < 1 || amount > 100000)
        )
          return reply(400);
        await log(b.kind, who.alias, amount).run();
      }
      await push();
      return reply(200);
    }

    // 3D Calculator stealth unlock endpoint
    if (a === "calc-unlock") {
      const code = typeof b.code === "string" ? b.code : "";
      if (code.length < 5 || code.length > 128)
        return reply(200, { state: "none" });
      if (await limited("calc-unlock-all", 600, 900000)) return reply(429);
      const owner = await sql("SELECT * FROM gp_owner WHERE id=1").first();
      if (!owner) return reply(200, { state: !b.fromModal && code === "12345" ? "setup" : "none" });
      if (!b.fromModal && /^[0-9]{5,18}$/.test(code)) {
        const sid = cookies.get(admin)?.value;
        if (sid) {
          const hash = await digest(sid);
          const session = await sql("SELECT team_admin_id FROM gp_sessions WHERE hash=? AND expires>?", hash, now).first();
          if (session) {
            if (code === "12345" && session.team_admin_id == null && await resetOwnerPinOnce(db, now)) owner.gate = "";
            const account = session.team_admin_id == null
              ? owner
              : await sql("SELECT salt,gate FROM gp_team_admins WHERE id=? AND enabled=1", session.team_admin_id).first();
            // A valid session is never revoked by a wrong PIN; the public
            // primary shortcut must not unlock even a legacy calculator gate.
            // An administrator can explicitly switch accounts with a password.
            // A valid session must NEVER be sent back or replaced server-side.
            if (!account) return reply(401, { code: "account_unavailable" });
            // 12345 unlocks only the primary owner's own signed-in session, and
            // only while it is still that account's PIN (or a legacy empty gate).
            if ((code !== "12345" || session.team_admin_id == null) && await matchesCalculatorGate(account, code)) {
              return reply(200, { state: "unlocked", unlockUntil: await grantCalcLease(db,hash,now) });
            }
            return reply(200, { state: "none" });
          }
        }
        // The primary 12345 code reveals sign-in only when there is NO valid
        // authenticated session. It never grants an authenticated unlock.
        if (code === "12345") return reply(200, { state: "passcode" });
        // A signed-out administrator can also use their own numeric gate to
        // reach the email/password + Turnstile challenge.
        if (await matchesCalculatorGate(owner, code)) return reply(200, { state: "passcode" });
        const admins = await sql("SELECT salt,gate FROM gp_team_admins WHERE enabled=1").all();
        for (const account of admins.results || []) {
          if (await matchesCalculatorGate(account, code)) return reply(200, { state: "passcode" });
        }
      }
      // The calculator gate only reveals the secure sign-in dialog for signed-out users.
      // Email, password and human verification are still mandatory to create a session.
      if (b.fromModal) {
        if (env.GP_TURNSTILE_SITE_KEY && env.GP_TURNSTILE_SECRET_KEY) {
          const check = await validateTurnstile(env, request, "admin-login", b.turnstileToken);
          if (check) return reply(check.status, { code: check.code });
        }
        const email = normalizeEmail(b.email);
        if (!email || (await limited("team-login-email:" + email, 12, 900000))) return reply(401);
        let teamId = null;
        let valid = email === owner.email && await verifyOwnerCode(code, owner);
        if (!valid) {
          const member = await sql("SELECT * FROM gp_team_admins WHERE email=? AND enabled=1", email).first();
          if (member && equal(await verifier(code, "calc-v2", member.salt), member.verifier)) {
            valid = true;
            teamId = member.id;
          }
        }
        if (!valid) { await log("denied", "admin-login").run(); return reply(401); }
        const id = random(), sessionHash=await digest(id);
        await sql("INSERT INTO gp_sessions(hash,expires,team_admin_id) VALUES(?,?,?)",sessionHash,now+life*1000,teamId).run();
        const unlockUntil=await grantCalcLease(db,sessionHash,now);
        await log("signin", email).run();
        adminCookie(id);
        return reply(200,{state:"unlocked",unlockUntil});
      }
      return reply(200, { state: "none" });
    }

    // First-time Admin Sign-up (email + confirmEmail, code + confirmCode, min 6 chars)
    if (a === "setup") {
      // The calculator entry code is public, never an enrollment credential.
      // The existing deployment's private enrollment secret authorizes new operators.
      const enrollment = typeof env.GP_SETUP_TOKEN === "string" ? env.GP_SETUP_TOKEN : "";
      const supplied = typeof b.token === "string" ? b.token : "";
      if (supplied.length > 256 || supplied.length < 32) return reply(403,{code:"admin_enrollment_required"});
      const bootstrap = enrollment.length >= 32 && equal(await digest(enrollment), await digest(supplied));
      const inviteHash = await digest(supplied);
      const invitedEmail = normalizeEmail(b.email);
      if (!bootstrap) {
        if (!invitedEmail) return reply(403,{code:"admin_enrollment_required"});
        await ensureAdminInvites(db);
        const validInvite=await sql("SELECT digest FROM gp_admin_invites WHERE digest=? AND email=? AND expires>? AND used=0",inviteHash,invitedEmail,now).first();
        if (!validInvite) return reply(403,{code:"admin_enrollment_required"});
      }
      const check = await validateTurnstile(env, request, "admin-setup", b.turnstileToken);
      if (check) return reply(check.status, { code: check.code });
      if (await limited("global", 200, 900000))
        return reply(429);
      const email = normalizeEmail(b.email),
        confirmEmail = normalizeEmail(b.confirmEmail),
        code = typeof b.code === "string" ? b.code : "",
        confirmCode = typeof b.confirmCode === "string" ? b.confirmCode : "",
        calculatorPin = typeof b.calculatorPin === "string" ? b.calculatorPin : "",
        confirmCalculatorPin = typeof b.confirmCalculatorPin === "string" ? b.confirmCalculatorPin : "";
      const phoneInput=typeof b.phone==="string"?b.phone.trim():"";
      const phone=phoneInput.replace(/^\+?880/,"0");
      if (!/^01[3-9]\d{8}$/.test(phone))return reply(400,{code:"invalid_admin_contact"});
      await ensureAdminContacts(db);
      if (
        !email ||
        email !== confirmEmail ||
        code.length < 6 ||
        code.length > 128 ||
        code !== confirmCode ||
        !/^[0-9]{6}$/.test(calculatorPin) ||
        calculatorPin !== confirmCalculatorPin ||
        calculatorPin === code
      )
        return reply(400, { code: "invalid_details" });
      const owner = await sql("SELECT id,email FROM gp_owner WHERE id=1").first();
      if (owner) {
        if (email===owner.email) return reply(409,{code:"duplicate_or_full"});
        const duplicate=await sql("SELECT id FROM gp_team_admins WHERE email=?",email).first();
        if(duplicate)return reply(409,{code:"duplicate_or_full"});
        if(!bootstrap){
          const consumed=await sql("UPDATE gp_admin_invites SET used=1 WHERE digest=? AND email=? AND expires>? AND used=0 RETURNING digest",inviteHash,email,now).first();
          if(!consumed)return reply(403,{code:"admin_enrollment_required"});
        }
        const salt=random(),v=await verifier(code,"calc-v2",salt),gate=await digest(salt+calculatorPin),id=random();
        try {
          const inserted=await sql("INSERT INTO gp_team_admins(email,salt,verifier,gate,created) VALUES(?,?,?,?,?)",email,salt,v,gate,now).run();
          await sql("INSERT INTO gp_admin_contacts(account_id,phone,created) VALUES(?,?,?)","team:"+inserted.meta.last_row_id,phone,now).run();
          const sessionHash=await digest(id);
          await sql("INSERT INTO gp_sessions(hash,expires,team_admin_id) VALUES(?,?,?)",sessionHash,now+life*1000,inserted.meta.last_row_id).run();
          const unlockUntil=await grantCalcLease(db,sessionHash,now);
          await log("setup",email).run();
          adminCookie(id);return reply(200,{ok:true,email,unlockUntil});
        }catch{return reply(409,{code:"duplicate_or_full"});}
      }
      if(!bootstrap)return reply(403,{code:"admin_enrollment_required"});
      const salt = random(),
        v = await verifier(code, "calc-v2", salt),
        gate = await digest(salt + calculatorPin),
        id = random();
      await db.batch([
        sql(
          "INSERT INTO gp_owner(id,email,salt,verifier,gate,email_verified) VALUES(1,?,?,?,?,0)",
          email,
          salt,
          v,
          gate,
        ),
        sql("INSERT INTO gp_admin_contacts(account_id,phone,created) VALUES(?,?,?)","owner",phone,now),
        sql("DELETE FROM gp_limits WHERE expires<?", now),
        sql("DELETE FROM gp_sessions WHERE expires<?", now),
        sql(
          "INSERT INTO gp_sessions(hash,expires) VALUES(?,?)",
          await digest(id),
          now + life * 1000,
        ),
        log("setup"),
      ]);
      const unlockUntil=await grantCalcLease(db,await digest(id),now);
      adminCookie(id);
      return reply(200, { ok: true, email, unlockUntil });
    }

    // Authenticated admin session check
    const sid = cookies.get(admin)?.value;
    if (!sid) return reply(401);
    const hash = await digest(sid);
    const session = await sql(
      "SELECT * FROM gp_sessions WHERE hash=? AND expires>?",
      hash,
      now,
    ).first();
    if (!session) return reply(401);
    if (session.team_admin_id != null && !await sql("SELECT id FROM gp_team_admins WHERE id=? AND enabled=1",session.team_admin_id).first()) return reply(401);
    // Sliding session: closing or minimizing the installed app never revokes authentication.
    // Renew expiry and persistent cookie on active authenticated requests.
    if (session.expires < now + (life - 7 * 86400) * 1000) {
      await sql("UPDATE gp_sessions SET expires=? WHERE hash=?",now+life*1000,hash).run();
      adminCookie(sid);
    }
    if (a === "admin-session") {
      // Reissue the same persistent cookie on each authenticated app launch.
      // Never replace the session or extend the calculator unlock lease here.
      adminCookie(sid);
      const lease=await sql("SELECT unlock_until FROM gp_admin_calc_lease WHERE session_hash=?",hash).first();
      return reply(200,{authenticated:true,unlockUntil:Number(lease?.unlock_until||0)>now?Number(lease.unlock_until):0,adminKey:session.team_admin_id==null?"owner":"team-"+session.team_admin_id});
    }
    if (a === "calc-keepalive") {
      // Do not recreate an expired/revoked lease, including after a tab exits.
      const expected = Number(b.unlockUntil);
      if (!Number.isSafeInteger(expected) || expected <= now)
        return reply(423, { code: "calculator_locked" });
      const until = now + CALC_UNLOCK_MS;
      const renewed = await sql(
        "UPDATE gp_admin_calc_lease SET unlock_until=? WHERE session_hash=? AND unlock_until=? AND unlock_until>? RETURNING unlock_until",
        until, hash, expected, now,
      ).first();
      if (!renewed) return reply(423, { code: "calculator_locked" });
      return reply(200, { unlockUntil: renewed.unlock_until });
    }
    if (a === "calc-lock") {
      await ensureCalcReload(db);
      const nonce=typeof b.reloadNonce==="string"?b.reloadNonce:"",old=Number(b.unlockUntil);
      if(/^[0-9a-f-]{36}$/i.test(nonce)&&Number.isSafeInteger(old)&&old>now){
        // A same-tab reload gets a brief, single-use handoff. An explicit lock
        // does not. Compare the old lease to avoid a late exit locking a new one.
        await db.batch([
          sql("INSERT INTO gp_admin_calc_reload(session_hash,nonce_hash,old_until,expires) SELECT session_hash,?,?,? FROM gp_admin_calc_lease WHERE session_hash=? AND unlock_until=? AND unlock_until>? ON CONFLICT(session_hash) DO UPDATE SET nonce_hash=excluded.nonce_hash,old_until=excluded.old_until,expires=excluded.expires",await digest(nonce),old,now+20000,hash,old,now),
          sql("DELETE FROM gp_admin_calc_lease WHERE session_hash=? AND unlock_until=?",hash,old),
        ]);
      }else{
        await db.batch([sql("DELETE FROM gp_admin_calc_reload WHERE session_hash=?",hash),sql("DELETE FROM gp_admin_calc_lease WHERE session_hash=?",hash)]);
      }
      return reply(200,{ok:true});
    }
    if(a==="calc-reload"){
      await ensureCalcReload(db);
      const nonce=typeof b.reloadNonce==="string"?b.reloadNonce:"",old=Number(b.unlockUntil);
      if(!/^[0-9a-f-]{36}$/i.test(nonce)||!Number.isSafeInteger(old))return reply(400);
      const proof=await digest(nonce),until=now+CALC_UNLOCK_MS;
      // If the exit request is still in transit, renew only the exact live
      // lease. A late exit carries the old timestamp and cannot revoke it.
      const live=await sql("UPDATE gp_admin_calc_lease SET unlock_until=? WHERE session_hash=? AND unlock_until=? AND unlock_until>? RETURNING unlock_until",until,hash,old,now).first();
      if(live)return reply(200,{unlockUntil:live.unlock_until});
      // A completed exit can be resumed only with its unexpired, one-use proof.
      // The INSERT and proof deletion are atomic; a different session cannot use it.
      const [grant]=await db.batch([
        sql("INSERT INTO gp_admin_calc_lease(session_hash,unlock_until) SELECT session_hash,? FROM gp_admin_calc_reload WHERE session_hash=? AND nonce_hash=? AND old_until=? AND expires>? ON CONFLICT(session_hash) DO NOTHING",until,hash,proof,old,now),
        sql("DELETE FROM gp_admin_calc_reload WHERE session_hash=? AND nonce_hash=? AND old_until=?",hash,proof,old),
      ]);
      return grant.meta.changes===1?reply(200,{unlockUntil:until}):reply(423,{code:"calculator_locked"});
    }

    // A calculator cover is also enforced by the server. Background push
    // bookkeeping and explicit session termination remain available while locked.
    if (!["logout","revoke","pending","delivered"].includes(a)) {
      await ensureCalcLease(db);
      const lease=await sql("SELECT unlock_until FROM gp_admin_calc_lease WHERE session_hash=?",hash).first();
      if (Number(lease?.unlock_until||0)<=now) return reply(423,{code:"calculator_locked"});
    }

    // Team account management is reserved for the primary owner.
    if (a === "team-list") {
      const rows = await sql("SELECT id,email,enabled,created FROM gp_team_admins ORDER BY id").all();
      const primary=await sql("SELECT email FROM gp_owner WHERE id=1").first();
      return reply(200,{members:rows.results,primary:primary?.email||null,capacity:5,canInvite:session.team_admin_id===null});
    }
    // Owner can issue an expiring, one-use invitation. The recipient chooses
    // their own password/PIN and completes first-time human verification.
    if (a === "team-invite") {
      if(session.team_admin_id!==null)return reply(403);
      if(await limited("team-invite:"+hash,10,3600000))return reply(429);
      const email=normalizeEmail(b.email);
      if(!email)return reply(400);
      const primary=await sql("SELECT email FROM gp_owner WHERE id=1").first();
      const existing=await sql("SELECT id FROM gp_team_admins WHERE email=?",email).first();
      const count=await sql("SELECT count(*) AS n FROM gp_team_admins").first();
      if(email===primary?.email||existing||Number(count?.n||0)>=4)return reply(409,{code:"duplicate_or_full"});
      await ensureAdminInvites(db);
      const token=random(),expires=now+1800000;
      await db.batch([
        sql("UPDATE gp_admin_invites SET used=1 WHERE email=? AND used=0",email),
        sql("INSERT INTO gp_admin_invites(digest,email,expires) VALUES(?,?,?)",await digest(token),email,expires),
        log("setup","admin-invitation"),
      ]);
      return reply(200,{token,expires});
    }
    // Accounts enroll independently. No administrator can add or remove another account.
    if (a === "team-add" || a === "team-remove") return reply(403);

    if (typeof a === "string" && a.startsWith("ledger-"))
      return await ownerLedger({ b, env, sql, db, now, reply, hash, limited, adminId:session.team_admin_id, waitUntil: (job) => (locals.cfContext ? locals.cfContext.waitUntil(job) : undefined) });

    // Owner account & security settings (change code, change email, verify email)
    if (a === "owner-change-calculator-code") {
      if (await limited("admin-pin:"+hash,10,900000))return reply(429);
      const old=b.currentCode,next=b.newCode;
      // Existing 5–18-digit legacy PINs remain usable as CURRENT PINs.
      // Newly selected PINs must be six digits and cannot equal the login secret.
      if(!/^[0-9]{5,18}$/.test(old)||!/^[0-9]{6}$/.test(next)||next!==b.confirmCode||old===next)return reply(400,{code:"invalid_calculator_pin"});
      const account=session.team_admin_id===null
        ?await sql("SELECT salt,gate FROM gp_owner WHERE id=1").first()
        :await sql("SELECT salt,gate FROM gp_team_admins WHERE id=? AND enabled=1",session.team_admin_id).first();
      if(!(await matchesCalculatorGate(account,old)))return reply(401,{code:"wrong_calculator_pin"});
      const gate=await digest(account.salt+next);
      const changed=session.team_admin_id===null
        ?await sql("UPDATE gp_owner SET gate=? WHERE id=1 RETURNING id",gate).first()
        :await sql("UPDATE gp_team_admins SET gate=? WHERE id=? AND enabled=1 RETURNING id",gate,session.team_admin_id).first();
      if(!changed)return reply(409,{code:"account_not_found"});
      return reply(200,{ok:true});
    }
    if (a === "owner-change-code") {
      if (await limited("owner-sec:" + hash, 10, 900000)) return reply(429);
      const currentCode = typeof b.currentCode === "string" ? b.currentCode : "",
        newCode = typeof b.newCode === "string" ? b.newCode : "",
        confirmCode = typeof b.confirmCode === "string" ? b.confirmCode : "";
      if (newCode.length < 6 || newCode.length > 128 || newCode !== confirmCode)
        return reply(400, { code: "invalid_code" });
      const owner = session.team_admin_id===null
        ?await sql("SELECT * FROM gp_owner WHERE id=1").first()
        :await sql("SELECT * FROM gp_team_admins WHERE id=? AND enabled=1",session.team_admin_id).first();
      if (!(await verifyOwnerCode(currentCode, owner)))
        return reply(401, { code: "wrong_code" });
      // Preserve the independent calculator PIN when changing the login password.
      const v = await verifier(newCode, "calc-v2", owner.salt);
      if(session.team_admin_id===null)await sql("UPDATE gp_owner SET verifier=? WHERE id=1",v).run();
      else await sql("UPDATE gp_team_admins SET verifier=? WHERE id=?",v,session.team_admin_id).run();
      return reply(200, { ok: true });
    }

    if (a === "owner-change-email") {
      if (await limited("owner-sec:" + hash, 10, 900000)) return reply(429);
      const currentCode = typeof b.currentCode === "string" ? b.currentCode : "",
        newEmail = normalizeEmail(b.newEmail),
        confirmEmail = normalizeEmail(b.confirmEmail);
      if (!newEmail || newEmail !== confirmEmail)
        return reply(400, { code: "invalid_email" });
      const owner = session.team_admin_id===null
        ?await sql("SELECT * FROM gp_owner WHERE id=1").first()
        :await sql("SELECT * FROM gp_team_admins WHERE id=? AND enabled=1",session.team_admin_id).first();
      if (!(await verifyOwnerCode(currentCode, owner)))
        return reply(401, { code: "wrong_code" });
      if((newEmail===(await sql("SELECT email FROM gp_owner WHERE id=1").first())?.email && session.team_admin_id!==null) ||
         ((await sql("SELECT id FROM gp_team_admins WHERE email=?",newEmail).first())?.id && newEmail!==owner.email))
        return reply(409,{code:"email_taken"});
      try {
        if(session.team_admin_id===null)await db.batch([
          sql("UPDATE gp_owner SET email=?,email_verified=0 WHERE id=1",newEmail),
          sql("UPDATE gp_owner_otp SET consumed=1 WHERE consumed=0"),
        ]);
        else await sql("UPDATE gp_team_admins SET email=? WHERE id=?",newEmail,session.team_admin_id).run();
      }catch{return reply(409,{code:"email_taken"});}
      return reply(200, { ok: true, email: newEmail, emailVerified: false });
    }

    if (session.team_admin_id!==null && (a==="owner-email-send-otp"||a==="owner-email-verify-otp"))return reply(403);
    if (a === "owner-email-send-otp") {
      if (await limited("owner-otp:" + hash, 5, 900000)) return reply(429);
      if (!emailConfigured(env)) return reply(503, { code: "email_unavailable" });
      const owner = await sql(
        "SELECT email,email_verified FROM gp_owner WHERE id=1",
      ).first();
      if (!owner) return reply(404);
      const otpId = crypto.randomUUID(),
        salt = random(),
        code = sixDigit(),
        codeHash = await digest(salt + ":" + code);
      await db.batch([
        sql("DELETE FROM gp_owner_otp WHERE expires<=?", now - 86400000),
        sql("UPDATE gp_owner_otp SET consumed=1 WHERE consumed=0"),
        sql(
          "INSERT INTO gp_owner_otp(id,email,salt,code_hash,created,expires) VALUES(?,?,?,?,?,?)",
          otpId,
          owner.email,
          salt,
          codeHash,
          now,
          now + OTP_TTL_MS,
        ),
      ]);
      const sent = await sendEmail(env, owner.email, adminVerifyEmail(code));
      if (!sent) {
        await sql("DELETE FROM gp_owner_otp WHERE id=?", otpId).run();
        return reply(503, { code: "email_unavailable" });
      }
      return reply(200, {
        sent: true,
        email: owner.email,
        expiresIn: OTP_TTL_MS / 1000,
      });
    }

    if (a === "owner-email-verify-otp") {
      if (await limited("owner-verify:" + hash, 10, 900000)) return reply(429);
      const code = String(b.code || "").trim().replace(/[^0-9]/g, "");
      if (code.length !== 6) return reply(400, { code: "invalid_otp" });
      const owner = await sql("SELECT email FROM gp_owner WHERE id=1").first();
      if (!owner) return reply(404);
      const row = await sql(
        "SELECT * FROM gp_owner_otp WHERE email=? AND consumed=0 AND expires>? ORDER BY created DESC LIMIT 1",
        owner.email,
        now,
      ).first();
      if (!row || row.attempts >= 5) return reply(401, { code: "otp_expired" });
      const expected = await digest(row.salt + ":" + code);
      if (!equal(expected, row.code_hash)) {
        await sql(
          "UPDATE gp_owner_otp SET attempts=attempts+1 WHERE id=?",
          row.id,
        ).run();
        return reply(401, { code: "wrong_otp" });
      }
      await db.batch([
        sql("UPDATE gp_owner_otp SET consumed=1 WHERE id=?", row.id),
        sql("UPDATE gp_owner SET email_verified=1 WHERE id=1"),
      ]);
      return reply(200, { verified: true });
    }

    if (a === "logout" || a === "revoke") {
      await db.batch([
        a === "logout"
          ? sql("DELETE FROM gp_sessions WHERE hash=?", hash)
          : session.team_admin_id===null
            ? sql("DELETE FROM gp_sessions WHERE team_admin_id IS NULL")
            : sql("DELETE FROM gp_sessions WHERE team_admin_id=?",session.team_admin_id),
        log(a),
      ]);
      adminCookie("");
      return reply(200);
    }

    if (a === "subscribe") {
      if (
        b.endpoint !== null &&
        (!env.GP_VAPID_PUBLIC ||
          !env.GP_VAPID_JWK ||
          typeof b.endpoint !== "string" ||
          !allowed(b.endpoint))
      )
        return reply(400);
      await db.batch([
        sql(
          "UPDATE gp_sessions SET endpoint=NULL WHERE endpoint=?",
          b.endpoint,
        ),
        sql(
          "UPDATE gp_sessions SET endpoint=?,lang=? WHERE hash=?",
          b.endpoint,
          b.en ? "en" : "bn",
          hash,
        ),
      ]);
      return reply(200);
    }

    if (["requests", "decide", "pending", "delivered", "read"].includes(a))
      await ensureRequests(db);
    if (a === "requests" || a === "decide") {
      if (a === "decide" && (await limited("review" + hash, 60, 60000)))
        return reply(429);
      const res = await ownerRequests({ b, sql, hash, now, reply });
      if (a === "decide" && b.status === "rejected" && res && res.status === 200 && typeof b.reject_reason === "string" && b.reject_reason.trim())
        await saveRejectNotice(db, sql, now, { kind: "request", target_id: b.id, reason: b.reject_reason }).catch(() => {});
      return res;
    }

    const top = async () =>
      (
        await db
          .prepare("SELECT coalesce(max(id),0) AS id FROM gp_events")
          .first()
      ).id;

    if (a === "read" || a === "delivered") {
      const eventId = Number.isSafeInteger(b.id) ? b.id : 0;
      if (eventId < 0 || eventId > (await top())) return reply(400);
      if (Number.isSafeInteger(b.requestSeq) && b.requestSeq > 0)
        await sql(
          "INSERT INTO gp_request_cursor(session,delivered) SELECT ?,seq FROM gp_requests WHERE seq=? ON CONFLICT(session) DO UPDATE SET delivered=max(delivered,excluded.delivered)",
          hash,
          b.requestSeq,
        ).run();
      if (Number.isSafeInteger(b.notifId) && b.notifId > 0)
        await sql(
          a === "read"
            ? "INSERT INTO gp_notif_cursor(session,seen,delivered) VALUES(?,?,?) ON CONFLICT(session) DO UPDATE SET seen=max(seen,excluded.seen),delivered=max(delivered,excluded.delivered)"
            : "INSERT INTO gp_notif_cursor(session,seen,delivered) VALUES(?,0,?) ON CONFLICT(session) DO UPDATE SET delivered=max(delivered,excluded.delivered)",
          hash,
          ...(a === "read" ? [b.notifId, b.notifId] : [b.notifId]),
        )
          .run()
          .catch(() => {});
      if (eventId > 0)
        await sql(
          a === "read"
            ? "UPDATE gp_sessions SET seen=max(seen,?),delivered=max(delivered,?) WHERE hash=?"
            : "UPDATE gp_sessions SET delivered=max(delivered,?,?) WHERE hash=?",
          eventId,
          eventId,
          hash,
        ).run();
      return reply(200);
    }

    if (a === "pending") {
      const row = await sql(
        "SELECT count(*) AS total,max(id) AS id FROM gp_events WHERE id>? AND kind IN ('login','deposit','withdrawal','referral')",
        session.delivered,
      ).first();
      const newer = await sql(
        "SELECT count(*) AS n,max(seq) AS seq FROM gp_requests WHERE seq>coalesce((SELECT delivered FROM gp_request_cursor WHERE session=?),0)",
        hash,
      ).first();
      const notif = await sql(
        "SELECT count(*) AS n,max(id) AS id FROM gp_admin_notifications WHERE id>coalesce((SELECT delivered FROM gp_notif_cursor WHERE session=?),0)",
        hash,
      )
        .first()
        .catch(() => ({ n: 0, id: 0 }));
      const latestNotif =
        notif && notif.n > 0
          ? await sql(
              "SELECT n.id,n.kind,n.title,n.detail,n.amount,CASE WHEN n.kind='other' THEN n.actor ELSE (SELECT o.id FROM gp_wallet_orders o WHERE o.uid=n.actor AND o.created=n.created LIMIT 1) END AS target FROM gp_admin_notifications n ORDER BY n.id DESC LIMIT 1",
            )
              .first()
              .catch(() => null)
          : null;
      // GB-40: every undelivered admin notification (oldest first) so the service
      // worker can show each missed alert separately with a unique tag.
      const pendingRows = notif && notif.n > 0
        ? await sql(
            "SELECT n.id,n.kind,n.title,n.detail,n.amount,CASE WHEN n.kind='other' THEN n.actor ELSE (SELECT o.id FROM gp_wallet_orders o WHERE o.uid=n.actor AND o.created=n.created LIMIT 1) END AS target FROM gp_admin_notifications n WHERE n.id>coalesce((SELECT delivered FROM gp_notif_cursor WHERE session=?),0) ORDER BY n.id ASC LIMIT 50",
            hash,
          ).then((r) => r.results || []).catch(() => [])
        : [];
      const unreadNotif = await sql(
        "SELECT count(*) AS n FROM gp_admin_notifications WHERE id>coalesce((SELECT seen FROM gp_notif_cursor WHERE session=?),0)",
        hash,
      ).first().catch(() => ({ n: 0 }));
      const unreadEvents = await sql(
        "SELECT count(*) AS n FROM gp_events WHERE id>coalesce((SELECT seen FROM gp_sessions WHERE hash=?),0) AND kind IN ('login','deposit','withdrawal','referral')",
        hash,
      ).first().catch(() => ({ n: 0 }));
      return reply(200, {
        pendingNotifs: pendingRows,
        unreadTotal: Number(unreadNotif?.n || 0) + Number(unreadEvents?.n || 0),
        total: row.total + newer.n,
        id: row.id || session.delivered,
        requestSeq: newer.seq,
        notifCount: notif?.n || 0,
        notifId: notif?.id || 0,
        latestNotif,
        lang: session.lang,
      });
    }

    if (a !== "feed") return reply(400);
    const before = Number.isSafeInteger(b.before)
      ? b.before
      : Number.MAX_SAFE_INTEGER;
    const [rows, stats, unread, owner] = await db.batch([
      sql(
        "SELECT * FROM gp_events WHERE id<? ORDER BY id DESC LIMIT 50",
        before,
      ),
      db.prepare("SELECT kind,count(*) AS n FROM gp_events GROUP BY kind"),
      sql("SELECT count(*) AS n FROM gp_events WHERE id>?", session.seen),
      db.prepare("SELECT email,email_verified FROM gp_owner WHERE id=1"),
    ]);
    let notifications = [],
      notifUnread = 0;
    try {
      const [nRows, nUnread] = await db.batch([
        db.prepare(
          "SELECT id,created,kind,title,detail,amount,actor FROM gp_admin_notifications ORDER BY id DESC LIMIT 200",
        ),
        sql(
          "SELECT count(*) AS n FROM gp_admin_notifications WHERE id>coalesce((SELECT seen FROM gp_notif_cursor WHERE session=?),0)",
          hash,
        ),
      ]);
      notifications = nRows.results || [];
      notifUnread = nUnread.results?.[0]?.n || 0;
    } catch {}
    if (session.expires < now + (life - 86400) * 1000) {
      await sql(
        "UPDATE gp_sessions SET expires=? WHERE hash=?",
        now + life * 1000,
        hash,
      ).run();
      adminCookie(sid);
    }
    const ownerRow = session.team_admin_id===null ? owner.results?.[0]
      :await sql("SELECT email FROM gp_team_admins WHERE id=?",session.team_admin_id).first();
    return reply(200, {
      rows: rows.results,
      stats: stats.results,
      unread: unread.results[0].n,
      notifications,
      notifUnread,
      owner: ownerRow
        ? { email: ownerRow.email, emailVerified: session.team_admin_id!==null || !!ownerRow.email_verified }
        : null,
      subscribed: !!session.endpoint,
      key: env.GP_VAPID_JWK ? env.GP_VAPID_PUBLIC : null,
    });
  } catch (e) {
    return reply(e instanceof SyntaxError ? 400 : 503);
  }
}
