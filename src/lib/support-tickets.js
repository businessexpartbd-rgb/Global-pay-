// Wallet Support Tickets + 5-second Auto Gemini AI Live Chat + Admin Takeover.
import { generateSupportReply, cleanSupportText } from "./support-chat.js";

const uuid = () => crypto.randomUUID();
const isUuid = (s) => typeof s === "string" && /^[0-9a-f-]{36}$/i.test(s);
const ADMIN_ACTIVE_WINDOW_MS = 90 * 1000; // renewable human-chat lease; Gemini resumes if admin disconnects

let tablesEnsured = false;
async function ensureSupportTables(db) {
  if (tablesEnsured) return;
  try {
    await db.batch([
      db.prepare(`CREATE TABLE IF NOT EXISTS gp_support_tickets (
        id TEXT PRIMARY KEY,
        uid TEXT NOT NULL,
        user_name TEXT NOT NULL DEFAULT '',
        user_phone TEXT NOT NULL DEFAULT '',
        subject TEXT NOT NULL DEFAULT 'Wallet Support',
        status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open','closed')),
        handler TEXT NOT NULL DEFAULT 'ai' CHECK(handler IN ('ai','admin')),
        admin_active_until INTEGER NOT NULL DEFAULT 0,
        created INTEGER NOT NULL,
        updated INTEGER NOT NULL
      )`),
      db.prepare(`CREATE INDEX IF NOT EXISTS gp_support_tickets_uid ON gp_support_tickets(uid, updated DESC)`),
      db.prepare(`CREATE INDEX IF NOT EXISTS gp_support_tickets_updated ON gp_support_tickets(updated DESC)`),
      db.prepare(`CREATE TABLE IF NOT EXISTS gp_support_messages (
        id TEXT PRIMARY KEY,
        ticket_id TEXT NOT NULL REFERENCES gp_support_tickets(id) ON DELETE CASCADE,
        sender TEXT NOT NULL CHECK(sender IN ('user','admin','ai')),
        body TEXT NOT NULL CHECK(length(body) BETWEEN 1 AND 2000),
        created INTEGER NOT NULL
      )`),
      db.prepare(`CREATE INDEX IF NOT EXISTS gp_support_messages_ticket ON gp_support_messages(ticket_id, created ASC)`),
    ]);
    tablesEnsured = true;
  } catch {
    // Tables already created by migration
    tablesEnsured = true;
  }
}

