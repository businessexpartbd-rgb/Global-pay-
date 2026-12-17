// Never keep authenticated wallet data or replay transactions offline.
self.addEventListener('install', event => event.waitUntil(self.skipWaiting()));
self.addEventListener('activate', event => event.waitUntil(Promise.all([
  caches.delete('gp-pwa-shell-v1'),
  self.clients.claim()
])));
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || request.mode !== 'navigate') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || !/^\/app(?:\/wallet)?\/?$/.test(url.pathname)) return;
  event.respondWith(fetch(request).catch(() => new Response(
    '<!doctype html><html lang="bn"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Global Pay</title><main><h1>Global Pay</h1><p>ইন্টারনেট সংযোগ ফিরে এলে পেজটি আবার খুলুন।</p><p lang="en">Reconnect and reload to open your wallet.</p></main></html>',
    {status:503, headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store',"Content-Security-Policy":"default-src 'none'"}}
  )));
});
