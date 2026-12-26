// Fail-closed PIN lock boot gate (runs synchronously in <head> before first paint).
// Ensures authenticated wallet pages NEVER flash unlocked on cold open, new tab,
// Home Screen PWA launch, background return, or bfcache restore.
// Exceptions (tab already unlocked: gp_wallet_unlocked_tab === "1"):
//  - a same-tab RELOAD stays unlocked;
//  - same-origin in-app navigation between wallet pages (/, /app/, /app/wallet/...) stays unlocked
//    when the previous wallet page marked the navigation (gp_wallet_inapp_nav, short-lived).
//    (Referrer-Policy is no-referrer, so document.referrer cannot be used.)
// If the server later answers 423 pin_locked the client shows the lock.
(function () {
  var STAY_KEY = "gp_wallet_stay";
  var UNLOCKED_TAB_KEY = "gp_wallet_unlocked_tab";
  var INAPP_KEY = "gp_wallet_inapp_nav";
  var STAY_MAX_MS = 4000;
  var INAPP_MAX_MS = 15000;
  var html = document.documentElement;
  var navType = "navigate";
  try {
    var nav = performance.getEntriesByType && performance.getEntriesByType("navigation")[0];
    if (nav && nav.type) navType = nav.type;
  } catch (e) {}

  function tabUnlocked() {
    try { return sessionStorage.getItem(UNLOCKED_TAB_KEY) === "1"; } catch (e) { return false; }
  }
  function fresh(raw, max) {
    var ts = Number(raw);
    return !!raw && Number.isFinite(ts) && ts > 0 && Math.abs(Date.now() - ts) <= max;
  }
  function inAppNavPending() {
    try { return tabUnlocked() && fresh(sessionStorage.getItem(INAPP_KEY), INAPP_MAX_MS); } catch (e) { return false; }
  }

  var stayOk = false;
  try {
    var raw = sessionStorage.getItem(STAY_KEY);
    sessionStorage.removeItem(STAY_KEY);
    if (raw && navType !== "reload") {
      if (raw === "1") stayOk = true;
      else stayOk = fresh(raw, STAY_MAX_MS);
    }
  } catch (e) {}

  var inAppStay = false;
  try {
    var inRaw = sessionStorage.getItem(INAPP_KEY);
    sessionStorage.removeItem(INAPP_KEY);
    inAppStay = navType !== "reload" && tabUnlocked() && fresh(inRaw, INAPP_MAX_MS);
  } catch (e) {}

  var reloadStay = false;
  try {
    reloadStay = navType === "reload" && tabUnlocked();
  } catch (e) {}

  window.__gpBootStayNav = stayOk || inAppStay;
  window.__gpBootReloadStay = reloadStay;
  window.__gpBootInAppStay = inAppStay;
  if (stayOk || inAppStay || reloadStay) {
    html.classList.add("gp-stay-nav");
    html.classList.remove("gp-force-locked");
  } else {
    html.classList.remove("gp-stay-nav");
    html.classList.add("gp-force-locked");
  }

  // ---- Mark same-origin in-app wallet navigations before the page unloads ----
  function isWalletPath(p) { return p === "/" || /^\/app\/?$/.test(p) || /^\/app\/wallet\/?$/.test(p); }
  function markInApp(href) {
    try {
      var u = new URL(href, location.href);
      if (u.origin !== location.origin || !isWalletPath(u.pathname)) return;
      if (!tabUnlocked()) return;
      sessionStorage.setItem(INAPP_KEY, String(Date.now()));
      sessionStorage.setItem(STAY_KEY, String(Date.now()));
      window.__gpInternalNavActive = true;
    } catch (e) {}
  }
  window.__gpMarkInAppNav = markInApp;
  try {
    // Chrome exposes assign/replace/href on the location instance itself; other engines on Location.prototype.
    var targets = [window.location];
    if (window.Location && window.Location.prototype) targets.push(window.Location.prototype);
    targets.forEach(function (proto) {
      if (!proto || proto.__gpBootNavTracked) return;
      ["assign", "replace"].forEach(function (name) {
        var orig = proto[name];
        if (typeof orig !== "function") return;
        try { Object.defineProperty(proto, name, { configurable: true, writable: true, value: function (url) { markInApp(String(url)); return orig.call(this, url); } }); } catch (e) {}
      });
      var hd = Object.getOwnPropertyDescriptor(proto, "href");
      if (hd && hd.set && hd.get && hd.configurable) {
        try { Object.defineProperty(proto, "href", { configurable: true, enumerable: hd.enumerable, get: function () { return hd.get.call(this); }, set: function (v) { markInApp(String(v)); return hd.set.call(this, v); } }); } catch (e) {}
      }
      try { proto.__gpBootNavTracked = true; } catch (e) {}
    });
  } catch (e) {}
  // location.assign/replace/href are non-configurable in Chrome, so also watch the Navigation API,
  // which reports script navigations (assign/replace/href) and back/forward with their destination.
  try {
    if (window.navigation && window.navigation.addEventListener) {
      window.navigation.addEventListener("navigate", function (ev) {
        try { if (ev && ev.destination && ev.destination.url) markInApp(ev.destination.url); } catch (e) {}
      });
    }
  } catch (e) {}
  document.addEventListener("click", function (ev) {
    var a = ev.target && ev.target.closest ? ev.target.closest("a[href]") : null;
    if (!a || a.target === "_blank" || a.hasAttribute("download")) return;
    markInApp(a.href);
  }, true);
  document.addEventListener("submit", function (ev) {
    var f = ev.target;
    if (f && f.action && (!f.method || f.method.toLowerCase() === "get")) markInApp(f.action);
  }, true);

  function forceLockNow() {
    if (window.__gpBiometricPromptActive) return;
    if (window.__gpInternalNavActive) return;
    var b = document.body;
    if (!b || b.dataset.walletSignedIn !== "1") return;
    if (b.dataset.walletHasPin === "0") return;
    try { sessionStorage.removeItem(UNLOCKED_TAB_KEY); sessionStorage.removeItem(INAPP_KEY); } catch (e) {}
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
    if (ev && ev.persisted) {
      // bfcache restore: stay unlocked only when returning from an in-app wallet navigation.
      var ok = false;
      try {
        var r = sessionStorage.getItem(INAPP_KEY);
        sessionStorage.removeItem(INAPP_KEY);
        ok = tabUnlocked() && fresh(r, INAPP_MAX_MS);
      } catch (e) {}
      window.__gpInternalNavActive = false;
      window.__gpBfStay = ok;
      if (!ok) forceLockNow();
    }
  });
  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState === "hidden") {
      if (unloading || inAppNavPending()) return;
      if (!window.__gpBiometricPromptActive && !window.__gpInternalNavActive) {
        wasHidden = true;
        try { sessionStorage.removeItem(STAY_KEY); } catch (e) {}
        if (bgTimer) clearTimeout(bgTimer);
        bgTimer = setTimeout(function () {
          bgTimer = null;
          if (unloading || inAppNavPending()) { wasHidden = false; return; }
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

// GB-48: the lock keypad answers taps from the very first paint, before the
// dashboard modules finish loading. Taps are written straight into the PIN input;
// once the module wires the keypad (overlay.__gpKeypadWired) this handler steps aside.
// If all 6 digits were typed early, __gpEarlyPinComplete lets the module submit them.
(function () {
  var BN = "০১২৩৪৫৬৭৮৯";
  function norm(v) {
    return String(v || "").replace(/[০-৯]/g, function (d) { return String(BN.indexOf(d)); }).replace(/\D/g, "").slice(0, 6);
  }
  function overlayOf(node) {
    var ov = document.getElementById("pin-lock-overlay");
    if (!ov || ov.__gpKeypadWired || ov.hidden) return null;
    if (getComputedStyle(ov).display === "none") return null;
    return node && ov.contains(node) ? ov : null;
  }
  function paint(ov, input) {
    var digits = norm(input.value);
    if (input.value !== digits) input.value = digits;
    var slots = ov.querySelectorAll("[data-pin-slot]");
    for (var i = 0; i < slots.length; i++) {
      slots[i].classList.toggle("is-filled", i < digits.length);
      slots[i].classList.toggle("is-active", digits.length < 6 && i === digits.length);
    }
    var back = ov.querySelector('[data-lock-key="back"]');
    if (back) back.classList.toggle("is-idle", digits.length === 0);
    if (digits.length === 6) window.__gpEarlyPinComplete = true;
    return digits;
  }
  function press(ov, key) {
    var input = ov.querySelector("#pin-unlock-input");
    if (!input) return;
    var cur = norm(input.value);
    if (key === "back") input.value = cur.slice(0, -1);
    else if (/^[0-9]$/.test(key) && cur.length < 6) input.value = cur + key;
    else return;
    window.__gpEarlyPinTyped = true;
    paint(ov, input);
  }
  document.addEventListener("pointerdown", function (ev) {
    var btn = ev.target && ev.target.closest ? ev.target.closest("[data-lock-key]") : null;
    if (!btn) return;
    var ov = overlayOf(btn);
    if (!ov) return;
    ev.preventDefault();
    press(ov, btn.dataset.lockKey);
  }, true);
  document.addEventListener("keydown", function (ev) {
    var ov = document.getElementById("pin-lock-overlay");
    if (!ov || ov.__gpKeypadWired || ov.hidden || getComputedStyle(ov).display === "none") return;
    var upgrade = ov.querySelector("#pin-upgrade-fields");
    if (upgrade && !upgrade.hidden) return;
    var k = ev.key;
    if (/^[0-9]$/.test(k)) { ev.preventDefault(); press(ov, k); }
    else if (/^[০-৯]$/.test(k)) { ev.preventDefault(); press(ov, String(BN.indexOf(k))); }
    else if (k === "Backspace") { ev.preventDefault(); press(ov, "back"); }
  }, true);
})();
