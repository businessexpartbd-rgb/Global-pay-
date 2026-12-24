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

export const onRequest = defineMiddleware(async (context, next) => {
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
});
