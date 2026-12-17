const en = document.documentElement.lang === "en";
const t = (bn, english) => (en ? english : bn);
const $ = (id) => document.getElementById(id);
const form = $("access"),
  fields = form.querySelector("fieldset");
const labels = {
  login: t("লগইন", "Logins"),
  deposit: t("ডিপোজিট", "Deposits"),
  withdrawal: t("উত্তোলন", "Withdrawals"),
  referral: t("রেফারেল", "Referrals"),
  signin: t("অ্যাডমিন লগইন", "Admin sign in"),
  denied: t("ব্যর্থ চেষ্টা", "Failed attempt"),
  setup: t("সেটআপ", "Setup"),
  logout: t("লগআউট", "Sign out"),
  revoke: t("সেশন বাতিল", "Sessions revoked"),
};
const SECRET = "12369";
let setupMode = false,
  moves = 0,
  unlocking = false,
  pattern = "",
  last = 0,
  topId = 0,
  active = false,
  key,
  subscribed = false,
  busy = false,
  version = 0;
import { createLedgerAdmin } from "./ledger-admin.js";
const ledgerAdmin=createLedgerAdmin({api,t,isActive:()=>active});
const message = (text) => ($("status").textContent = text);
function reset() {
  pattern = "";
  $("game").hidden = false;
  form.hidden = true;
  form.reset();
  moves = 0;
  unlocking = false;
  $("move-count").textContent = number(0);
  for (const dot of document.querySelectorAll("[data-dot]")) {
    dot.disabled = false;
    dot.classList.remove("tap");
  }
}
function lock() {
  version++;
  active = false;
  ledgerAdmin.lock();
  $("queue").replaceChildren();
  before = undefined;
  $("panel").hidden = true;
  $("stats").replaceChildren();
  $("rows").replaceChildren();
  reset();
}
async function api(action, data = {}) {
  const r = await fetch("/app/control", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-GP": "1" },
    body: JSON.stringify({ ...data, action }),
  });
  if (!r.ok) throw r.status;
  return r.json();
}
function fail(e) {
  if (e === 401 && active) lock();
  message(
    e === 429
      ? t(
          "অনেকবার চেষ্টা হয়েছে। ১৫ মিনিট পরে চেষ্টা করুন।",
          "Try again in 15 minutes.",
        )
      : e === 503
        ? t("সার্ভিস প্রস্তুত হয়নি।", "Service unavailable.")
        : !navigator.onLine
          ? t(
              "অফলাইন। সংযোগ ফিরলে সিঙ্ক হবে।",
              "Offline. Will sync on reconnect.",
            )
          : t(
              "কাজটি হয়নি। তথ্য ও সংযোগ পরীক্ষা করুন।",
              "Unable to continue. Check details and connection.",
            ),
  );
}
function node(tag, text) {
  const el = document.createElement(tag);
  el.textContent = text;
  return el;
}
const number = (n) => n.toLocaleString(en ? "en" : "bn");
import { record, summary } from "./request-view.js";
let revision = 0,
  before,
  tail;
