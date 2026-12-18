import { defineMiddleware } from 'astro:middleware';

// Dedicated admin hostname. Keep the existing console and same-origin API
// on this host; do not duplicate wallet balances into an admin database.
export const onRequest = defineMiddleware(async (context, next) => {
 const url = new URL(context.request.url);
 if (url.hostname !== 'admin.globalpay.agency') return next();
 const path = url.pathname;
 if (path === '/' || path === '/admin' || path === '/admin/') {
  return context.redirect('/app/console/' + url.search, 302);
 }
 // Console UI, its API and required static assets remain same-origin.
 if (path === '/app/console' || path.startsWith('/app/console/') ||
     path === '/app/control' || path === '/app/control/' ||
     path.startsWith('/_astro/') || path.startsWith('/images/') ||
     path.startsWith('/app/console/')) return next();
 return context.redirect('/app/console/', 302);
});
