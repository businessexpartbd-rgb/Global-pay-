// Unified transaction confirmation: minimal borderless 6-digit PIN modal + optional biometric.
// Server-side verification is unchanged: the PIN (or a server-issued biometric token) is
// still sent with the transaction request and verified by the Worker.
//
// Reusable API for other flows (e.g. Auto-Recharge):
//   const auth = await window.gpRequestTxAuth({ titleBn, titleEn, summaryBn, summaryEn, allowBiometric });
//   -> null (cancelled) | { mode: 'pin', pin } | { mode: 'biometric', assertion, biometricToken }
//   auth.wrongPin()  -> call when the server rejected the PIN (reopens modal with shake)
//   auth.done()      -> call when finished

import { startAuthentication } from "@simplewebauthn/browser";

const normPin = (v) => String(v || "").replace(/[০-৯]/g, (d) => String("০১২৩৪৫৬৭৮৯".indexOf(d))).replace(/[^0-9]/g, "").slice(0, 6);

// ---------- biometric capability (detected upfront, cached) ----------
let bioSupported = false;
let bioDetectPromise = null;
const bioListeners = new Set();

export function detectBiometricSupport() {
  if (bioDetectPromise) return bioDetectPromise;
  bioDetectPromise = (async () => {
    try {
      if (!(window.isSecureContext && typeof PublicKeyCredential !== "undefined" && typeof PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable === "function")) return false;
      return Boolean(await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable());
    } catch {
      return false;
    }
  })().then((ok) => {
    bioSupported = ok;
    window.gpBioSupported = ok;
    for (const fn of bioListeners) { try { fn(ok); } catch {} }
    return ok;
  });
  return bioDetectPromise;
}
export function isBioSupported() { return bioSupported; }
export function onBioDetected(fn) { bioListeners.add(fn); if (bioDetectPromise) bioDetectPromise.then(() => fn(bioSupported)); }

export function bioPrefKey(uid) { return "gp_bio_unlock_" + (uid || "default"); }
export function isDeviceBioEnabled(uid) {
  try { return localStorage.getItem(bioPrefKey(uid)) !== "0"; } catch { return true; }
}

// ---------- biometric OS prompt guard (used by lock lifecycle) ----------
let bioPromptDepth = 0;
export function isBiometricPromptActive() { return bioPromptDepth > 0 || window.gpBiometricPromptActive === true; }
export async function withBiometricPrompt(fn) {
  bioPromptDepth++;
  window.gpBiometricPromptActive = true;
  try { return await fn(); }
  finally {
    // Keep the guard briefly after the prompt closes: visibility events can arrive late.
    setTimeout(() => { bioPromptDepth = Math.max(0, bioPromptDepth - 1); if (!bioPromptDepth) window.gpBiometricPromptActive = false; }, 1500);
  }
}

async function apiCall(action, body = {}) {
  const r = await fetch("/app/control", { method: "POST", headers: { "Content-Type": "application/json", "X-GP": "1" }, body: JSON.stringify({ ...body, action }), credentials: "same-origin", cache: "no-store" });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw { status: r.status, code: data.code };
  return data;
}

// ---------- modal ----------
let wired = false;
let pending = null;

function els() {
  const modal = document.getElementById("tx-pin-modal");
  if (!modal) return null;
  return {
    modal,
    form: document.getElementById("tx-pin-modal-form"),
    input: document.getElementById("tx-pin-modal-input"),
    label: document.getElementById("tx-pin-modal-label"),
    summary: document.getElementById("tx-pin-modal-summary"),
    error: document.getElementById("tx-pin-modal-error"),
    bio: document.getElementById("tx-pin-modal-biometric"),
    close: document.getElementById("tx-pin-modal-close"),
    cancel: document.getElementById("tx-pin-modal-cancel"),
    shell: modal.querySelector("[data-pin-slots-shell]"),
  };
}

function renderSlots(e) {
  const digits = normPin(e.input.value);
  if (e.input.value !== digits) e.input.value = digits;
  const slots = e.modal.querySelectorAll("[data-pin-slot]");
  const focused = document.activeElement === e.input;
  slots.forEach((slot, i) => {
    slot.classList.toggle("is-filled", Boolean(digits[i]));
    slot.classList.toggle("is-active", focused && i === Math.min(digits.length, 5) && !digits[i]);
  });
  return digits;
}

function shake(e) {
  if (!e.shell) return;
  e.shell.classList.remove("is-shake");
  void e.shell.offsetWidth;
  e.shell.classList.add("is-shake");
}

function closeModal(e) {
  e.modal.hidden = true;
  e.input.value = "";
  renderSlots(e);
  document.body.classList.remove("tx-pin-open");
}

