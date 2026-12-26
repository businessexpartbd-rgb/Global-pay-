import { installRejectReasonHook, mountRejectNoticeBoard } from './reject-notice-admin.js';
import { saveAdminTabState, loadAdminTabState, clearAdminTabState, setAdminHash, captureSafeFormDrafts, applySafeFormDrafts } from "./tab-state.js";
let currentAdminKey="";
const ADMIN_UNLOCKED_TAB_KEY="gp_admin_unlocked_tab";
function markAdminTabUnlocked(){try{sessionStorage.setItem(ADMIN_UNLOCKED_TAB_KEY,"1")}catch{}}
function clearAdminTabUnlocked(){try{sessionStorage.removeItem(ADMIN_UNLOCKED_TAB_KEY)}catch{}}
function isAdminTabUnlocked(){try{return sessionStorage.getItem(ADMIN_UNLOCKED_TAB_KEY)==="1"}catch{return false}}
function adminNavType(){try{return performance.getEntriesByType?.("navigation")?.[0]?.type||"navigate"}catch{return "navigate"}}
let adminReloadHome=false;
const saveAdminState=(s)=>saveAdminTabState(s,undefined,currentAdminKey);
const loadAdminState=()=>loadAdminTabState(undefined,typeof location!=="undefined"?location.hash:"",currentAdminKey);
import {wireMobilePackAdmin} from './mobile-pack-admin.js';
import {wireOfferPushAdmin} from './offer-push-admin.js';
import {wireSmsVerifyAdmin} from './sms-verify-admin.js';
import {wireHomeBannersAdmin} from './banners-admin.js';
import {wireTermsAdmin} from './terms-admin.js';
import {wireGeminiTrainingAdmin} from './gemini-admin.js';
import {wireAutoRechargeAdmin} from './auto-recharge-admin.js';
import { createLedgerAdmin } from "./ledger-admin.js";
import { initPrivacyShield } from "./privacy-shield.js";
import { record, summary } from "./request-view.js";

const en = document.documentElement.lang === "en";
const t = (bn, english) => (en ? english : bn);
const $ = (id) => document.getElementById(id);
const number = (n) => Number(n || 0).toLocaleString(en ? "en" : "bn");
const taka = (paisa) => (Number(paisa || 0) / 100).toLocaleString(en ? "en-BD" : "bn-BD", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const labels = {
  login: t("লগইন", "Logins"),
  deposit: t("ডিপোজিট", "Deposits"),
  withdrawal: t("উত্তোলন", "Withdrawals"),
  referral: t("রেফারেল", "Referrals"),
  signin: t("অ্যাডমিন লগইন", "Admin sign in"),
  denied: t("ব্যর্থ চেষ্টা", "Failed attempt"),
  setup: t("সেটআপ", "Setup"),
  logout: t("লগআউট", "Sign out"),
  revoke: t("সেশন বাতিল", "Sessions revoked"),
};

const notifLabels = {
  registration: t("নতুন রেজিস্ট্রেশন", "New Registration"),
  deposit: t("ডিপোজিট", "Deposit"),
  external: t("উত্তোলন", "Withdrawal"),
  recharge: t("রিচার্জ", "Recharge"),
  internal: t("সেন্ড মানি", "Internal Transfer"),
  other: t("কার্যক্রম", "Activity"),
};

let authenticatedSession = false;
let active = false,
  key = null,
  subscribed = false,
  busy = false,
  version = 0,
  last = 0,
  topId = 0,
  topNotifId = 0,
  revision = 0,
  before,
  tail;

const swUrl =
  location.pathname.startsWith("/app/console") &&
  location.hostname !== "admin.globalpay.agency"
    ? "/app/console/sw.js"
    : "/calc-sw.js";
const swScope =
  location.pathname.startsWith("/app/console") &&
  location.hostname !== "admin.globalpay.agency"
    ? "/app/console/"
    : "/";

if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register(swUrl, { scope: swScope }).catch(() => {});
}

const ledgerAdmin = createLedgerAdmin({ api, t, isActive: () => active });
const message = (text) => {
  const el = $("status");
  if (el) el.textContent = text;
};
const secMessage = (text) => {
  const el = $("sec-status");
  if (el) el.textContent = text;
};

async function api(action, data = {}, timeoutMs=0) {
  const requestVersion = version;
  const controller=timeoutMs?new AbortController():null;const timer=controller?setTimeout(()=>controller.abort(),timeoutMs):null;
  const r = await fetch("/app/control", {
    method: "POST",
    credentials: "same-origin",
    cache: "no-store",
    headers: { "Content-Type": "application/json", "X-GP": "1" },
    body: JSON.stringify({ ...data, action }),
    ...(controller?{signal:controller.signal}:{}),
  }).finally(()=>{if(timer!==null)clearTimeout(timer)});
  if (!r.ok) {
    let payload = {};
    try {
      payload = await r.json();
    } catch {}
    const err = new Error("HTTP " + r.status);
    err.status = r.status;
    err.code = payload.code;
    if (r.status === 423 && active && requestVersion===version) coverToCalculator();
    throw err;
  }
  return r.json();
}

function fail(e) {
  const code = typeof e === "number" ? e : e?.status;
  if (code === 401 && active) lock();
  message(
    code === 429
      ? t(
          "অনেকবার চেষ্টা হয়েছে। ১৫ মিনিট পরে চেষ্টা করুন।",
          "Try again in 15 minutes.",
        )
      : code === 503
        ? t("সার্ভিস প্রস্তুত হয়নি।", "Service unavailable.")
        : !navigator.onLine
          ? t(
              "অফলাইন। সংযোগ ফিরলে সিঙ্ক হবে।",
              "Offline. Will sync on reconnect.",
            )
          : t(
              "কাজটি হয়নি। তথ্য ও সংযোগ পরীক্ষা করুন।",
              "Unable to continue. Check details and connection.",
            ),
  );
}

function node(tag, text, className) {
  const el = document.createElement(tag);
  if (text !== undefined) el.textContent = text;
  if (className) el.className = className;
  return el;
}

/* ====== 3D Professional Working Calculator ====== */
const calcExprEl = $("calc-expr");
const calcValEl = $("calc-val");
let calcStack=[];
let calcCur = "0",
  calcStored = null,
  calcOp = null,
  calcFresh = false,
  calcEvaluated = false,
  calcChecking = false, calcAutoTimer = null;

const opSymbol = { "+": "+", "-": "−", "*": "×", "/": "÷" };

function formatDisplay(v) {
  if (v === "Error") return "Error";
  return v;
}

function renderCalc(exprText) {
  calcValEl.textContent = formatDisplay(calcCur);
  if (exprText !== undefined) {
    calcExprEl.textContent = exprText || "\u00A0";
  } else if (calcOp && calcStored !== null) {
    calcExprEl.textContent = calcStored + " " + opSymbol[calcOp];
  } else {
    calcExprEl.textContent = "\u00A0";
  }
}

function calcReset() {
  clearTimeout(calcAutoTimer);
  calcCur = "0";
  calcStored = null;
  calcStack=[];
  calcOp = null;
  calcFresh = false;
  calcEvaluated = false;
  renderCalc("");
}

function compute(a, b, op) {
  let r;
  if (op === "+") r = a + b;
  else if (op === "-") r = a - b;
  else if (op === "*") r = a * b;
  else if (op === "/") {
    if (b === 0) return "Error";
    r = a / b;
  }
  if (!Number.isFinite(r)) return "Error";
  return String(Number(r.toPrecision(12)));
}

function inputDigit(d) {
  clearTimeout(calcAutoTimer);
  if (calcCur === "Error") calcReset();
  if (calcFresh || calcEvaluated) {
    calcCur = d === "." ? "0." : d;
    calcFresh = false;
    calcEvaluated = false;
    if (!calcOp) calcExprEl.textContent = "\u00A0";
  } else {
    if (d === "." && calcCur.includes(".")) return;
    if (calcCur.length >= 18) return;
    calcCur = calcCur === "0" && d !== "." ? d : calcCur + d;
  }
  renderCalc();
  // The primary calculator shortcut only opens the existing server-validated
  // login gate. A saved session still requires the account's own PIN.
  if (!active && !calcOp && calcStored === null && !calcStack.length && !calcChecking) {
    if (/^[0-9]{6}$/.test(calcCur)) void handleEquals();
    else if (calcCur === "12345" && !authenticatedSession) {
      // A brief grace period permits personal six-digit PINs beginning with 12345.
      void handleEquals();
    } else if (calcCur === "12345") {
      // Signed in: submit after a pause, so a sixth digit can still be typed.
      // Every further key press clears this timer.
      calcAutoTimer = setTimeout(handleEquals, 1200);
    }
  }
}

function inputOp(nextOp) {
  clearTimeout(calcAutoTimer);
  if (calcCur === "Error") calcReset();
  const val = parseFloat(calcCur);
  if (calcOp && calcStored !== null && !calcFresh) {
    const res = compute(calcStored, val, calcOp);
    if (res === "Error") {
      calcCur = "Error";
      calcStored = null;
      calcOp = null;
      renderCalc("");
      return;
    }
    calcCur = res;
    calcStored = parseFloat(res);
  } else {
    calcStored = val;
  }
  calcOp = nextOp;
  calcFresh = true;
  calcEvaluated = false;
  renderCalc();
}

async function handleEquals() {
  clearTimeout(calcAutoTimer);
  if (calcCur === "Error") {
    calcReset();
    return;
  }
  // Secret code check when user enters a raw number (min 5 digits) with no operator and presses =
  if (calcStack.length){while(calcStack.length&&calcCur!=="Error")handleAction("close");}
  if (calcOp === null && calcStored === null && !calcEvaluated) {
    const candidate = calcCur;
    if (/^[0-9]{5,18}$/.test(candidate) && !calcChecking) {
      calcChecking = true;
      try {
        const res = await api("calc-unlock", { code: candidate });
        if(calcCur!==candidate || calcOp!==null)return;
        if (res.state === "setup") {
          calcReset();
          openSetupModal();
          return;
        }
        if (res.state === "passcode" || (candidate==="12345"&&res.state==="none"&&!authenticatedSession)) {
          calcReset();
          openPasscodeModal();
          return;
        }
        if (res.state === "unlocked") {
          authenticatedSession=true;
          calcReset();
          await unlockPanel(res.unlockUntil);
          return;
        }
      } catch {
        // Stay completely silent on the calculator cover
      } finally {
        calcChecking = false;
      }
    }
    return;
  }
  if (calcOp && calcStored !== null) {
    const b = parseFloat(calcCur);
    const expr = calcStored + " " + opSymbol[calcOp] + " " + calcCur + " =";
    const res = compute(calcStored, b, calcOp);
    calcCur = res;
    calcStored = null;
    calcOp = null;
    calcFresh = false;
    calcEvaluated = true;
    renderCalc(expr);
  }
}