async function loadRequests(cursor) {
  const n = ++revision,
    v = version;
  try {
    const { rows } = await api("requests", {
      before: cursor,
      pending: $("waiting").checked,
    });
    if (v !== version || n !== revision || !active) return;
    before = cursor;
    tail = rows.at(-1)?.seq;
    $("olderRequests").hidden = rows.length < 25;
    $("queue").replaceChildren();
    if (!rows.length)
      $("queue").textContent = t("কোনো অনুরোধ নেই।", "No requests.");
    for (const row of rows) {
      const card = record(row, t);
      if (row.status === "pending") {
        for (const [status, label] of [
          ["simulated", t("ডেমো সম্পন্ন করুন", "Complete simulation")],
          ["rejected", t("বাতিল করুন", "Reject")],
        ]) {
          const btn = node("button", label);
          btn.onclick = async () => {
            if (!confirm(label + "?\n#" + row.seq + " · " + summary(row, t)))
              return;
            for (const b of card.querySelectorAll("button")) b.disabled = true;
            try {
              await api("decide", { id: row.id, status });
              message("");
            } catch (e) {
              if (v === version) fail(e);
            }
            if (v === version && active) loadRequests(before);
          };
          card.append(btn);
        }
      }
      $("queue").append(card);
    }
  } catch (e) {
    if (v === version && n === revision) fail(e);
  }
}
$("waiting").onchange = $("latest").onclick = () => loadRequests();
$("olderRequests").onclick = () => loadRequests(tail);
async function feed(older = false) {
  if (busy) return;
  busy = true;
  const v = version;
  try {
    const data = await api("feed", { before: older ? last : null });
    if (v !== version) return;
    active = true;
    form.hidden = $("game").hidden = true;
    $("panel").hidden = false;
    key = data.key;
    subscribed = data.subscribed;
    $("alerts").textContent = subscribed
      ? t("নোটিফিকেশন বন্ধ করুন", "Disable alerts")
      : t("নোটিফিকেশন চালু করুন", "Enable alerts");
    $("unread").textContent = number(data.unread) + t("টি অপঠিত", " unread");
    $("stats").replaceChildren();
    for (const kind of ["login", "deposit", "withdrawal", "referral"]) {
      const card = node("div", labels[kind]);
      card.append(
        node("strong", number(data.stats.find((s) => s.kind === kind)?.n || 0)),
      );
      $("stats").append(card);
    }
    if (!older) {
      ledgerAdmin.load(undefined,true);
      loadRequests(before);
      $("rows").replaceChildren();
      topId = data.rows[0]?.id || 0;
    }
    for (const row of data.rows) {
      last = row.id;
      const entry = node("article", ""),
        title = node(
          "div",
          labels[row.kind] + (row.amount ? " · ৳ " + number(row.amount) : ""),
        );
      title.append(
        node(
          "small",
          "#" +
            row.id +
            " · " +
            (row.actor === "ledger" ? "Wallet ledger" : row.actor === "owner"
              ? t("অ্যাডমিন", "Admin")
              : row.actor === "unknown"
                ? t("অজানা", "Unknown")
                : "Demo " + row.actor),
        ),
      );
      entry.append(
        title,
        node(
          "small",
          new Date(row.created).toLocaleString(en ? "en-GB" : "bn-BD", {
            timeZone: "Asia/Dhaka",
          }) + " BDT",
        ),
      );
      $("rows").append(entry);
    }
    $("more").hidden = data.rows.length < 50;
    if (subscribed && "serviceWorker" in navigator)
      navigator.serviceWorker
        .getRegistration("/app/console/")
        .then((r) => r?.active?.postMessage("sync"));
  } catch (e) {
    if (e !== 401 || active) fail(e);
  } finally {
    busy = false;
  }
}
for (const dot of document.querySelectorAll("[data-dot]"))
  dot.onclick = async () => {
    if (unlocking) return;
    moves++;
    $("move-count").textContent = number(moves);
    dot.classList.add("tap");
    setTimeout(() => dot.classList.remove("tap"), 160);
    // Keep the most recent taps so ordinary play looks like a normal game.
    pattern = (pattern + dot.dataset.dot).slice(-SECRET.length);
    if (pattern !== SECRET) return;
    unlocking = true;
    const selected = pattern;
    try {
      const { setup } = await api("unlock", { pattern: selected });
      message("");
      setupMode = !!setup;
      $("game").hidden = true;
      form.hidden = false;
      fields.hidden = fields.disabled = !setupMode;
      form.querySelector("h1").textContent = setupMode
        ? t("প্রথমবার সেটআপ", "First setup")
        : t("অ্যাডমিন লগইন", "Admin sign in");
      form.elements.password.autocomplete = setupMode
        ? "new-password"
        : "current-password";
      form.elements.email.focus();
    } catch (e) {
      reset();
      if (e !== 401) fail(e);
    }
  };
