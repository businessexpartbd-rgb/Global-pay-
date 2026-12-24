import { env as cfEnv } from 'cloudflare:workers';
import { adminNotifTop, dispatchAdminPushIfNew } from './lib/wallet-push.js';
import { defineMiddleware } from 'astro:middleware';

// Dedicated admin hostname. Serve the stealth 3D Calculator PWA directly at /
// via internal rewrite (never redirecting / to /app/console/ so no admin URL
// is ever exposed in the address bar).
const ADMIN_HOST = 'admin.globalpay.agency';

// Dedicated wallet hostname. Served directly by this Worker (globalpay-agency).
// wallet.globalpay.agency/ shows the wallet app home (the same page as /app/)
// and every wallet page links the standalone manifest /wallet.webmanifest
// (id, start_url and scope "/").
const WALLET_HOST = 'wallet.globalpay.agency';
const WALLET_HOME_PATHS = new Set(['/', '/app', '/app/']);
const APP_MANIFEST_LINK = 'href="/app.webmanifest"';
const WALLET_MANIFEST_LINK = 'href="/wallet.webmanifest"';

async function walletHost(context, next) {
  const url = new URL(context.request.url);
  const path = url.pathname;
  const response = WALLET_HOME_PATHS.has(path)
    ? await next('/app/' + url.search)
    : await next();
  const type = response.headers.get('content-type') || '';
  if (!type.includes('text/html')) return response;
  const html = await response.text();
  if (!html.includes(APP_MANIFEST_LINK)) return new Response(html, response);
  const headers = new Headers(response.headers);
  headers.delete('content-length');
  headers.delete('etag');
  return new Response(html.replaceAll(APP_MANIFEST_LINK, WALLET_MANIFEST_LINK), {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

// GB-40: any wallet user POST that creates new gp_admin_notifications rows
// (D1 triggers) tickles every subscribed admin device in the background.
const ADMIN_PUSH_SKIP = new Set(['pending', 'delivered', 'feed', 'read', 'admin-session', 'admin-calc-unlock', 'requests']);
async function watchAdminNotifications(context, run) {
  const req = context.request;
  const path = new URL(req.url).pathname;
  const db = cfEnv?.DB;
  if (req.method !== 'POST' || !db || !(path === '/app/control' || path === '/app/control/' || path.startsWith('/api/'))) return run();
  if (path.startsWith('/api/admin/')) return run();
  if (path.startsWith('/app/control')) {
    try {
      const body = await req.clone().json();
      if (body && ADMIN_PUSH_SKIP.has(body.action)) return run();
    } catch {}
  }
  const before = await adminNotifTop(db);
  const response = await run();
  if (before != null && response.status < 400) {
    const job = dispatchAdminPushIfNew(cfEnv, db, before).catch(() => {});
    const cf = context.locals?.cfContext || context.locals?.runtime?.ctx;
    if (cf && typeof cf.waitUntil === 'function') cf.waitUntil(job);
    else await job;
  }
  return response;
}

export const onRequest = defineMiddleware(async (context, next) => watchAdminNotifications(context, () => routeRequest(context, next)));

async function routeRequest(context, next) {
  const url = new URL(context.request.url);
  if (url.hostname === WALLET_HOST) return walletHost(context, next);
  // Campaign install link: https://globalpay.agency/install serves the homepage
  // (HTTP 200, URL stays /install); the page script opens the install popup.
  if (
    (url.hostname === 'globalpay.agency' || url.hostname === 'www.globalpay.agency') &&
    (url.pathname === '/install' || url.pathname === '/install/')
  ) {
    return next('/' + url.search);
  }
  if (url.hostname !== ADMIN_HOST) return next();
  const path = url.pathname;
  if (path === '/' || path === '/admin' || path === '/admin/') {
    return context.rewrite('/app/console' + url.search);
  }
  if (
    path === '/app/console' ||
    path === '/app/console/' ||
    path === '/app/control' ||
    path === '/app/control/' ||
    path === '/calculator.webmanifest' ||
    path === '/calc-sw.js' ||
    path === '/favicon.ico' ||
    path.startsWith('/_astro/') ||
    path.startsWith('/images/') ||
    path.startsWith('/app/console/') ||
    path.startsWith('/api/admin/gemini-training') ||
    path.startsWith('/api/admin/auto-recharge')
  ) {
    return next();
  }
  return context.redirect('/', 302);
}
