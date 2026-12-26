import { wireTrxInput, checkTrxInput, showTrxInvalid, duplicateTrxMessage } from './trx-signal.js';
import { ORDER_COUNTDOWN_MS, formatCountdownClock } from './order-countdown.js';
import { collectTxAuth } from "./tx-pin-modal.js";
import { wireWalletLockLifecycle } from "./wallet-lock-lifecycle.js";
// Wallet Homepage popups: "অ্যাড মানি" -> Mobile Banking popup, "ব্যাংক" -> Bank Transfer popup.
// Both open as <dialog> modals directly over the homepage (no navigation).
import { BANK_COUNTRIES, resolveBankLogoSrc } from "./bank-logos.js";

const $ = (id) => document.getElementById(id);
const en = document.documentElement.lang === "en";
const t = (bn, english) => (en ? english : bn);
const MFS_ORDER = ["bkash", "nagad", "rocket", "upay"];
const MFS_NAMES = { bkash: t("বিকাশ", "bKash"), nagad: t("নগদ", "Nagad"), rocket: t("রকেট", "Rocket"), upay: t("উপায়", "Upay") };
const bnDigits = (s) => (en ? String(s) : String(s).replace(/[0-9]/g, (d) => "০১২৩৪৫৬৭৮৯"[Number(d)]));
const normalizeDigits = (v) => String(v || "").replace(/[০-৯]/g, (d) => String("০১২৩৪৫৬৭৮৯".indexOf(d))).trim();
const toPaisa = (v) => {
  const m = /^([0-9]+)(?:[.]([0-9]{1,2}))?$/.exec(normalizeDigits(v));
  return m ? Number(m[1]) * 100 + Number((m[2] || "").padEnd(2, "0")) : null;
};
const money = (paisa) => "৳ " + (Number(paisa || 0) / 100).toLocaleString(en ? "en-BD" : "bn-BD", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

async function api(action, body = {}) {
  const r = await fetch("/app/control", { method: "POST", headers: { "Content-Type": "application/json", "X-GP": "1" }, body: JSON.stringify({ ...body, action }) });
  let data = {};
  try { data = await r.json(); } catch {}
  if (!r.ok) throw { status: r.status, code: data.code };
  return data;
}

// ---- Turnstile (explicit render), only mounted when a submit form becomes visible ----
const sitekey = document.body.dataset.turnstileSitekey || "";
let captchaScript;
function loadCaptcha() {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  if (!captchaScript) captchaScript = new Promise((resolve, reject) => {
    const deadline = Date.now() + 15000;
    const poll = () => { if (window.turnstile) { resolve(window.turnstile); return; } if (Date.now() > deadline) { reject(new Error("timeout")); return; } setTimeout(poll, 50); };
    let s = document.querySelector('script[src*="challenges.cloudflare.com/turnstile"]');
    if (!s) {
      s = document.createElement("script"); s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"; s.async = true; s.defer = true;
      s.onerror = () => reject(new Error("unavailable"));
      document.head.append(s);
    }
    s.addEventListener("load", () => { if (window.turnstile) resolve(window.turnstile); }, { once: true });
    poll();
  });
  return captchaScript;
}
const captchas = new Map();
function mountCaptcha(form) {
  const box = form.querySelector("[data-home-captcha]");
  if (!box) return;
  let st = captchas.get(form);
  if (!st) { st = { box, status: box.querySelector(".gp-home-captcha-status"), token: "", widget: undefined, api: null }; captchas.set(form, st); }
  if (!sitekey) { st.status.textContent = t("মানব যাচাই এখনও চালু হয়নি।", "Human verification is not configured."); return; }
  if (st.widget !== undefined && st.api) { try { st.api.reset(st.widget); } catch {} st.token = ""; return; }
  st.status.textContent = t("যাচাই প্রস্তুত হচ্ছে…", "Preparing verification…");
  loadCaptcha().then((ts) => {
    st.api = ts;
    st.widget = ts.render(box.querySelector(".captcha-widget"), {
      sitekey, action: box.dataset.homeCaptcha, size: (box.querySelector(".captcha-widget")?.clientWidth || box.clientWidth) < 300 ? "compact" : "flexible",
      theme: "light", appearance: "always", execution: "render", "refresh-expired": "auto", language: en ? "en" : "auto", "response-field": false,
      callback: (token) => { st.token = token; st.status.textContent = t("মানব যাচাই সম্পন্ন।", "Human verification complete."); },
      "expired-callback": () => { st.token = ""; },
      "error-callback": () => { st.token = ""; st.status.textContent = t("যাচাই ব্যর্থ হয়েছে। আবার চেষ্টা করুন।", "Verification failed. Try again."); },
    });
  }).catch(() => { st.status.textContent = t("যাচাই লোড হয়নি। পেজটি আবার খুলুন।", "Verification could not load. Reload the page."); });
}
const captchaToken = (form) => captchas.get(form)?.token || "";
function resetCaptcha(form) { const st = captchas.get(form); if (st) { st.token = ""; if (st.api && st.widget !== undefined) { try { st.api.reset(st.widget); } catch {} } } }

async function copyText(text, btn) {
  try { await navigator.clipboard.writeText(text); const old = btn.textContent; btn.textContent = t("কপি হয়েছে", "Copied"); setTimeout(() => { btn.textContent = old; }, 1500); }
  catch { btn.textContent = t("কপি হয়নি", "Copy failed"); }
}

function errorText(e) {
  if (e?.status === 401) return t("লগইন প্রয়োজন। আবার লগইন করুন।", "Sign in required. Please sign in again.");
  if (e?.status === 423 || e?.code === "pin_locked") return t("ওয়ালেট লক করা আছে। ওয়ালেট খুলে পিন দিয়ে আনলক করুন।", "Wallet is locked. Open the wallet and unlock with your PIN.");
  if (e?.code === "wrong_pin" || e?.code === "wrong_password") return t("৬ সংখ্যার পিন সঠিক নয়।", "Incorrect 6-digit PIN.");
  if (e?.code === "pin_setup_required") return t("প্রোফাইল থেকে প্রথমে ৬ সংখ্যার পিন সেট করুন।", "Set a 6-digit PIN in your Profile first.");
  if (e?.code === "pin_required" || e?.code === "invalid_pin") return t("সঠিক ৬ সংখ্যার পিন দিন।", "Enter a valid 6-digit PIN.");
  if (e?.code === "sms_not_found") return t("SMS যাচাই ব্যর্থ হয়েছে: এই TrxID-এর কোনো পেমেন্ট SMS পাওয়া যায়নি। আসল পেমেন্টের সঠিক TrxID দিন।", "SMS verification failed: no matching payment SMS found for this TrxID.");
  if (e?.code === "amount_mismatch") return t("SMS যাচাই ব্যর্থ হয়েছে: পেমেন্টের পরিমাণ বা নম্বরের সাথে মেলেনি।", "SMS verification failed: payment amount or number did not match.");
  if (e?.code === "trx_required" || e?.code === "invalid_trx") return t("সঠিক ট্রানজেকশন আইডি দিন।", "Enter a valid Transaction ID.");
  if (String(e?.code || "").startsWith("captcha")) return t("নিচের নিরাপত্তা যাচাই সম্পন্ন করুন।", "Complete the security check below.");
  if (e?.status === 409) return t("এই ট্রানজেকশন আইডি/রেফারেন্স আগে ব্যবহৃত হয়েছে বা নম্বর পরিবর্তিত হয়েছে। যাচাই করে আবার চেষ্টা করুন।", "This Transaction ID/reference was already used or the number changed. Check and try again.");
  if (e?.status === 429) return t("অনেকবার চেষ্টা হয়েছে। কিছুক্ষণ পরে আবার চেষ্টা করুন।", "Too many attempts. Please try again later.");
  return t("আবেদন জমা হয়নি। তথ্য ও সংযোগ যাচাই করে আবার চেষ্টা করুন।", "Request was not submitted. Check details and connection, then try again.");
}

// ---- dialog helpers ----
function wireDialog(dlg) {
  if (!dlg) return;
  dlg.addEventListener("click", (e) => { if (e.target === dlg) dlg.close(); });
  for (const b of dlg.querySelectorAll("[data-home-pop-close]")) b.addEventListener("click", () => dlg.close());
}
const mfsDlg = $("gp-home-mfs-dialog"), bankDlg = $("gp-home-bank-dialog"), termsDlg = $("gp-terms-dialog");
[mfsDlg, bankDlg, termsDlg].forEach(wireDialog);
for(const d of [mfsDlg,bankDlg])d?.addEventListener('close',()=>{
 for(const i of d.querySelectorAll('input[name="pin"]')){i.value='';i.type='password'}
 for(const b of d.querySelectorAll('[data-pin-eye]')){b.setAttribute('aria-pressed','false');b.textContent=t('দেখুন','Show')}
});

$("gp-terms-close")?.addEventListener("click", () => termsDlg.close());
$("gp-terms-ok")?.addEventListener("click", () => termsDlg.close());
for (const b of document.querySelectorAll("[data-home-open-terms]")) b.addEventListener("click", () => { if (termsDlg && !termsDlg.open) termsDlg.showModal(); });
for (const b of document.querySelectorAll("[data-pin-eye]")) b.addEventListener("click", () => {
  const inp = b.parentElement.querySelector("input"); const show = b.getAttribute("aria-pressed") !== "true";
  b.setAttribute("aria-pressed", String(show)); inp.type = show ? "text" : "password"; b.textContent = show ? t("লুকান", "Hide") : t("দেখুন", "Show");
});
for (const inp of document.querySelectorAll(".gp-home-pin input")) inp.addEventListener("input", () => { inp.value = normalizeDigits(inp.value).replace(/[^0-9]/g, "").slice(0, 6); });

let walletState = null;
async function loadState() {
  try { walletState = await api("wallet-state"); return "ok"; }
  catch (e) { walletState = null; if (e?.status === 401) return "guest"; if (e?.status === 423) return "locked"; return "error"; }
}

// ---- Mobile Banking popup ----
const mfsForm = $("gp-home-mfs-form");
let selectedMfs = null, mfsNonce = null, mfsSig = "";
function resetMfs() {
  selectedMfs = null; mfsNonce = null; mfsSig = "";
  mfsForm.hidden = true; mfsForm.reset();
  $("gp-home-mfs-notice").hidden = true; $("gp-home-mfs-receipt-mark").hidden=true; $("gp-home-mfs-status").textContent = "";
  for (const c of mfsDlg.querySelectorAll("[data-home-mfs]")) c.setAttribute("aria-pressed", "false");
}
for (const card of mfsDlg?.querySelectorAll("[data-home-mfs]") || []) card.addEventListener("click", () => {
  const code = card.dataset.homeMfs;
  for (const c of mfsDlg.querySelectorAll("[data-home-mfs]")) c.setAttribute("aria-pressed", String(c === card));
  const notice = $("gp-home-mfs-notice");
  if (!walletState) return;
  const channels = Array.isArray(walletState.allChannels) ? walletState.allChannels : (walletState.providers || []);
  const ch = channels.find((x) => x.provider === code && x.destination && x.enabled !== false && x.enabled !== 0 && ["personal", "agent"].includes(x.account_type));
  if (!ch) {
    selectedMfs = null; mfsForm.hidden = true; notice.hidden = false;
    notice.textContent = code === "upay" ? t("উপায় নাম্বার বর্তমানে যুক্ত করা হয়নি।", "Upay number is not configured yet.") : t(MFS_NAMES[code] + " নাম্বার বর্তমানে যুক্ত করা হয়নি।", MFS_NAMES[code] + " number is not configured yet.");
    return;
  }
  notice.hidden = true; $("gp-home-mfs-receipt-mark").hidden=true; selectedMfs = ch; mfsNonce = null;
  const MFS_LOGOS = { bkash: "/images/bkash.svg", nagad: "/images/nagad.png", rocket: "/images/rocket.svg", upay: "/images/upay.svg" };
  const logoEl = $("gp-home-mfs-logo");
  if (logoEl) { logoEl.src = MFS_LOGOS[code] || ""; logoEl.alt = MFS_NAMES[code] || code; logoEl.hidden = !MFS_LOGOS[code]; }
  $("gp-home-mfs-provider").textContent = MFS_NAMES[code] || code;
  const type = $("gp-home-mfs-type");
  type.textContent = ch.account_type === "agent" ? t("এজেন্ট · ক্যাশ আউট", "Agent · Cash Out") : t("পার্সোনাল · সেন্ড মানি", "Personal · Send Money");
  $("gp-home-mfs-number").textContent = ch.destination;
  $("gp-home-mfs-status").textContent = "";
  mfsForm.hidden = false; $("gp-home-mfs-biometric-link").hidden=!(window.isSecureContext&&window.PublicKeyCredential&&Number(walletState?.passkeyCount)>0);
  mountCaptcha(mfsForm);
});
$("gp-home-mfs-copy")?.addEventListener("click", (e) => { if (selectedMfs) void copyText(selectedMfs.destination, e.currentTarget); });

mfsForm?.addEventListener("submit", async (e) => {
  e.preventDefault();
  const status = $("gp-home-mfs-status"), f = mfsForm.elements, btn = mfsForm.querySelector("[type=submit]");
  if (!selectedMfs || !walletState) return;
  const sender = f.sender ? normalizeDigits(f.sender.value).replace(/[\s-]/g, "") : "";
  const trx = normalizeDigits(f.trx.value).toUpperCase();
  const amount = toPaisa(f.amount.value);
  if (!trx) { status.textContent = t("ট্রানজেকশন আইডি দিন।", "Enter the Transaction ID."); return; }
  if (!checkTrxInput(f.trx, selectedMfs.provider, { showEmpty: true })) { f.trx.focus(); return; }
  if (!/^[A-Z0-9]{5,40}$/.test(trx)) { status.textContent = t("সঠিক ট্রানজেকশন আইডি দিন।", "Enter a valid Transaction ID."); return; }
  if (!amount || amount < 100 || amount > 10000000) { status.textContent = t("সঠিক পরিমাণ দিন (১ – ১,০০,০০০ টাকা)।", "Enter a valid amount (1 – 100,000 BDT)."); return; }
  if (sitekey && !captchaToken(mfsForm)) { status.textContent = t("নিচের নিরাপত্তা যাচাই সম্পন্ন করুন।", "Complete the security check below."); return; }
  const body = { kind: "deposit", provider: selectedMfs.provider, destination: selectedMfs.destination, sender, trx, plan: "", amount, accountType: selectedMfs.account_type };
  const sig = JSON.stringify(body); if (sig !== mfsSig || !mfsNonce) { mfsNonce = crypto.randomUUID(); mfsSig = sig; }
  btn.disabled = true; status.textContent = t("জমা হচ্ছে…", "Submitting…");
  try {
    const txOut = await confirmHomeTx({ summaryBn: "অ্যাড মানি · " + f.amount.value + " টাকা", summaryEn: "Add Money · BDT " + f.amount.value }, (pin, bioTok) => api("wallet-order", { ...body, nonce: mfsNonce, pin, password: pin, biometricToken: bioTok || undefined, turnstileToken: captchaToken(mfsForm) }));
    if (!txOut.ok) { status.textContent = ""; return; }
    mfsForm.reset(); mfsForm.hidden = true; selectedMfs = null; mfsNonce = null;
    for (const c of mfsDlg.querySelectorAll("[data-home-mfs]")) c.setAttribute("aria-pressed", "false");
    status.textContent = "";
    const notice = $("gp-home-mfs-notice"); notice.hidden = false; $("gp-home-mfs-receipt-mark").hidden=false;
    const endsAt = Number(txOut.result?.receipt?.countdown_ends_at || (Date.now() + ORDER_COUNTDOWN_MS));
    if (window.__gpHomeCountdownTimer) clearInterval(window.__gpHomeCountdownTimer);
    const paintCountdown = () => {
      const rem = Math.max(0, endsAt - Date.now());
      notice.textContent = rem > 0
        ? t("অপেক্ষমাণ · " + formatCountdownClock(rem, false) + " — অ্যাড মানি আবেদন জমা হয়েছে। অ্যাডমিন অনুমোদন করলেই সাথে সাথে আপনার ওয়ালেটে টাকা যুক্ত হবে।", "Waiting · " + formatCountdownClock(rem, true) + " — Add Money submitted. Funds credit immediately once Admin approves.")
        : t("পেন্ডিং — অ্যাড মানি আবেদন অ্যাডমিন যাচাইয়ের জন্য অপেক্ষা করছে। অনুমোদন করলেই ওয়ালেটে টাকা যুক্ত হবে।", "Pending — Add Money request is awaiting Admin approval.");
      if (rem <= 0 && window.__gpHomeCountdownTimer) { clearInterval(window.__gpHomeCountdownTimer); window.__gpHomeCountdownTimer = null; }
    };
    paintCountdown();
    window.__gpHomeCountdownTimer = setInterval(paintCountdown, 1000);
  } catch (err) { f.pin.value = ""; const isTrxErr = ["payment_used", "conflict", "invalid_trx", "trx_required", "sms_not_found", "amount_mismatch"].includes(err?.code) || err?.status === 409; if (isTrxErr) { status.textContent = ""; showTrxInvalid(f.trx, ["invalid_trx", "trx_required", "sms_not_found", "amount_mismatch"].includes(err?.code) ? errorText(err) : duplicateTrxMessage()); } else { status.textContent = errorText(err); } }
  finally { resetCaptcha(mfsForm); btn.disabled = false; }
});

async function openMfs() {
  if (!mfsDlg) return;
  resetMfs();
  $("gp-home-mfs-login").hidden = true;
  if (!mfsDlg.open) mfsDlg.showModal();
  const s = await loadState();
  if (s !== "ok") {
    $("gp-home-mfs-login").hidden = false;
    if (s === "locked") $("gp-home-mfs-login").querySelector("p").textContent = t("ওয়ালেট লক করা আছে। ওয়ালেট খুলে পিন দিয়ে আনলক করুন।", "Wallet is locked. Open the wallet and unlock with your PIN.");
    else if (s === "error") $("gp-home-mfs-login").querySelector("p").textContent = t("তথ্য লোড করা যায়নি। আবার চেষ্টা করুন।", "Could not load data. Please try again.");
  }
  const channels = walletState ? (Array.isArray(walletState.allChannels) ? walletState.allChannels : walletState.providers || []) : [];
  for (const c of mfsDlg.querySelectorAll("[data-home-mfs]")) {
    const ch = channels.find((x) => x.provider === c.dataset.homeMfs);
    const configured = !!(ch && ch.destination && ch.enabled !== false && ch.enabled !== 0 && ["personal", "agent"].includes(ch.account_type));
    c.classList.toggle("gp-mfs-unconfigured", !!walletState && !configured);
  }
}

// ---- Bank popup ----
let banks = [], rates = [], bankCountry = "BD", selectedBank = null, bankNonce = null;
const bankForm = $("gp-home-bank-form");
function ratePaisa(code) { const r = rates.find((x) => x.country === code); if (r) return Number(r.rate_paisa); return code === "BD" ? 100 : null; }
function renderBankTabs() {
  const tabs = $("gp-home-bank-tabs"); tabs.replaceChildren();
  const present = BANK_COUNTRIES.filter((c) => banks.some((b) => b.country === c.code));
  tabs.hidden = present.length < 2;
  for (const c of present) {
    const b = document.createElement("button"); b.type = "button"; b.className = "gp-home-bank-tab"; b.setAttribute("role", "tab");
    b.setAttribute("aria-selected", String(c.code === bankCountry)); b.textContent = c.flag + " " + t(c.bn, c.name);
    b.onclick = () => { bankCountry = c.code; renderBankTabs(); renderBankList(); };
    tabs.append(b);
  }
}
function renderBankList() {
  $("gp-home-bank-list-step").hidden = false; $("gp-home-bank-detail-step").hidden = true;
  const grid = $("gp-home-bank-grid"); grid.replaceChildren();
  const list = banks.filter((b) => b.country === bankCountry);
  $("gp-home-bank-loading").hidden = list.length > 0;
  if (!list.length) $("gp-home-bank-loading").textContent = t("এখনো কোনো ব্যাংক অ্যাকাউন্ট চালু করা হয়নি।", "No bank account is enabled yet.");
  for (const bank of list) {
    const card = document.createElement("button"); card.type = "button"; card.className = "gp-home-bank-card";
    const img = document.createElement("img"); img.src = resolveBankLogoSrc(bank); img.alt = bank.bank_name; img.width = 48; img.height = 48; img.loading = "lazy";
    const meta = document.createElement("div"); meta.className = "gp-home-bank-meta";
    const row = document.createElement("div"); row.className = "gp-home-bank-name";
    const name = document.createElement("strong"); name.textContent = bank.bank_name;
    const badge = document.createElement("span"); badge.className = "gp-home-type"; badge.textContent = bank.account_type === "current" ? t("কারেন্ট", "Current") : t("সেভিংস", "Savings");
    row.append(name, badge);
    const sub = document.createElement("small");
    sub.textContent = bank.account_number + (bank.routing_number ? " · " + t("রাউটিং: ", "Routing: ") + bank.routing_number : "") + (bank.branch ? " · " + bank.branch : "");
    meta.append(row, sub); card.append(img, meta);
    card.onclick = () => selectBank(bank);
    grid.append(card);
  }
}
function detailRow(label, value, copyable) {
  const row = document.createElement("div"); row.className = "gp-home-detail-row";
  const left = document.createElement("div"); const s = document.createElement("strong"); s.textContent = label + ": ";
  const v = document.createElement("span"); v.textContent = value; left.append(s, v); row.append(left);
  if (copyable) { const cp = document.createElement("button"); cp.type = "button"; cp.className = "gp-home-copy"; cp.textContent = t("কপি", "Copy"); cp.onclick = () => void copyText(value, cp); row.append(cp); }
  return row;
}
function bankQuote() {
  const q = $("gp-home-bank-quote"); if (!selectedBank) return;
  const minor = toPaisa(bankForm.elements.amount.value), rp = ratePaisa(selectedBank.country);
  if (rp === null) { q.textContent = t("এই দেশের রেট অ্যাডমিন এখনো নির্ধারণ করেননি।", "No exchange rate is configured for this country."); return; }
  if (!minor) { q.textContent = ""; return; }
  q.textContent = t("ওয়ালেটে জমা হবে: ", "Wallet credit: ") + money(Math.round(minor * rp / 100));
}
function selectBank(bank) {
  selectedBank = bank; bankNonce = null; bankForm.reset(); $("gp-home-bank-status").textContent = "";
  $("gp-home-bank-list-step").hidden = true; $("gp-home-bank-detail-step").hidden = false;
  const box = $("gp-home-bank-details"); box.replaceChildren();
  const head = document.createElement("div"); head.className = "gp-home-bank-head";
  const img = document.createElement("img"); img.src = resolveBankLogoSrc(bank); img.alt = bank.bank_name; img.width = 52; img.height = 52;
  const txt = document.createElement("div"); const h = document.createElement("strong"); h.textContent = bank.bank_name;
  const bd = document.createElement("span"); bd.className = "gp-home-type"; bd.textContent = bank.account_type === "current" ? t("কারেন্ট অ্যাকাউন্ট", "Current Account") : t("সেভিংস অ্যাকাউন্ট", "Savings Account");
  txt.append(h, bd); head.append(img, txt); box.append(head);
  const country = BANK_COUNTRIES.find((c) => c.code === bank.country);
  $("gp-home-bank-amount-label").firstChild.textContent = t("পাঠানো অর্থের পরিমাণ", "Amount sent") + " (" + (bank.currency || "BDT") + ")";
  const fields = [
    [t("অ্যাকাউন্টধারীর নাম", "Account holder"), bank.beneficiary, true],
    [t("অ্যাকাউন্ট নম্বর", "Account number"), bank.account_number, true],
    [t("শাখা", "Branch"), bank.branch, false],
    [t("রাউটিং নম্বর", "Routing number"), bank.routing_number, true],
    ["IBAN", bank.iban, true], ["SWIFT / BIC", bank.swift, true],
    [t("দেশ", "Country"), country ? t(country.bn, country.name) : bank.country, false],
    [t("নির্দেশনা", "Instructions"), bank.instructions, false],
  ];
  for (const [l, v, c] of fields) if (v) box.append(detailRow(l, v, c));
  mountCaptcha(bankForm); bankQuote();
  $("gp-home-bank-detail-step").scrollIntoView({ block: "start", behavior: "instant" });
}
$("gp-home-bank-back")?.addEventListener("click", () => { selectedBank = null; renderBankList(); });
bankForm?.elements.amount.addEventListener("input", bankQuote);
bankForm?.addEventListener("submit", async (e) => {
  e.preventDefault();
  const status = $("gp-home-bank-status"), f = bankForm.elements, btn = bankForm.querySelector("[type=submit]");
  if (!selectedBank) return;
  const amountMinor = toPaisa(f.amount.value), ref = f.reference.value.trim();
  if (!amountMinor || amountMinor < 1 || amountMinor > 1000000000) { status.textContent = t("সঠিক পরিমাণ দিন।", "Enter a valid amount."); return; }
  if (ref && !/^[A-Za-z0-9 .:_/-]{5,100}$/.test(ref)) { status.textContent = t("সঠিক রেফারেন্স দিন (অথবা ফাঁকা রাখুন)।", "Enter a valid reference (or leave blank)."); return; }
  if (!/^[0-9]{6}$/.test(pin)) { status.textContent = t("৬ সংখ্যার পিন দিন।", "Enter your 6-digit PIN."); return; }
  if (sitekey && !captchaToken(bankForm)) { status.textContent = t("নিচের নিরাপত্তা যাচাই সম্পন্ন করুন।", "Complete the security check below."); return; }
  if (!bankNonce) bankNonce = crypto.randomUUID();
  btn.disabled = true; status.textContent = t("জমা হচ্ছে…", "Submitting…");
  try {
    const txOut = await confirmHomeTx({ summaryBn: "ব্যাংক ট্রান্সফার · " + f.amount.value, summaryEn: "Bank transfer · " + f.amount.value }, (pin, bioTok) => api("wallet-bank-submit", { id: bankNonce, bankId: selectedBank.id, amountMinor, transferRef: ref, pin, biometricToken: bioTok || undefined, turnstileToken: captchaToken(bankForm) }));
    if (!txOut.ok) { status.textContent = ""; return; }
    const r = txOut.result;
    bankNonce = null; bankForm.reset(); selectedBank = null; renderBankList();
    status.textContent = t("ব্যাংক ট্রান্সফার আবেদন জমা হয়েছে — অ্যাডমিন প্রকৃত অর্থপ্রাপ্তি যাচাই ও অনুমোদন করলেই ব্যালেন্সে যোগ হবে এবং আপনি নোটিফিকেশন পাবেন।", "Bank transfer request submitted — credited after Admin verifies and approves, and you will be notified.") + (r?.bdtPaisa ? " · " + money(r.bdtPaisa) : "");
  } catch (err) { status.textContent = err?.code === "duplicate_reference" ? t("এই রেফারেন্স আগে ব্যবহৃত হয়েছে।", "This reference was already used.") : errorText(err); f.pin.value = ""; }
  finally { resetCaptcha(bankForm); btn.disabled = false; }
});

async function openBank() {
  if (!bankDlg) return;
  selectedBank = null; bankCountry = "BD";
  $("gp-home-bank-status").textContent = ""; $("gp-home-bank-login").hidden = true;
  $("gp-home-bank-tabs").hidden = true;
  $("gp-home-bank-list-step").hidden = false; $("gp-home-bank-detail-step").hidden = true;
  if (banks.length) { renderBankTabs(); renderBankList(); }
  else { $("gp-home-bank-grid").replaceChildren(); $("gp-home-bank-loading").hidden = false; $("gp-home-bank-loading").textContent = t("ব্যাংকের তথ্য লোড হচ্ছে…", "Loading bank details…"); }
  if (!bankDlg.open) bankDlg.showModal();
  const s = await loadState();
  if (s !== "ok") {
    $("gp-home-bank-loading").hidden = true; $("gp-home-bank-login").hidden = false;
    if (s === "locked") $("gp-home-bank-login").querySelector("p").textContent = t("ওয়ালেট লক করা আছে। ওয়ালেট খুলে পিন দিয়ে আনলক করুন।", "Wallet is locked. Open the wallet and unlock with your PIN.");
    return;
  }
  try {
    const [b, r] = await Promise.all([api("wallet-international-banks"), api("wallet-bank-rates").catch(() => ({ rates: [] }))]);
    banks = b.banks || []; rates = r.rates || [];
    if (!banks.some((x) => x.country === "BD") && banks.length) bankCountry = banks[0].country;
    renderBankTabs(); renderBankList();
  } catch { $("gp-home-bank-loading").textContent = t("ব্যাংকের তথ্য পাওয়া যাচ্ছে না। আবার চেষ্টা করুন।", "Bank details unavailable. Please try again."); }
}

window.gpOpenHomePopup = (which) => { if (which === "bank") void openBank(); else void openMfs(); };

// Unified transaction PIN / biometric confirmation modal for homepage Add Money popups.
async function confirmHomeTx(opts, send) {
  let col = await collectTxAuth({ ...opts, uid: walletState?.id, passkeyCount: Number(walletState?.passkeyCount || 0) });
  while (col) {
    try { return { ok: true, result: await send(col.pin, col.biometricToken) }; }
    catch (e) {
      if (e && (e.code === "wrong_pin" || e.code === "wrong_password") && col.auth.mode === "pin") {
        const again = await col.auth.wrongPin();
        col = again ? { auth: again, pin: again.mode === "pin" ? again.pin : "", biometricToken: again.mode === "biometric" ? again.biometricToken : "" } : null;
        continue;
      }
      throw e;
    }
  }
  return { ok: false, cancelled: true };
}

// Open/exit lock lifecycle on the wallet homepage too (fresh entry locks; internal nav does not).
wireWalletLockLifecycle({
  lockRequest: () => fetch("/app/control", { method: "POST", headers: { "Content-Type": "application/json", "X-GP": "1" }, body: JSON.stringify({ action: "wallet-pin-lock" }), credentials: "same-origin", cache: "no-store", keepalive: true }).catch(() => {}),
  isBiometricActive: () => window.gpBiometricPromptActive === true,
});

wireTrxInput(mfsForm?.elements?.trx, () => selectedMfs?.provider || '', { expectedLength: p => p === 'bkash' ? 10 : 8 });

for (const btn of document.querySelectorAll('[data-amount-presets="home-mfs"] [data-amt]')) {
  btn.addEventListener('click', () => {
    const inp = mfsForm?.elements?.amount;
    if (!inp) return;
    inp.value = btn.dataset.amt;
    inp.dispatchEvent(new Event('input', { bubbles: true }));
    for (const b of document.querySelectorAll('[data-amount-presets="home-mfs"] [data-amt]')) b.setAttribute('aria-pressed', String(b === btn));
  });
}
