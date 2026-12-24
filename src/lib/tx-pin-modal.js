// Unified minimal borderless 6-digit transaction PIN + right-side biometric confirmation modal.
// Exposes window.gpRequestTxAuth(opts) -> null | { mode:'pin', pin } | { mode:'biometric', assertion, biometricToken }
import { startAuthentication } from "@simplewebauthn/browser";
import { formatBiometricError } from "./biometric-errors.js";
import { wirePinViewport, syncPinViewport } from "./pin-viewport.js";

const BIO_PREF_PREFIX = "gp_bio_unlock_enabled:";
let bioSupported = false;
let bioCheckPromise = null;
let bioPromptActive = false;
const bioListeners = new Set();

export function isBioSupported() { return bioSupported; }
export function onBioDetected(fn) {
  if (typeof fn !== "function") return () => {};
  bioListeners.add(fn);
  if (bioCheckPromise) void bioCheckPromise.then((ok) => { try { fn(ok); } catch {} });
  return () => bioListeners.delete(fn);
}
export function isBiometricPromptActive() {
  return Boolean(bioPromptActive || (typeof window !== "undefined" && window.__gpBiometricPromptActive));
}
export async function withBiometricPrompt(fn) {
  bioPromptActive = true;
  if (typeof window !== "undefined") window.__gpBiometricPromptActive = true;
  try {
    return await fn();
  } finally {
    setTimeout(() => {
      bioPromptActive = false;
      if (typeof window !== "undefined") window.__gpBiometricPromptActive = false;
    }, 1200);
  }
}
let pending = null;
let wired = false;

export function normalizeDigits(raw) {
  return String(raw || "")
    .replace(/[০-৯]/g, (d) => String("০১২৩৪৫৬৭৮৯".indexOf(d)))
    .replace(/\D/g, "")
    .slice(0, 6);
}

export async function detectBiometricSupport() {
  if (bioCheckPromise) return bioCheckPromise;
  bioCheckPromise = (async () => {
    try {
      if (
        typeof window !== "undefined" &&
        window.isSecureContext &&
        typeof PublicKeyCredential !== "undefined" &&
        typeof PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable === "function"
      ) {
        bioSupported = Boolean(await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable());
      } else {
        bioSupported = false;
      }
    } catch {
      bioSupported = false;
    }
    for (const fn of bioListeners) { try { fn(bioSupported); } catch {} }
    return bioSupported;
  })();
  return bioCheckPromise;
}

function isDeviceBioEnabled(uid) {
  try {
    const id = uid || "default";
    if (localStorage.getItem("gp_bio_unlock_" + id) === "0") return false;
    if (localStorage.getItem(BIO_PREF_PREFIX + (uid || "anon")) === "0") return false;
    return true;
  } catch {
    return true;
  }
}