function handleAction(act) {
  clearTimeout(calcAutoTimer);
  if(act==="open"){
    if(calcStack.length>=12||(!calcOp&&!calcFresh&&calcCur!=="0"))return;
    calcStack.push({stored:calcStored,op:calcOp});
    calcCur="0";calcStored=null;calcOp=null;calcFresh=false;calcEvaluated=false;
    renderCalc("(");return;
  }
  if(act==="close"){
    if(!calcStack.length)return;
    let inner=calcOp&&calcStored!==null?compute(calcStored,parseFloat(calcCur),calcOp):calcCur;
    const frame=calcStack.pop();calcStored=frame.stored;calcOp=frame.op;calcCur=inner;calcFresh=false;calcEvaluated=true;
    renderCalc(")");return;
  }
  if(["sin","cos","tan","log","sqrt"].includes(act)){
    const n=Number(calcCur),deg=n*Math.PI/180;
    const value=act==="sin"?Math.sin(deg):act==="cos"?Math.cos(deg):act==="tan"?Math.tan(deg):act==="log"?Math.log10(n):Math.sqrt(n);
    const previous=calcCur;
    calcCur=Number.isFinite(value)?String(Number(value.toPrecision(12))):"Error";calcFresh=false;calcEvaluated=true;
    renderCalc(act.toUpperCase()+"("+previous+")");return;
  }
  if (act === "ac") {
    calcReset();
  } else if (act === "bksp") {
    if (calcCur === "Error" || calcEvaluated) {
      calcReset();
      return;
    }
    calcCur = calcCur.length > 1 ? calcCur.slice(0, -1) : "0";
    if (calcCur === "-") calcCur = "0";
    renderCalc();
  } else if (act === "sign") {
    if (calcCur === "Error" || calcCur === "0") return;
    calcCur = calcCur.startsWith("-") ? calcCur.slice(1) : "-" + calcCur;
    renderCalc();
  } else if (act === "pct") {
    if (calcCur === "Error") return;
    const v = parseFloat(calcCur);
    calcCur = String(Number((v / 100).toPrecision(12)));
    renderCalc();
  } else if (act === "eq") {
    handleEquals();
  }
}

$("calc-clear").onclick=()=>handleAction("ac");
$("calc-grid").addEventListener("click", (e) => {
  const btn = e.target.closest("button");
  if (!btn) return;
  if (btn.dataset.num !== undefined) inputDigit(btn.dataset.num);
  else if (btn.dataset.op) inputOp(btn.dataset.op);
  else if (btn.dataset.act) handleAction(btn.dataset.act);
});

document.addEventListener("keydown", (e) => {
  if (active || !$("setup-modal").hidden || !$("passcode-modal").hidden)
    return;
  if (/^[0-9.]$/.test(e.key)) {
    e.preventDefault();
    inputDigit(e.key);
  } else if (["+", "-", "*", "/"].includes(e.key)) {
    e.preventDefault();
    inputOp(e.key);
  } else if (e.key === "Enter" || e.key === "=") {
    e.preventDefault();
    handleAction("eq");
  } else if (e.key === "Backspace") {
    e.preventDefault();
    handleAction("bksp");
  } else if (e.key === "Escape") {
    e.preventDefault();
    handleAction("ac");
  } else if (e.key === "%") {
    e.preventDefault();
    handleAction("pct");
  }
});


/* ====== Instant Cloudflare Turnstile for Admin Auth ====== */
const adminSitekey = document.body.dataset.turnstileSitekey || "";
const adminCaptchas = new Map();
let adminTurnstilePromise;
function loadAdminTurnstile() {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  if (!adminTurnstilePromise) {
    adminTurnstilePromise = new Promise((resolve, reject) => {
      const deadline = Date.now() + 12000;
      const poll = () => {
        if (window.turnstile) { resolve(window.turnstile); return; }
        if (Date.now() > deadline) { reject(new Error("Turnstile timeout")); return; }
        setTimeout(poll, 40);
      };
      let script = document.querySelector('script[src*="challenges.cloudflare.com/turnstile"]');
      if (!script) {
        script = document.createElement("script");
        script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
        script.async = true;
        script.defer = true;
        script.onerror = () => reject(new Error("Turnstile unavailable"));
        document.head.append(script);
      }
      script.addEventListener("load", () => { if (window.turnstile) resolve(window.turnstile); }, { once: true });
      poll();
    });
  }
  return adminTurnstilePromise;
}
function mountAdminCaptcha(formId) {
  if (!adminSitekey) return;
  const form = $(formId);
  const box = form?.querySelector("[data-captcha-action]");
  if (!box) return;
  let st = adminCaptchas.get(formId);
  if (!st) {
    st = { box, status: box.querySelector(".captcha-status"), token: "", mounted: false, api: null, widget: undefined };
    adminCaptchas.set(formId, st);
  }
  if (st.mounted) return;
  st.mounted = true;
  if (st.status) st.status.textContent = t("নিরাপত্তা যাচাই প্রস্তুত হচ্ছে…", "Preparing security check…");
  loadAdminTurnstile().then((api) => {
    st.api = api;
    st.widget = api.render(box.querySelector(".captcha-widget"), {
      sitekey: adminSitekey,
      action: box.dataset.captchaAction,
      theme: "dark",
      appearance: "interaction-only",
      execution: "render",
      "refresh-expired": "auto",
      language: en ? "en" : "auto",
      "response-field": false,
      callback: (token) => {
        st.token = token;
        if (st.status) st.status.textContent = t("যাচাই সম্পন্ন।", "Verified.");
      },
      "expired-callback": () => resetAdminCaptcha(formId),
      "error-callback": () => {
        st.token = "";
        if (st.status) st.status.textContent = t("যাচাই ব্যর্থ। আবার চেষ্টা করুন।", "Verification failed. Retry.");
      },
      "timeout-callback": () => resetAdminCaptcha(formId),
    });
  }).catch(() => {
    st.mounted = false;
    if (st.status) st.status.textContent = "";
  });
}
function resetAdminCaptcha(formId) {
  const st = adminCaptchas.get(formId);
  if (!st) return;
  st.token = "";
  if (st.api && st.widget !== undefined) {
    try { st.api.reset(st.widget); } catch {}
  }
}
if (adminSitekey) void loadAdminTurnstile().catch(() => {});

/* ====== Modals (First-Time Admin Sign-Up & Passcode) ====== */
function openSetupModal() {
  $("setup-msg").textContent = "";
  $("setup-form").reset();
  $("setup-modal").hidden = false;
  mountAdminCaptcha("setup-form");
  $("setup-form").elements.email.focus();
}

function closeSetupModal() {
  $("setup-modal").hidden = true;
  $("setup-form").reset();
  $("setup-msg").textContent = "";
}

function openPasscodeModal() {
  $("passcode-msg").textContent = "";
  $("passcode-form").reset();
  $("passcode-modal").hidden = false;
  mountAdminCaptcha("passcode-form");
  $("passcode-form").elements.code.focus();
}

function closePasscodeModal() {
  $("passcode-modal").hidden = true;
  $("passcode-form").reset();
  $("passcode-msg").textContent = "";
}

function bindSecretVisibility(buttonId, formId, fieldName){
 const button=$(buttonId),field=$(formId).elements.namedItem(fieldName);
 button.addEventListener('click',()=>{const reveal=field.type==='password';field.type=reveal?'text':'password';button.setAttribute('aria-pressed',String(reveal));button.textContent=reveal?t('লুকান','Hide'):t('দেখুন','Show')});
}
bindSecretVisibility('setup-toggle-code','setup-form','code');
bindSecretVisibility('setup-toggle-confirm','setup-form','confirmCode');
bindSecretVisibility('passcode-toggle','passcode-form','code');
$('setup-copy-code').addEventListener('click',()=>{const f=$('setup-form').elements;f.confirmCode.value=f.code.value;$('setup-msg').textContent=t('নিশ্চিতকরণ বক্সে কোড বসানো হয়েছে।','Code copied into confirmation field.')});
$("setup-cancel").onclick = closeSetupModal;
$("passcode-cancel").onclick = closePasscodeModal;
$("open-signup").onclick = ()=>{closePasscodeModal();openSetupModal();};
$("setup-login").onclick = ()=>{closeSetupModal();openPasscodeModal();};

$("setup-form").onsubmit = async (e) => {
  e.preventDefault();
  const f = e.target;
  const email = f.elements.email.value.trim().toLowerCase();
  const confirmEmail = f.elements.confirmEmail.value.trim().toLowerCase();
  if(!/^(?:\+?880|0)1[3-9]\d{8}$/.test(f.elements.phone.value.trim())){ $("setup-msg").textContent=t("সঠিক বাংলাদেশি মোবাইল নম্বর দিন।","Enter a valid Bangladesh mobile number.");return;}
  const code = f.elements.code.value;
  const confirmCode = f.elements.confirmCode.value;
  const calculatorPin = f.elements.calculatorPin.value.trim();
  const confirmCalculatorPin = f.elements.confirmCalculatorPin.value.trim();
  const msg = $("setup-msg");
  msg.textContent = "";

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    msg.textContent = t("সঠিক ইমেইল লিখুন।", "Enter a valid email address.");
    return;
  }
  if (email !== confirmEmail) {
    msg.textContent = t("দুটি ইমেইল মিলছে না।", "Emails do not match.");
    return;
  }
  if (code.length < 6) {
    msg.textContent = t(
      "সিক্রেট কোড কমপক্ষে ৬ অক্ষরের হতে হবে।",
      "Secret code must be at least 6 characters.",
    );
    return;
  }
  if (code !== confirmCode) {
    msg.textContent = t("দুটি সিক্রেট কোড মিলছে না।", "Secret codes do not match.");
    return;
  }
  if (!/^[0-9]{6}$/.test(calculatorPin) || calculatorPin !== confirmCalculatorPin || calculatorPin === code) {
    msg.textContent = t("নিজস্ব ৬ সংখ্যার PIN লিখুন এবং দুটি PIN মিলিয়ে নিন।", "Enter your personal 6-digit PIN twice.");
    return;
  }
  $("setup-submit").disabled = true;
  try {
    const turnstileToken = adminCaptchas.get("setup-form")?.token || "";
    if (!adminSitekey || !turnstileToken) { msg.textContent = t("নিবন্ধনের আগে মানব যাচাই প্রয়োজন।", "Human verification is required before enrollment."); return; }
    const registered=await api("setup", { email, confirmEmail, code, confirmCode, calculatorPin, confirmCalculatorPin, phone:f.elements.phone.value.trim(), token: f.elements.token.value, ...(turnstileToken ? { turnstileToken } : {}) });
    closeSetupModal();
    await unlockPanel(registered.unlockUntil);
  } catch (err) {
    msg.textContent =
      err.code === "admin_enrollment_required"
        ? t("নতুন অ্যাডমিনের জন্য অনুমোদিত নিবন্ধন কোড প্রয়োজন।","An authorized enrollment code is required for new administrators.")
        : (err.status === 403 || err.status === 409)
        ? t(
            "অ্যাডমিন অ্যাকাউন্ট ইতিমধ্যে তৈরি হয়ে গেছে।",
            "Admin account already exists.",
          )
        : err.status === 429
          ? t("অনেকবার চেষ্টা হয়েছে। পরে চেষ্টা করুন।", "Too many attempts.")
          : t("সাইন-আপ সম্পন্ন হয়নি। তথ্য যাচাই করুন।", "Sign up failed. Check details.");
  } finally {
    $("setup-submit").disabled = false;
    resetAdminCaptcha("setup-form");
  }
};