export async function customerSupport({ b, env, sql, db, uid, now, reply, limited }) {
  await ensureSupportTables(db);
  const a = b.action;

  if (a === "wallet-support-list") {
    const tickets = await sql(
      "SELECT id, subject, status, handler, admin_active_until, created, updated FROM gp_support_tickets WHERE uid=? ORDER BY updated DESC LIMIT 20",
      uid,
    ).all();
    const list = tickets.results || [];
    const activeId = isUuid(b.ticketId) && list.some((t) => t.id === b.ticketId && t.status === "open")
      ? b.ticketId
      : list.find((t) => t.status === "open")?.id || null;
    let messages = [];
    if (activeId) {
      const m = await sql(
        "SELECT id, sender, body, created FROM gp_support_messages WHERE ticket_id=? ORDER BY created ASC LIMIT 100",
        activeId,
      ).all();
      messages = m.results || [];
    }
    const activeTicket = list.find((t) => t.id === activeId) || null;
    const adminActive = !!(activeTicket && activeTicket.handler === "admin" && Number(activeTicket.admin_active_until || 0) > now);
    return reply(200, { tickets: list, activeTicket, messages, adminActive });
  }

  if (a === "wallet-support-close") {
    if (!isUuid(b.ticketId)) return reply(400);
    const closed = await sql(
      "UPDATE gp_support_tickets SET status='closed',handler='ai',admin_active_until=0,updated=? WHERE id=? AND uid=? AND status='open' RETURNING id",
      now, b.ticketId, uid,
    ).first();
    return reply(closed?200:404, { ok:!!closed });
  }

  if (a === "wallet-support-send") {
    if (await limited("wallet-support-send:" + uid, 30, 600000)) return reply(429);
    const body = cleanSupportText(b.message, 1000);
    if (!body) return reply(400, { code: "empty_message" });
    const subject = cleanSupportText(b.subject || "", 120) || body.slice(0, 60);

    let ticketId = isUuid(b.ticketId) ? b.ticketId : null;
    let ticket = null;
    if (ticketId) {
      ticket = await sql("SELECT * FROM gp_support_tickets WHERE id=? AND uid=?", ticketId, uid).first();
    }
    if (!ticket || ticket.status === "closed") {
      ticketId = uuid();
      const prof = await sql(
        "SELECT coalesce(d.display_name, p.name, 'Wallet User') AS name, coalesce(p.phone, '') AS phone FROM gp_wallet_users u LEFT JOIN gp_wallet_profiles p ON p.uid=u.id LEFT JOIN gp_wallet_display d ON d.uid=u.id WHERE u.id=?",
        uid,
      ).first();
      await sql(
        "INSERT INTO gp_support_tickets(id, uid, user_name, user_phone, subject, status, handler, admin_active_until, created, updated) VALUES(?,?,?,?,?,'open','ai',0,?,?)",
        ticketId,
        uid,
        prof?.name || "Wallet User",
        prof?.phone || "",
        subject,
        now,
        now,
      ).run();
      ticket = await sql("SELECT * FROM gp_support_tickets WHERE id=?", ticketId).first();
    }

    const msgId = uuid();
    await db.batch([
      sql("INSERT INTO gp_support_messages(id, ticket_id, sender, body, created) VALUES(?,?,?,?,?)", msgId, ticketId, "user", body, now),
      sql("UPDATE gp_support_tickets SET updated=?, status='open' WHERE id=?", now, ticketId),
    ]);

    const adminActive = ticket.handler === "admin" && Number(ticket.admin_active_until || 0) > now;
    const userMessageCount = await sql(
      "SELECT count(*) AS total FROM gp_support_messages WHERE ticket_id=? AND sender='user'",
      ticketId,
    ).first();
    // Countdown only for the first user message in each ticket; subsequent turns type immediately.
    const firstMessage = Number(userMessageCount?.total || 0) === 1;
    return reply(200, {
      ticket: { ...ticket, updated: now },
      message: { id: msgId, sender: "user", body, created: now },
      adminActive,
      countdownSeconds: firstMessage && !adminActive ? 5 : 0,
    });
  }

  if (a === "wallet-support-ai-reply") {
    if (await limited("wallet-support-ai:" + uid, 30, 600000)) return reply(429);
    const ticketId = isUuid(b.ticketId) ? b.ticketId : null;
    if (!ticketId) return reply(400);
    const ticket = await sql("SELECT * FROM gp_support_tickets WHERE id=? AND uid=?", ticketId, uid).first();
    if (!ticket) return reply(404);

    const rows = await sql(
      "SELECT id, sender, body, created FROM gp_support_messages WHERE ticket_id=? ORDER BY created ASC LIMIT 100",
      ticketId,
    ).all();
    const messages = rows.results || [];
    if (ticket.status === "closed") {
      return reply(200, { skipped: true, reason: "closed", messages });
    }

    // If an admin is actively handling this ticket, pause Gemini auto-reply.
    if (ticket.handler === "admin" && Number(ticket.admin_active_until || 0) > now) {
      return reply(200, { skipped: true, reason: "admin_active", messages });
    }
    // If admin takeover expired, automatically resume AI mode.
    if (ticket.handler === "admin" && Number(ticket.admin_active_until || 0) <= now) {
      await sql("UPDATE gp_support_tickets SET handler='ai', admin_active_until=0 WHERE id=?", ticketId).run();
    }

    const lastMsg = messages[messages.length - 1];
    if (!lastMsg || lastMsg.sender !== "user") {
      return reply(200, { skipped: true, reason: "already_replied", messages });
    }

    const priorReplies = messages.filter((m) => m.sender === "ai" || m.sender === "admin");
    const isFirstTurn = priorReplies.length === 0;
    const history = messages.slice(0, -1).slice(-10).map((m) => ({
      role: m.sender === "user" ? "user" : "model",
      text: m.body,
    }));

    const key = typeof env?.GEMINI_API_KEY === "string" ? env.GEMINI_API_KEY.trim() : "";
    const { reply: aiText, source } = await generateSupportReply({
      key,
      message: lastMsg.body,
      isFirstTurn,
      history,
      db: env?.DB || db,
    });

    const aiMsgId = uuid();
    const aiTime = Date.now();
    // Gemini may take several seconds; recheck the handler and last message atomically
    // so a newly active admin or another AI call cannot produce a competing reply.
    const saved = await sql(`
      INSERT INTO gp_support_messages(id,ticket_id,sender,body,created)
      SELECT ?,?,'ai',?,? WHERE EXISTS (
        SELECT 1 FROM gp_support_tickets
        WHERE id=? AND status='open' AND (handler='ai' OR admin_active_until<=?)
      ) AND (
        SELECT sender FROM gp_support_messages
        WHERE ticket_id=? ORDER BY created DESC,rowid DESC LIMIT 1
      )='user'
    `, aiMsgId, ticketId, aiText, aiTime, ticketId, aiTime, ticketId).run();
    if (Number(saved.meta?.changes || 0) !== 1) {
      const latest = await sql(
        "SELECT id,sender,body,created FROM gp_support_messages WHERE ticket_id=? ORDER BY created ASC,rowid ASC LIMIT 100",
        ticketId,
      ).all();
      return reply(200, { skipped: true, reason: "admin_active_or_replied", messages: latest.results || [] });
    }
    await sql("UPDATE gp_support_tickets SET updated=? WHERE id=?", aiTime, ticketId).run();
    const updatedMsgs = [...messages, { id: aiMsgId, sender: "ai", body: aiText, created: aiTime }];
    return reply(200, { skipped: false, reply: aiText, source, messages: updatedMsgs });
  }

  return reply(400);
}

