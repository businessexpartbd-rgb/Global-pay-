// Global Pay marketing site (globalpay.agency) fast service worker.
// Precaches core brand logos/icons for 0ms first-paint render; stale-while-revalidate
// for static assets; network-first for HTML navigations. Never intercepts /app or /api.
const STATIC_CACHE = 'gp-site-static-v2';
const PRECACHE = [
  '/images/global-pay-nav.svg',
  '/images/global-pay-wallet.png',
  '/images/bkash.svg',
  '/images/nagad.png',
  '/images/rocket.svg',
  '/images/upay.svg',
  '/global-pay-favicon.png',
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(STATIC_CACHE).then(c => c.addAll(PRECACHE).catch(() => {})).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys => Promise.all(keys.filter(k => k !== STATIC_CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (/^\/(app|api)(\/|$)/.test(url.pathname)) return;

  // Static images, fonts, CSS, JS: instant cache-first with background refresh
  if (/^\/(images|fonts|_astro)\//.test(url.pathname) || /\.(svg|png|webp|woff2|css|js)$/i.test(url.pathname)) {
    event.respondWith(
      caches.open(STATIC_CACHE).then(cache =>
        cache.match(request).then(cached => {
          const net = fetch(request).then(res => {
            if (res && res.ok) cache.put(request, res.clone());
            return res;
          }).catch(() => cached);
          return cached || net;
        })
      )
    );
    return;
  }

  if (request.mode !== 'navigate') return;
  event.respondWith(fetch(request).catch(() => new Response(
    '<!doctype html><html lang="bn"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Global Pay</title><main><h1>Global Pay</h1><p>ইন্টারনেট সংযোগ ফিরে এলে পেজটি আবার খুলুন।</p></main></html>',
    {status: 503, headers: {'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store'}}
  )));
});