$("passcode-form").onsubmit = async (e) => {
  e.preventDefault();
  const code = e.target.elements.code.value;
  const email = e.target.elements.email.value.trim().toLowerCase();
  const msg = $("passcode-msg");
  msg.textContent = "";
  if (code.length < 5) {
    msg.textContent = t("কোড লিখুন।", "Enter your code.");
    return;
  }
  $("passcode-submit").disabled = true;
  try {
    const turnstileToken = adminCaptchas.get("passcode-form")?.token || "";
    if (adminSitekey && !turnstileToken) { msg.textContent = t("নিরাপত্তা যাচাই সম্পন্ন হওয়া পর্যন্ত অপেক্ষা করুন।", "Please wait for security verification."); return; }
    const res = await api("calc-unlock", { email, code, fromModal: true, ...(turnstileToken ? { turnstileToken } : {}) });
    if (res.state === "unlocked") {
      closePasscodeModal();
      await unlockPanel(res.unlockUntil);
    } else {
      msg.textContent = t("ভুল কোড।", "Incorrect code.");
    }
  } catch (err) {
    msg.textContent =
      err.status === 429
        ? t("অনেকবার চেষ্টা হয়েছে। ১৫ মিনিট পরে চেষ্টা করুন।", "Too many attempts.")
        : t("ভুল কোড।", "Incorrect code.");
  } finally {
    $("passcode-submit").disabled = false;
    resetAdminCaptcha("passcode-form");
  }
};

/* ====== Up to five independent administrator accounts ====== */
async function refreshTeam(){
 const list=$("team-list"),msg=$("team-msg");
 try{
  const data=await api("team-list");
  list.replaceChildren();
  $("admin-invite-form").hidden=!data.canInvite;
  list.append(node("p",t("স্বতন্ত্র অ্যাডমিন: ","Independent admins: ")+(data.members.length+1)+" / 5"));
  list.append(node("p",t("প্রত্যেকে নিজের PIN ও সিক্রেট কোড শুধু নিজের অ্যাকাউন্ট থেকে পরিবর্তন করবেন।","Each admin changes their own PIN and secret code within their account.")));
  if(data.primary)list.append(node("div",data.primary+" · "+t("প্রথম অ্যাডমিন","Primary admin"),"team-row"));
  for(const member of data.members)list.append(node("div",member.email,"team-row"));
  msg.textContent=t("প্রত্যেকে নিজস্ব অ্যাকাউন্ট পরিচালনা করেন।","Each administrator manages their own account.");
 }catch{msg.textContent=t("তালিকা পাওয়া যায়নি।","Could not load accounts.");}
}
$("team-section").addEventListener("toggle",()=>{if($("team-section").open)refreshTeam()});
$("admin-invite-form").onsubmit=async e=>{
 e.preventDefault();
 if(!active)return;
 const f=e.currentTarget,btn=f.querySelector("button[type=submit]"),output=$("admin-invite-result");
 btn.disabled=true;output.textContent="";
 try{
  const data=await api("team-invite",{email:f.elements.email.value.trim()});
  if(!active)return;
  output.textContent=t("৩০ মিনিটের একবার ব্যবহারযোগ্য কোড (শুধু নির্ধারিত অ্যাডমিনকে নিরাপদে দিন): ","One-time code valid for 30 minutes (share privately with the intended administrator only): ")+data.token;
 }catch{output.textContent=t("আমন্ত্রণ তৈরি হয়নি। ইমেইল ও আসন যাচাই করুন।","Invitation not created. Check email and available seats.");}
 finally{btn.disabled=false;}
};

/* ====== Panel Visibility (Cover vs Logout) ====== */
const exitLockKey="gp-admin-exit-lock",reloadProofKey="gp-admin-reload-proof";
function secureRequestId(){
 if(typeof crypto.randomUUID==="function")return crypto.randomUUID();
 // Android WebViews predating randomUUID can still use secure Web Crypto.
 const b=crypto.getRandomValues(new Uint8Array(16));
 b[6]=(b[6]&15)|64;b[8]=(b[8]&63)|128;
 const h=Array.from(b,x=>x.toString(16).padStart(2,"0")).join("");
 return h.slice(0,8)+"-"+h.slice(8,12)+"-"+h.slice(12,16)+"-"+h.slice(16,20)+"-"+h.slice(20);
}
function saveReloadProof(value){try{sessionStorage.setItem(reloadProofKey,JSON.stringify(value));}catch{}}
function consumeReloadProof(){
 try{
  const raw=sessionStorage.getItem(reloadProofKey);sessionStorage.removeItem(reloadProofKey);
  const nav=performance.getEntriesByType?.("navigation")?.[0];
  const reload=nav?.type==="reload"||(!nav&&performance.navigation?.type===1);
  if(!reload||!raw)return null;
  const proof=JSON.parse(raw);return Date.now()-proof.created<20000?proof:null;
 }catch{return null}
}
function hideLoading(){const loading=$("admin-loading");if(loading)loading.hidden=true;}

function isExitLocked(){try{return sessionStorage.getItem(exitLockKey)==="1"}catch{return false}}
function setExitLocked(on){try{if(on)sessionStorage.setItem(exitLockKey,"1");else sessionStorage.removeItem(exitLockKey)}catch{}}
let calcUnlockDeadline=0;
let calcUnlockTimeout=null;
function stopCalculatorTimer(){
 if(calcUnlockTimeout!==null){clearTimeout(calcUnlockTimeout);calcUnlockTimeout=null;}
}
function scheduleCalculatorLock(until){
 stopCalculatorTimer();
 calcUnlockDeadline=Number(until)||0;
 const remaining=calcUnlockDeadline-Date.now();
 if(remaining<=0){coverToCalculator();return false;}
 saveReloadProof({nonce:secureRequestId(),unlockUntil:calcUnlockDeadline,created:Date.now()});
 calcUnlockTimeout=setTimeout(()=>{
  if(Date.now()>=calcUnlockDeadline)coverToCalculator();
  else scheduleCalculatorLock(calcUnlockDeadline);
 },remaining);
 return true;
}
function checkCalculatorLease(){
 if(active&&Date.now()>=calcUnlockDeadline){coverToCalculator();return false;}
 return active;
}
async function unlockPanel(until) {
  hideLoading();
  // Only the authenticated server can grant or renew the short lease.
  if(!scheduleCalculatorLock(until))return;
  setExitLocked(false);
  authenticatedSession=true;
  active = true;
  const v = version;
  $("calc-shell").hidden = true;
  $("panel").hidden = false;
  document.body.className = "unlocked";
  document.title = t("Global Pay · অ্যাডমিন", "Global Pay · Admin");
  await feed();
  if(v!==version||!checkCalculatorLease())return;
  try{await ledgerAdmin.loadArb?.();}catch{}
  if(v!==version||!checkCalculatorLease())return;
  ledgerAdmin.applyAdminFocus?.();
  void refreshBillAdmin();
  markAdminTabUnlocked();
  if(adminReloadHome){
    // Refresh while already unlocked: stay unlocked but land on the Admin homepage/main tab.
    adminReloadHome=false;
    closeAdminPopup({preserveState:true});
    setAdminHash("");
    window.scrollTo({top:0,behavior:"instant"});
  }else{
    restoreAdminSectionAfterUnlock();
  }
}

function coverToCalculator() {
  hideLoading();
  persistCurrentAdminSection();
  clearAdminTabUnlocked();
  resetManualSelection(true); uidRevision++; historyRevision++; $("user-directory-rows")?.replaceChildren(); $("user-history-rows")?.replaceChildren(); $("user-history-names")?.replaceChildren(); $("admin-invite-result").textContent="";
  setExitLocked(true);
  closeAdminPopup({ preserveState: true });
  stopCalculatorTimer();
  calcUnlockDeadline=0;
  version++;
  active = false;
  $("panel").hidden = true;
  $("calc-shell").hidden = false;
  document.body.className = "locked";
  document.title = "Calculator";
  calcReset();
}

function lock() {
  hideLoading();
  clearAdminTabUnlocked();
  clearAdminTabState(undefined,currentAdminKey);
  setAdminHash("");
  authenticatedSession=false;
  resetManualSelection(true); uidRevision++; historyRevision++; $("user-directory-rows")?.replaceChildren(); $("user-history-rows")?.replaceChildren(); $("user-history-names")?.replaceChildren(); $("admin-invite-result").textContent="";
  setExitLocked(true);
  closeAdminPopup({ preserveState: false });
  stopCalculatorTimer();
  calcUnlockDeadline=0;
  version++;
  active = false;
  ledgerAdmin.lock();
  $("queue").replaceChildren();
  before = undefined;
  $("panel").hidden = true;
  $("stats").replaceChildren();
  $("rows").replaceChildren();
  $("notif-list").replaceChildren();
  $("calc-shell").hidden = false;
  document.body.className = "locked";
  document.title = "Calculator";
  calcReset();
}

$("lock-btn").onclick = async()=>{
 const button=$("lock-btn");button.disabled=true;
 try{try{sessionStorage.removeItem(reloadProofKey)}catch{}await api("calc-lock");coverToCalculator();}
 catch{message(t("লক করতে সংযোগ প্রয়োজন। আবার চেষ্টা করুন।","A connection is required to lock. Please retry."));}
 finally{button.disabled=false;}
};

