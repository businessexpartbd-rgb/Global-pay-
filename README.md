# Global Pay — Financial app concept demo
Original responsive Bengali landing page, using a magenta palette and a CSS/HTML phone mockup. No logo or third-party branding. No actual accounts, payment processing, banking credentials, financial claims or security services. All service interactions are fictional and never send money. App store and social buttons intentionally provide a placeholder message.
## Customize
All public content and the demo UI strings are in `src/data/site.ts`; the presentation is in `src/styles/global.css`. Logo placeholders are in the header/footer.
## Build
Node 24; `npm ci`, `npm run build`, `npx wrangler deploy --dry-run`. The existing repository Wrangler configuration and Astro server adapter config are preserved; adapter is pinned to 14.4.11. Real deployment requires authorized Cloudflare Workers Builds integration.
