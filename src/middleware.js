import { defineMiddleware } from 'astro:middleware';

// Dedicated admin hostname. Serve the stealth 3D Calculator PWA directly at /
// via internal rewrite (never redirecting / to /app/console/ so no admin URL
// is ever exposed in the address bar).
export const onRequest = defineMiddleware(async (context, next) => {
  const url = new URL(context.request.url);
  if (url.hostname !== 'admin.globalpay.agency') return next();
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
    path.startsWith('/app/console/')
  ) {
    return next();
  }
  return context.redirect('/', 302);
});
