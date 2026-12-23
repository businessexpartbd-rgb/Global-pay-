// Machine-to-machine authenticated webhook for Android SMS forwarders (bKash/Nagad/Rocket/Upay).
// No browser Origin or cookie required; authenticated strictly via X-SMS-Secret or Authorization: Bearer.
import { env } from 'cloudflare:workers';
import { ingestSms } from '../../../lib/sms-verify.js';

export const prerender = false;

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });

export async function POST({ request }) {
  const db = env?.DB;
  if (!db) return json({ error: 'service_unavailable' }, 503);

  const authHeader = request.headers.get('authorization') || '';
  const bearer = /^Bearer\s+(.+)$/i.test(authHeader) ? authHeader.replace(/^Bearer\s+/i, '').trim() : '';
  const secret = (request.headers.get('x-sms-secret') || bearer || '').trim();
  if (!secret) return json({ error: 'unauthorized' }, 401);

  const raw = await request.text();
  if (!raw || raw.length > 16384) return json({ error: 'invalid_payload' }, 400);

  let payload;
  try {
    payload = JSON.parse(raw);
  } catch {
    return json({ error: 'invalid_json' }, 400);
  }

  const result = await ingestSms({ db, env, payload, secret, now: Date.now() });
  return json(result.body, result.status);
}
