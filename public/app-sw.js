// Never keep authenticated wallet data or replay transactions offline.
// Cache ONLY public static brand logos/icons/fonts for 0ms instant top-logo render.
const ASSET_CACHE = 'gp-wallet-assets-v2';
const PRECACHE = [
  '/images/global-pay-nav.svg',
  '/images/global-pay-wallet.png',
  '/images/customer-avatar.svg',
  '/images/bkash.svg',
  '/images/nagad.png',
  '/images/rocket.svg',
  '/images/upay.svg',
  '/global-pay-favicon.png',
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(ASSET_CACHE).then(c => c.addAll(PRECACHE).catch(() => {})).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(Promise.all([
    caches.keys().then(keys => Promise.all(keys.filter(k => k !== ASSET_CACHE).map(k => caches.delete(k)))),
    self.clients.claim()
  ]));
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Static public images/fonts/bundles only (never /app/control or API responses)
  if (/^\/(images|fonts|_astro)\//.test(url.pathname) || /\.(svg|png|webp|woff2)$/i.test(url.pathname)) {
    event.respondWith(
      caches.open(ASSET_CACHE).then(cache =>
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
  if (!/^\/(?:app(?:\/wallet)?\/?)?$/.test(url.pathname)) return;
  event.respondWith(fetch(request).catch(() => new Response(
    '<!doctype html><html lang="bn"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Wallet</title><main><h1>Wallet</h1><p>ইন্টারনেট সংযোগ ফিরে এলে পেজটি আবার খুলুন।</p><p lang="en">Reconnect and reload to open your wallet.</p></main></html>',
    {status:503, headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store',"Content-Security-Policy":"default-src 'none'"}}
  )));
});
