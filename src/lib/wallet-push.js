// Payload-free push. The service worker retrieves alerts using an active session.
const encode = (bytes) =>
  btoa(String.fromCharCode(...new Uint8Array(bytes)))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "");
const json = (value) => encode(new TextEncoder().encode(JSON.stringify(value)));
export function allowed(value) {
  try {
    const u = new URL(value);
    return (
      value.length < 2048 &&
      u.protocol === "https:" &&
      !u.username &&
      !u.password &&
      !u.port &&
      !u.hash &&
      u.pathname.length > 1 &&
      [
        "fcm.googleapis.com",
        "updates.push.services.mozilla.com",
        "web.push.apple.com",
      ].includes(u.hostname)
    );
  } catch {
    return false;
  }
}

async function importVapidKey(env) {
  if (!env.GP_VAPID_JWK || !env.GP_VAPID_PUBLIC) return null;
  return crypto.subtle.importKey(
    "jwk",
    JSON.parse(env.GP_VAPID_JWK),
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["sign"],
  );
}

async function sendVapidTickle({ key, publicKey, endpoint, now, ttl = "604800", topic = null }) {
  const part =
    json({ typ: "JWT", alg: "ES256" }) +
    "." +
    json({
      aud: new URL(endpoint).origin,
      exp: Math.floor(now / 1000) + 3600,
      sub: "https://globalpay.agency/",
    });
  const sig = await crypto.subtle.sign(
    { name: "ECDSA", hash: "SHA-256" },
    key,
    new TextEncoder().encode(part),
  );
  const headers = {
    Authorization: "vapid t=" + part + "." + encode(sig) + ", k=" + publicKey,
    TTL: String(ttl),
    Urgency: "high",
  };
  // GB-40: never send a collapsing Topic header — offline admin devices must
  // receive every queued push, not just the latest one.
  void topic;
  return fetch(endpoint, {
    method: "POST",
    redirect: "manual",
    headers,
    body: "",
  });
}

export async function notify(env, db, now) {
  const key = await importVapidKey(env);
  if (!key) return;
  const { results } = await db
    .prepare(
      "SELECT hash,endpoint FROM gp_sessions WHERE endpoint IS NOT NULL AND expires>? ORDER BY expires DESC LIMIT 200",
    )
    .bind(now)
    .all();
  await Promise.allSettled(
    results.map(async ({ hash, endpoint }) => {
      if (!allowed(endpoint)) return;
      const res = await sendVapidTickle({
        key,
        publicKey: env.GP_VAPID_PUBLIC,
        endpoint,
        now,
        ttl: "604800",
      });
      if ([404, 410].includes(res.status))
        await db
          .prepare(
            "UPDATE gp_sessions SET endpoint=NULL WHERE hash=? AND endpoint=?",
          )
          .bind(hash, endpoint)
          .run();
    }),
  );
}

/**
 * Send Web Push tickles to one or more wallet users (or "all" subscribed users).
 * Uses TTL 604800 (7 days) and Urgency: high with no collapsing Topic so
 * offline devices receive pending notifications promptly upon reconnecting.
 */
export async function notifyWalletUsers(env, db, uids, now) {
  const stats = { attempted: 0, sent: 0, failed: 0, pruned: 0 };
  const key = await importVapidKey(env);
  if (!key) return stats;
  let rows = [];
  if (uids === "all") {
    const res = await db
      .prepare(
        "SELECT endpoint, uid FROM gp_wallet_push_subs ORDER BY updated DESC LIMIT 500",
      )
      .all()
      .catch(() => ({ results: [] }));
    rows = res.results || [];
  } else if (Array.isArray(uids) && uids.length) {
    const unique = [...new Set(uids.filter((u) => typeof u === "string" && u.length > 0))];
    for (let i = 0; i < unique.length; i += 40) {
      const chunk = unique.slice(i, i + 40);
      const res = await db
        .prepare(
          "SELECT endpoint, uid FROM gp_wallet_push_subs WHERE uid IN (" +
            chunk.map(() => "?").join(",") +
            ") ORDER BY updated DESC LIMIT 200",
        )
        .bind(...chunk)
        .all()
        .catch(() => ({ results: [] }));
      rows.push(...(res.results || []));
    }
  }
  if (!rows.length) return stats;
  const stale = [];
  const batchSize = 20;
  for (let i = 0; i < rows.length; i += batchSize) {
    const slice = rows.slice(i, i + batchSize);
    await Promise.allSettled(
      slice.map(async ({ endpoint }) => {
        if (!allowed(endpoint)) return;
        stats.attempted++;
        try {
          const res = await sendVapidTickle({
            key,
            publicKey: env.GP_VAPID_PUBLIC,
            endpoint,
            now,
            ttl: "604800",
          });
          if (res.status >= 200 && res.status < 300) {
            stats.sent++;
          } else if (res.status === 404 || res.status === 410) {
            stats.failed++;
            stale.push(endpoint);
          } else {
            stats.failed++;
          }
        } catch {
          stats.failed++;
        }
      }),
    );
  }
  if (stale.length) {
    stats.pruned = stale.length;
    await db
      .batch(
        stale.map((ep) =>
          db.prepare("DELETE FROM gp_wallet_push_subs WHERE endpoint=?").bind(ep),
        ),
      )
      .catch(() => {});
  }
  return stats;
}

/**
 * GB-40: snapshot the newest admin notification id (cheap primary-key lookup).
 */
export async function adminNotifTop(db) {
  try {
    const row = await db.prepare("SELECT coalesce(max(id),0) AS id FROM gp_admin_notifications").first();
    return Number(row?.id || 0);
  } catch {
    return null;
  }
}

/**
 * GB-40: after a wallet user request, if new admin notification rows appeared
 * (via D1 triggers), tickle every subscribed admin session (owner + team admins)
 * with TTL 604800 / Urgency high and no Topic. Non-blocking via waitUntil.
 */
export async function dispatchAdminPushIfNew(env, db, before, now = Date.now()) {
  if (before == null || !db) return false;
  const after = await adminNotifTop(db);
  if (after == null || after <= before) return false;
  await notify(env, db, now);
  return true;
}