/* ====== Demo Requests ====== */
async function loadRequests(cursor) {
  const n = ++revision,
    v = version;
  try {
    const { rows } = await api("requests", {
      before: cursor,
      pending: $("waiting").checked,
    });
    if (v !== version || n !== revision || !active) return;
    before = cursor;
    tail = rows.at(-1)?.seq;
    $("olderRequests").hidden = rows.length < 25;
    $("queue").replaceChildren();
    if (!rows.length)
      $("queue").textContent = t("কোনো অনুরোধ নেই।", "No requests.");
    for (const row of rows) {
      const card = record(row, t);
      if (row.status === "pending") {
        for (const [status, label] of [
          ["simulated", t("ডেমো সম্পন্ন করুন", "Complete simulation")],
          ["rejected", t("বাতিল করুন", "Reject")],
        ]) {
          const btn = node("button", label);
          btn.className = status === "rejected" ? "gp-btn-reject" : "gp-btn-approve";
          btn.onclick = async () => {
            if (!confirm(label + "?\n#" + row.seq + " · " + summary(row, t)))
              return;
            for (const b of card.querySelectorAll("button")) b.disabled = true;
            try {
              await api("decide", { id: row.id, status });
              message("");
            } catch (e) {
              if (v === version) fail(e);
            }
            if (v === version && active) loadRequests(before);
          };
          card.append(btn);
        }
      }
      $("queue").append(card);
    }
  } catch (e) {
    if (v === version && n === revision) fail(e);
  }
}
$("waiting").onchange = $("latest").onclick = () => loadRequests();
$("olderRequests").onclick = () => loadRequests(tail);

/* ====== Main Feed, Live Notifications & Owner Security ====== */
function renderNotifications(notifications = [], notifUnread = 0) {
  topNotifId = notifications[0]?.id || topNotifId;
  const badge = $("notif-badge");
  badge.textContent = number(notifUnread);
  badge.className = notifUnread > 0 ? "badge" : "badge badge-ok";
  const list = $("notif-list");
  list.replaceChildren();
  if (!notifications.length) {
    list.textContent = t(
      "এখনো কোনো নতুন রেজিস্ট্রেশন বা লেনদেন নোটিফিকেশন নেই।",
      "No registration or transaction notifications yet.",
    );
    return;
  }
  for (const item of notifications) {
    const art = node("article");
    const left = node("div");
    left.append(
      node(
        "span",
        notifLabels[item.kind] || item.kind,
        "notif-tag notif-" + item.kind,
      ),
    );
    // gp_admin_notifications.amount is stored in paisa — always show Taka.
    const headline =
      item.title + (item.amount ? " · ৳ " + taka(item.amount) : "");
    left.append(node("strong", headline));
    if (item.detail) left.append(node("small", item.detail));
    const numMatch = String((item.detail || "") + " " + (item.title || "")).match(/(?:\+?88)?(01[3-9]\d{8})/);
    if (numMatch) {
      const num = numMatch[1];
      const cb = node("button", t("নম্বর কপি", "Copy number") + " (" + num + ")", "gp-copy-btn");
      cb.type = "button";
      cb.onclick = async () => {
        await copyUserText(num);
        const orig = cb.textContent;
        cb.textContent = t("কপি হয়েছে ✓", "Copied ✓");
        cb.classList.add("is-copied");
        setTimeout(() => { cb.textContent = orig; cb.classList.remove("is-copied"); }, 1600);
      };
      left.append(cb);
    }
    const when = node(
      "small",
      new Date(item.created).toLocaleString(en ? "en-GB" : "bn-BD", {
        timeZone: "Asia/Dhaka",
      }) + " BDT",
    );
    art.append(left, when);
    list.append(art);
  }
}

function renderOwner(owner) {
  if (!owner) return;
  const el = $("owner-email-line");
  el.replaceChildren();
  el.append(
    node("strong", t("অ্যাডমিন ইমেইল: ", "Admin email: ") + owner.email + " "),
    node(
      "span",
      owner.emailVerified
        ? t("যাচাইকৃত", "Verified")
        : t("যাচাই বাকি", "Unverified"),
      owner.emailVerified ? "badge badge-ok" : "badge",
    ),
  );
  $("email-verify-box").hidden = !!owner.emailVerified;
}

async function feed(older = false) {
  if (busy || !checkCalculatorLease()) return;
  busy = true;
  const v = version;
  try {
    const data = await api("feed", { before: older ? last : null });
    if (v !== version || !checkCalculatorLease()) return;
    key = data.key;
    subscribed = data.subscribed;
    $("alerts").textContent = subscribed
      ? t("পুশ নোটিফিকেশন চালু আছে (বন্ধ করুন)", "Push alerts ON (Disable)")
      : t("পুশ নোটিফিকেশন চালু করুন", "Enable Push Alerts");
    try {
      const unreadTotal = (data.unread || 0) + (data.notifUnread || 0);
      if (unreadTotal > 0 && navigator.setAppBadge) navigator.setAppBadge(unreadTotal).catch(() => {});
      else if (unreadTotal === 0 && navigator.clearAppBadge) navigator.clearAppBadge().catch(() => {});
    } catch {}
    $("unread").textContent =
      number((data.unread || 0) + (data.notifUnread || 0)) +
      t("টি অপঠিত", " unread");
    renderNotifications(data.notifications, data.notifUnread);
    if ($("top-unread")) $("top-unread").textContent = number((data.unread || 0) + (data.notifUnread || 0));
    renderOwner(data.owner);

    $("stats").replaceChildren();
    for (const kind of ["login", "deposit", "withdrawal", "referral"]) {
      const card = node("div", labels[kind]);
      card.append(
        node("strong", number(data.stats.find((s) => s.kind === kind)?.n || 0)),
      );
      $("stats").append(card);
    }
    if (!older) {
      ledgerAdmin.load(undefined, true);
      loadRequests(before);
      $("rows").replaceChildren();
      topId = data.rows[0]?.id || 0;
    }
    for (const row of data.rows) {
      last = row.id;
      const entry = node("article", ""),
        title = node(
          "div",
          (labels[row.kind] || row.kind) +
            (row.amount ? " · ৳ " + (row.actor === "ledger" ? taka(row.amount) : number(row.amount)) : ""),
        );
      title.append(
        node(
          "small",
          "#" +
            row.id +
            " · " +
            (row.actor === "ledger"
              ? "Wallet ledger"
              : row.actor === "owner"
                ? t("অ্যাডমিন", "Admin")
                : row.actor === "unknown"
                  ? t("অজানা", "Unknown")
                  : "Demo " + row.actor),
        ),
      );
      entry.append(
        title,
        node(
          "small",
          new Date(row.created).toLocaleString(en ? "en-GB" : "bn-BD", {
            timeZone: "Asia/Dhaka",
          }) + " BDT",
        ),
      );
      $("rows").append(entry);
    }
    $("more").hidden = data.rows.length < 50;
    if (subscribed && "serviceWorker" in navigator) {
      navigator.serviceWorker
        .getRegistration(swScope)
        .then((r) => r?.active?.postMessage("sync"));
    }
  } catch (e) {
    if (e?.status !== 401 || active) fail(e);
  } finally {
    busy = false;
  }
}

$("refresh").onclick = $("notif-refresh").onclick = () => {
  message("");
  feed();
};
$("more").onclick = () => feed(true);
$("read").onclick = $("notif-read").onclick = async () => {
  try {
    await api("read", { id: topId, notifId: topNotifId });
    await feed();
  } catch (e) {
    fail(e);
  }
};

/* ====== Owner Security Handlers ====== */
$("send-email-otp").onclick = async () => {
  secMessage("");
  $("send-email-otp").disabled = true;
  try {
    const res = await api("owner-email-send-otp");
    secMessage(
      t(
        res.email + "-এ ৬ সংখ্যার যাচাই কোড পাঠানো হয়েছে (মেয়াদ ৫ মিনিট)।",
        "6-digit verification code sent to " + res.email + " (valid 5 min).",
      ),
    );
  } catch (e) {
    secMessage(
      e.status === 503
        ? t("ইমেইল সার্ভিস প্রস্তুত নয়।", "Email service unavailable.")
        : t("কোড পাঠানো যায়নি। পরে চেষ্টা করুন।", "Could not send code."),
    );
  } finally {
    $("send-email-otp").disabled = false;
  }
};

$("verify-email-form").onsubmit = async (e) => {
  e.preventDefault();
  secMessage("");
  const code = e.target.elements.code.value.trim();
  try {
    await api("owner-email-verify-otp", { code });
    e.target.reset();
    secMessage(t("ইমেইল সফলভাবে যাচাই হয়েছে।", "Email verified successfully."));
    await feed();
  } catch (err) {
    secMessage(
      t("কোডটি ভুল বা মেয়াদ শেষ হয়েছে।", "Code is incorrect or expired."),
    );
  }
};

$("change-code-form").onsubmit = async (e) => {
  e.preventDefault();
  secMessage("");
  const f = e.target;
  const currentCode = f.elements.currentCode.value;
  const newCode = f.elements.newCode.value;
  const confirmCode = f.elements.confirmCode.value;
  if (newCode.length < 6) {
    secMessage(
      t(
        "নতুন সিক্রেট কোড কমপক্ষে ৬ অক্ষরের হতে হবে।",
        "New secret code must be at least 6 characters.",
      ),
    );
    return;
  }
  if (newCode !== confirmCode) {
    secMessage(t("নতুন কোড দুটি মিলছে না।", "New codes do not match."));
    return;
  }
  try {
    await api("owner-change-code", { currentCode, newCode, confirmCode });
    f.reset();
    secMessage(
      t("সিক্রেট কোড সফলভাবে পরিবর্তন হয়েছে।", "Secret code updated successfully."),
    );
  } catch (err) {
    secMessage(
      err.status === 401
        ? t("বর্তমান সিক্রেট কোড সঠিক নয়।", "Current secret code is incorrect.")
        : t("কোড পরিবর্তন করা যায়নি।", "Could not update secret code."),
    );
  }
};

