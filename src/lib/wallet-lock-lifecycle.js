// Wallet open/exit PIN lock lifecycle.
// - Fresh entry (cold load, reload, new tab, returning after leaving/backgrounding) locks
//   the wallet server-side first, so the PIN unlock screen shows right at the start.
// - Internal navigation between wallet pages keeps the unlocked state (one-time timestamped flag).
// - The native biometric OS prompt (which briefly hides the tab) never locks.
// - pagehide / visibilitychange->hidden locks, unless it was internal navigation or biometric.

export const STAY_KEY = "gp_wallet_stay";
export const STAY_MAX_MS = 4000;
const WALLET_PATHS = [/^\/$/, /^\/app\/?$/, /^\/app\/wallet\/?$/];

export function isWalletPath(pathname) {
  return WALLET_PATHS.some((re) => re.test(pathname));
}

export function createLockLifecycle(env) {
  const { storage, lockServer, isBiometricActive, isSignedIn, now = () => Date.now(), bootStayNav = false } = env;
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
  const setStay = () => { try { storage.setItem(STAY_KEY, String(now())); } catch {} };
  const clearStay = () => { try { storage.removeItem(STAY_KEY); } catch {} };

  // Call once, before the first wallet-state request. Returns true if the wallet was locked.
  async function onEntry({ navigationType } = {}) {
    const stay = takeStay();
    const reload = navigationType === "reload";
    if (stay && !reload) return false;
    await lockServer("entry");
    return true;
  }

  function markInternalNav(href, base) {
    try {
      const u = new URL(href, base);
      if (u.origin !== new URL(base).origin || !isWalletPath(u.pathname)) return false;
      internalNav = true;
      if (typeof window !== "undefined") window.__gpInternalNavActive = true;
      setStay();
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
    if (internalNav) return "internal";
    if (isBiometricActive()) return "biometric";
    if (isSignedIn && !isSignedIn()) { clearStay(); return "signed_out"; }
    clearStay();
    if (lockedForExit) return "already";
    lockedForExit = true;
    await lockServer(reason);
    return "locked";
  }

  function onReturnVisible() {
    const wasLocked = lockedForExit;
    lockedForExit = false;
    return wasLocked;
  }

  return { onEntry, markInternalNav, onLeave, onReturnVisible, isInternalNav: () => internalNav };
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
  });
  if (typeof window !== "undefined") window.__gpBootStayNav = false;
  installInternalNavTracking(lifecycle);
  let navType = "navigate";
  try { navType = performance.getEntriesByType("navigation")[0]?.type || "navigate"; } catch {}
  const entry = lifecycle.onEntry({ navigationType: navType });
  const leave = (reason) => { void lifecycle.onLeave(reason); };
  window.addEventListener("pagehide", () => leave("pagehide"));
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") leave("hidden");
    else if (lifecycle.onReturnVisible()) {
      window.dispatchEvent(new CustomEvent("gp-wallet-relock"));
    }
  });
  window.addEventListener("pageshow", (e) => {
    lifecycle.onReturnVisible();
    if (e.persisted) {
      void lifecycle.onEntry({ navigationType: "back_forward" }).then((locked) => {
        if (locked) window.dispatchEvent(new CustomEvent("gp-wallet-relock"));
      });
    }
  });
  return { lifecycle, entry };
}
