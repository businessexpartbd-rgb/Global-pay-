// Public read-only live homepage banners feed (all enabled cards, no cap, no-store).
import { env } from 'cloudflare:workers';
import { listEnabledHomeBanners, SEEDED_HOME_BANNERS } from '../../../lib/home-banners.js';

export const prerender = false;

export async function GET() {
  const headers = {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  };
  try {
    if (!env?.DB) return new Response(JSON.stringify({ banners: SEEDED_HOME_BANNERS }), { status: 200, headers });
    const banners = await listEnabledHomeBanners(env.DB);
    return new Response(JSON.stringify({ banners }), { status: 200, headers });
  } catch {
    return new Response(JSON.stringify({ banners: SEEDED_HOME_BANNERS }), { status: 200, headers });
  }
}
