self.addEventListener("install", (event) =>
  event.waitUntil(self.skipWaiting()),
);
self.addEventListener("activate", (event) =>
  event.waitUntil(self.clients.claim()),
);
async function api(action, id, requestSeq) {
  const res = await fetch("/app/control", {
    method: "POST",
    headers: { "content-type": "application/json", "x-gp": "1" },
    body: JSON.stringify({ action, id, requestSeq }),
    credentials: "same-origin",
  });
  if (!res.ok) throw Error("Unavailable");
  return res.json();
}
let running;
async function pending() {
  const { total, id, lang, requestSeq } = await api("pending");
  if (!total) return;
  const en = lang === "en";
  await self.registration.showNotification("Global Pay", {
    tag: "wallet-activity",
    body: en
      ? total + " new wallet events"
      : total.toLocaleString("bn") + "টি নতুন ওয়ালেট ইভেন্ট",
    icon: "/global-pay-favicon.png",
    data: { en },
  });
  await api("delivered", id, requestSeq);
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
    clients.openWindow(
      "/app/console/" + (e.notification.data?.en ? "?lang=en" : ""),
    ),
  );
});
