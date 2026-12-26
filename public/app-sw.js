// Never keep authenticated wallet data or replay transactions offline.
// Cache ONLY public static brand logos/icons/fonts for 0ms instant top-logo render.
const ASSET_CACHE = 'gp-wallet-assets-v20';
const PRECACHE = [
  '/images/global-pay-nav.svg',
  '/images/customer-avatar.svg',
  '/images/bkash.svg',
  '/images/nagad.png',
  '/images/rocket.svg',
  '/images/upay.svg',
  '/global-pay-favicon.png',
  '/wallet-lock-boot.js',
  '/wallet-install.js',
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

// ====== Wallet Web Push Notifications (minimized / background / offline-to-online) ======
async function walletPushApi(action, data = {}) {
  const res = await fetch('/app/control', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-gp': '1' },
    body: JSON.stringify({ ...data, action }),
    credentials: 'same-origin',
  });
  if (!res.ok) throw new Error('push_api_' + res.status);
  return res.json();
}

let pushSyncPromise = null;

async function runWalletPushSync() {
  let data;
  try {
    data = await walletPushApi('wallet-push-pending');
  } catch {
    return;
  }
  const items = Array.isArray(data?.items) ? data.items : [];
  const unreadCount = Number(data?.unreadCount || 0);
  const counts = data?.counts && typeof data.counts === 'object' ? data.counts : {};
  const basePath = self.location.hostname === 'wallet.globalpay.agency' ? '/' : '/app/';

  const deliveredIds = [];
  for (const item of items) {
    if (!item || typeof item.id !== 'string') continue;
    const section = typeof item.section === 'string' && item.section ? item.section : 'offers';
    const title = item.title || 'Global Pay';
    const prefix = item.category ? '[' + item.category + '] ' : '';
    const body = (prefix + (item.summary || '')).trim().slice(0, 220);
    const targetUrl =
      basePath +
      '?notice=' +
      encodeURIComponent(item.id) +
      '&section=' +
      encodeURIComponent(section);
    try {
      await self.registration.showNotification(title, {
        body,
        tag: 'gp-offer-' + item.id,
        renotify: true,
        icon: '/images/wallet-192.png',
        badge: '/images/wallet-192.png',
        data: { id: item.id, section, url: targetUrl },
      });
      deliveredIds.push(item.id);
    } catch {}
  }

  if (deliveredIds.length) {
    await walletPushApi('wallet-push-delivered', { ids: deliveredIds }).catch(() => {});
  }

  try {
    if (unreadCount > 0 && typeof self.navigator?.setAppBadge === 'function') {
      await self.navigator.setAppBadge(unreadCount);
    } else if (unreadCount === 0 && typeof self.navigator?.clearAppBadge === 'function') {
      await self.navigator.clearAppBadge();
    }
  } catch {}

  try {
    const winClients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const client of winClients) {
      if (new URL(client.url).origin === self.location.origin) {
        client.postMessage({
          type: 'gp-wallet-push',
          unreadCount,
          counts,
          deliveredIds,
        });
      }
    }
  } catch {}
}

function syncWalletPush() {
  if (!pushSyncPromise) {
    pushSyncPromise = runWalletPushSync().finally(() => {
      pushSyncPromise = null;
    });
  }
  return pushSyncPromise;
}

self.addEventListener('push', event => {
  event.waitUntil(syncWalletPush());
});

self.addEventListener('sync', event => {
  if (event.tag === 'gp-wallet-push-sync') {
    event.waitUntil(syncWalletPush());
  }
});

self.addEventListener('message', event => {
  if (event.data === 'gp-sync-push' || event.data?.type === 'gp-sync-push') {
    event.waitUntil(syncWalletPush());
  }
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  const payload = event.notification.data || {};
  const id = typeof payload.id === 'string' ? payload.id : '';
  const section = typeof payload.section === 'string' && payload.section ? payload.section : 'offers';
  const basePath = self.location.hostname === 'wallet.globalpay.agency' ? '/' : '/app/';
  const targetUrl =
    typeof payload.url === 'string' && payload.url.startsWith('/')
      ? payload.url
      : basePath + (id ? '?notice=' + encodeURIComponent(id) + '&section=' + encodeURIComponent(section) : '');

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async list => {
      for (const client of list) {
        if (new URL(client.url).origin === self.location.origin && 'focus' in client) {
          try {
            await client.focus();
            client.postMessage({ type: 'gp-open-notice', id, section });
            return;
          } catch {}
        }
      }
      return self.clients.openWindow(targetUrl);
    })
  );
});
