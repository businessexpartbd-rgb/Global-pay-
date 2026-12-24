// Admin (stealth Calculator) service worker. GB-40: every missed admin
// notification is shown separately (unique tag per id, renotify) so offline
// devices see ALL queued alerts together on reconnect, plus an accurate badge.
self.addEventListener("install", (event) =>
  event.waitUntil(self.skipWaiting()),
);
self.addEventListener("activate", (event) =>
  event.waitUntil(Promise.all([self.clients.claim(), caches.keys().then((keys) => Promise.all(keys.map((k) => caches.delete(k))))])),
);
self.addEventListener("fetch", (event) => {
  // Pass-through fetch handler ensures Android/Chrome PWA installability.
  if (event.request.method !== "GET" || event.request.mode !== "navigate") return;
  event.respondWith(
    fetch(event.request).catch(
      () =>
        new Response(
          '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Calculator</title><body style="margin:0;background:#0b0f17;color:#e2e8f0;font-family:system-ui,sans-serif;display:grid;place-items:center;min-height:100vh"><p>Offline. Reconnect to continue.</p></body></html>',
          {
            status: 503,
            headers: {
              "Content-Type": "text/html; charset=utf-8",
              "Cache-Control": "no-store",
            },
          },
        ),
    ),
  );
});
async function api(action, data = {}) {
  const res = await fetch("/app/control", {
    method: "POST",
    headers: { "content-type": "application/json", "x-gp": "1" },
    body: JSON.stringify({ ...data, action }),
    credentials: "same-origin",
    cache: "no-store",
  });
  if (!res.ok) throw Error("Unavailable");
  return res.json();
}
function taka(paisa, en) {
  return (Number(paisa) / 100).toLocaleString(en ? "en-BD" : "bn-BD", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
function notifText(n, en) {
  const amount = n.amount ? " · ৳" + taka(n.amount, en) : "";
  const detail = n.detail ? " (" + n.detail + ")" : "";
  if (n.kind === "registration") return (en ? "New registration: " : "নতুন রেজিস্ট্রেশন: ") + n.title + detail;
  const labels = en
    ? { deposit: "Deposit", external: "Cash out", recharge: "Recharge", internal: "Send money", other: "Activity" }
    : { deposit: "ডিপোজিট", external: "ক্যাশ আউট", recharge: "রিচার্জ", internal: "সেন্ড মানি", other: "কার্যক্রম" };
  return (en ? "New " : "নতুন ") + (n.kind === "other" ? n.title : labels[n.kind] || n.kind) + amount + (n.kind === "other" ? detail : n.title ? " · " + n.title + (n.detail ? " · " + n.detail : "") : "");
}
// Deep-link target for the notification tap. The admin page always opens LOCKED
// behind the Calculator; the target is revealed only after the real code unlocks.
function focusUrl(n) {
  if (!n) return "/?focus=notifications";
  const focus =
    n.kind === "deposit" || n.kind === "other"
      ? "deposit"
      : n.kind === "withdrawal" || n.kind === "external" || n.kind === "recharge"
        ? "withdrawal"
        : n.kind === "registration"
          ? "notifications"
          : "all";
  return "/?focus=" + focus + (n.target ? "&id=" + encodeURIComponent(n.target) : "");
}
async function setBadge(count) {
  try {
    if (count > 0 && typeof self.navigator?.setAppBadge === "function") await self.navigator.setAppBadge(count);
    else if (count <= 0 && typeof self.navigator?.clearAppBadge === "function") await self.navigator.clearAppBadge();
  } catch {}
}
let running;
async function pending() {
  const data = await api("pending");
  const { total, id, lang, requestSeq, notifId } = data;
  const en = lang === "en";
  const items = Array.isArray(data.pendingNotifs) ? data.pendingNotifs : [];
  const unread = Number(data.unreadTotal ?? ((total || 0) + (data.notifCount || 0)));
  const shown = new Set();
  try {
    for (const n of await self.registration.getNotifications()) if (n.tag) shown.add(n.tag);
  } catch {}
  const base = { icon: "/images/calc-192.png", badge: "/images/calc-192.png", renotify: true };
  if (items.length) {
    for (const n of items) {
      const tag = "gp-admin-" + n.id;
      if (shown.has(tag)) continue;
      await self.registration.showNotification("Calculator", { ...base, tag, body: notifText(n, en), data: { en, url: focusUrl(n), id: n.id } });
    }
  } else if (!Array.isArray(data.pendingNotifs) && data.notifCount > 0) {
    // Older server response fallback.
    await self.registration.showNotification("Calculator", { ...base, tag: "gp-admin-" + (notifId || 0), body: notifText(data.latestNotif || { kind: "other", title: "" }, en), data: { en, url: focusUrl(data.latestNotif) } });
  }
  const other = (total || 0);
  if (other > 0) {
    const tag = "gp-admin-req-" + (id || 0) + "-" + (requestSeq || 0);
    if (!shown.has(tag))
      await self.registration.showNotification("Calculator", {
        ...base,
        tag,
        body: en ? other + " new request updates" : other.toLocaleString("bn") + "টি নতুন অনুরোধ",
        data: { en, url: "/?focus=all" },
      });
  }
  await setBadge(unread);
  if ((total || 0) + (data.notifCount || 0) > 0) await api("delivered", { id, requestSeq, notifId });
  try {
    const list = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const c of list) if (new URL(c.url).origin === self.location.origin) c.postMessage({ type: "gp-admin-push", unread });
  } catch {}
}
function sync() {
  return (running ??= pending().catch(() => {}).finally(() => (running = null)));
}
self.addEventListener("push", (e) => e.waitUntil(sync()));
self.addEventListener("message", (e) => {
  if (e.data === "sync" || e.data?.type === "sync" || e.data?.type === "gp-admin-badge") e.waitUntil(sync());
});
self.addEventListener("sync", (e) => {
  if (e.tag === "gp-sync") e.waitUntil(sync());
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  e.waitUntil(
    clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      for (const client of list) {
        if (new URL(client.url).origin === self.location.origin && "focus" in client) {
          const url = (e.notification.data && e.notification.data.url) || "/";
          if ("navigate" in client) return client.navigate(url).then((c) => (c || client).focus()).catch(() => client.focus());
          return client.focus();
        }
      }
      return clients.openWindow((e.notification.data && e.notification.data.url) || "/");
    }),
  );
});
