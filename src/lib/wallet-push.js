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
export async function notify(env, db, now) {
  if (!env.GP_VAPID_JWK) return;
  const key = await crypto.subtle.importKey(
    "jwk",
    JSON.parse(env.GP_VAPID_JWK),
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["sign"],
  );
  const { results } = await db
    .prepare(
      "SELECT hash,endpoint FROM gp_sessions WHERE endpoint IS NOT NULL AND expires>? ORDER BY expires DESC LIMIT 20",
    )
    .bind(now)
    .all();
  await Promise.allSettled(
    results.map(async ({ hash, endpoint }) => {
      if (!allowed(endpoint)) return;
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
      const res = await fetch(endpoint, {
        method: "POST",
        redirect: "manual",
        headers: {
          Authorization:
            "vapid t=" +
            part +
            "." +
            encode(sig) +
            ", k=" +
            env.GP_VAPID_PUBLIC,
          TTL: "2419200",
          Topic: "gp-wallet",
          Urgency: "high",
        },
        body: "",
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
