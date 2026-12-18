// Run only against an empty disposable local Wrangler database.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { allowed, notify } from "../src/lib/wallet-push.js";
const origin = "http://localhost:8792";
let auth = "",
  guest = "";
const password = randomUUID();
const owner = {
  pattern: "153789",
  email: "owner@example.test",
  password,
  confirm: password,
  token: process.env.LOCAL_TEST_TOKEN,
};
assert(owner.token);
async function call(
  action,
  data = {},
  cookie = auth,
  status = 200,
  from = origin,
) {
  const res = await fetch(origin + "/app/control", {
    method: "POST",
    headers: {
      Origin: from,
      Cookie: cookie,
      "X-GP": "1",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ action, ...data }),
  });
  assert.equal(res.status, status, action + " got " + res.status);
  const set = res.headers.get("set-cookie");
  if (set && status === 200 && !["logout", "revoke"].includes(action)) {
    for (const flag of [/Secure/i, /HttpOnly/i, /SameSite=(Strict|Lax)/i, /Path=\//])
      assert.match(set, flag);
    if (action === "demo") guest = set.split(";")[0];
    else auth = set.split(";")[0];
  }
  return res.json();
}
await call("feed", {}, "", 401);
await call("setup", owner, "", 403, "https://example.org");
await call("setup", { ...owner, token: "wrong" }, "", 403);
await call("setup", { ...owner, confirm: "wrong" }, "", 403);
await call("setup", owner);
const original = auth;
await call("setup", owner, "", 403);
await call("unlock", { pattern: "123456" }, "", 401);
await call("unlock", { pattern: owner.pattern }, "");
await call("feed", {}, "", 401);
await call("signin", { ...owner, pattern: "123456" }, "", 401);
await call("signin", owner, "");
assert.notEqual(auth, original);
await call("signin", owner, "", 429);
await call("demo", { kind: "deposit", amount: 100 }, "", 401);
await call("demo", { kind: "login" }, "");
await call("demo", { kind: "deposit", amount: -1 }, guest, 400);
for (const kind of ["deposit", "withdrawal", "referral"])
  await call("demo", { kind, amount: 123 }, guest);
const list = await call("feed");
assert(!JSON.stringify(list).includes(password));
assert.equal((await call("pending")).total, 4);
await call("delivered", { id: list.rows[0].id });
assert.equal((await call("pending")).total, 0);
assert.equal((await call("pending", {}, original)).total, 4);
await call("read", { id: list.rows[0].id });
assert.equal((await call("feed")).unread, 0);
const sample = {
  kind: "send",
  provider: "nagad",
  plan: "",
  amount: 150,
  suffix: "1234",
  nonce: randomUUID(),
};
await call("submit", sample, "", 401);
await call("requests", {}, guest, 401);
for (const patch of [
  { amount: 0 },
  { suffix: "01700001234" },
  { provider: "gp" },
])
  await call("submit", { ...sample, ...patch }, guest, 400);
const { row } = await call("submit", sample, guest);
assert.equal(row.status, "pending");
assert.deepEqual((await call("submit", sample, guest)).row, row);
await call("submit", { ...sample, amount: 200 }, guest, 409);
const pending = await call("pending");
assert.equal(pending.total, 1);
await call("delivered", pending);
assert.equal((await call("pending")).total, 0);
const decision = { id: row.id, status: "simulated" };
await call("decide", decision, guest, 401);
await call("decide", decision);
await call("decide", { ...decision, status: "rejected" }, auth, 409);
assert.equal((await call("requests", { pending: true })).rows.length, 0);
assert.equal((await call("mine", {}, guest)).rows[0].status, "simulated");
await call("demo", { kind: "login" }, "");
assert.equal((await call("mine", {}, guest)).rows.length, 0);
console.log(
  "Demo request validation, replay, isolation, cursor and finality passed",
);
await call("logout");
await call("feed", {}, auth, 401);
await call("revoke", {}, original);
await call("feed", {}, original, 401);
assert(!allowed("https://fcm.googleapis.com.example.org/a"));
assert(!allowed("http://127.0.0.1/"));
const pair = await crypto.subtle.generateKey(
  { name: "ECDSA", namedCurve: "P-256" },
  true,
  ["sign", "verify"],
);
const jwk = await crypto.subtle.exportKey("jwk", pair.privateKey);
let valid = false;
global.fetch = async (url, opts) => {
  const jwt = opts.headers.Authorization.split("t=")[1].split(",")[0];
  const [h, p, s] = jwt.split(".");
  valid = await crypto.subtle.verify(
    { name: "ECDSA", hash: "SHA-256" },
    pair.publicKey,
    Buffer.from(s, "base64url"),
    Buffer.from(h + "." + p),
  );
  return new Response(null, { status: 201 });
};
await notify(
  { GP_VAPID_JWK: JSON.stringify(jwk), GP_VAPID_PUBLIC: "test" },
  {
    prepare: () => ({
      bind: () => ({
        all: () => ({
          results: [{ endpoint: "https://fcm.googleapis.com/test" }],
        }),
      }),
    }),
  },
  Date.now(),
);
assert(valid);
console.log(
  "Auth, rate limits, sessions, events, cursors, VAPID signature passed",
);