async function controlApi(action, body = {}) {
  const r = await fetch("/app/control", {
    method: "POST",
    credentials: "same-origin",
    cache: "no-store",
    headers: { "Content-Type": "application/json", "X-GP": "1" },
    body: JSON.stringify({ action, ...body }),
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) {
    const err = new Error(data.code || "request_failed");
    err.status = r.status;
    err.code = data.code || "";
    throw err;
  }
  return data;
}

function els() {
  const modal = document.getElementById("tx-pin-modal");
  if (!modal) return null;
  return {
    modal,
    label: document.getElementById("tx-pin-modal-label"),
    summary: document.getElementById("tx-pin-modal-summary"),
    form: document.getElementById("tx-pin-modal-form"),
    input: document.getElementById("tx-pin-modal-input"),
    shell: modal.querySelector("[data-pin-slots-shell]"),
    slots: Array.from(modal.querySelectorAll("[data-pin-slot]")),
    error: document.getElementById("tx-pin-modal-error"),
    bio: document.getElementById("tx-pin-modal-biometric"),
    close: document.getElementById("tx-pin-modal-close"),
    cancel: document.getElementById("tx-pin-modal-cancel"),
  };
}

function renderSlots(e) {
  const digits = normalizeDigits(e.input.value);
  if (e.input.value !== digits) e.input.value = digits;
  const focused = document.activeElement === e.input;
  const activeIdx = Math.min(digits.length, 5);
  e.slots.forEach((slot, i) => {
    slot.classList.toggle("is-filled", i < digits.length);
    slot.classList.toggle("is-active", focused && digits.length < 6 && i === activeIdx);
  });
  return digits;
}

function shake(e) {
  if (!e.shell) return;
  e.shell.classList.remove("is-shake");
  void e.shell.offsetWidth;
  e.shell.classList.add("is-shake");
}

function closeModal(result) {
  const e = els();
  if (e) {
    e.modal.classList.remove("is-open");
    e.modal.hidden = true;
    e.input.value = "";
    e.error.textContent = "";
    renderSlots(e);
  }
  const cur = pending;
  pending = null;
  if (cur) cur.resolve(result);
}

function wire() {
  if (wired) return;
  const e = els();
  if (!e) return;
  wired = true;
  wirePinViewport();

  e.input.addEventListener("input", () => {
    e.error.textContent = "";
    const digits = renderSlots(e);
    if (digits.length === 6 && pending) {
      e.form.requestSubmit();
    }
  });
  e.input.addEventListener("focus", () => {
    syncPinViewport();
    renderSlots(e);
  });
  e.input.addEventListener("blur", () => renderSlots(e));
  e.input.addEventListener("paste", (ev) => {
    const pasted = normalizeDigits(ev.clipboardData?.getData("text") || "");
    if (!pasted) return;
    ev.preventDefault();
    e.input.value = pasted;
    e.input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  if (e.shell) {
    e.shell.addEventListener("click", () => {
      try { e.input.focus({ preventScroll: true }); } catch { e.input.focus(); }
    });
  }

  e.form.addEventListener("submit", (ev) => {
    ev.preventDefault();
    if (!pending) return;
    const pin = normalizeDigits(e.input.value);
    if (pin.length !== 6) {
      const en = e.modal.dataset.en === "1";
      e.error.textContent = en ? "Enter your 6-digit PIN." : "৬ সংখ্যার পিন দিন।";
      shake(e);
      return;
    }
    closeModal({ mode: "pin", pin });
  });

  e.bio.addEventListener("click", async () => {
    if (!pending || e.bio.disabled) return;
    const en = e.modal.dataset.en === "1";
    e.error.textContent = "";
    e.bio.disabled = true;
    const prevFlag = window.__gpBiometricPromptActive;
    window.__gpBiometricPromptActive = true;
    try {
      const { options } = await controlApi("wallet-passkey-tx-options");
      const assertion = await startAuthentication({ optionsJSON: options });
      const res = await controlApi("wallet-passkey-tx-verify", { response: assertion });
      closeModal({ mode: "biometric", assertion, biometricToken: res.biometricToken });
    } catch (err) {
      e.error.textContent = formatBiometricError(err, en);
      shake(e);
    } finally {
      setTimeout(() => { window.__gpBiometricPromptActive = prevFlag || false; }, 1200);
      e.bio.disabled = false;
    }
  });

  const cancelHandler = () => closeModal(null);
  e.close.addEventListener("click", cancelHandler);
  e.cancel.addEventListener("click", cancelHandler);
  document.addEventListener("keydown", (ev) => {
    if (ev.key === "Escape" && pending) closeModal(null);
  });
}

function openModal(opts = {}, presetError = "") {
  wire();
  const e = els();
  if (!e) return Promise.resolve(null);
  const en = opts.lang ? opts.lang === "en" : e.modal.dataset.en === "1";
  e.modal.dataset.en = en ? "1" : "0";
  const label = en
    ? opts.labelEn || opts.label || "Enter PIN to confirm"
    : opts.labelBn || opts.label || "লেনদেন নিশ্চিত করতে পিন দিন";
  e.label.textContent = label;
  const summary = en ? opts.summaryEn || opts.summary || "" : opts.summaryBn || opts.summary || "";
  e.summary.textContent = summary;
  e.summary.hidden = !summary;
  e.error.textContent = presetError || "";
  e.input.value = "";
  const uid = opts.uid || window.gpWalletUid || "";
  const count = Number(opts.passkeyCount ?? window.gpWalletPasskeyCount ?? 0);
  const bioOk = opts.allowBiometric !== false && bioSupported && count > 0 && isDeviceBioEnabled(uid);
  e.bio.hidden = !bioOk;
  // A modal <dialog> (e.g. Auto Recharge) renders in the browser top layer, above any
  // z-index. Move the PIN sheet inside the open dialog so it stacks above it and can take focus.
  try {
    const openDialogs = Array.from(document.querySelectorAll("dialog[open]"));
    const host = openDialogs.length ? openDialogs[openDialogs.length - 1] : document.body;
    if (e.modal.parentElement !== host && !host.contains(e.modal)) host.appendChild(e.modal);
    else if (!openDialogs.length && e.modal.parentElement !== document.body) document.body.appendChild(e.modal);
  } catch {}
  e.modal.hidden = false;
  e.modal.classList.remove("is-open");
  void e.modal.offsetWidth;
  e.modal.classList.add("is-open");
  // Focus synchronously inside the user's tap so the native numeric keyboard rises with the sheet.
  try { e.input.focus({ preventScroll: true }); } catch { try { e.input.focus(); } catch {} }
  syncPinViewport();
  renderSlots(e);
  if (presetError) shake(e);
  return new Promise((resolve) => { pending = { resolve, opts }; });
}

function refreshBioButtonIfOpen(opts) {
  const e = els();
  if (!e || e.modal.hidden || !pending) return;
  const uid = opts.uid || window.gpWalletUid || "";
  const count = Number(opts.passkeyCount ?? window.gpWalletPasskeyCount ?? 0);
  e.bio.hidden = !(opts.allowBiometric !== false && bioSupported && count > 0 && isDeviceBioEnabled(uid));
}

export async function requestTxAuth(opts = {}) {
  // Open + focus synchronously (no await before focus) to keep transient user activation
  // so Android/iOS raise the native numeric keyboard together with the bottom sheet.
  const opened = openModal(opts);
  if (!bioSupported) {
    void detectBiometricSupport().then(() => refreshBioButtonIfOpen(pending?.opts || opts)).catch(() => {});
  }
  const result = await opened;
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
