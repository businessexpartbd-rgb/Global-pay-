/* Wallet service worker: never cache authenticated pages, API responses, credentials or transaction data. */
const CACHE='gp-pwa-shell-v1';
const SAFE=['/global-pay-favicon.png','/images/global-pay-nav.svg','/images/global-pay-wallet.png'];
self.addEventListener('install',event=>{event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(SAFE)).then(()=>self.skipWaiting()));});
self.addEventListener('activate',event=>{event.waitUntil(Promise.all([self.clients.claim(),caches.keys().then(keys=>Promise.all(keys.filter(key=>key!==CACHE).map(key=>caches.delete(key))))]));});
self.addEventListener('fetch',event=>{const req=event.request;const url=new URL(req.url);if(req.method!=='GET'||url.origin!==self.location.origin)return;if(!SAFE.includes(url.pathname))return;event.respondWith(caches.match(req).then(hit=>hit||fetch(req)));});
