# Global Pay — Financial app concept demo
Original responsive Bengali landing page, using a magenta palette and a CSS/HTML phone mockup. No logo or third-party branding. No actual accounts, payment processing, banking credentials, financial claims or security services. All service interactions are fictional and never send money. App store and social buttons intentionally provide a placeholder message.
## Customize
All public content and the demo UI strings are in `src/data/site.ts`; the presentation is in `src/styles/global.css`. Logo placeholders are in the header/footer.
## Build
Node 24; `npm ci`, `npm run build`, `npx wrangler deploy --dry-run`. The existing repository Wrangler configuration and Astro server adapter config are preserved; adapter is pinned to 14.4.11. Real deployment requires authorized Cloudflare Workers Builds integration.

## Architecture and deployment
See `AGENTS.md`. One repository (`businessexpartbd-rgb/Global-pay-`, `main`), one Cloudflare Worker (`globalpay-agency`), one D1 database (`globalpay_db`). `globalpay.agency`, `www.globalpay.agency`, `admin.globalpay.agency` and `wallet.globalpay.agency` are all custom domains of `globalpay-agency`, declared in `wrangler.jsonc`; host routing is in `src/middleware.js`. Every push to `main` is deployed automatically by Cloudflare Workers Builds. Do not create or deploy a separate `globalpay-wallet` Worker or use `globalpay_wallet_db`, and do not upload Workers through the API.
