// Fail-closed PIN lock boot gate (runs synchronously in <head> before first paint).
// Ensures authenticated wallet pages NEVER flash unlocked on cold open, reload,
// Home Screen PWA launch, background return, or bfcache restore.
(function () {
  var STAY_KEY = "gp_wallet_stay";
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

  window.__gpBootStayNav = stayOk;
  if (stayOk) {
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
    html.classList.remove("gp-stay-nav");
    html.classList.add("gp-force-locked");
    var ov = document.getElementById("pin-lock-overlay");
    if (ov) ov.hidden = false;
    try { window.dispatchEvent(new CustomEvent("gp-wallet-relock")); } catch (e) {}
  }

  var wasHidden = false;
  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState === "hidden") {
      if (!window.__gpBiometricPromptActive && !window.__gpInternalNavActive) {
        wasHidden = true;
        try { sessionStorage.removeItem(STAY_KEY); } catch (e) {}
      }
    } else if (wasHidden) {
      wasHidden = false;
      forceLockNow();
    }
  });

  window.addEventListener("pageshow", function (ev) {
    if (ev && ev.persisted) forceLockNow();
  });
})();
