// Section-aware wallet Web Push subscriptions, unread badge counts, and admin offers/notifications.
import { allowed, notifyWalletUsers } from "./wallet-push.js";

const uuid = () => crypto.randomUUID();
const clean = (s) => (typeof s === "string" ? s.trim() : "");
const isUuid = (s) => typeof s === "string" && /^[0-9a-f-]{36}$/i.test(s);

export const VALID_SECTIONS = [
  "offers",
  "mobile",
  "bill",
  "bank",
  "deposit",
  "withdraw",
  "send",
  "payment",
  "history",
  "support",
  "notices",
];

function safeCtaUrl(value) {
  const s = clean(value);
  if (!s) return "";
  if (s.startsWith("/") && !s.startsWith("//") && s.length <= 240 && !/[\s\x00-\x1f\x7f]/.test(s)) {
    return s;
  }
  try {
    const u = new URL(s);
    if (
      u.protocol === "https:" &&
      ["globalpay.agency", "www.globalpay.agency", "wallet.globalpay.agency"].includes(u.hostname) &&
      s.length <= 240
    ) {
      return u.toString();
    }
  } catch {}
  return null;
}

export async function ensureWalletPushSchema(db) {
  await db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS gp_wallet_push_subs (
      endpoint TEXT PRIMARY KEY,
      uid TEXT NOT NULL,
      p256dh TEXT NOT NULL DEFAULT '',
      auth TEXT NOT NULL DEFAULT '',
      lang TEXT NOT NULL DEFAULT 'bn',
      created INTEGER NOT NULL,
      updated INTEGER NOT NULL
    )`),
    db.prepare("CREATE INDEX IF NOT EXISTS gp_wallet_push_subs_uid ON gp_wallet_push_subs(uid, updated DESC)"),
    db.prepare(`CREATE TABLE IF NOT EXISTS gp_wallet_notifications (
      id TEXT PRIMARY KEY,
      uid TEXT NOT NULL,
      section TEXT NOT NULL DEFAULT 'offers',
      title TEXT NOT NULL,
      summary TEXT NOT NULL,
      details TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT '',
      cta_label TEXT NOT NULL DEFAULT '',
      cta_url TEXT NOT NULL DEFAULT '',
      created INTEGER NOT NULL,
      delivered INTEGER NOT NULL DEFAULT 0,
      read_at INTEGER NOT NULL DEFAULT 0
    )`),
    db.prepare("CREATE INDEX IF NOT EXISTS gp_wallet_notifications_uid_created ON gp_wallet_notifications(uid, created DESC, id DESC)"),
    db.prepare("CREATE INDEX IF NOT EXISTS gp_wallet_notifications_uid_unread ON gp_wallet_notifications(uid, section, read_at)"),
    db.prepare("CREATE INDEX IF NOT EXISTS gp_wallet_notifications_uid_pending ON gp_wallet_notifications(uid, delivered, created ASC)"),
    db.prepare("CREATE TABLE IF NOT EXISTS gp_wallet_notice_reads (uid TEXT NOT NULL, message_id TEXT NOT NULL, seen INTEGER NOT NULL, PRIMARY KEY(uid,message_id))"),
  ]);
}

export async function computeUnreadCounts(sql, uid) {
  const [notifRows, legacyRow] = await Promise.all([
    sql(
      "SELECT section, count(*) AS n FROM gp_wallet_notifications WHERE uid=? AND read_at=0 GROUP BY section",
      uid,
    ).all(),
    sql(
      "SELECT count(*) AS n FROM (SELECT uid,id FROM gp_wallet_messages WHERE uid=? ORDER BY created DESC,id DESC LIMIT 50) m WHERE NOT EXISTS(SELECT 1 FROM gp_wallet_notice_reads r WHERE r.uid=m.uid AND r.message_id=m.id)",
      uid,
    ).first(),
  ]);
  const counts = {};
  let total = 0;
  for (const row of notifRows.results || []) {
    const sec = VALID_SECTIONS.includes(row.section) ? row.section : "offers";
    const n = Number(row.n || 0);
    if (n > 0) {
      counts[sec] = (counts[sec] || 0) + n;
      total += n;
    }
  }
  const legacyUnread = Number(legacyRow?.n || 0);
  if (legacyUnread > 0) {
    counts.offers = (counts.offers || 0) + legacyUnread;
    total += legacyUnread;
  }
  return { unread: total > 0, count: total, counts, legacyUnread };
}

/**
 * Customer push endpoints that must work even when the wallet is PIN-locked
 * (so minimized/offline mobile devices can receive OS push notifications).
 * Never mutates monetary records and never extends the PIN lease.
 */
export async function walletPushCustomer({ b, env, db, sql, uid, now, reply, limited }) {
  const a = b.action;
  if (a === "wallet-push-key") {
    return reply(200, {
      publicKey: env.GP_VAPID_JWK && env.GP_VAPID_PUBLIC ? env.GP_VAPID_PUBLIC : null,
    });
  }
  await ensureWalletPushSchema(db);
  if (a === "wallet-push-subscribe") {
    if (await limited("wallet-push-sub:" + uid, 20, 60000)) return reply(429);
    const endpoint = clean(b.endpoint);
    if (!env.GP_VAPID_JWK || !env.GP_VAPID_PUBLIC || !allowed(endpoint)) return reply(400);
    const p256dh = clean(b.p256dh).slice(0, 256);
    const auth = clean(b.auth).slice(0, 128);
    const lang = b.en ? "en" : "bn";
    await sql(
      `INSERT INTO gp_wallet_push_subs(endpoint,uid,p256dh,auth,lang,created,updated)
       VALUES(?,?,?,?,?,?,?)
       ON CONFLICT(endpoint) DO UPDATE SET uid=excluded.uid,p256dh=excluded.p256dh,auth=excluded.auth,lang=excluded.lang,updated=excluded.updated`,
      endpoint,
      uid,
      p256dh,
      auth,
      lang,
      now,
      now,
    ).run();
    return reply(200, { ok: true, subscribed: true });
  }
  if (a === "wallet-push-unsubscribe") {
    const endpoint = clean(b.endpoint);
    if (endpoint && allowed(endpoint)) {
      await sql("DELETE FROM gp_wallet_push_subs WHERE endpoint=? AND uid=?", endpoint, uid).run();
    } else {
      await sql("DELETE FROM gp_wallet_push_subs WHERE uid=?", uid).run();
    }
    return reply(200, { ok: true, subscribed: false });
  }
  if (a === "wallet-push-pending") {
    if (await limited("wallet-push-pend:" + uid, 60, 60000)) return reply(429);
    const [pendingRes, status] = await Promise.all([
      sql(
        "SELECT id,section,title,summary,category,created FROM gp_wallet_notifications WHERE uid=? AND delivered=0 ORDER BY created ASC, id ASC LIMIT 20",
        uid,
      ).all(),
      computeUnreadCounts(sql, uid),
    ]);
    return reply(200, {
      items: pendingRes.results || [],
      unreadCount: status.count,
      counts: status.counts,
    });
  }
  if (a === "wallet-push-delivered") {
    const ids = Array.isArray(b.ids) ? b.ids : [];
    if (!ids.length || ids.length > 50 || ids.some((id) => !isUuid(id))) return reply(400);
    await sql(
      "UPDATE gp_wallet_notifications SET delivered=? WHERE uid=? AND delivered=0 AND id IN (" +
        ids.map(() => "?").join(",") +
        ")",
      now,
      uid,
      ...ids,
    ).run();
    return reply(200, { ok: true });
  }
  return reply(400);
}

/**
 * Admin Offer & Section Push management actions.
 */
export async function offerPushAdmin({ b, env, db, sql, now, reply, hash, limited, waitUntil }) {
  if (await limited("offer-push:" + hash, 30, 60000)) return reply(429);
  await ensureWalletPushSchema(db);
  const a = b.action;

  if (a === "ledger-offer-push-list") {
    const rows = await sql(
      `SELECT
         min(id) AS id,
         section,
         title,
         summary,
         details,
         category,
         cta_label,
         cta_url,
         created,
         count(*) AS recipients,
         sum(CASE WHEN read_at>0 THEN 1 ELSE 0 END) AS read_count,
         sum(CASE WHEN delivered>0 THEN 1 ELSE 0 END) AS delivered_count,
         CASE WHEN count(*)=1 THEN max(uid) ELSE 'all' END AS target
       FROM gp_wallet_notifications
       GROUP BY created, section, title, summary
       ORDER BY created DESC
       LIMIT 40`,
    ).all();
    const subCount = await sql("SELECT count(*) AS n FROM gp_wallet_push_subs").first();
    return reply(200, {
      items: rows.results || [],
      subscribedDevices: Number(subCount?.n || 0),
    });
  }

  if (a === "ledger-offer-push-delete") {
    const id = clean(b.id);
    if (!isUuid(id)) return reply(400);
    const ref = await sql(
      "SELECT created,section,title,summary FROM gp_wallet_notifications WHERE id=?",
      id,
    ).first();
    if (!ref) return reply(404);
    await sql(
      "DELETE FROM gp_wallet_notifications WHERE created=? AND section=? AND title=? AND summary=?",
      ref.created,
      ref.section,
      ref.title,
      ref.summary,
    ).run();
    return reply(200, { ok: true });
  }

  if (a === "ledger-offer-push-send") {
    const target = clean(b.target || "all");
    const section = clean(b.section || "offers").toLowerCase();
    const title = clean(b.title);
    const summary = clean(b.summary);
    const details = clean(b.details || summary);
    const category = clean(b.category).slice(0, 40);
    const ctaLabel = clean(b.ctaLabel).slice(0, 40);
    const ctaUrl = safeCtaUrl(b.ctaUrl);

    if (!VALID_SECTIONS.includes(section)) return reply(400, { code: "invalid_section" });
    if (title.length < 1 || title.length > 120) return reply(400, { code: "invalid_title" });
    if (summary.length < 1 || summary.length > 240) return reply(400, { code: "invalid_summary" });
    if (details.length < 1 || details.length > 2000) return reply(400, { code: "invalid_details" });
    if (ctaUrl === null) return reply(400, { code: "invalid_cta_url" });

    let recipientUids = [];
    if (target === "all") {
      const users = await sql("SELECT id FROM gp_wallet_users ORDER BY created DESC LIMIT 1000").all();
      recipientUids = (users.results || []).map((r) => r.id);
    } else {
      if (!/^(?:[0-9]{8}|[0-9a-f-]{36})$/i.test(target)) return reply(400, { code: "invalid_target" });
      await sql(
        "CREATE TABLE IF NOT EXISTS gp_wallet_support_codes (uid TEXT PRIMARY KEY, code TEXT NOT NULL UNIQUE CHECK(length(code)=8), created INTEGER NOT NULL)",
      ).run();
      const user = await sql(
        "SELECT u.id AS uid FROM gp_wallet_users u LEFT JOIN gp_wallet_support_codes sc ON sc.uid=u.id WHERE u.id=? OR sc.code=?",
        target.toLowerCase(),
        target,
      ).first();
      if (!user) return reply(404, { code: "customer_not_found" });
      recipientUids = [user.uid];
    }

    if (!recipientUids.length) {
      return reply(200, {
        ok: true,
        recipients: 0,
        push: { attempted: 0, sent: 0, failed: 0, pruned: 0 },
      });
    }

    const stmt =
      "INSERT INTO gp_wallet_notifications(id,uid,section,title,summary,details,category,cta_label,cta_url,created,delivered,read_at) VALUES(?,?,?,?,?,?,?,?,?,?,0,0)";
    for (let i = 0; i < recipientUids.length; i += 40) {
      const chunk = recipientUids.slice(i, i + 40);
      await db.batch(
        chunk.map((uid) =>
          sql(stmt, uuid(), uid, section, title, summary, details, category, ctaLabel, ctaUrl, now),
        ),
      );
    }

    const pushTarget = target === "all" ? "all" : recipientUids;
    let pushStats = { attempted: 0, sent: 0, failed: 0, pruned: 0, queued: false };
    if (target === "all" && recipientUids.length > 25 && typeof waitUntil === "function") {
      pushStats.queued = true;
      waitUntil(
        notifyWalletUsers(env, db, "all", now).catch(() =>
          console.error("Wallet broadcast push error"),
        ),
      );
    } else {
      pushStats = await notifyWalletUsers(env, db, pushTarget, now).catch(() => pushStats);
    }

    return reply(200, {
      ok: true,
      recipients: recipientUids.length,
      section,
      push: pushStats,
    });
  }

  return reply(400);
}
