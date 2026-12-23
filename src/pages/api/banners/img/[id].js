// Public binary image endpoint for Admin-uploaded homepage banners (raster only: WebP/JPEG/PNG).
import { env } from 'cloudflare:workers';
import { ensureHomeBannersSchema } from '../../../../lib/home-banners.js';

export const prerender = false;

const ALLOWED = new Set(['image/webp', 'image/jpeg', 'image/png']);

export async function GET({ params, request }) {
  const id = typeof params?.id === 'string' ? params.id.trim() : '';
  if (!/^[a-z0-9-]{1,64}$/.test(id) || !env?.DB) {
    return new Response(null, { status: 404, headers: { 'Cache-Control': 'no-store' } });
  }
  try {
    await ensureHomeBannersSchema(env.DB);
    const row = await env.DB
      .prepare('SELECT image_data, image_mime, updated_at FROM gp_home_banners WHERE id=?')
      .bind(id)
      .first();
    if (!row || !row.image_data || !ALLOWED.has(row.image_mime)) {
      return new Response(null, { status: 404, headers: { 'Cache-Control': 'no-store' } });
    }
    const etag = '"' + id + '-' + String(row.updated_at || 0) + '"';
    if (request.headers.get('if-none-match') === etag) {
      return new Response(null, { status: 304, headers: { ETag: etag, 'Cache-Control': 'public, max-age=86400, immutable' } });
    }
    const comma = row.image_data.indexOf(',');
    const b64 = comma >= 0 ? row.image_data.slice(comma + 1) : row.image_data;
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new Response(bytes, {
      status: 200,
      headers: {
        'Content-Type': row.image_mime,
        'Cache-Control': 'public, max-age=86400, immutable',
        ETag: etag,
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch {
    return new Response(null, { status: 404, headers: { 'Cache-Control': 'no-store' } });
  }
}
