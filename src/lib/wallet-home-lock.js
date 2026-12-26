// Fail-closed PIN / Biometric unlock gate for /app/ and wallet.globalpay.agency/.
// Keeps authenticated home sessions locked on cold open, reload, Home Screen PWA launch,
// background return, and bfcache restore — while allowing seamless internal wallet nav
// and NEVER requiring PIN/biometric just to view balance once unlocked.
import { startAuthentication } from "@simplewebauthn/browser";
import { wireWalletLockLifecycle, markTabUnlocked, clearTabUnlocked } from "./wallet-lock-lifecycle.js";
import { detectBiometricSupport, isBioSupported, onBioDetected, withBiometricPrompt, isBiometricPromptActive, normalizeDigits } from "./tx-pin-modal.js";
import { formatBiometricError, isSilentAutoPromptError } from "./biometric-errors.js";
import { wirePinViewport, syncPinViewport } from "./pin-viewport.js";
import { clearWalletTabState } from "./tab-state.js";
import { wireLockKeypad } from "./lock-keypad.js";

const $ = (id) => document.getElementById(id);
const en = document.documentElement.lang === "en";
const t = (bn, english) => (en ? english : bn);

async function api(action, body = {}) {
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

function isDeviceBioEnabled(uid) {
  try {
    return localStorage.getItem("gp_bio_unlock_" + (uid || "default")) !== "0";
  } catch {
    return true;
  }
}

export function initWalletHomeLock() {
  const overlay = $("pin-lock-overlay");
  const form = $("pin-unlock-form");
  const input = $("pin-unlock-input");
  const errEl = $("pin-lock-error");
  const bioBtn = $("pin-lock-biometric-btn");
  const logoutBtn = $("pin-lock-logout");
  if (!overlay || !form || !input) return;

  wirePinViewport();
  wireLockKeypad(overlay);
  const body = document.body;
  const html = document.documentElement;
  let signedIn = body.dataset.walletSignedIn === "1";
  let hasPin = body.dataset.walletHasPin !== "0";
  let uid = body.dataset.walletUid || "";
  let passkeyCount = Number(body.dataset.walletPasskeyCount || 0);
  let locked = signedIn && hasPin && !html.classList.contains("gp-stay-nav");
  let autoBioAttempted = false;
  let bioBusy = false;

  const shell = overlay.querySelector("[data-pin-slots-shell]");
  const slots = Array.from(overlay.querySelectorAll("[data-pin-slot]"));

  function renderSlots() {
    const digits = normalizeDigits(input.value);
    if (input.value !== digits) input.value = digits;
    const focused = document.activeElement === input;
    const activeIdx = Math.min(digits.length, 5);
    slots.forEach((slot, i) => {
      slot.classList.toggle("is-filled", i < digits.length);
      slot.classList.toggle("is-active", focused && digits.length < 6 && i === activeIdx);
    });
    return digits;
  }

  function shake() {
    if (!shell) return;
    shell.classList.remove("is-shake");
    void shell.offsetWidth;
    shell.classList.add("is-shake");
  }

  function canUseBio() {
    return Boolean(isBioSupported() && passkeyCount > 0 && isDeviceBioEnabled(uid));
  }

  function syncBioButton() {
    if (!bioBtn) return;
    bioBtn.hidden = !(locked && canUseBio());
  }

  function focusPin() {
    setTimeout(() => {
      if (!locked) return;
      try { input.focus({ preventScroll: true }); } catch { try { input.focus(); } catch {} }
      renderSlots();
    }, 40);
  }

  async function attemptBiometricUnlock({ silentOnGestureBlock = false } = {}) {
    if (bioBusy || !locked || !canUseBio()) return;
    bioBusy = true;
    if (bioBtn) bioBtn.disabled = true;
    if (!silentOnGestureBlock && errEl) errEl.textContent = "";
    try {
      const { options } = await api("wallet-passkey-unlock-options");
      const response = await withBiometricPrompt(() => startAuthentication({ optionsJSON: options }));
      await api("wallet-passkey-unlock", { response });
      unlockUI();
    } catch (err) {
      if (silentOnGestureBlock && isSilentAutoPromptError(err)) {
        focusPin();
      } else if (errEl) {
        errEl.textContent = formatBiometricError(err, en);
        shake();
      }
    } finally {
      bioBusy = false;
      if (bioBtn) bioBtn.disabled = false;
    }
  }

  function lockUI({ triggerAutoBio = true } = {}) {
    clearTabUnlocked();
    if (!signedIn || !hasPin) {
      unlockUI();
      return;
    }
    locked = true;
    html.classList.remove("gp-stay-nav");
    html.classList.add("gp-force-locked");
    body.classList.add("gp-lock-required");
    overlay.hidden = false;
    // GB-48: keep digits the user already typed on the early boot keypad.
    if (!window.__gpEarlyPinTyped) input.value = "";
    window.__gpEarlyPinTyped = false;
    if (errEl) errEl.textContent = "";
    syncPinViewport();
    renderSlots();
    syncBioButton();
    if (triggerAutoBio && !autoBioAttempted && canUseBio()) {
      autoBioAttempted = true;
      void attemptBiometricUnlock({ silentOnGestureBlock: true });
    } else {
      focusPin();
    }
  }

  function unlockUI() {
    locked = false;
    if (signedIn) markTabUnlocked();
    autoBioAttempted = false;
    html.classList.remove("gp-force-locked", "gp-stay-nav");
    body.classList.remove("gp-lock-required");
    overlay.hidden = true;
    input.value = "";
    if (errEl) errEl.textContent = "";
    renderSlots();
  }

  input.addEventListener("input", () => {
    if (errEl) errEl.textContent = "";
    const digits = renderSlots();
    if (digits.length === 6) form.requestSubmit();
  });
  input.addEventListener("focus", () => { syncPinViewport(); renderSlots(); });
  input.addEventListener("blur", () => renderSlots());
  input.addEventListener("paste", (ev) => {
    const pasted = normalizeDigits(ev.clipboardData?.getData("text") || "");
    if (!pasted) return;
    ev.preventDefault();
    input.value = pasted;
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  if (shell) {
    shell.addEventListener("click", () => {
      try { input.focus({ preventScroll: true }); } catch { try { input.focus(); } catch {} }
    });
  }

  form.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    if (!locked) return;
    const pin = normalizeDigits(input.value);
    if (pin.length !== 6) {
      if (errEl) errEl.textContent = t("৬ সংখ্যার পিন দিন।", "Enter your 6-digit PIN.");
      shake();
      return;
    }
    try {
      await api("wallet-pin-unlock", { pin });
      unlockUI();
    } catch (ex) {
      input.value = "";
      renderSlots();
      if (errEl) {
        errEl.textContent = ex.status === 429
          ? t("অনেকবার ভুল পিন দেওয়া হয়েছে। কিছুক্ষণ পর চেষ্টা করুন।", "Too many incorrect attempts. Please try again later.")
          : t("ভুল পিন। আবার চেষ্টা করুন।", "Incorrect PIN. Try again.");
      }
      shake();
      focusPin();
    }
  });

  if (bioBtn) {
    bioBtn.addEventListener("click", () => void attemptBiometricUnlock({ silentOnGestureBlock: false }));
  }

  if (logoutBtn) {
    logoutBtn.addEventListener("click", async () => {
      clearTabUnlocked();
      clearWalletTabState();
      await api("wallet-logout").catch(() => {});
      location.reload();
    });
  }

  onBioDetected(() => {
    syncBioButton();
    if (locked && !autoBioAttempted && canUseBio()) {
      autoBioAttempted = true;
      void attemptBiometricUnlock({ silentOnGestureBlock: true });
    }
  });
  void detectBiometricSupport();

  const lockWire = wireWalletLockLifecycle({
    lockRequest: () => fetch("/app/control", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-GP": "1" },
      body: JSON.stringify({ action: "wallet-pin-lock" }),
      credentials: "same-origin",
      cache: "no-store",
      keepalive: true,
    }).catch(() => {}),
    isBiometricActive: () => isBiometricPromptActive(),
    isSignedIn: () => signedIn,
  });

  window.addEventListener("gp-wallet-relock", () => {
    if (signedIn && hasPin) {
      autoBioAttempted = false;
      lockUI({ triggerAutoBio: true });
    }
  });

  if (!signedIn || !hasPin) {
    unlockUI();
    return;
  }

  void lockWire.entry.then(async (didLock) => {
    if (didLock) {
      lockUI({ triggerAutoBio: true });
      return;
    }
    // Internal navigation: confirm server session is actually unlocked; if server locked (423), lock immediately.
    try {
      const st = await api("wallet-state");
      if (st?.id) {
        uid = st.id;
        window.gpWalletUid = uid;
        passkeyCount = Number(st.passkeyCount || passkeyCount || 0);
        window.gpWalletPasskeyCount = passkeyCount;
      }
      unlockUI();
    } catch (ex) {
      if (ex.status === 401) {
        signedIn = false;
        body.dataset.walletSignedIn = "0";
        unlockUI();
      } else if (ex.status === 423) {
        if (typeof ex.passkeyCount === "number") passkeyCount = ex.passkeyCount;
        lockUI({ triggerAutoBio: true });
      }
    }
  });
}

if (typeof window !== "undefined") {
  initWalletHomeLock();
}