// The settings tab is normally collapsed; surface both personal PIN and
// payment-number management directly from the top bar.
$("open-number-settings")?.addEventListener("click",()=>{
 openAdminPopup("ledger-admin",t("নম্বর যোগ করুন","Add number"));
 requestAnimationFrame(()=>{
  const form=$("ledger-channel-form");
  if(!form)return;
  form.reset();form.elements.namedItem('id').value='';
  form.elements.namedItem('enabled').checked=true;
  form.scrollIntoView({behavior:"smooth",block:"start"});
  form.elements.namedItem('provider').focus({preventScroll:true});
 });
});
$("open-calculator-settings")?.addEventListener("click",()=>{
 openAdminPopup("owner-security",t("আমার PIN","My PIN"));
 const form=$("calculator-pin-form");
 const details=form?.closest("details");
 if(details)details.open=true;
 requestAnimationFrame(()=>{
  $("owner-security")?.scrollIntoView({behavior:"smooth",block:"start"});
  form?.elements?.currentCode?.focus({preventScroll:true});
 });
});
$("calculator-pin-form").onsubmit=async e=>{
 e.preventDefault();
 const form=e.currentTarget, f=form.elements, msg=$("calculator-pin-status");
 const save=form.querySelector('button[type="submit"]');
 msg.textContent="";
 const currentCode=f.currentCode.value,newCode=f.newCode.value,confirmCode=f.confirmCode.value;
 if(!/^[0-9]{5,18}$/.test(currentCode)||!/^[0-9]{6}$/.test(newCode)||currentCode===newCode){
  msg.textContent=t("বর্তমান PIN লিখুন এবং আলাদা নতুন ৬ সংখ্যার PIN দিন।","Enter your current PIN and a different new 6-digit PIN.");return;
 }
 if(newCode!==confirmCode){msg.textContent=t("নতুন কোড দুটি মিলছে না।","New PINs do not match.");return;}
 save.disabled=true;
 try{
  await api("owner-change-calculator-code",{currentCode,newCode,confirmCode});
  form.reset();
  msg.textContent=t("ক্যালকুলেটর PIN সফলভাবে পরিবর্তন হয়েছে। এখন নতুন PIN লিখে = চাপুন।","Calculator PIN updated. Enter the new PIN and press = to unlock.");
 }catch(err){
  msg.textContent=err.status===401?t("বর্তমান ক্যালকুলেটর PIN ভুল।","Current calculator PIN is incorrect."):err.status===429?t("অনেকবার চেষ্টা হয়েছে। কিছুক্ষণ পরে আবার চেষ্টা করুন।","Too many attempts. Please retry later."):t("ক্যালকুলেটর PIN সংরক্ষণ হয়নি। আবার চেষ্টা করুন।","Could not save calculator PIN. Please try again.");
 }finally{save.disabled=false;}
};

$("change-email-form").onsubmit = async (e) => {
  e.preventDefault();
  secMessage("");
  const f = e.target;
  const currentCode = f.elements.currentCode.value;
  const newEmail = f.elements.newEmail.value.trim().toLowerCase();
  const confirmEmail = f.elements.confirmEmail.value.trim().toLowerCase();
  if (!newEmail || newEmail !== confirmEmail) {
    secMessage(t("ইমেইল দুটি মিলছে না।", "Emails do not match."));
    return;
  }
  try {
    await api("owner-change-email", { currentCode, newEmail, confirmEmail });
    f.reset();
    secMessage(
      t(
        "ইমেইল আপডেট হয়েছে। এখন নতুন ইমেইলটি যাচাই করুন।",
        "Email updated. Please verify the new email.",
      ),
    );
    await feed();
  } catch (err) {
    secMessage(
      err.status === 401
        ? t("বর্তমান সিক্রেট কোড সঠিক নয়।", "Current secret code is incorrect.")
        : t("ইমেইল পরিবর্তন করা যায়নি।", "Could not update email."),
    );
  }
};

// Resume an existing authenticated session after PWA restart or browser relaunch.
// Never clear a valid session merely because the app was minimized or closed.
(async()=>{
 try{
  // A normal launch still needs a saved valid session plus a private PIN.
  // A same-tab reload may exchange only its short-lived, single-use exit proof.
  const proof=consumeReloadProof();
  const session=await api("admin-session",{},10000);
  authenticatedSession=!!session.authenticated;
  if(typeof session.adminKey==="string")currentAdminKey=session.adminKey;
  // Same-tab reload while this tab was unlocked: stay unlocked (server lease must still be valid),
  // and land on the Admin homepage/main tab.
  if(adminNavType()==="reload"&&isAdminTabUnlocked()&&authenticatedSession&&Number(session.unlockUntil)>Date.now()){
   adminReloadHome=true;
   await unlockPanel(session.unlockUntil);
   return;
  }
  if(proof&&authenticatedSession){
   try{
    const restored=await api("calc-reload",{reloadNonce:proof.nonce,unlockUntil:proof.unlockUntil},10000);
    await unlockPanel(restored.unlockUntil);
    return;
   }catch{}
  }
  // New launches always present the personal PIN cover, even if an earlier
  // page failed to deliver its exit request.
  coverToCalculator();
 }catch(e){
  // Offline/network errors must not revoke the stored session or expose admin data.
  if(e?.status===401){coverToCalculator();authenticatedSession=false;openPasscodeModal();}
  else{coverToCalculator();if(e?.status!==403)message(t("সংযোগ ফিরলে অ্যাডমিন সেশন পুনরায় যাচাই হবে।","Admin session will be checked when connection returns."));}
 }
})();


