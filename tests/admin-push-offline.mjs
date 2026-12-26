import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";

const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const push = read("src/lib/wallet-push.js");
const calc = read("public/calc-sw.js");
const mw = read("src/middleware.js");
const control = read("src/pages/app/control.js");
const consoleJs = read("src/lib/console.js");
const consoleAstro = read("src/pages/app/console.astro");

// (b) TTL 604800, Urgency high, no collapsing Topic on admin sends
assert.ok(push.includes('TTL: String(ttl)') && push.includes('Urgency: "high"'), "push headers");
const notifyBody = push.slice(push.indexOf("export async function notify("), push.indexOf("/**\n * Send Web Push tickles"));
assert.ok(notifyBody.includes('ttl: "604800"'), "admin notify TTL 604800");
assert.ok(!notifyBody.includes("topic:"), "admin notify sends no Topic");
assert.ok(!/headers\.Topic\s*=/.test(push), "Topic header never set");
assert.ok(push.includes("LIMIT 200"), "all admin sessions, not just 20");

// dispatcher: only when new admin notification rows exist, background
assert.ok(mw.includes("dispatchAdminPushIfNew") && mw.includes("adminNotifTop") && mw.includes("waitUntil"), "middleware dispatches admin push non-blocking");
assert.ok(mw.includes("path.startsWith('/api/admin/')"), "admin-originated actions skipped");

// (c) unique tag per notification id, renotify, badge
assert.ok(calc.includes('"gp-admin-" + n.id') && calc.includes("renotify: true"), "unique tag per admin notification id");
assert.ok(!calc.includes('tag: "gp-activity"'), "no shared collapsing tag");
assert.ok(calc.includes("setAppBadge") && calc.includes("clearAppBadge"), "SW badge");
assert.ok(calc.includes("getNotifications()"), "dedupe already-shown alerts");
assert.ok(calc.includes("/?focus="), "tap opens admin section");
assert.ok(control.includes("pendingNotifs") && control.includes("unreadTotal"), "pending returns every missed notification + unread total");
assert.ok(control.includes("LIMIT 200"), "console loads all missed notifications");

// (d) console badge red + refresh on return/reconnect
assert.ok(consoleAstro.includes("#dc2626"), "red unread badge");
assert.ok(consoleJs.includes("navigator.setAppBadge") && consoleJs.includes("gp-admin-push"), "console badge sync");
assert.ok(read("public/app-sw.js").includes("gp-wallet-assets-v26"), "SW v12");

// (e) zero admin fingerprint
for (const f of [consoleJs, consoleAstro, calc]) assert.ok(!/webauthn|PublicKeyCredential|passkey/i.test(f), "no admin fingerprint");

// (a) every covered user action creates an admin notification row (D1 triggers)
const db = new DatabaseSync(":memory:");
for (const f of readdirSync(new URL("../migrations/", import.meta.url)).filter((x) => x.endsWith(".sql")).sort()) {
  try { db.exec(read("migrations/" + f)); } catch {}
}
const trig = db.prepare("SELECT name FROM sqlite_master WHERE type='trigger' AND name LIKE 'gp_admin_notif%'").all().map((r) => r.name);
for (const n of ["gp_admin_notif_on_signup","gp_admin_notif_on_order","gp_admin_notif_on_bank_receipt","gp_admin_notif_on_ticket","gp_admin_notif_on_mobile_pack_submit","gp_admin_notif_on_auto_recharge_submit","gp_admin_notif_on_bill_order","gp_admin_notif_on_support_reply","gp_admin_notif_on_pin_change","gp_admin_notif_on_profile_name","gp_admin_notif_on_passkey","gp_admin_notif_on_recovery_email_add","gp_admin_notif_on_recovery_email_change","gp_admin_notif_on_referral"])
  assert.ok(trig.includes(n), "trigger " + n);
