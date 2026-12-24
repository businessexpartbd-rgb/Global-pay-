// Fail-closed PIN lock boot gate (runs synchronously in <head> before first paint).
// Ensures authenticated wallet pages NEVER flash unlocked on cold open, new tab,
// Home Screen PWA launch, background return, or bfcache restore.
// Exception: a same-tab RELOAD of an already-unlocked tab (gp_wallet_unlocked_tab === "1")
// stays unlocked; if the server later answers 423 pin_locked the client shows the lock.
(function () {
  var STAY_KEY = "gp_wallet_stay";
  var UNLOCKED_TAB_KEY = "gp_wallet_unlocked_tab";
  var STAY_MAX_MS = 4000;
  var html = document.documentElement;
  var navType = "navigate";
  try {
    var nav = performance.getEntriesByType && performance.getEntriesByType("navigation")[0];
    if (nav && nav.type) navType = nav.type;
  } catch (e) {}

  var stayOk = false;
  try {
    var raw = sessionStorage.getItem(STAY_KEY);
    sessionStorage.removeItem(STAY_KEY);
    if (raw && navType !== "reload") {
      if (raw === "1") {
        stayOk = true;
      } else {
        var ts = Number(raw);
        if (Number.isFinite(ts) && ts > 0 && Math.abs(Date.now() - ts) <= STAY_MAX_MS) {
          stayOk = true;
        }
      }
    }
  } catch (e) {}

  var reloadStay = false;
  try {
    reloadStay = navType === "reload" && sessionStorage.getItem(UNLOCKED_TAB_KEY) === "1";
  } catch (e) {}

  window.__gpBootStayNav = stayOk;
  window.__gpBootReloadStay = reloadStay;
  if (stayOk || reloadStay) {
    html.classList.add("gp-stay-nav");
    html.classList.remove("gp-force-locked");
  } else {
    html.classList.remove("gp-stay-nav");
    html.classList.add("gp-force-locked");
  }

  function forceLockNow() {
    if (window.__gpBiometricPromptActive) return;
    if (window.__gpInternalNavActive) return;
    var b = document.body;
    if (!b || b.dataset.walletSignedIn !== "1") return;
    if (b.dataset.walletHasPin === "0") return;
    try { sessionStorage.removeItem(UNLOCKED_TAB_KEY); } catch (e) {}
    html.classList.remove("gp-stay-nav");
    html.classList.add("gp-force-locked");
    var ov = document.getElementById("pin-lock-overlay");
    if (ov) ov.hidden = false;
    try { window.dispatchEvent(new CustomEvent("gp-wallet-relock")); } catch (e) {}
  }

  var unloading = false;
  var wasHidden = false;
  var bgTimer = null;
  window.addEventListener("beforeunload", function () {
    unloading = true;
    if (bgTimer) { clearTimeout(bgTimer); bgTimer = null; }
  });
  window.addEventListener("pageshow", function (ev) {
    unloading = false;
    if (ev && ev.persisted) forceLockNow();
  });
  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState === "hidden") {
      if (unloading) return;
      if (!window.__gpBiometricPromptActive && !window.__gpInternalNavActive) {
        wasHidden = true;
        try { sessionStorage.removeItem(STAY_KEY); } catch (e) {}
        if (bgTimer) clearTimeout(bgTimer);
        bgTimer = setTimeout(function () {
          bgTimer = null;
          if (unloading) { wasHidden = false; return; }
          try { sessionStorage.removeItem(UNLOCKED_TAB_KEY); } catch (e) {}
        }, 350);
      }
    } else if (wasHidden) {
      wasHidden = false;
      if (bgTimer) { clearTimeout(bgTimer); bgTimer = null; }
      if (!unloading) forceLockNow();
    }
  });
})();
