// Global Pay marketing site (globalpay.agency) lightweight service worker.
// Network-first for page navigations only; nothing is cached, so updates are
// always live. Wallet (/app/) and admin pages are never intercepted here.
self.addEventListener('install', event => event.waitUntil(self.skipWaiting()));
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || request.mode !== 'navigate') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (/^\/(app|api)(\/|$)/.test(url.pathname)) return;
  event.respondWith(fetch(request).catch(() => new Response(
    '<!doctype html><html lang="bn"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Global Pay</title><main><h1>Global Pay</h1><p>ইন্টারনেট সংযোগ ফিরে এলে পেজটি আবার খুলুন।</p></main></html>',
    {status: 503, headers: {'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store'}}
  )));
});
