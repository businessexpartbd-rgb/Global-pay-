// Shared 5-minute server-backed countdown helper for Add Money, Send Money, Cash Out, and Offer/Pack orders.
export const ORDER_COUNTDOWN_MS = 5 * 60 * 1000;
export const RECHARGE_COUNTDOWN_MS = 20 * 1000;
const BN_DIGITS = "০১২৩৪৫৬৭৮৯";

export function toBnDigits(s) {
  return String(s).replace(/\d/g, (d) => BN_DIGITS[+d]);
}

export function countdownEndsAt(row) {
  if (!row) return 0;
  const explicit = Number(row.countdown_ends_at || 0);
  if (Number.isFinite(explicit) && explicit > 0) return explicit;
  const base = Number(row.submitted || row.created || 0);
  const dur = row.kind === 'recharge' ? RECHARGE_COUNTDOWN_MS : ORDER_COUNTDOWN_MS;
  return Number.isFinite(base) && base > 0 ? base + dur : 0;
}

export function countdownRemainingMs(row, now = Date.now()) {
  if (!row || row.status !== "pending") return 0;
  const end = countdownEndsAt(row);
  if (!end) return 0;
  return Math.max(0, end - now);
}

export function formatCountdownClock(ms, en = false) {
  const sec = Math.max(0, Math.ceil(ms / 1000));
  const m = String(Math.floor(sec / 60)).padStart(2, "0");
  const s = String(sec % 60).padStart(2, "0");
  const text = m + ":" + s;
  return en ? text : toBnDigits(text);
}

export function countdownStatusLabel(row, en = false, now = Date.now()) {
  if (!row || row.status !== "pending") return "";
  const rem = countdownRemainingMs(row, now);
  if (rem > 0) {
    return (en ? "Waiting · " : "অপেক্ষমাণ · ") + formatCountdownClock(rem, en);
  }
  return en ? "Pending" : "পেন্ডিং";
}
