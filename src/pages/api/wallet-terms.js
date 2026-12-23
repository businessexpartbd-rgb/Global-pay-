// Public read-only live Wallet Terms & Conditions endpoint (bilingual bn + en, no-store).
import { env } from 'cloudflare:workers';
import { getWalletTerms, DEFAULT_WALLET_TERMS } from '../../lib/wallet-terms.js';

export const prerender = false;

export async function GET() {
  const headers = {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  };
  try {
    if (!env?.DB) return new Response(JSON.stringify(DEFAULT_WALLET_TERMS), { status: 200, headers });
    const terms = await getWalletTerms(env.DB);
    return new Response(JSON.stringify(terms), { status: 200, headers });
  } catch {
    return new Response(JSON.stringify(DEFAULT_WALLET_TERMS), { status: 200, headers });
  }
}
