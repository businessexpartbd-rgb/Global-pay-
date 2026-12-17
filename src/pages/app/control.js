import {
  ensureRequests,
  guestRequest,
  ownerRequests,
} from "../../lib/requests.js";
import { customerLedger, ownerLedger } from "../../lib/ledger.js";
import initialSchema from "../../../migrations/0001_wallet_console.sql?raw";
import { walletOrigin } from "../../lib/wallet-origin.js";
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
const equal = (a, b) => crypto.subtle.timingSafeEqual(bytes(a), bytes(b));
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
  life = 34560000;
export async function POST({ request, cookies, locals }) {
  try {
    if (
      !walletOrigin(request) ||
      request.headers.get("content-type") !== "application/json" ||
      request.headers.get("x-gp") !== "1"
    )
      return reply(403);
    const maxBody=196608;
    if (Number(request.headers.get("content-length")) > maxBody) return reply(413);
    const reader=request.body?.getReader();
    if(!reader)return reply(400);
    const decoder=new TextDecoder();let raw="",received=0;
    for(;;){const {done,value}=await reader.read();if(done)break;received+=value.byteLength;if(received>maxBody){await reader.cancel();return reply(413)}raw+=decoder.decode(value,{stream:true})}
    raw+=decoder.decode();
    const b = JSON.parse(raw),
      now = Date.now(),
      db = env.DB;
    const sql = (q, ...args) => db.prepare(q).bind(...args);
    const cookie = (name, value) =>
      cookies.set(name, value, {
        secure: true,
        httpOnly: true,
        sameSite: "strict",
        path: "/",
        maxAge: value ? life : 0,
      });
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
        // Only bootstrap the static, additive v1 migration. Keep trigger bodies intact.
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
    if(received>32768&&!["wallet-display-save","ledger-banner-save"].includes(a))return reply(413);
    if(raw.length>4096 && !["wallet-passkey-register","wallet-passkey-login","wallet-display-save","ledger-banner-save"].includes(a))return reply(413);
    if (typeof a === "string" && a.startsWith("wallet-"))
      return await customerLedger({b,env,sql,db,cookies,now,reply,digest,random,verifier,equal,limited,ip,push,request});

    if (["demo", "submit", "mine"].includes(a)) {
      if (await limited("demo" + ip, 20, 60000)) return reply(429);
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
    if (a === "unlock") {
      if (
        (await limited("dots" + ip, 8, 900000)) ||
        (await limited("dots-all", 120, 900000))
      )
        return reply(429);
      if (
        typeof b.pattern !== "string" ||
        b.pattern !== "12369"
      )
        return reply(400);
      const owner = await sql(
        "SELECT salt,gate FROM gp_owner WHERE id=1",
      ).first();
      if (owner && !equal(await digest(owner.salt + b.pattern), owner.gate))
        return reply(401);
      return reply(200, { setup: !owner });
    }
    if (a === "signin" || a === "setup") {
      if (
        (await limited("auth" + ip, 6, 900000)) ||
        (await limited("global", 80, 900000))
      )
        return reply(429);
      const { password, pattern, confirm } = b,
        email = String(b.email || "")
          .trim()
          .toLowerCase();
      if (
        !/^.{1,254}$/.test(email) ||
        !/^\S+@\S+\.\S+$/.test(email) ||
        typeof password !== "string" ||
        password.length < 5 ||
        password.length > 128 ||
        typeof pattern !== "string" ||
        pattern !== "12369"
      )
        return reply(400);
      const owner = await sql("SELECT * FROM gp_owner WHERE id=1").first();
      const changes = [];
      if (a === "setup") {
        if (
          owner ||
          password !== confirm
        )
          return reply(403);
        // First-time setup needs no setup key: it sits behind the secret game
        // pattern, and gp_owner (id=1 primary key) allows only one owner ever.
        const salt = random();
        changes.push(
          sql(
            "INSERT INTO gp_owner VALUES(1,?,?,?,?)",
            email,
            salt,
            await verifier(password, pattern, salt),
            await digest(salt + pattern),
          ),
        );
      } else if (
        !owner ||
        !equal(await verifier(password, pattern, owner.salt), owner.verifier) ||
        owner.email !== email
      ) {
        await log("denied", "unknown").run();
        return reply(401);
      }
      const id = random();
      await db.batch([
        ...changes,
        sql("DELETE FROM gp_limits WHERE expires<?", now),
        sql("DELETE FROM gp_guests WHERE expires<?", now),
        sql(
          "DELETE FROM gp_sessions WHERE expires<? OR hash=?",
          now,
          await digest(cookies.get(admin)?.value || ""),
        ),
        sql(
          "INSERT INTO gp_sessions(hash,expires) VALUES(?,?)",
          await digest(id),
          now + life * 1000,
        ),
        log(a),
      ]);
      cookie(admin, id);
      return reply(200);
    }
    const sid = cookies.get(admin)?.value;
    if (!sid) return reply(401);
    const hash = await digest(sid);
    const session = await sql(
      "SELECT * FROM gp_sessions WHERE hash=? AND expires>?",
      hash,
      now,
    ).first();
    if (!session) return reply(401);
    if (typeof a === "string" && a.startsWith("ledger-"))
      return await ownerLedger({b,env,sql,db,now,reply,hash,limited});
    if (a === "logout" || a === "revoke") {
      await db.batch([
        a === "logout"
          ? sql("DELETE FROM gp_sessions WHERE hash=?", hash)
          : db.prepare("DELETE FROM gp_sessions"),
        log(a),
      ]);
      cookie(admin, "");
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
      return await ownerRequests({ b, sql, hash, now, reply });
    }
    const top = async () =>
      (
        await db
          .prepare("SELECT coalesce(max(id),0) AS id FROM gp_events")
          .first()
      ).id;
    if (a === "read" || a === "delivered") {
      if (!Number.isSafeInteger(b.id) || b.id < 0 || b.id > (await top()))
        return reply(400);
      if (Number.isSafeInteger(b.requestSeq) && b.requestSeq > 0)
        await sql(
          "INSERT INTO gp_request_cursor(session,delivered) SELECT ?,seq FROM gp_requests WHERE seq=? ON CONFLICT(session) DO UPDATE SET delivered=max(delivered,excluded.delivered)",
          hash,
          b.requestSeq,
        ).run();
      await sql(
        a === "read"
          ? "UPDATE gp_sessions SET seen=max(seen,?),delivered=max(delivered,?) WHERE hash=?"
          : "UPDATE gp_sessions SET delivered=max(delivered,?,?) WHERE hash=?",
        b.id,
        b.id,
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
      return reply(200, {
        total: row.total + newer.n,
        id: row.id || session.delivered,
        requestSeq: newer.seq,
        lang: session.lang,
      });
    }
    if (a !== "feed") return reply(400);
    const before = Number.isSafeInteger(b.before)
      ? b.before
      : Number.MAX_SAFE_INTEGER;
    const [rows, stats, unread] = await db.batch([
      sql(
        "SELECT * FROM gp_events WHERE id<? ORDER BY id DESC LIMIT 50",
        before,
      ),
      db.prepare("SELECT kind,count(*) AS n FROM gp_events GROUP BY kind"),
      sql("SELECT count(*) AS n FROM gp_events WHERE id>?", session.seen),
    ]);
    if (session.expires < now + (life - 86400) * 1000) {
      await sql(
        "UPDATE gp_sessions SET expires=? WHERE hash=?",
        now + life * 1000,
        hash,
      ).run();
      cookie(admin, sid);
    }
    return reply(200, {
      rows: rows.results,
      stats: stats.results,
      unread: unread.results[0].n,
      subscribed: !!session.endpoint,
      key: env.GP_VAPID_JWK ? env.GP_VAPID_PUBLIC : null,
    });
  } catch (e) {
    return reply(e instanceof SyntaxError ? 400 : 503);
  }
}
