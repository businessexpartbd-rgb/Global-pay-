import schema from "../../migrations/0002_wallet_requests.sql?raw";
const read = `SELECT r.seq,r.id,r.created,r.kind,r.provider,r.plan,r.suffix,r.amount,
 coalesce(d.status,'pending') AS status,d.decided
 FROM gp_requests r LEFT JOIN gp_decisions d ON d.id=r.id`;

// Only the static, idempotent DDL runs when upgrading a v1 database.
export async function ensureRequests(db) {
  try {
    await db.prepare("SELECT seq FROM gp_requests LIMIT 1").first();
  } catch (e) {
    if (!/no such table: (?:main\.)?gp_requests\b/i.test(String(e))) throw e;
    await db.batch(
      schema
        .trim()
        .split(/;\s*(?=CREATE )/)
        .map((q) => db.prepare(q)),
    );
  }
}

export async function guestRequest({ b, who, sql, reply, push, now }) {
  if (b.action === "mine") {
    const rows = await sql(
      read + " WHERE r.guest=? ORDER BY r.seq DESC LIMIT 30",
      who,
    ).all();
    return reply(200, { rows: rows.results });
  }
  const { kind, provider, plan, suffix, amount, nonce } = b;
  const send = kind === "send";
  if (
    ![kind, provider, plan, suffix, nonce].every(
      (v) => typeof v === "string",
    ) ||
    !["send", "mobile"].includes(kind) ||
    !Number.isSafeInteger(amount) ||
    amount < 1 ||
    amount > 100000 ||
    !/^\d{4}$/.test(suffix) ||
    !/^([a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12})$/.test(
      nonce,
    ) ||
    (send
      ? !["globalpay", "bkash", "nagad", "rocket"].includes(provider) ||
        plan !== ""
      : !["gp", "robi", "airtel", "banglalink", "teletalk"].includes(
          provider,
        ) || !["prepaid", "postpaid"].includes(plan))
  )
    return reply(400);
  const inserted = await sql(
    "INSERT INTO gp_requests(id,guest,nonce,created,kind,provider,plan,suffix,amount) VALUES(?,?,?,?,?,?,?,?,?) ON CONFLICT(guest,nonce) DO NOTHING RETURNING id",
    crypto.randomUUID(),
    who,
    nonce,
    now,
    kind,
    provider,
    plan,
    suffix,
    amount,
  ).first();
  const row = await sql(
    read + " WHERE r.guest=? AND r.nonce=?",
    who,
    nonce,
  ).first();
  if (
    !row ||
    ["kind", "provider", "plan", "suffix", "amount"].some(
      (k) => row[k] !== b[k],
    )
  )
    return reply(409);
  if (inserted) await push();
  return reply(200, { row });
}
export async function ownerRequests({ b, sql, hash, now, reply }) {
  if (b.action === "decide") {
    if (
      !["simulated", "rejected"].includes(b.status) ||
      typeof b.id !== "string" ||
      b.id.length !== 36
    )
      return reply(400);
    const decision = await sql(
      `INSERT INTO gp_decisions(id,status,decided,reviewer)
 SELECT id,?,?,'owner' FROM gp_requests WHERE id=? AND EXISTS
 (SELECT 1 FROM gp_sessions WHERE hash=? AND expires>?)
 ON CONFLICT(id) DO NOTHING RETURNING id`,
      b.status,
      now,
      b.id,
      hash,
      now,
    ).first();
    return reply(decision ? 200 : 409);
  }
  const before = Number.isSafeInteger(b.before)
    ? b.before
    : Number.MAX_SAFE_INTEGER;
  const rows = await sql(
    read.replace("SELECT r.seq", "SELECT r.guest,r.seq") +
      " WHERE r.seq<? " +
      (b.pending ? "AND d.id IS NULL " : "") +
      "ORDER BY r.seq DESC LIMIT 25",
    before,
  ).all();
  return reply(200, { rows: rows.results });
}