// Manual credit management: one selected recipient, one BDT amount.
const manualStatus=$("manual-credit-status"),manualList=$("manual-credit-list"),manualInput=$("manual-balance-check-form").elements.uid;
const toPaisa=value=>{const match=/^([0-9]+)(?:[.]([0-9]{1,2}))?$/.exec(value);if(!match)return null;const n=Number(match[1])*100+Number((match[2]||"").padEnd(2,"0"));return Number.isSafeInteger(n)?n:null};
let manualSelected=null,manualRevision=0,manualTimer=null;
const manualIsCurrent=(r,uid)=>active&&r===manualRevision&&manualSelected?.uid===uid;
function resetManualSelection(clearInput=false){
 clearTimeout(manualTimer);++manualRevision;manualSelected=null;
 $("manual-customer-details").hidden=true;
 $("manual-balance-result").textContent="";manualStatus.textContent="";
 manualList.replaceChildren();$("manual-customer-history").replaceChildren();
 $("manual-credit-form").reset();$("manual-credit-preview").textContent="";$("manual-note-preview").textContent="";
 if(clearInput)manualInput.value="";
}
function creditNote(){
 const kind=$("credit-note-template").value;
 return kind==="gift"?t("আসসালামু আলাইকুম স্যার। ✨ আপনার উপহার ক্রেডিটের অনুরোধ যাচাইাধীন।","Assalamu alaikum, sir. ✨ Your gift credit request is under review."):
 kind==="adjustment"?t("আসসালামু আলাইকুম স্যার। 📝 আপনার ব্যালেন্স সমন্বয়ের অনুরোধ যাচাইাধীন।","Assalamu alaikum, sir. 📝 Your balance adjustment request is under review."):
 t("আসসালামু আলাইকুম স্যার। 🎁 Global Pay-তে স্বাগতম। আপনার স্বাগত ক্রেডিটের অনুরোধ যাচাইাধীন।","Assalamu alaikum, sir. 🎁 Welcome to Global Pay. Your welcome credit request is under review.");
}
function updateCreditPreview(){
 const amount=toPaisa($("manual-credit-form").elements.amount.value);
 $("manual-note-preview").textContent=creditNote();
 $("manual-credit-preview").textContent=manualSelected&&amount>=100&&amount<=10000000?
 t("বর্তমান ৳","Current BDT ")+taka(manualSelected.balance)+
 t(" + যোগ ৳"," + Add BDT ")+taka(amount)+
 t(" = অনুমোদনের পর সম্ভাব্য ৳"," = Estimated after approval BDT ")+taka(manualSelected.balance+amount):"";
}
async function refreshManual(){
 if(!active||!manualSelected)return;
 const uid=manualSelected.uid,r=manualRevision;
 try{
  const [data,history]=await Promise.all([api("ledger-manual-list",{uid}),api("ledger-user-history",{uid,status:""})]);
  if(!manualIsCurrent(r,uid))return;
  manualList.replaceChildren();
  for(const entry of data.credits||[]){
   if(entry.uid!==uid)continue;
   const card=node("article");card.append(node("strong","৳"+taka(entry.amount)+" · "+entry.status),node("p",entry.note));
   if(entry.status==="pending")for(const decision of ["approved","rejected"]){
    const btn=node("button",decision==="approved"?t("যাচাই করে অনুমোদন","Approve after verification"):t("বাতিল করুন","Reject"));btn.type="button";btn.className=decision==="approved"?"gp-btn-approve":"gp-btn-reject";
    btn.onclick=async()=>{if(!manualIsCurrent(r,uid)||!confirm(t("এই সিদ্ধান্ত নিশ্চিত? ৳","Confirm this decision? BDT ")+taka(entry.amount)))return;
     btn.disabled=true;try{await api("ledger-manual-review",{id:entry.id,decision});if(manualIsCurrent(r,uid))await lookupManualCustomer(false)}
     catch{if(manualIsCurrent(r,uid))manualStatus.textContent=t("আপডেট হয়নি।","Update failed.")}finally{btn.disabled=false}};
    card.append(btn);
   }manualList.append(card);
  }
  if(!manualList.children.length)manualList.append(node("p",t("কোনো ক্রেডিট নেই।","No credits.")));
  const historyHost=$("manual-customer-history");historyHost.replaceChildren();
  const types={deposit:t("ডিপোজিট","Deposit"),internal:t("ওয়ালেট ট্রান্সফার","Wallet transfer"),external:t("বাহ্যিক পেমেন্ট","External payment"),recharge:t("রিচার্জ","Recharge"),bank:t("ব্যাংক","Bank"),bill:t("বিল","Bill"),credit:t("ক্রেডিট","Credit")};
  for(const x of (history.rows||[]).slice(0,10))historyHost.append(node("p",(types[x.kind]||x.kind)+" · ৳"+taka(x.amount)+" · "+x.status+" · "+new Date(x.created).toLocaleDateString(en?"en-BD":"bn-BD")));
  if(!historyHost.children.length)historyHost.append(node("p",t("কোনো লেনদেন নেই।","No transactions.")));
 }catch{if(manualIsCurrent(r,uid))manualStatus.textContent=t("ক্রেডিট বা হিস্ট্রি পাওয়া যায়নি।","Credits or history unavailable.")}
}
async function lookupManualCustomer(reset=true){
 const entered=manualInput.value.trim();
 if(reset)resetManualSelection(false);
 else {clearTimeout(manualTimer);++manualRevision;}
 const r=manualRevision;
 if(!/^(?:[0-9]{8}|[0-9a-f-]{36})$/i.test(entered))return;
 const output=$("manual-balance-result");output.textContent=t("যাচাই হচ্ছে…","Checking…");
 try{
  const result=await api("ledger-manual-balance",{uid:entered});
  if(!active||r!==manualRevision||entered!==manualInput.value.trim())return;
  if(!/^[0-9a-f-]{36}$/i.test(result.uid)||!Number.isSafeInteger(result.balance))throw Error("invalid ledger");
  manualSelected=result;
  output.textContent=(result.name||result.supportCode||entered)+" · "+t("বর্তমান ব্যালেন্স: ৳","Current balance: BDT ")+taka(result.balance);
  $("manual-customer-details").hidden=false;updateCreditPreview();await refreshManual();
 }catch{if(active&&r===manualRevision){manualSelected=null;$("manual-customer-details").hidden=true;output.textContent=t("গ্রাহক বা ব্যালেন্স পাওয়া যায়নি।","Customer or balance not found.");}}
}
// Read-only paginated UID list. A selected ID fills the existing balance
// verification form; it does not create credits or post a ledger operation.
async function copyUserText(value){
 if(!value)return;
 try{if(navigator.clipboard?.writeText){await navigator.clipboard.writeText(value);return true}}catch{}
 const input=document.createElement("textarea");input.value=value;input.style.cssText="position:fixed;opacity:0;top:0;left:0";
 const container=$("admin-section-dialog")?.open?$("admin-section-dialog"):document.body;
 container.append(input);input.select();
 let copied=false;try{copied=document.execCommand("copy")}catch{}finally{input.remove();}
 return copied;
}
function copyCode(value,label){
 const wrap=node("div",undefined,"code-copy"),code=node("code",value||"—");
 wrap.append(code);
 if(value){const b=node("button",t("কপি","Copy"));b.type="button";b.setAttribute("aria-label",label);
  b.onclick=async()=>{const ok=await copyUserText(value);$("user-directory-status").textContent=ok?t("কপি হয়েছে।","Copied."):t("কপি হয়নি; কোডটি নির্বাচন করে কপি করুন।","Clipboard unavailable; select the code to copy.");};
  wrap.append(b);
 }return wrap;
}
let uidPage=[""],uidNext=null,uidRevision=0;
async function refreshUserDirectory(reset=false){
 if(!active)return;
 if(reset)uidPage=[""];
 const r=++uidRevision,status=$("user-directory-status"),host=$("user-directory-rows");
 status.textContent=t("লোড হচ্ছে…","Loading…");
 const makeCopy=(val,lbl)=>{
  const b=node("button",lbl||t("নম্বর কপি","Copy number"),"gp-copy-btn");b.type="button";
  b.onclick=async()=>{await copyUserText(val);const o=b.textContent;b.textContent=t("কপি হয়েছে ✓","Copied ✓");b.classList.add("is-copied");setTimeout(()=>{b.textContent=o;b.classList.remove("is-copied");},1600);};
  return b;
 };
 const kLabels={deposit:t("অ্যাড মানি","Add Money"),external:t("ক্যাশ আউট","Cash Out"),recharge:t("মোবাইল রিচার্জ","Recharge"),internal:t("সেন্ড মানি","Send Money")};
 const sLabels={pending:t("পেন্ডিং","Pending"),processing:t("যাচাই চলছে","Processing"),completed:t("সম্পন্ন","Completed"),rejected:t("বাতিল","Rejected"),refunded:t("ফেরত","Refunded")};
 try{
  const data=await api("ledger-manual-users",{query:$("user-directory-query").value.trim(),after:uidPage.at(-1),rich:true});
  if(!active||r!==uidRevision)return;
  host.replaceChildren();
  for(const u of data.users||[]){
   const tr=node("tr"),td=node("td");td.colSpan=4;td.className="gp-user-card-cell";
   const card=node("article",undefined,"gp-user-card");
   const head=node("div",undefined,"gp-user-card-head");
   const titleWrap=node("div");
   titleWrap.append(node("strong",u.name||t("নাম নেই","No name")));
   if(Number(u.pending_count||0)>0)titleWrap.append(node("span",t("পেন্ডিং: ","Pending: ")+u.pending_count,"gp-user-pending-badge"));
   const phoneWrap=node("div",undefined,"gp-user-phone-row");
   phoneWrap.append(node("span",u.phone||"—"));
   if(u.phone&&!u.phone.includes("•"))phoneWrap.append(makeCopy(u.phone,t("নম্বর কপি","Copy number")));
   head.append(titleWrap,phoneWrap);

   const meta=node("div",undefined,"gp-user-meta-grid");
   meta.append(
    node("div",t("আসল ব্যালেন্স: ","Real: ")+"৳"+taka(u.real_balance||0),"gp-user-bal is-real"),
    node("div",t("ভার্চুয়াল ক্রেডিট: ","Virtual: ")+"৳"+taka(u.virtual_credit||0),"gp-user-bal is-virtual")
   );

   const ids=node("div",undefined,"gp-user-ids");
   ids.append(copyCode(u.support_code,t("ইউজার কোড কপি","Copy user code")),copyCode(u.uid,t("ইউজার আইডি কপি","Copy wallet ID")));

   const txWrap=node("div",undefined,"gp-user-tx-list");
   const orders=Array.isArray(u.recent_orders)?u.recent_orders:[];
   if(!orders.length){
    txWrap.append(node("small",t("কোনো লেনদেন নেই।","No transactions yet."),"gp-user-tx-empty"));
   }else{
    for(const o of orders){
     const row=node("div",undefined,"gp-user-tx-row is-"+o.status);
     const top=node("div",undefined,"gp-user-tx-top");
     const kLbl=o.kind==="external"&&o.flow==="send"?t("সেন্ড মানি","Send Money"):(kLabels[o.kind]||o.kind);
     top.append(node("strong",kLbl+" · ৳"+taka(o.amount)),node("span",sLabels[o.status]||o.status,"arb-badge "+o.status));
     const sub=node("div",undefined,"gp-user-tx-sub");
     const numVal=o.kind==="deposit"?(o.sender||o.destination):(o.destination||"");
     if(numVal){
      sub.append(node("span",(o.kind==="deposit"?t("প্রেরক: ","From: "):t("প্রাপক: ","To: "))+numVal));
      if(o.kind!=="internal"&&numVal!=="self")sub.append(makeCopy(numVal,t("নম্বর কপি","Copy number")));
     }
     if(o.trx){sub.append(node("code","TrxID: "+o.trx),makeCopy(o.trx,t("TrxID কপি","Copy TrxID")));}
     row.append(top,sub);
     if(["pending","processing"].includes(o.status)&&["deposit","external","recharge"].includes(o.kind)){
      const acts=node("div",undefined,"gp-user-tx-actions");
      const okBtn=node("button",o.kind==="deposit"?t("অনুমোদন","Approve"):t("অনুমোদন / টাকা পাঠানো হয়েছে","Approve / Sent"),"gp-btn-approve");
      okBtn.type="button";
      okBtn.onclick=async()=>{
       if(!confirm(t("এই লেনদেনটি অনুমোদন করবেন?","Approve this transaction?")))return;
       okBtn.disabled=true;
       try{
        await api("ledger-action",o.kind==="deposit"?{id:o.id,decision:"approve",amount:o.amount,confirmed:true}:{id:o.id,decision:"settle",direct:true,amount:o.amount,confirmed:true});
        await refreshUserDirectory();
       }catch{status.textContent=t("অনুমোদন ব্যর্থ।","Approval failed.");okBtn.disabled=false;}
      };
      const rejBtn=node("button",o.kind==="deposit"?t("বাতিল","Reject"):t("বাতিল / ফেরত","Reject / Refund"),"gp-btn-reject");
      rejBtn.type="button";
      rejBtn.onclick=async()=>{
       if(!confirm(t("এই লেনদেনটি বাতিল করবেন?","Reject this transaction?")))return;
       rejBtn.disabled=true;
       try{
        await api("ledger-action",{id:o.id,decision:o.kind==="deposit"?"reject":"refund",amount:o.amount,confirmed:true});
        await refreshUserDirectory();
       }catch{status.textContent=t("বাতিল ব্যর্থ।","Rejection failed.");rejBtn.disabled=false;}
      };
      acts.append(okBtn,rejBtn);
      row.append(acts);
     }
     txWrap.append(row);
    }
   }

   const foot=node("div",undefined,"gp-user-card-foot");
   const verify=node("button",t("ক্রেডিট যাচাই","Review credit")),historyBtn=node("button",t("সব হিস্ট্রি","All history"));
   verify.type=historyBtn.type="button";
   verify.onclick=()=>{openAdminPopup("manual-credit-admin",t("ওয়ালেট ক্রেডিট","Wallet credits"));manualInput.value=u.support_code||u.uid;manualInput.focus();void lookupManualCustomer();};
   historyBtn.onclick=()=>{$("user-history-uid").value=u.uid;$("user-history-filter").value="";openAdminPopup("user-history-admin",t("লেনদেন হিস্ট্রি","Transaction history"));};
   foot.append(historyBtn,verify);

   card.append(head,meta,ids,txWrap,foot);
   td.append(card);tr.append(td);host.append(tr);
  }
  uidNext=data.next||null;
  $("user-directory-prev").disabled=uidPage.length===1;
  $("user-directory-next").disabled=!uidNext;
  status.textContent=host.childElementCount?t("ইউজার: ","Users: ")+host.childElementCount:t("কোনো ইউজার পাওয়া যায়নি।","No users found.");
 }catch{if(r===uidRevision)status.textContent=t("তালিকা লোড হয়নি।","Unable to load directory.");}
}
$("user-directory-search").onsubmit=e=>{e.preventDefault();void refreshUserDirectory(true)};
$("user-directory-prev").onclick=()=>{if(uidPage.length>1){uidPage.pop();void refreshUserDirectory()}};
$("user-directory-next").onclick=()=>{if(uidNext){uidPage.push(uidNext);void refreshUserDirectory()}};
let historyPage=[null],historyNext=null,historyRevision=0;
async function refreshUserHistory(reset=false){
 if(!active)return;
 if(reset)historyPage=[null];
 const version=++historyRevision,host=$("user-history-rows"),note=$("user-history-status"),uid=$("user-history-uid").value.trim();
 note.textContent=t("লোড হচ্ছে…","Loading…");
 try{
  const data=await api("ledger-user-history",{uid,status:$("user-history-filter").value,cursor:historyPage.at(-1)});
  if(!active||version!==historyRevision)return;
  host.replaceChildren();
  const types={deposit:t("ডিপোজিট","Deposit"),internal:t("ওয়ালেট ট্রান্সফার","Wallet transfer"),external:t("বাহ্যিক পেমেন্ট","External payment"),recharge:t("রিচার্জ","Recharge"),bank:t("ব্যাংক","Bank"),bill:t("বিল","Bill"),credit:t("ক্রেডিট","Credit")};
  const statuses={pending:t("অপেক্ষমাণ","Pending"),processing:t("যাচাই চলছে","Processing"),completed:t("সম্পন্ন","Completed"),rejected:t("বাতিল","Rejected"),refunded:t("ফেরত","Refunded")};
  for(const x of data.rows||[]){
   const row=node("tr"),key=node("td");
   key.append(node("strong",x.id),node("p",x.uid),node("small",new Date(x.created).toLocaleString(en?"en-BD":"bn-BD")));
   row.append(key,node("td",types[x.kind]||x.kind),node("td",taka(x.amount)),node("td",statuses[x.status]||x.status));host.append(row);
  }
  $("user-history-names").replaceChildren(...(data.names||[]).map(n=>node("p",n.old_name+" → "+n.new_name+" · "+new Date(n.changed).toLocaleString(en?"en-BD":"bn-BD"))));
  historyNext=data.next||null;$("user-history-prev").disabled=historyPage.length===1;$("user-history-next").disabled=!historyNext;
  note.textContent=host.childElementCount?t("রেকর্ড: ","Records: ")+host.childElementCount:t("কোনো রেকর্ড নেই।","No records.");
 }catch{if(version===historyRevision)note.textContent=t("হিস্ট্রি লোড হয়নি।","Unable to load history.");}
}
$("user-history-search").onsubmit=e=>{e.preventDefault();void refreshUserHistory(true)};
$("user-history-filter").onchange=()=>void refreshUserHistory(true);
$("user-history-prev").onclick=()=>{if(historyPage.length>1){historyPage.pop();void refreshUserHistory()}};
$("user-history-next").onclick=()=>{if(historyNext){historyPage.push(historyNext);void refreshUserHistory()}};
$("credit-note-template").onchange=updateCreditPreview;
$("manual-credit-form").elements.amount.oninput=updateCreditPreview;
manualInput.oninput=()=>{
 resetManualSelection(false);
 if(/^(?:[0-9]{8}|[0-9a-f-]{36})$/i.test(manualInput.value.trim()))manualTimer=setTimeout(()=>void lookupManualCustomer(false),300);
};
$("manual-balance-check-form").onsubmit=e=>{e.preventDefault();void lookupManualCustomer()};
$("manual-credit-refresh").onclick=()=>void lookupManualCustomer(false);
let pendingCreditNonce=null,pendingCreditValue=null;
$("manual-credit-form").onsubmit=async e=>{
 e.preventDefault();const f=e.currentTarget,amount=toPaisa(f.elements.amount.value),selected=manualSelected,r=manualRevision;
 if(!selected||!manualIsCurrent(r,selected.uid)||!amount||amount<100||amount>10000000){manualStatus.textContent=t("সঠিক গ্রাহক ও টাকার পরিমাণ দিন।","Select a valid customer and amount.");return}
 const btn=f.querySelector('button[type="submit"]');if(btn.disabled)return;
 const payload={uid:selected.uid,amount,note:creditNote()};
 // Recording a pending request is not a posting; the existing review confirmation remains.
 const value=JSON.stringify(payload);
 if(value!==pendingCreditValue){pendingCreditValue=value;pendingCreditNonce=secureRequestId();}
 btn.disabled=true;
 try{await api("ledger-manual-create",{...payload,nonce:pendingCreditNonce});pendingCreditNonce=pendingCreditValue=null;
  if(manualIsCurrent(r,selected.uid)){f.elements.amount.value="";updateCreditPreview();manualStatus.textContent=t("ক্রেডিট অনুরোধ তৈরি হয়েছে।","Credit request recorded.");await refreshManual()}
 }catch{if(manualIsCurrent(r,selected.uid))manualStatus.textContent=t("ফল নিশ্চিত নয়। পুনরায় চেষ্টা করলে একই অনুরোধ যাচাই হবে।","Outcome unconfirmed. A retry checks the same request.")}finally{btn.disabled=false;}
};