function finish(result) {
  const e = els();
  const p = pending;
  pending = null;
  if (e) closeModal(e);
  if (p) p.resolve(result);
}

function wire() {
  const e = els();
  if (!e || wired) return e;
  wired = true;
  const submitPin = () => {
    const pin = renderSlots(e);
    if (pin.length !== 6) return;
    finish({ mode: "pin", pin });
  };
  e.input.addEventListener("input", () => { e.error.textContent = ""; submitPin(); });
  e.input.addEventListener("focus", () => renderSlots(e));
  e.input.addEventListener("blur", () => renderSlots(e));
  e.input.addEventListener("paste", (ev) => {
    ev.preventDefault();
    e.input.value = normPin((ev.clipboardData || window.clipboardData)?.getData("text") || "");
    e.error.textContent = "";
    submitPin();
    renderSlots(e);
  });
  e.form.addEventListener("submit", (ev) => { ev.preventDefault(); submitPin(); });
  e.close.addEventListener("click", () => finish(null));
  e.cancel.addEventListener("click", () => finish(null));
  document.addEventListener("keydown", (ev) => { if (ev.key === "Escape" && pending && !e.modal.hidden) finish(null); });
  e.bio.addEventListener("click", async () => {
    if (!pending) return;
    e.bio.disabled = true;
    e.error.textContent = "";
    try {
      const { options } = await apiCall("wallet-passkey-tx-options");
      const assertion = await withBiometricPrompt(() => startAuthentication({ optionsJSON: options }));
      const res = await apiCall("wallet-passkey-tx-verify", { response: assertion });
      finish({ mode: "biometric", assertion, biometricToken: res.biometricToken });
    } catch {
      const en = e.modal.dataset.en === "1";
      e.error.textContent = en ? "Fingerprint verification was not completed. Enter your 6-digit PIN." : "ফিঙ্গারপ্রিন্ট যাচাই সম্পন্ন হয়নি। ৬ সংখ্যার পিন দিন।";
    } finally {
      e.bio.disabled = false;
    }
  });
  return e;
}

function openModal(opts, presetError) {
  const e = wire();
  if (!e) return Promise.resolve(null);
  if (pending) finish(null);
  const en = opts.lang ? opts.lang === "en" : e.modal.dataset.en === "1";
  e.label.textContent = (en ? opts.titleEn : opts.titleBn) || (en ? "Enter PIN to confirm" : "লেনদেন নিশ্চিত করতে পিন দিন");
  const summary = (en ? opts.summaryEn : opts.summaryBn) || "";
  e.summary.textContent = summary;
  e.summary.hidden = !summary;
  e.error.textContent = presetError || "";
  e.input.value = "";
  const uid = opts.uid || window.gpWalletUid || "";
  const count = Number(opts.passkeyCount ?? window.gpWalletPasskeyCount ?? 0);
  const bioOk = opts.allowBiometric !== false && bioSupported && count > 0 && isDeviceBioEnabled(uid);
  e.bio.hidden = !bioOk;
  e.modal.hidden = false;
  renderSlots(e);
  if (presetError) shake(e);
  setTimeout(() => { try { e.input.focus({ preventScroll: true }); } catch { e.input.focus(); } }, 40);
  return new Promise((resolve) => { pending = { resolve, opts }; });
}

export async function requestTxAuth(opts = {}) {
  await detectBiometricSupport();
  const result = await openModal(opts);
  if (!result) return null;
  const wrongText = () => {
    const e = els();
    const en = opts.lang ? opts.lang === "en" : e?.modal.dataset.en === "1";
    return en ? "Incorrect PIN. Try again." : "ভুল পিন। আবার চেষ্টা করুন।";
  };
  result.wrongPin = async () => {
    const again = await openModal(opts, wrongText());
    if (!again) return null;
    again.wrongPin = result.wrongPin;
    again.done = () => {};
    return again;
  };
  result.done = () => {};
  return result;
}

// Convenience for transaction submit handlers: opens the modal (retrying on wrong PIN
// is handled by the caller through the returned auth), returns payload fields.
export async function collectTxAuth(opts = {}) {
  const auth = await requestTxAuth(opts);
  if (!auth) return null;
  return {
    auth,
    pin: auth.mode === "pin" ? auth.pin : "",
    biometricToken: auth.mode === "biometric" ? auth.biometricToken : "",
  };
}

if (typeof window !== "undefined") {
  window.gpRequestTxAuth = requestTxAuth;
  window.gpDetectBiometricSupport = detectBiometricSupport;
  void detectBiometricSupport();
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => wire());
  else wire();
}
