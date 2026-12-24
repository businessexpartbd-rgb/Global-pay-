// Non-sensitive active tab/view/filter/draft/scroll persistence across lock/unlock & reload.
// Works identically for ALL 5 admin accounts (never hardcoded to any single admin) and ALL wallet users.
// STRICT SECURITY: Never stores passwords, PINs, OTPs, API keys, setup tokens, TrxIDs, secrets, or card data.

export const ADMIN_TAB_STATE_KEY = "gp_admin_tab_state:v1";
export const WALLET_TAB_STATE_KEY = "gp_wallet_tab_state:v1";

const SECRET_FIELD_RE = /pass|pin|otp|token|secret|key|trx|card|cvv|biometric|credential|code|auth|recovery/i;
const ALLOWED_WALLET_VIEWS = new Set(["home", "history", "offers", "profile", "send", "recharge", "payment"]);
const ALLOWED_HISTORY_FILTERS = new Set(["all", "deposit", "withdraw", "send", "recharge", "bill", "payment"]);

export function isSafeFieldMeta(meta = {}) {
  const type = String(meta.type || "text").toLowerCase();
  if (type === "password" || type === "hidden" || type === "file") return false;
  const name = String(meta.name || "");
  const id = String(meta.id || "");
  const ac = String(meta.autocomplete || "").toLowerCase();
  if (ac.includes("password") || ac.includes("one-time-code") || ac.includes("cc-")) return false;
  if (SECRET_FIELD_RE.test(name) || SECRET_FIELD_RE.test(id)) return false;
  return true;
}

export function sanitizeAdminState(raw = {}) {
  if (!raw || typeof raw !== "object") return null;
  const sectionId = typeof raw.sectionId === "string" && /^[a-z0-9_-]{2,64}$/i.test(raw.sectionId) ? raw.sectionId : "";
  const title = typeof raw.title === "string" ? raw.title.slice(0, 100) : "";
  const scrollTop = Number.isFinite(Number(raw.scrollTop)) ? Math.max(0, Math.min(100000, Math.round(Number(raw.scrollTop)))) : 0;
  const pageScrollY = Number.isFinite(Number(raw.pageScrollY)) ? Math.max(0, Math.min(100000, Math.round(Number(raw.pageScrollY)))) : 0;
  const filters = {};
  if (raw.filters && typeof raw.filters === "object") {
    for (const [k, v] of Object.entries(raw.filters)) {
      if (!isSafeFieldMeta({ name: k, id: k })) continue;
      if (typeof v === "string" || typeof v === "boolean") filters[k] = typeof v === "string" ? v.slice(0, 200) : v;
    }
  }
  const drafts = {};
  if (raw.drafts && typeof raw.drafts === "object") {
    for (const [k, v] of Object.entries(raw.drafts)) {
      if (!isSafeFieldMeta({ name: k, id: k })) continue;
      if (typeof v === "string" && v.length <= 2000) drafts[k] = v;
    }
  }
  return { sectionId, title, scrollTop, pageScrollY, filters, drafts, updatedAt: Date.now() };
}

export function adminTabStateKey(adminKey) {
  const k = String(adminKey || "").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 40);
  return k ? ADMIN_TAB_STATE_KEY + ":" + k : ADMIN_TAB_STATE_KEY;
}
function adminStore() {
  try { return typeof localStorage !== "undefined" ? localStorage : null; } catch { return null; }
}
export function saveAdminTabState(state, storage = adminStore(), adminKey = "") {
  if (!storage) return null;
  const clean = sanitizeAdminState(state);
  if (!clean) return null;
  try {
    storage.setItem(adminTabStateKey(adminKey), JSON.stringify(clean));
  } catch {}
  return clean;
}

export function loadAdminTabState(storage = adminStore(), hash = typeof location !== "undefined" ? location.hash : "", adminKey = "") {
  let parsed = null;
  if (storage) {
    try {
      const raw = storage.getItem(adminTabStateKey(adminKey));
      if (raw) parsed = sanitizeAdminState(JSON.parse(raw));
    } catch {}
  }
  if ((!parsed || !parsed.sectionId) && typeof hash === "string" && hash.startsWith("#sec=")) {
    const sec = decodeURIComponent(hash.slice(5)).trim();
    if (/^[a-z0-9_-]{2,64}$/i.test(sec)) {
      parsed = sanitizeAdminState({ ...(parsed || {}), sectionId: sec });
    }
  }
  return parsed;
}

