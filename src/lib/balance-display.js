// GB-47: main wallet balance pill display.
// Shows whole taka with the official 2-decimal ".00" and South Asian (lakh/crore) grouping.
// Fractional paisa (e.g. the 0.5% Cash Out fee) stays exact in D1, history and receipts;
// the pill only drops the paisa part for display (truncated, never rounded up).
export function balancePillTaka(paisa) {
  const n = Number(paisa);
  if (!Number.isFinite(n)) return 0;
  return Math.trunc(n / 100);
}
export function formatBalancePill(paisa, en = false) {
  return balancePillTaka(paisa).toLocaleString(en ? "en-IN" : "bn-BD", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