export async function adminSupport({ b, sql, db, now, reply, hash, limited }) {
  await ensureSupportTables(db);
  if (await limited("admin-support:" + hash, 60, 60000)) return reply(429);
  const a = b.action;

  if (a === "ledger-support-list") {
    const rows = await sql(`
      SELECT t.*,
        (SELECT body FROM gp_support_messages m WHERE m.ticket_id=t.id ORDER BY m.created DESC LIMIT 1) AS last_message,
        (SELECT sender FROM gp_support_messages m WHERE m.ticket_id=t.id ORDER BY m.created DESC LIMIT 1) AS last_sender,
        (SELECT count(*) FROM gp_support_messages m WHERE m.ticket_id=t.id) AS message_count
      FROM gp_support_tickets t
      ORDER BY CASE WHEN t.status='open' THEN 0 ELSE 1 END, t.updated DESC LIMIT 60
    `).all();
    return reply(200, { tickets: rows.results || [] });
  }

  if (a === "ledger-support-thread") {
    if (!isUuid(b.ticketId)) return reply(400);
    const [ticket, msgs] = await Promise.all([
      sql("SELECT * FROM gp_support_tickets WHERE id=?", b.ticketId).first(),
      sql("SELECT id, sender, body, created FROM gp_support_messages WHERE ticket_id=? ORDER BY created ASC LIMIT 200", b.ticketId).all(),
    ]);
    if (!ticket) return reply(404);
    return reply(200, { ticket, messages: msgs.results || [] });
  }

  if (a === "ledger-support-reply") {
    if (!isUuid(b.ticketId)) return reply(400);
    const body = cleanSupportText(b.message, 1500);
    if (!body) return reply(400, { code: "empty_message" });
    const ticket = await sql("SELECT * FROM gp_support_tickets WHERE id=?", b.ticketId).first();
    if (!ticket) return reply(404);
    if (ticket.status !== "open") return reply(409, { code: "ticket_closed" });
    const msgId = uuid();
    const activeUntil = now + ADMIN_ACTIVE_WINDOW_MS;
    await db.batch([
      sql("INSERT INTO gp_support_messages(id, ticket_id, sender, body, created) VALUES(?,?,?,?,?)", msgId, ticket.id, "admin", body, now),
      sql("UPDATE gp_support_tickets SET handler='admin', admin_active_until=?, status='open', updated=? WHERE id=?", activeUntil, now, ticket.id),
    ]);
    return reply(200, {
      ok: true,
      message: { id: msgId, sender: "admin", body, created: now },
      adminActiveUntil: activeUntil,
    });
  }

  if (a === "ledger-support-handoff") {
    if (!isUuid(b.ticketId)) return reply(400);
    const mode = ["close","reopen","admin","heartbeat","ai"].includes(b.mode) ? b.mode : "ai";
    if (mode === "admin") {
      const activeUntil = now + ADMIN_ACTIVE_WINDOW_MS;
      const record = await sql("UPDATE gp_support_tickets SET status='open',handler='admin',admin_active_until=?,updated=? WHERE id=? RETURNING id",activeUntil,now,b.ticketId).first();
      return reply(record?200:404,{ok:!!record,mode,adminActiveUntil:activeUntil});
    }
    if (mode === "heartbeat") {
      const activeUntil = now + ADMIN_ACTIVE_WINDOW_MS;
      const record = await sql("UPDATE gp_support_tickets SET admin_active_until=? WHERE id=? AND status='open' AND handler='admin' AND admin_active_until>? RETURNING id",activeUntil,b.ticketId,now).first();
      return reply(record?200:409,{ok:!!record,mode,adminActiveUntil:record?activeUntil:0});
    }
    if (mode === "close") {
      await sql("UPDATE gp_support_tickets SET status='closed', handler='ai', admin_active_until=0, updated=? WHERE id=?", now, b.ticketId).run();
    } else if (mode === "reopen") {
      await sql("UPDATE gp_support_tickets SET status='open', handler='ai', admin_active_until=0, updated=? WHERE id=?", now, b.ticketId).run();
    } else {
      await sql("UPDATE gp_support_tickets SET handler='ai', admin_active_until=0, updated=? WHERE id=?", now, b.ticketId).run();
    }
    return reply(200, { ok: true, mode });
  }

  return reply(400);
}
