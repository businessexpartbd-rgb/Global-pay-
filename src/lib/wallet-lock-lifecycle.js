// Wallet open/exit PIN lock lifecycle.
// - Fresh entry (cold load, new tab, reopened shortcut, returning after leaving/backgrounding) locks
//   the wallet server-side first, so the PIN unlock screen shows right at the start.
// - A same-tab RELOAD of an already-unlocked tab (gp_wallet_unlocked_tab === "1") stays unlocked,
//   provided the server session is still inside its unlock window (423 pin_locked re-locks).
// - Internal navigation between wallet pages keeps the unlocked state (one-time timestamped flag).
// - The native biometric OS prompt (which briefly hides the tab) never locks.
// - Backgrounding (visibilitychange->hidden without unload) locks; pagehide locks only for non-reload exits.

export const STAY_KEY = "gp_wallet_stay";
export const STAY_MAX_MS = 4000;
export const UNLOCKED_TAB_KEY = "gp_wallet_unlocked_tab";
export const INAPP_KEY = "gp_wallet_inapp_nav";
export const INAPP_MAX_MS = 15000;
const WALLET_PATHS = [/^\/$/, /^\/app\/?$/, /^\/app\/wallet\/?$/];

export function isWalletPath(pathname) {
  return WALLET_PATHS.some((re) => re.test(pathname));
}

function store() {
  try { return typeof sessionStorage !== "undefined" ? sessionStorage : null; } catch { return null; }
}
export function markTabUnlocked(s = store()) {
  try { s?.setItem(UNLOCKED_TAB_KEY, "1"); } catch {}
}
export function clearTabUnlocked(s = store()) {
  try { s?.removeItem(UNLOCKED_TAB_KEY); } catch {}
}
export function isTabUnlocked(s = store()) {
  try { return s?.getItem(UNLOCKED_TAB_KEY) === "1"; } catch { return false; }
}

export function createLockLifecycle(env) {
  const { storage, lockServer, isBiometricActive, isSignedIn, now = () => Date.now(), bootStayNav = false, bootReloadStay = false, bootInAppStay = false } = env;
  let internalNav = false;
  let lockedForExit = false;
  let bootConsumed = false;

  const takeStay = () => {
    if (!bootConsumed && bootStayNav) {
      bootConsumed = true;
      try { storage.removeItem(STAY_KEY); } catch {}
      return true;
    }
    bootConsumed = true;
    try {
      const raw = storage.getItem(STAY_KEY);
      storage.removeItem(STAY_KEY);
      if (!raw) return false;
      if (raw === "1") return true;
      const ts = Number(raw);
      return Number.isFinite(ts) && ts > 0 && Math.abs(now() - ts) <= STAY_MAX_MS;
    } catch { return false; }
  };
  const takeInApp = () => {
    try {
      const raw = storage.getItem(INAPP_KEY);
      storage.removeItem(INAPP_KEY);
      const ts = Number(raw);
      return Boolean(raw) && Number.isFinite(ts) && ts > 0 && Math.abs(now() - ts) <= INAPP_MAX_MS;
    } catch { return false; }
  };
  const inAppPending = () => {
    try {
      const ts = Number(storage.getItem(INAPP_KEY));
      return isTabUnlocked(storage) && ts > 0 && Math.abs(now() - ts) <= INAPP_MAX_MS;
    } catch { return false; }
  };
  const setStay = () => { try { storage.setItem(STAY_KEY, String(now())); } catch {} };
  const clearStay = () => { try { storage.removeItem(STAY_KEY); } catch {} };
  const unlockedTab = () => isTabUnlocked(storage) || Boolean(bootReloadStay);

  // Call once, before the first wallet-state request. Returns true if the wallet was locked.
  async function onEntry({ navigationType } = {}) {
    const stay = takeStay();
    const reload = navigationType === "reload";
    if (stay && !reload) return false;
    // Same-origin in-app wallet navigation marked by the previous page (short-lived flag),
    // while this tab is still unlocked: stay unlocked. Server 423 pin_locked still re-locks.
    if (!reload && bootInAppStay && isTabUnlocked(storage)) { takeInApp(); return false; }
    if (!reload && isTabUnlocked(storage) && takeInApp()) return false;
    // Same-tab reload while this tab was unlocked: keep unlocked (server 423 still re-locks).
    if (reload && unlockedTab()) return false;
    await lockServer("entry");
    clearTabUnlocked(storage);
    return true;
  }

  function markInternalNav(href, base) {
    try {
      const u = new URL(href, base);
      if (u.origin !== new URL(base).origin || !isWalletPath(u.pathname)) return false;
      internalNav = true;
      if (typeof window !== "undefined") window.__gpInternalNavActive = true;
      setStay();
      try { if (isTabUnlocked(storage)) storage.setItem(INAPP_KEY, String(now())); } catch {}
      setTimeout(() => {
        if (typeof document === "undefined" || document.visibilityState !== "hidden") {
          internalNav = false;
          if (typeof window !== "undefined") window.__gpInternalNavActive = false;
          clearStay();
        }
      }, STAY_MAX_MS);
      return true;
    } catch { return false; }
  }

  async function onLeave(reason) {
    if (internalNav || inAppPending()) return "internal";
    if (isBiometricActive()) return "biometric";
    if (isSignedIn && !isSignedIn()) { clearStay(); return "signed_out"; }
    clearStay();
    if (lockedForExit) return "already";
    lockedForExit = true;
    clearTabUnlocked(storage);
    await lockServer(reason);
    return "locked";
  }

  // pagehide that belongs to a same-tab reload/unload: keep the unlocked-tab flag, no server lock.
  function onUnloadForReload() {
    if (internalNav || inAppPending()) return "internal";
    return "reload_or_unload";
  }

  function onReturnVisible() {
    const wasLocked = lockedForExit;
    lockedForExit = false;
    return wasLocked;
  }

  return { onEntry, markInternalNav, onLeave, onUnloadForReload, onReturnVisible, isInternalNav: () => internalNav };
}