$("reset").onclick = $("back").onclick = reset;
form.onsubmit = async (e) => {
  e.preventDefault();
  $("submit").disabled = true;
  message("");
  try {
    const data = Object.fromEntries(new FormData(form));
    if (setupMode && data.password !== data.confirm) {
      message(t("দুটি পাসওয়ার্ড মিলছে না।", "Passwords do not match."));
      return;
    }
    if (typeof data.password !== "string" || data.password.length < 5) {
      message(t("পাসওয়ার্ড কমপক্ষে ৫ অক্ষরের হতে হবে।", "Password must be at least 5 characters."));
      return;
    }
    try {
      await api(setupMode ? "setup" : "signin", { ...data, pattern: SECRET });
    } catch (err) {
      if (err === 403 && setupMode) {
        message(t("সেটআপ আর উপলব্ধ নয়। লগইন করুন।", "Setup is no longer available. Please sign in."));
        setupMode = false;
        fields.hidden = fields.disabled = true;
        form.querySelector("h1").textContent = t("অ্যাডমিন লগইন", "Admin sign in");
        return;
      }
      if (err === 401 && !setupMode) {
        message(t("ইমেইল বা পাসওয়ার্ড ভুল।", "Incorrect email or password."));
        return;
      }
      throw err;
    }
    form.reset();
    pattern = "";
    await feed();
  } catch (e) {
    reset();
    fail(e);
  } finally {
    $("submit").disabled = false;
  }
};
$("refresh").onclick = () => {
  message("");
  feed();
};
$("more").onclick = () => feed(true);
$("read").onclick = async () => {
  try {
    await api("read", { id: topId });
    await feed();
  } catch (e) {
    fail(e);
  }
};
for (const action of ["logout", "revoke"])
  $(action).onclick = async () => {
    if (
      action === "revoke" &&
      !confirm(t("সব ডিভাইস থেকে লগআউট করবেন?", "Sign out on every device?"))
    )
      return;
    try {
      await api(action);
      lock();
      location.reload();
    } catch (e) {
      fail(e);
    }
  };
$("alerts").onclick = async () => {
  if (!(
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window
  ))
    return message(
      t(
        "এই ব্রাউজারে পুশ চালু করা যায় না।",
        "Push is unavailable in this browser.",
      ),
    );
  if (!key && !subscribed)
    return message(t("পুশ কী সেট করা হয়নি।", "Push keys are not configured."));
  try {
    if (!subscribed && (await Notification.requestPermission()) !== "granted")
      return message(
        t("নোটিফিকেশনের অনুমতি প্রয়োজন।", "Notification permission required."),
      );
    await navigator.serviceWorker.register("/app/console/sw.js", {
      scope: "/app/console/",
    });
    const reg = await navigator.serviceWorker.ready;
    const old = await reg.pushManager.getSubscription();
    if (subscribed) {
      await api("subscribe", { endpoint: null });
      await old?.unsubscribe();
    } else {
      const sub =
        old ||
        (await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: key,
        }));
      await api("subscribe", { endpoint: sub.endpoint, en });
    }
    message("");
    await feed();
  } catch (e) {
    fail(e);
  }
};
addEventListener("online", () => {
  message("");
  feed();
});
addEventListener("offline", () => {
  fail(0);
  if (subscribed)
    navigator.serviceWorker.ready
      .then((r) => r.sync?.register("gp-sync"))
      .catch(() => {});
});
addEventListener("pageshow", (e) => {
  if (e.persisted) {
    lock();
    feed();
  }
});
document.addEventListener("visibilitychange", () => {
  if (active && !document.hidden) feed();
});
setInterval(() => {
  if (
    active &&
    !document.hidden &&
    navigator.onLine &&
    $("rows").childElementCount <= 50
  )
    feed();
}, 15000);
feed();