const billAdminStatus=$('bill-admin-status');
async function refreshBillAdmin(){
 try{const data=await api('ledger-bill-list');
  const category=$('bill-admin-category'),current=category.value;
  category.replaceChildren(...data.categories.map(([id,bn,en])=>new Option(t(bn,en),id)));
  if(data.categories.some(x=>x[0]===current))category.value=current;
  const billers=$('bill-admin-billers');billers.replaceChildren();
  for(const r of data.billers){const p=document.createElement('p');p.textContent=r.name+' · '+r.category+' · '+(r.payment_number||t('নম্বর নেই','No number'))+' · '+(r.enabled?t('চালু','Enabled'):t('বন্ধ','Disabled'));const edit=document.createElement('button');edit.type='button';edit.textContent=t('সম্পাদনা','Edit');edit.onclick=()=>{const f=$('bill-admin-biller-form').elements;f.id.value=r.id;f.category.value=r.category;f.name.value=r.name;f.logoUrl.value=r.logo_url;f.paymentNumber.value=r.payment_number||'';f.enabled.checked=!!r.enabled};p.append(edit);billers.append(p)}
  const orders=$('bill-admin-orders');orders.replaceChildren();
  for(const r of data.orders){const card=document.createElement('article');const p=document.createElement('p');p.textContent=r.biller+' · '+r.account+' · ৳'+(r.amount/100).toFixed(2)+' · '+r.status+' · '+r.uid;card.append(p);
   const actions=['pending','processing'].includes(r.status)?['completed','refunded']:[];
   for(const status of actions){const btn=document.createElement('button');btn.type='button';btn.className=status==='refunded'?'gp-btn-reject':'gp-btn-approve';btn.textContent=status==='completed'?t('অনুমোদন (বিল পরিশোধ সম্পন্ন)','Approve (bill paid)'):t('বাতিল / ফেরত','Reject / Refund');
    btn.onclick=async()=>{const reference='';const note='';if(!confirm(t('সিদ্ধান্ত নিশ্চিত করুন','Confirm decision')))return;btn.disabled=true;try{await api('ledger-bill-review',{id:r.id,status,direct:status==='completed',reference:reference||'',note});await refreshBillAdmin()}catch{billAdminStatus.textContent=t('আপডেট ব্যর্থ। আবার অর্থ পাঠাবেন না; তালিকা যাচাই করুন।','Update failed. Check the queue before retrying.')}finally{btn.disabled=false}};card.append(btn)}
   orders.append(card);
  }
  billAdminStatus.textContent='';
 }catch{billAdminStatus.textContent=t('বিল পে চালু নেই বা ডেটাবেস মাইগ্রেশন বাকি।','Bill Pay unavailable or database migration pending.')}
}
$('bill-admin-refresh').onclick=refreshBillAdmin;
$('bill-admin-biller-form').onsubmit=async e=>{
 e.preventDefault();const f=e.currentTarget.elements;
 try{await api('ledger-bill-biller',{id:f.id.value,category:f.category.value,name:f.name.value,logoUrl:f.logoUrl.value,paymentNumber:f.paymentNumber.value.trim(),enabled:f.enabled.checked});await refreshBillAdmin()}catch{billAdminStatus.textContent=t('বিলার সংরক্ষণ হয়নি।','Could not save biller.')}
};

if ($("top-logout")) $("top-logout").onclick = () => $("logout").click();
/* ====== Logout & Push Subscription ====== */
for (const action of ["logout", "revoke"])
  $(action).onclick = async () => {
    if (
      action === "revoke" &&
      !confirm(t("সব ডিভাইস থেকে লগআউট করবেন?", "Sign out on every device?"))
    )
      return;
    try {
      await api(action);
      lock();
    } catch (e) {
      fail(e);
    }
  };

$("alerts").onclick = async () => {
  if (
    !(
      "serviceWorker" in navigator &&
      "PushManager" in window &&
      "Notification" in window
    )
  )
    return message(
      t(
        "এই ব্রাউজারে পুশ চালু করা যায় না।",
        "Push is unavailable in this browser.",
      ),
    );
  if (!key && !subscribed)
    return message(t("পুশ কী সেট করা হয়নি।", "Push keys are not configured."));
  try {
    if (!subscribed && (await Notification.requestPermission()) !== "granted")
      return message(
        t("নোটিফিকেশনের অনুমতি প্রয়োজন।", "Notification permission required."),
      );
    await navigator.serviceWorker.register(swUrl, { scope: swScope });
    const reg = await navigator.serviceWorker.ready;
    const old = await reg.pushManager.getSubscription();
    if (subscribed) {
      await api("subscribe", { endpoint: null });
      await old?.unsubscribe();
    } else {
      const sub =
        old ||
        (await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: key,
        }));
      await api("subscribe", { endpoint: sub.endpoint, en });
    }
    message("");
    await feed();
  } catch (e) {
    fail(e);
  }
};

addEventListener("online", () => {
  if (checkCalculatorLease()) {
    message("");
    feed();
    syncPendingAlerts();
  } else if ($("panel").hidden) {
    // Restore only a still-valid server session after reconnecting.
    api("admin-session").then(session=>{
      authenticatedSession=!!session.authenticated;
      if(!isExitLocked()&&Number(session.unlockUntil)>Date.now())void unlockPanel(session.unlockUntil);
      else coverToCalculator();
    }).catch(()=>{});
  }
});
addEventListener("offline", () => {
  if (active) fail(0);
  if (subscribed)
    navigator.serviceWorker.ready
      .then((r) => r.sync?.register("gp-sync"))
      .catch(() => {});
});
function syncPendingAlerts(){
 if(!("serviceWorker" in navigator)||!navigator.onLine)return;
 navigator.serviceWorker.getRegistration(swScope).then(reg=>{
  if(reg?.active)reg.active.postMessage("sync");
 }).catch(()=>{});
}
// A foreground dashboard renews its server-issued short lease. Leaving the
// screen locks only this session's calculator shell, not the saved login.
let renewing=false;
async function renewActiveCalculator(){
 if(!active||document.hidden||renewing||!checkCalculatorLease())return;
 renewing=true;
 const v=version;
 try{
  const result=await api("calc-keepalive",{unlockUntil:calcUnlockDeadline});
  if(v===version&&active&&!document.hidden)scheduleCalculatorLock(result.unlockUntil);
 }catch(e){
  if(v===version&&active&&[401,403,423].includes(e.status))coverToCalculator();
 }finally{renewing=false;}
}
function relockForReentry(){
 if(!active)return;
 // Fetch keepalive preserves same-origin credentials and the anti-CSRF header.
 // Lock the screen locally even if the browser cannot deliver the request;
 // the server lease expires without an active foreground heartbeat.
 const reloadNonce=secureRequestId(),old=calcUnlockDeadline;
 saveReloadProof({nonce:reloadNonce,unlockUntil:old,created:Date.now()});
 void fetch("/app/control",{
  method:"POST",credentials:"same-origin",cache:"no-store",keepalive:true,
  headers:{"Content-Type":"application/json","X-GP":"1"},
  body:JSON.stringify({action:"calc-lock",reloadNonce,unlockUntil:old})
 }).catch(()=>{});
 coverToCalculator();
}
let adminUnloading=false;
let adminBgTimer=null;
addEventListener("beforeunload",()=>{adminUnloading=true;if(adminBgTimer){clearTimeout(adminBgTimer);adminBgTimer=null;}});
document.addEventListener("visibilitychange",()=>{
 if(document.hidden){
  if(adminUnloading)return;
  if(adminBgTimer)clearTimeout(adminBgTimer);
  // Grace window so a reload's hidden event that precedes beforeunload is not treated as backgrounding.
  adminBgTimer=setTimeout(()=>{adminBgTimer=null;if(!adminUnloading)relockForReentry();},350);
 }else if(adminBgTimer){clearTimeout(adminBgTimer);adminBgTimer=null;}
});
addEventListener("pagehide",e=>{
 if(e&&e.persisted){relockForReentry();return;}
 if(adminUnloading)return; // same-tab reload keeps the server lease alive
 relockForReentry();
});
addEventListener("pageshow",()=>{adminUnloading=false;});
setInterval(()=>{
 if(checkCalculatorLease()&&!document.hidden&&navigator.onLine){
  void renewActiveCalculator();
  if($("rows").childElementCount<=50)void feed();
 }
},15000);