const cols = (t) => db.prepare("PRAGMA table_info(" + t + ")").all();
console.log("tables:", ["gp_bill_orders","gp_wallet_users","gp_wallet_passkeys"].map((t) => t + "=" + cols(t).map((c) => c.name + (c.dflt_value != null ? "" : c.notnull ? "!" : "")).join("/")).join(" "));
db.exec("PRAGMA foreign_keys=OFF");
const count = () => db.prepare("SELECT count(*) n FROM gp_admin_notifications").get().n;
const last = () => db.prepare("SELECT title FROM gp_admin_notifications ORDER BY id DESC LIMIT 1").get()?.title;
const now = Date.now();
db.prepare("INSERT INTO gp_wallet_users(id,salt,verifier,created) VALUES('u1','s','v1',?)").run(now);
db.prepare("INSERT INTO gp_bill_catalog(id,category,name,enabled,updated) VALUES('b1','electricity','DESCO',1,?)").run(now);
db.prepare("INSERT INTO gp_manual_credits(id,uid,amount,status,note,created) VALUES('c1','u1',100000,'approved','seed',?)").run(now);
db.prepare("INSERT INTO gp_manual_postings(credit_id,debit,credit,amount,created) VALUES('c1','clearing:manual','user:u1',100000,?)").run(now);
let c0 = count();
db.prepare("INSERT INTO gp_bill_orders(id,uid,biller_id,account,amount,created,updated,nonce) VALUES('o1','u1','b1','12345',50000,?,?,'n1')").run(now, now);
assert.equal(count(), c0 + 1, "bill pay notifies admin"); assert.equal(last(), "বিল পেমেন্ট");
c0 = count();
db.prepare("UPDATE gp_wallet_users SET verifier='v2' WHERE id='u1'").run();
assert.equal(count(), c0 + 1, "PIN change notifies admin");
db.prepare("UPDATE gp_wallet_users SET verifier='v2' WHERE id='u1'").run();
assert.equal(count(), c0 + 1, "unchanged verifier does not notify");
db.prepare("INSERT INTO gp_wallet_enrollment(hash,phone,name,session_hash,expires,verified) VALUES('h1','01700000000','Rahim','',?,1)").run(now + 600000);
db.prepare("INSERT INTO gp_wallet_profiles(uid,phone,name,phone_verified,terms_version,accepted) VALUES('u1','01700000000','Rahim',0,'v1',?)").run(now);
c0 = count();
db.prepare("UPDATE gp_wallet_profiles SET name='Karim' WHERE uid='u1'").run();
assert.equal(count(), c0 + 1, "profile name change notifies admin");
c0 = count();
db.prepare("INSERT INTO gp_wallet_passkeys(id,uid,rp,public_key,counter,created) VALUES('p1','u1','globalpay.agency','k',0,?)").run(now);
assert.equal(count(), c0 + 1, "passkey registration notifies admin");
c0 = count();
db.prepare("INSERT INTO gp_wallet_recovery_emails(uid,email,updated) VALUES('u1','a@example.com',?)").run(now);
assert.equal(count(), c0 + 1, "recovery email add notifies admin");
db.prepare("UPDATE gp_wallet_recovery_emails SET email='b@example.com',updated=? WHERE uid='u1'").run(now + 1);
assert.equal(count(), c0 + 2, "recovery email change notifies admin");
c0 = count();
db.prepare("INSERT INTO gp_support_tickets(id,uid,user_name,subject,created,updated) VALUES('t1','u1','Rahim','Help',?,?)").run(now, now);
assert.equal(count(), c0 + 1, "new ticket notifies once");
db.prepare("INSERT INTO gp_support_messages(id,ticket_id,sender,body,created) VALUES('m1','t1','user','hi',?)").run(now);
assert.equal(count(), c0 + 1, "first ticket message not duplicated");
db.prepare("INSERT INTO gp_support_messages(id,ticket_id,sender,body,created) VALUES('m2','t1','admin','hello',?)").run(now + 1);
assert.equal(count(), c0 + 1, "admin reply does not notify admins");
db.prepare("INSERT INTO gp_support_messages(id,ticket_id,sender,body,created) VALUES('m3','t1','user','again',?)").run(now + 2);
assert.equal(count(), c0 + 2, "follow-up user message notifies admin");
c0 = count();
db.prepare("INSERT INTO gp_referral_signups(referred_uid,referrer_uid,referral_code,created) VALUES('u2','u1','ABCDEF123456',?)").run(now);
assert.equal(count(), c0 + 1, "referral signup notifies admin");
const stored = db.prepare("SELECT detail FROM gp_admin_notifications").all().map((r) => r.detail).join(" ");
assert.ok(!stored.includes("v2") && !stored.includes("example.com"), "no PIN verifier or email stored in admin notifications");
console.log("admin-push-offline: all checks passed");
