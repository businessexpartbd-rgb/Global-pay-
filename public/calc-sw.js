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
  });
  if (!res.ok) throw Error("Unavailable");
  return res.json();
}
let running;
async function pending() {
  const { total, id, lang, requestSeq, notifId, notifCount, latestNotif } =
    await api("pending");
  const count = (total || 0) + (notifCount || 0);
  if (!count) return;
  const en = lang === "en";
  let title = "Calculator";
  let body = en
    ? count + " new activity updates"
    : count.toLocaleString("bn") + "টি নতুন নোটিফিকেশন";
  if (latestNotif) {
    if (latestNotif.kind === "registration") {
      body = en
        ? "New registration: " + latestNotif.title + (latestNotif.detail ? " (" + latestNotif.detail + ")" : "")
        : "নতুন রেজিস্ট্রেশন: " + latestNotif.title + (latestNotif.detail ? " (" + latestNotif.detail + ")" : "");
    } else if (latestNotif.amount) {
      // gp_admin_notifications.amount is stored in paisa; show Taka.
      const amt = (Number(latestNotif.amount) / 100).toLocaleString(en ? "en-BD" : "bn-BD", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
      body = en
        ? "New " + latestNotif.kind + " · ৳" + amt + " (" + latestNotif.title + ")"
        : "নতুন লেনদেন (" + latestNotif.kind + ") · ৳" + amt + " (" + latestNotif.title + ")";
    }
  }
  await self.registration.showNotification(title, {
    tag: "gp-activity",
    renotify: true,
    body,
    icon: "/images/calc-192.png",
    badge: "/images/calc-192.png",
    data: { en, url: focusUrl(latestNotif) },
  });
  await api("delivered", { id, requestSeq, notifId });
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
function sync() {
  return (running ??= pending().finally(() => (running = null)));
}
self.addEventListener("push", (e) => e.waitUntil(sync()));
self.addEventListener("message", (e) => {
  if (e.data === "sync") e.waitUntil(sync());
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