// Open the actual sections in an accessible modal; move, never clone, the
// forms and history so their existing listeners and data remain intact.
const adminDialog=$("admin-section-dialog");
let popupRestore=null;
let preservingPopupOnClose=false;
function persistCurrentAdminSection(){
 if(!active)return;
 const content=$("admin-dialog-content");
 if(adminDialog?.open&&popupRestore?.target?.id){
  const {filters,drafts}=captureSafeFormDrafts(popupRestore.target);
  saveAdminState({sectionId:popupRestore.target.id,title:$("admin-dialog-title")?.textContent||"",scrollTop:content?.scrollTop||0,pageScrollY:window.scrollY||0,filters,drafts});
 }else{
  saveAdminState({sectionId:"",title:"",scrollTop:0,pageScrollY:window.scrollY||0,filters:{},drafts:{}});
 }
}
function restoreAdminSectionAfterUnlock(){
 if(!active)return;
 const saved=loadAdminState();
 if(!saved)return;
 if(saved.sectionId){
  const navLink=document.querySelector('[data-admin-nav="'+saved.sectionId+'"]');
  const fallbackTitle=navLink?.querySelector("strong")?.textContent||saved.title||"";
  if($(saved.sectionId)){
   openAdminPopup(saved.sectionId,fallbackTitle,{fromRestore:true,savedState:saved});
   return;
  }
 }
 if(saved.pageScrollY>0){
  setTimeout(()=>window.scrollTo({top:saved.pageScrollY,behavior:"instant"}),50);
 }
}
function closeAdminPopup(opts={}){
 preservingPopupOnClose=Boolean(opts&&opts.preserveState);
 if(!adminDialog?.open){preservingPopupOnClose=false;return;}
 adminDialog.close();
 restorePopup();
 if(!preservingPopupOnClose&&active){
  saveAdminState({sectionId:"",title:"",scrollTop:0,pageScrollY:window.scrollY||0,filters:{},drafts:{}});
  setAdminHash("");
 }
 preservingPopupOnClose=false;
}
function restorePopup(){
 if(!popupRestore)return;
 const {target,marker}=popupRestore;
 if(target.id==="team-section")$("admin-invite-result").textContent="";
 if(target.id==="manual-credit-admin")resetManualSelection(true);
 if(target.id==="mobile-pack-admin"){target.hidden=true;mobilePackAdmin.clear();}
 if(target.id==="offer-push-admin"){target.hidden=true;offerPushAdmin.clear();}
 if(target.id==="sms-verify-admin"){target.hidden=true;smsVerifyAdmin.clear();}
 if(target.id==="home-banners-admin"){target.hidden=true;homeBannersAdmin.clear();}
 if(target.id==="terms-admin"){target.hidden=true;termsAdmin.clear();}
 if(target.id==="gemini-training-admin"){target.hidden=true;geminiTrainingAdmin.clear();}
 if(target.id==="auto-recharge-admin"){target.hidden=true;autoRechargeAdmin.clear();}
 marker.replaceWith(target);
 popupRestore=null;
}
adminDialog?.addEventListener("close",()=>{
 if(!adminDialog.open){
  restorePopup();
  if(!preservingPopupOnClose&&active){
   saveAdminState({sectionId:"",title:"",scrollTop:0,pageScrollY:window.scrollY||0,filters:{},drafts:{}});
   setAdminHash("");
  }
 }
});
$("admin-dialog-close")?.addEventListener("click",()=>closeAdminPopup({preserveState:false}));
$("admin-dialog-content")?.addEventListener("input",()=>persistCurrentAdminSection(),true);
$("admin-dialog-content")?.addEventListener("change",()=>persistCurrentAdminSection(),true);
$("admin-dialog-content")?.addEventListener("scroll",()=>persistCurrentAdminSection(),{passive:true});
$("admin-dialog-content")?.addEventListener("submit",()=>{
 if(popupRestore?.target?.id){
  setTimeout(()=>{
   if(!active||!popupRestore?.target?.id)return;
   saveAdminState({sectionId:popupRestore.target.id,title:$("admin-dialog-title")?.textContent||"",scrollTop:$("admin-dialog-content")?.scrollTop||0,pageScrollY:window.scrollY||0,filters:{},drafts:{}});
  },600);
 }
},true);
window.addEventListener("pagehide",()=>persistCurrentAdminSection());
function openAdminPopup(id,title,opts={}){
 if(!active||!adminDialog)return;
 closeAdminPopup({preserveState:true});
 let target=$(id);
 if(!target)return;
 if(id==="queue"||id==="rows")target=target.closest("section");
 if(!target)return;
 if(id==="admin-support-section"&&$("admin-support-content").hidden)$("admin-support-toggle").click();
 if(target.tagName==="DETAILS")target.open=true;
 const marker=document.createComment("admin-section");
 target.before(marker);
 popupRestore={target,marker};
 $("admin-dialog-title").textContent=title;
 $("admin-dialog-content").append(target);
 if(id==="mobile-pack-admin"||id==="offer-push-admin"||id==="sms-verify-admin"||id==="home-banners-admin"||id==="terms-admin"||id==="gemini-training-admin"||id==="auto-recharge-admin")target.hidden=false;
 adminDialog.showModal();
 if(id==="user-directory-admin")void refreshUserDirectory(true);
 if(id==="user-history-admin")void refreshUserHistory(true);
 if(id==="mobile-pack-admin")void mobilePackAdmin.refresh();
 if(id==="offer-push-admin")void offerPushAdmin.refresh();
 if(id==="sms-verify-admin")void smsVerifyAdmin.refresh();
 if(id==="home-banners-admin")void homeBannersAdmin.refresh();
 if(id==="terms-admin")void termsAdmin.refresh();
 if(id==="gemini-training-admin")void geminiTrainingAdmin.refresh();
 if(id==="auto-recharge-admin")void autoRechargeAdmin.refresh();
 setAdminHash(id);
 if(opts.fromRestore&&opts.savedState){
  setTimeout(()=>{
   applySafeFormDrafts(target,opts.savedState);
   const content=$("admin-dialog-content");
   if(content&&opts.savedState.scrollTop>0)content.scrollTop=opts.savedState.scrollTop;
  },120);
 }else{
  persistCurrentAdminSection();
 }
}
const mobilePackAdmin=wireMobilePackAdmin({api,t,isActive:()=>active&&adminDialog.open&&popupRestore?.target.id==="mobile-pack-admin"});
const offerPushAdmin=wireOfferPushAdmin({api,t,isActive:()=>active&&adminDialog.open&&popupRestore?.target.id==="offer-push-admin"});
const smsVerifyAdmin=wireSmsVerifyAdmin({api,t,isActive:()=>active&&adminDialog.open&&popupRestore?.target.id==="sms-verify-admin"});
const homeBannersAdmin=wireHomeBannersAdmin({api,t,isActive:()=>active&&adminDialog.open&&popupRestore?.target.id==="home-banners-admin"});
const autoRechargeAdmin=wireAutoRechargeAdmin({t,isActive:()=>active&&adminDialog.open&&popupRestore?.target.id==="auto-recharge-admin"});
const geminiTrainingAdmin=wireGeminiTrainingAdmin({t,isActive:()=>active&&adminDialog.open&&popupRestore?.target.id==="gemini-training-admin"});
const termsAdmin=wireTermsAdmin({api,t,isActive:()=>active&&adminDialog.open&&popupRestore?.target.id==="terms-admin"});
document.querySelectorAll("[data-admin-nav]").forEach(link=>{
 link.addEventListener("click",event=>{
  event.preventDefault();
  openAdminPopup(link.dataset.adminNav,link.querySelector("strong")?.textContent||"");
 });
});
$("admin-clear-cache")?.addEventListener("click",async()=>{
 const btn=$("admin-clear-cache");
 btn.disabled=true;
 try{
  if("caches" in window)for(const name of await caches.keys()) {
   if(location.hostname==="admin.globalpay.agency"||/^(gp-admin|gp-calc|calculator)/i.test(name))await caches.delete(name);
  }
  message(t("ক্যাশ পরিষ্কার হয়েছে। লগইন ও হিস্ট্রি অক্ষত।","Cache cleared. Login and history preserved."));
 }catch{message(t("ক্যাশ পরিষ্কার করা যায়নি।","Unable to clear cache."));}
 finally{btn.disabled=false;}
});

initPrivacyShield({
  t,
  containers: [".modal-card", "#owner-security", ".gp-sensitive"],
  isSensitiveActive: () => {
    const loginOpen = $("owner-login-backdrop") && !$("owner-login-backdrop").hidden;
    const setupOpen = $("owner-setup-backdrop") && !$("owner-setup-backdrop").hidden;
    const secOpen = $("owner-security") && $("owner-security").open;
    return Boolean(loginOpen || setupOpen || secOpen);
  },
});

// GB-40: refresh the accumulated unread badge when the admin returns or reconnects.
document.addEventListener("visibilitychange", () => {
  if (!document.hidden && checkCalculatorLease()) void feed();
});
addEventListener("online", () => {
  if (checkCalculatorLease()) void feed();
});
if ("serviceWorker" in navigator) {
  navigator.serviceWorker.addEventListener("message", (e) => {
    if (e.data?.type === "gp-admin-push" && checkCalculatorLease()) void feed();
  });
}

installRejectReasonHook();
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mountRejectNoticeBoard);else mountRejectNoticeBoard();

document.addEventListener('gp-open-reject-board',()=>openAdminPopup('reject-notice-admin','রিজেক্ট নোটিশ বোর্ড'));