export function clearAdminTabState(storage = adminStore(), adminKey = "") {
  try {
    if (!storage) return;
    storage.removeItem(ADMIN_TAB_STATE_KEY);
    if (adminKey) storage.removeItem(adminTabStateKey(adminKey));
    // Also drop every per-admin copy + the legacy unkeyed copy on explicit logout.
    const keys = [];
    for (let i = 0; i < (storage.length || 0); i++) { const k = storage.key(i); if (k && k.startsWith(ADMIN_TAB_STATE_KEY)) keys.push(k); }
    for (const k of keys) storage.removeItem(k);
    try { sessionStorage.removeItem(ADMIN_TAB_STATE_KEY); } catch {}
  } catch {}
}

export function setAdminHash(sectionId) {
  try {
    if (typeof location === "undefined" || typeof history === "undefined") return;
    // Never leak admin hash outside admin.globalpay.agency (or localhost in tests)
    if (location.hostname !== "admin.globalpay.agency" && location.hostname !== "localhost" && location.hostname !== "127.0.0.1") return;
    const nextHash = sectionId && /^[a-z0-9_-]{2,64}$/i.test(sectionId) ? "#sec=" + encodeURIComponent(sectionId) : "";
    if (location.hash !== nextHash) {
      history.replaceState(null, "", location.pathname + location.search + nextHash);
    }
  } catch {}
}

export function captureSafeFormDrafts(container) {
  const filters = {};
  const drafts = {};
  if (!container || typeof container.querySelectorAll !== "function") return { filters, drafts };
  for (const el of container.querySelectorAll("input, select, textarea")) {
    const key = el.id || el.name;
    if (!key || !isSafeFieldMeta({ type: el.type, name: el.name, id: el.id, autocomplete: el.autocomplete })) continue;
    if (el.tagName === "SELECT" || el.type === "search" || el.type === "checkbox") {
      filters[key] = el.type === "checkbox" ? Boolean(el.checked) : String(el.value || "").slice(0, 200);
    } else if (el.tagName === "TEXTAREA" || el.type === "text") {
      const val = String(el.value || "");
      if (val && val.length <= 2000) drafts[key] = val;
    }
  }
  return { filters, drafts };
}

export function applySafeFormDrafts(container, saved) {
  if (!container || !saved || typeof container.querySelectorAll !== "function") return;
  const { filters = {}, drafts = {} } = saved;
  for (const el of container.querySelectorAll("input, select, textarea")) {
    const key = el.id || el.name;
    if (!key || !isSafeFieldMeta({ type: el.type, name: el.name, id: el.id, autocomplete: el.autocomplete })) continue;
    if (Object.prototype.hasOwnProperty.call(filters, key)) {
      if (el.type === "checkbox") el.checked = Boolean(filters[key]);
      else el.value = String(filters[key] ?? "");
      el.dispatchEvent(new Event("input", { bubbles: true }));
      el.dispatchEvent(new Event("change", { bubbles: true }));
    } else if (Object.prototype.hasOwnProperty.call(drafts, key) && typeof drafts[key] === "string") {
      el.value = drafts[key];
      el.dispatchEvent(new Event("input", { bubbles: true }));
    }
  }
}

// --- Wallet non-sensitive view/tab persistence ---
export function sanitizeWalletState(raw = {}) {
  if (!raw || typeof raw !== "object") return null;
  const view = ALLOWED_WALLET_VIEWS.has(raw.view) ? raw.view : "home";
  const historyFilter = ALLOWED_HISTORY_FILTERS.has(raw.historyFilter) ? raw.historyFilter : "all";
  const settingsOpen = Boolean(raw.settingsOpen);
  const scrollY = Number.isFinite(Number(raw.scrollY)) ? Math.max(0, Math.min(100000, Math.round(Number(raw.scrollY)))) : 0;
  return { view, historyFilter, settingsOpen, scrollY, updatedAt: Date.now() };
}

export function saveWalletTabState(state, storage = typeof sessionStorage !== "undefined" ? sessionStorage : null) {
  if (!storage) return null;
  const clean = sanitizeWalletState(state);
  if (!clean) return null;
  try {
    storage.setItem(WALLET_TAB_STATE_KEY, JSON.stringify(clean));
  } catch {}
  return clean;
}

export function loadWalletTabState(storage = typeof sessionStorage !== "undefined" ? sessionStorage : null) {
  if (!storage) return null;
  try {
    const raw = storage.getItem(WALLET_TAB_STATE_KEY);
    if (!raw) return null;
    return sanitizeWalletState(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function clearWalletTabState(storage = typeof sessionStorage !== "undefined" ? sessionStorage : null) {
  try { storage?.removeItem(WALLET_TAB_STATE_KEY); } catch {}
}
