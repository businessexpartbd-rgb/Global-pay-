// Admin API for the "Gemini প্রশ্ন" training tab.
// Behind the existing admin session cookie, same-origin + X-GP CSRF header, Cache-Control: no-store.
// Never returns the Gemini API key — only a boolean gemini_configured.

import {
  ensureGeminiTrainingSchema,
  readGeminiSettings,
  listGeminiQa,
  loadLiveOffers,
  buildLiveGeminiSystemPrompt,
  validateSettingsInput,
  validateQaInput,
  geminiConfigured,
  QA_TEXT_FIELDS,
} from "./gemini-training.js";
import { generateSupportReply, cleanSupportText } from "./support-chat.js";

const ADMIN_COOKIE = "__Host-gp-console";

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store, max-age=0",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
    },
  });

const hex = (b) => Array.from(new Uint8Array(b), (n) => n.toString(16).padStart(2, "0")).join("");
async function digest(s) {
  return hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
}

function sameOrigin(request) {
  const target = new URL(request.url).origin;
  const source = request.headers.get("origin");
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin") return false;
  if (!source) return site === "same-origin";
  return source === target;
}

async function readJson(request, maxBytes = 32768) {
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
  let off = 0;
  for (const c of chunks) {
    all.set(c, off);
    off += c.byteLength;
  }
  try {
    const v = JSON.parse(new TextDecoder().decode(all));
    return v && typeof v === "object" ? v : null;
  } catch {
    return null;
  }
}

async function overview(db, env) {
  const [settings, qa, offers] = await Promise.all([readGeminiSettings(db), listGeminiQa(db, false), loadLiveOffers(db)]);
  return {
    ok: true,
    settings,
    qa,
    live: { banners: offers.banners.length, packs: offers.packs.length },
    gemini_configured: geminiConfigured(env),
  };
}

// op: "get" | "settings" | "qa-create" | "qa-update" | "qa-delete" | "test"
export async function handleGeminiTrainingAdmin({ request, cookies, env, op, id = null }) {
  const db = env?.DB;
  if (!db) return json({ error: "unavailable" }, 503);
  const mutating = request.method !== "GET";
  if (!sameOrigin(request)) return json({ error: "forbidden" }, 403);
  if (mutating && request.headers.get("x-gp") !== "1") return json({ error: "forbidden" }, 403);

  const sid = cookies?.get(ADMIN_COOKIE)?.value;
  if (!sid || typeof sid !== "string" || sid.length > 200) return json({ error: "unauthorized" }, 401);
  const now = Date.now();
  const hash = await digest(sid);
  let session = null;
  try {
    session = await db.prepare("SELECT * FROM gp_sessions WHERE hash=? AND expires>?").bind(hash, now).first();
  } catch {
    session = null;
  }
  if (!session) return json({ error: "unauthorized" }, 401);
  if (session.team_admin_id != null) {
    const team = await db
      .prepare("SELECT id FROM gp_team_admins WHERE id=? AND enabled=1")
      .bind(session.team_admin_id)
      .first()
      .catch(() => null);
    if (!team) return json({ error: "unauthorized" }, 401);
  }

  await ensureGeminiTrainingSchema(db);
  const iso = new Date(now).toISOString();

  if (op === "get") return json(await overview(db, env));

  let body = null;
  if (op !== "qa-delete") {
    if (!(request.headers.get("content-type") || "").includes("application/json")) return json({ error: "bad_request" }, 415);
    body = await readJson(request);
    if (!body) return json({ error: "bad_request" }, 400);
  }

  if (op === "settings") {
    const v = validateSettingsInput(body);
    if (!v.ok) return json({ error: v.error }, 400);
    const fields = Object.keys(v.value);
    await db
      .prepare("UPDATE gp_gemini_settings SET " + fields.map((f) => f + "=?").join(", ") + ", updated_at=? WHERE id=1")
      .bind(...fields.map((f) => v.value[f]), iso)
      .run();
    return json(await overview(db, env));
  }

  if (op === "qa-create") {
    const v = validateQaInput(body, false);
    if (!v.ok) return json({ error: v.error }, 400);
    const count = await db.prepare("SELECT COUNT(*) AS n FROM gp_gemini_qa").first();
    if (Number(count?.n || 0) >= 200) return json({ error: "limit_reached" }, 409);
    const cols = [...QA_TEXT_FIELDS, "priority", "enabled"];
    const vals = cols.map((c) => (v.value[c] !== undefined ? v.value[c] : c === "priority" ? 10 : c === "enabled" ? 1 : ""));
    const res = await db
      .prepare("INSERT INTO gp_gemini_qa(" + cols.join(",") + ",created_at,updated_at) VALUES(" + cols.map(() => "?").join(",") + ",?,?)")
      .bind(...vals, iso, iso)
      .run();
    return json({ ...(await overview(db, env)), id: Number(res.meta?.last_row_id || 0) }, 201);
  }

  if (op === "qa-update" || op === "qa-delete") {
    const qid = Number(id);
    if (!Number.isInteger(qid) || qid <= 0) return json({ error: "invalid_id" }, 400);
    const exists = await db.prepare("SELECT id FROM gp_gemini_qa WHERE id=?").bind(qid).first();
    if (!exists) return json({ error: "not_found" }, 404);
    if (op === "qa-delete") {
      await db.prepare("DELETE FROM gp_gemini_qa WHERE id=?").bind(qid).run();
      return json(await overview(db, env));
    }
    const v = validateQaInput(body, true);
    if (!v.ok) return json({ error: v.error }, 400);
    const fields = Object.keys(v.value);
    await db
      .prepare("UPDATE gp_gemini_qa SET " + fields.map((f) => f + "=?").join(", ") + ", updated_at=? WHERE id=?")
      .bind(...fields.map((f) => v.value[f]), iso, qid)
      .run();
    return json(await overview(db, env));
  }

  if (op === "test") {
    const question = cleanSupportText(typeof body.question === "string" ? body.question : "", 600);
    if (!question) return json({ error: "empty_question" }, 400);
    const key = typeof env?.GEMINI_API_KEY === "string" ? env.GEMINI_API_KEY.trim() : "";
    if (!key) return json({ error: "gemini_not_configured", message: "GEMINI_API_KEY Worker secret is not set." }, 503);
    const systemPrompt = await buildLiveGeminiSystemPrompt(db);
    const t0 = Date.now();
    const { reply, source } = await generateSupportReply({ key, message: question, isFirstTurn: true, history: [], systemPrompt });
    const latency_ms = Date.now() - t0;
    if (source === "fallback") return json({ error: "gemini_unavailable", message: "Gemini did not return a reply.", latency_ms }, 502);
    return json({ ok: true, reply, latency_ms, model: source });
  }

  return json({ error: "not_found" }, 404);
}

export function methodNotAllowed() {
  return json({ error: "method_not_allowed" }, 405);
}
