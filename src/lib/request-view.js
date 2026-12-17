const names = {
  bkash: "bKash",
  nagad: "Nagad",
  rocket: "Rocket",
  globalpay: "Global Pay",
  gp: "Grameenphone",
  robi: "Robi",
  airtel: "Airtel",
  teletalk: "Teletalk",
  banglalink: "Banglalink",
};
export function summary(row, t) {
  const plan =
    row.plan === "prepaid"
      ? t("প্রিপেইড", "Prepaid")
      : row.plan === "postpaid"
        ? t("পোস্টপেইড", "Postpaid")
        : "";
  return [
    row.kind === "send"
      ? t("টাকা পাঠান", "Send Money")
      : t("রিচার্জ", "Recharge"),
    names[row.provider],
    plan,
    "•••• " + row.suffix,
    "৳ " + row.amount.toLocaleString(document.documentElement.lang),
  ]
    .filter(Boolean)
    .join(" · ");
}
export function record(row, t) {
  const el = document.createElement("article");
  el.className = "request";
  const state = {
    pending: t("অপেক্ষমাণ", "Pending"),
    simulated: t("ডেমো সম্পন্ন", "Simulated"),
    rejected: t("বাতিল", "Rejected"),
  };
  const date = (n) =>
    new Date(n).toLocaleString(document.documentElement.lang, {
      timeZone: "Asia/Dhaka",
    });
  for (const line of [
    summary(row, t),
    ["#" + row.seq, row.guest, date(row.created)].filter(Boolean).join(" · "),
    state[row.status] + (row.decided ? " · " + date(row.decided) : ""),
  ]) {
    const item = document.createElement("div");
    item.textContent = line;
    el.append(item);
  }
  return el;
}
