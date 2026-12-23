import { env } from "cloudflare:workers";
import {
  cleanSupportText,
  fallbackReply,
  generateSupportReply,
} from "../../../lib/support-chat.js";

export const prerender = false;

const ALLOWED_HOSTS = new Set([
  "globalpay.agency",
  "www.globalpay.agency",
  "wallet.globalpay.agency",
  "localhost",
  "127.0.0.1",
]);

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });

function sameSite(request) {
  const origin = request.headers.get("origin");
  if (!origin) return request.headers.get("sec-fetch-site") !== "cross-site";
  try {
    return ALLOWED_HOSTS.has(new URL(origin).hostname);
  } catch {
    return false;
  }
}

// Best-effort per-isolate throttle (protects the Gemini quota from abuse).
const hits = new Map();
function throttled(ip) {
  const now = Date.now();
  const list = (hits.get(ip) || []).filter((t) => now - t < 60_000);
  list.push(now);
  hits.set(ip, list);
  if (hits.size > 5000) hits.clear();
  return list.length > 20;
}

async function readJson(request, maxBytes) {
  const reader = request.body?.getReader();
  if (!reader) return null;
  const chunks = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) return null;
    chunks.push(value);
  }
  const all = new Uint8Array(size);
  let offset = 0;
  for (const c of chunks) {
    all.set(c, offset);
    offset += c.byteLength;
  }
  try {
    return JSON.parse(new TextDecoder().decode(all));
  } catch {
    return null;
  }
}

export async function POST({ request }) {
  if (!sameSite(request)) return json({ error: "forbidden" }, 403);
  if (!(request.headers.get("content-type") || "").includes("application/json"))
    return json({ error: "bad_request" }, 415);
  const body = await readJson(request, 24_000);
  if (!body || typeof body !== "object") return json({ error: "bad_request" }, 400);
  const message = cleanSupportText(body.message, 600);
  if (!message) return json({ error: "empty_message" }, 400);
  const isFirstTurn = body.isFirstTurn === true;
  const ip = request.headers.get("cf-connecting-ip") || "unknown";
  if (throttled(ip)) return json({ reply: fallbackReply(isFirstTurn, message), fallback: true }, 200);
  try {
    const key = typeof env?.GEMINI_API_KEY === "string" ? env.GEMINI_API_KEY.trim() : "";
    const { reply, source } = await generateSupportReply({
      key,
      message,
      isFirstTurn,
      history: body.history,
      db: env?.DB,
    });
    return json({ reply, fallback: source === "fallback" });
  } catch {
    return json({ reply: fallbackReply(isFirstTurn, message), fallback: true });
  }
}

export function GET() {
  return json({ error: "method_not_allowed" }, 405);
}