// Mark internal wallet navigations triggered from script (location.assign/replace).
export function installInternalNavTracking(lifecycle, win = window) {
  try {
    const proto = win.Location && win.Location.prototype;
    if (!proto || proto.__gpNavTracked) return;
    for (const name of ["assign", "replace"]) {
      const orig = proto[name];
      if (typeof orig !== "function") continue;
      Object.defineProperty(proto, name, {
        configurable: true,
        writable: true,
        value: function (url) { try { lifecycle.markInternalNav(String(url), win.location.href); } catch {} return orig.call(this, url); },
      });
    }
    proto.__gpNavTracked = true;
  } catch {}
  win.document.addEventListener("click", (ev) => {
    const a = ev.target && ev.target.closest ? ev.target.closest("a[href]") : null;
    if (!a || a.target === "_blank" || a.hasAttribute("download")) return;
    lifecycle.markInternalNav(a.href, win.location.href);
  }, true);
}

// Wires lifecycle to a page. lockRequest(reason) performs the server lock.
export function wireWalletLockLifecycle({ lockRequest, isBiometricActive, isSignedIn }) {
  const lifecycle = createLockLifecycle({
    storage: sessionStorage,
    lockServer: (reason) => lockRequest(reason),
    isBiometricActive,
    isSignedIn,
    bootStayNav: typeof window !== "undefined" && Boolean(window.__gpBootStayNav),
    bootReloadStay: typeof window !== "undefined" && Boolean(window.__gpBootReloadStay),
    bootInAppStay: typeof window !== "undefined" && Boolean(window.__gpBootInAppStay),
  });
  if (typeof window !== "undefined") { window.__gpBootStayNav = false; }
  installInternalNavTracking(lifecycle);
  let navType = "navigate";
  try { navType = performance.getEntriesByType("navigation")[0]?.type || "navigate"; } catch {}
  const entry = lifecycle.onEntry({ navigationType: navType });

  // beforeunload marks a same-tab reload/close so the hidden/pagehide that follows is not
  // mistaken for backgrounding. Backgrounding / app switch never fires beforeunload.
  let unloading = false;
  let bgTimer = null;
  window.addEventListener("beforeunload", () => {
    unloading = true;
    if (bgTimer) { clearTimeout(bgTimer); bgTimer = null; }
  });
  window.addEventListener("pageshow", (e) => {
    unloading = false;
    lifecycle.onReturnVisible();
    if (e.persisted) {
      if (typeof window !== "undefined" && window.__gpBfStay) { window.__gpBfStay = false; return; }
      void lifecycle.onEntry({ navigationType: "back_forward" }).then((locked) => {
        if (locked) window.dispatchEvent(new CustomEvent("gp-wallet-relock"));
      });
    }
  });
  window.addEventListener("pagehide", (e) => {
    if (e && e.persisted) { void lifecycle.onLeave("pagehide"); return; }
    if (unloading) { lifecycle.onUnloadForReload(); return; }
    void lifecycle.onLeave("pagehide");
  });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") {
      if (unloading) return;
      if (bgTimer) clearTimeout(bgTimer);
      // Small grace window: on some browsers the reload's hidden event can precede beforeunload.
      bgTimer = setTimeout(() => {
        bgTimer = null;
        if (unloading) return;
        void lifecycle.onLeave("hidden");
      }, 350);
    } else {
      if (bgTimer) { clearTimeout(bgTimer); bgTimer = null; }
      if (lifecycle.onReturnVisible()) {
        window.dispatchEvent(new CustomEvent("gp-wallet-relock"));
      }
    }
  });
  return { lifecycle, entry };
}
