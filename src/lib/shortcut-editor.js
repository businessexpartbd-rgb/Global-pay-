// GB-42: homepage shortcut & service reorder editor ("শর্টকাট সাজান").
// - Pinned top 4 "হোমপেজের শর্টকাট" strip (numbered ১–৪) + full services order list.
// - Long-press (~220ms) or grab-handle / mouse drag to reorder; normal scrolling stays free.
// - One-tap ↑ / ↓ / × / + controls; subtle "ডিফল্ট রিসেট".
// - Persisted in localStorage keyed per user id (instant load, no flicker). Pure DOM + textContent.

export const DEFAULT_PINNED = ["mobile", "bill", "users", "history"];
const BN = "০১২৩৪৫৬৭৮৯";
export const bnNum = (n) => String(n).replace(/\d/g, (d) => BN[+d]);

export function shortcutKey(uid) {
  return "gp.shortcuts.v2:" + (uid && /^[A-Za-z0-9_-]{1,80}$/.test(uid) ? uid : "guest");
}

export function moveItem(arr, from, to) {
  const a = [...arr];
  if (from < 0 || from >= a.length) return a;
  const [x] = a.splice(from, 1);
  a.splice(Math.max(0, Math.min(to, a.length)), 0, x);
  return a;
}

export function sanitizePrefs(raw, allIds, legacyQuick) {
  const known = new Set(allIds);
  const clean = (list) => (Array.isArray(list) ? list.filter((k) => typeof k === "string" && known.has(k)) : []);
  let pinned = [...new Set(clean(raw?.pinned))];
  if (pinned.length !== 4) {
    const legacy = [...new Set(clean(legacyQuick))];
    pinned = legacy.length === 4 ? legacy : DEFAULT_PINNED.filter((k) => known.has(k));
  }
  for (const k of DEFAULT_PINNED.concat(allIds)) if (pinned.length < 4 && !pinned.includes(k)) pinned.push(k);
  let order = [...new Set(clean(raw?.order))];
  for (const k of allIds) if (!order.includes(k)) order.push(k);
  return { pinned: pinned.slice(0, 4), order };
}

export function loadPrefs(storage, uid, allIds) {
  let raw = null, legacy = null;
  try { raw = JSON.parse(storage.getItem(shortcutKey(uid))); } catch {}
  if (!uid) { try { legacy = JSON.parse(storage.getItem("gp.quick")); } catch {} }
  return sanitizePrefs(raw, allIds, legacy);
}

export function savePrefs(storage, uid, prefs) {
  try {
    storage.setItem(shortcutKey(uid), JSON.stringify({ pinned: prefs.pinned, order: prefs.order }));
    storage.setItem("gp.quick", JSON.stringify(prefs.pinned));
  } catch {}
}

export function clearPrefs(storage, uid) {
  try { storage.removeItem(shortcutKey(uid)); storage.removeItem("gp.quick"); } catch {}
}

// Apply saved order to the homepage: pinned shortcut row + full services grid.
export function applyPrefsToHome(prefs) {
  const quick = document.getElementById("quick");
  if (quick) {
    for (const id of prefs.pinned) {
      const el = [...quick.children].find((c) => c.dataset.open === id);
      if (el) quick.appendChild(el);
    }
    for (const el of quick.children) el.hidden = !prefs.pinned.includes(el.dataset.open);
  }
  const grid = document.querySelector("#services > .grid:not(.wallet-home-service-preview)");
  if (grid) {
    for (const id of prefs.order) {
      const el = [...grid.children].find((c) => c.dataset.open === id);
      if (el) grid.appendChild(el);
    }
    const expanded = document.getElementById("more")?.getAttribute("aria-expanded") === "true";
    [...grid.children].forEach((el, i) => (el.hidden = i >= 8 && !expanded));
  }
}

export function wireShortcutEditor({ t, en, sheet }) {
  const servicesGrid = document.querySelector("#services > .grid:not(.wallet-home-service-preview)");
  const list = document.getElementById("list");
  if (!sheet || !servicesGrid || !list) return null;
  const allIds = [...servicesGrid.children].map((c) => c.dataset.open).filter(Boolean);
  const uid = () => document.body.dataset.walletUid || "";
  const labelText = (b) => { const c = b.cloneNode(true); c.querySelectorAll("i,svg,[data-wallet-notice-badge]").forEach((n) => n.remove()); return c.textContent.trim(); };
  const meta = new Map();
  for (const b of list.children) {
    if (b.dataset.open) meta.set(b.dataset.open, { name: labelText(b), icon: b.querySelector("i")?.cloneNode(true) || null });
  }
  for (const b of servicesGrid.children) {
    if (b.dataset.open && !meta.has(b.dataset.open)) meta.set(b.dataset.open, { name: labelText(b), icon: b.querySelector("i")?.cloneNode(true) || null });
  }
  let prefs = loadPrefs(localStorage, uid(), allIds);
  applyPrefsToHome(prefs);

  // Build editor container inside the sheet (hidden unless edit mode).
  const root = document.createElement("div");
  root.id = "sc-editor";
  root.className = "sc-editor";
  root.hidden = true;
  const hint = document.createElement("p");
  hint.className = "sc-hint";
  hint.textContent = t(
    "চেপে ধরে টেনে সাজান, অথবা ↑ ↓ × + চাপুন। প্রথম ৪টি হোমপেজের শর্টকাট।",
    "Press and hold to drag, or tap ↑ ↓ × +. The first 4 are your homepage shortcuts.",
  );
  const pinTitle = document.createElement("h3");
  pinTitle.className = "sc-section-title";
  pinTitle.textContent = t("হোমপেজের শর্টকাট (১–৪)", "Homepage shortcuts (1–4)");
  const pinStrip = document.createElement("div");
  pinStrip.className = "sc-pin-strip";
  pinStrip.setAttribute("data-sc-zone", "pinned");
  const allTitle = document.createElement("h3");
  allTitle.className = "sc-section-title";
  allTitle.textContent = t("সব সেবার ক্রম", "All services order");
  const orderList = document.createElement("div");
  orderList.className = "sc-order-list";
  orderList.setAttribute("data-sc-zone", "order");
  const status = document.createElement("p");
  status.className = "sc-status";
  status.setAttribute("role", "status");
  root.append(hint, pinTitle, pinStrip, allTitle, orderList, status);
  list.after(root);

  const resetBtn = document.createElement("button");
  resetBtn.type = "button";
  resetBtn.id = "sc-reset";
  resetBtn.className = "sc-reset";
  resetBtn.textContent = t("ডিফল্ট রিসেট", "Reset default");
  const ok = document.getElementById("gp-dialog-ok");
  ok.before(resetBtn);

  let draft = null;
  let selectedSlot = null;

  const el = (tag, text, cls) => {
    const n = document.createElement(tag);
    if (text != null) n.textContent = text;
    if (cls) n.className = cls;
    return n;
  };
  const label = (id) => meta.get(id)?.name || id;
  const num = (n) => (en ? String(n) : bnNum(n));

  function iconBtn(text, aria, cls, fn, disabled = false) {
    const b = el("button", text, "sc-ctl " + cls);
    b.type = "button";
    b.setAttribute("aria-label", aria);
    b.disabled = disabled;
    b.addEventListener("click", (e) => { e.stopPropagation(); fn(); });
    return b;
  }

  function makeItem(id, zone, index) {
    const item = el("div", null, "sc-item" + (zone === "pinned" ? " sc-pin-item" : ""));
    item.dataset.scId = id;
    item.dataset.scZone = zone;
    item.dataset.scIndex = String(index);
    const handle = el("span", "≡", "sc-handle");
    handle.setAttribute("aria-hidden", "true");
    handle.dataset.scHandle = "1";
    const icon = meta.get(id)?.icon ? meta.get(id).icon.cloneNode(true) : el("i");
    if (zone === "pinned") {
      const badge = el("span", num(index + 1), "sc-num");
      item.append(badge, icon, el("span", label(id), "sc-name"));
      const row = el("div", null, "sc-ctls");
      row.append(
        iconBtn("↑", t("আগে সরান", "Move earlier"), "sc-up", () => { draft.pinned = moveItem(draft.pinned, index, index - 1); render(); }, index === 0),
        iconBtn("↓", t("পরে সরান", "Move later"), "sc-down", () => { draft.pinned = moveItem(draft.pinned, index, index + 1); render(); }, index === draft.pinned.length - 1),
      );
      item.append(handle, row);
      item.classList.toggle("is-selected", selectedSlot === index);
      item.addEventListener("click", () => { selectedSlot = selectedSlot === index ? null : index; render(); });
    } else {
      const pinnedAt = draft.pinned.indexOf(id);
      if (pinnedAt >= 0) item.append(el("span", num(pinnedAt + 1), "sc-num sc-num-inline"));
      item.append(handle, icon, el("span", label(id), "sc-name"));
      const row = el("div", null, "sc-ctls");
      row.append(
        iconBtn("↑", t("উপরে সরান", "Move up"), "sc-up", () => { draft.order = moveItem(draft.order, index, index - 1); render(); }, index === 0),
        iconBtn("↓", t("নিচে সরান", "Move down"), "sc-down", () => { draft.order = moveItem(draft.order, index, index + 1); render(); }, index === draft.order.length - 1),
      );
      if (pinnedAt >= 0) {
        row.append(iconBtn("×", t("শর্টকাট থেকে সরান", "Remove from shortcuts"), "sc-remove", () => unpin(id)));
      } else {
        row.append(iconBtn("+", t("শর্টকাটে যোগ করুন", "Add to shortcuts"), "sc-add", () => pin(id)));
      }
      item.append(row);
    }
    return item;
  }

  function pin(id) {
    if (draft.pinned.includes(id)) return;
    if (draft.pinned.length < 4) draft.pinned.push(id);
    else {
      const slot = selectedSlot ?? draft.pinned.length - 1;
      draft.pinned[slot] = id;
    }
    selectedSlot = null;
    status.textContent = "";
    render();
  }
  function unpin(id) {
    // Swap out: the removed slot is filled by the first service not already pinned, so never stuck.
    const at = draft.pinned.indexOf(id);
    if (at < 0) return;
    const replacement = draft.order.find((k) => !draft.pinned.includes(k) && k !== id);
    if (replacement) draft.pinned[at] = replacement;
    render();
  }

  function render() {
    pinStrip.replaceChildren(...draft.pinned.map((id, i) => makeItem(id, "pinned", i)));
    orderList.replaceChildren(...draft.order.map((id, i) => makeItem(id, "order", i)));
  }

  function open() {
    draft = { pinned: [...prefs.pinned], order: [...prefs.order] };
    selectedSlot = null;
    status.textContent = "";
    root.hidden = false;
    resetBtn.hidden = false;
    sheet.classList.add("sc-editing");
    render();
  }
  function close() {
    root.hidden = true;
    resetBtn.hidden = true;
    sheet.classList.remove("sc-editing");
    cancelDrag();
  }
  resetBtn.hidden = true;
  resetBtn.addEventListener("click", () => {
    draft = sanitizePrefs(null, allIds, null);
    selectedSlot = null;
    status.textContent = t("ডিফল্ট ক্রম ফিরে এসেছে। সংরক্ষণ করুন চাপুন।", "Default order restored. Tap Save.");
    render();
  });

  function save() {
    prefs = { pinned: [...draft.pinned], order: [...draft.order] };
    savePrefs(localStorage, uid(), prefs);
    applyPrefsToHome(prefs);
  }

  // ===== Drag and drop (pointer events: touch long-press, handle, mouse) =====
  let drag = null;
  let pressTimer = null;
  let startPt = null;
  function cancelDrag() {
    if (pressTimer) { clearTimeout(pressTimer); pressTimer = null; }
    if (drag) {
      drag.ghost?.remove();
      drag.item.classList.remove("is-dragging");
      root.querySelectorAll(".sc-drop-before,.sc-drop-after").forEach((n) => n.classList.remove("sc-drop-before", "sc-drop-after"));
      drag = null;
    }
    startPt = null;
  }
  function beginDrag(item, x, y) {
    const ghost = item.cloneNode(true);
    ghost.className = item.className + " sc-ghost";
    const r = item.getBoundingClientRect();
    ghost.style.width = r.width + "px";
    ghost.style.left = r.left + "px";
    ghost.style.top = r.top + "px";
    document.body.appendChild(ghost);
    drag = { item, ghost, dx: x - r.left, dy: y - r.top, zone: item.dataset.scZone, id: item.dataset.scId, target: null };
    item.classList.add("is-dragging");
    try { navigator.vibrate?.(10); } catch {}
  }
  function locate(x, y) {
    const under = document.elementFromPoint(x, y);
    const target = under?.closest?.(".sc-item");
    root.querySelectorAll(".sc-drop-before,.sc-drop-after").forEach((n) => n.classList.remove("sc-drop-before", "sc-drop-after"));
    if (!target || !root.contains(target)) {
      // Dropping anywhere on the pinned strip area pins into it.
      const strip = under?.closest?.(".sc-pin-strip");
      if (strip) { drag.target = { zone: "pinned", index: draft.pinned.length, append: true }; strip.classList.add("sc-drop-after"); }
      else drag.target = null;
      return;
    }
    const r = target.getBoundingClientRect();
    const zone = target.dataset.scZone;
    const horizontal = zone === "pinned";
    const after = horizontal ? x > r.left + r.width / 2 : y > r.top + r.height / 2;
    target.classList.add(after ? "sc-drop-after" : "sc-drop-before");
    drag.target = { zone, index: Number(target.dataset.scIndex) + (after ? 1 : 0), targetId: target.dataset.scId };
  }
  function drop() {
    if (!drag || !drag.target) return;
    const { zone: fromZone, id } = drag;
    const tg = drag.target;
    if (fromZone === "pinned" && tg.zone === "pinned") {
      const from = draft.pinned.indexOf(id);
      let to = tg.index;
      if (to > from) to -= 1;
      draft.pinned = moveItem(draft.pinned, from, to);
    } else if (fromZone === "order" && tg.zone === "order") {
      const from = draft.order.indexOf(id);
      let to = tg.index;
      if (to > from) to -= 1;
      draft.order = moveItem(draft.order, from, to);
    } else if (fromZone === "order" && tg.zone === "pinned") {
      // Drag a service into the pinned strip.
      const existing = draft.pinned.indexOf(id);
      if (existing >= 0) {
        let to = Math.min(tg.index, draft.pinned.length - 1);
        if (to > existing) to -= 0;
        draft.pinned = moveItem(draft.pinned, existing, to);
      } else if (tg.targetId && draft.pinned.includes(tg.targetId) && !tg.append) {
        draft.pinned[draft.pinned.indexOf(tg.targetId)] = id;
        const at = Math.min(tg.index, 3);
        const cur = draft.pinned.indexOf(id);
        draft.pinned = moveItem(draft.pinned, cur, at);
      } else {
        draft.pinned[draft.pinned.length - 1] = id;
      }
    } else if (fromZone === "pinned" && tg.zone === "order") {
      // Drag a pinned shortcut onto a service: swap it with that service.
      const at = draft.pinned.indexOf(id);
      if (tg.targetId && tg.targetId !== id) {
        const other = draft.pinned.indexOf(tg.targetId);
        if (other >= 0) { const tmp = draft.pinned[at]; draft.pinned[at] = draft.pinned[other]; draft.pinned[other] = tmp; }
        else draft.pinned[at] = tg.targetId;
      }
    }
    selectedSlot = null;
  }
  root.addEventListener("pointerdown", (e) => {
    if (e.button !== undefined && e.button !== 0) return;
    if (e.target.closest(".sc-ctl")) return;
    const item = e.target.closest(".sc-item");
    if (!item) return;
    const onHandle = !!e.target.closest("[data-sc-handle]");
    startPt = { x: e.clientX, y: e.clientY, item, pointerId: e.pointerId };
    if (e.pointerType === "mouse" || onHandle) {
      if (e.pointerType !== "mouse") { e.preventDefault(); beginDrag(item, e.clientX, e.clientY); }
      else startPt.mouse = true;
      return;
    }
    pressTimer = setTimeout(() => {
      pressTimer = null;
      if (startPt) beginDrag(startPt.item, startPt.x, startPt.y);
    }, 220);
  });
  root.addEventListener("pointermove", (e) => {
    if (!startPt && !drag) return;
    if (startPt && !drag) {
      const moved = Math.hypot(e.clientX - startPt.x, e.clientY - startPt.y);
      if (startPt.mouse && moved > 4) beginDrag(startPt.item, startPt.x, startPt.y);
      else if (!startPt.mouse && moved > 8) { if (pressTimer) { clearTimeout(pressTimer); pressTimer = null; } startPt = null; return; }
    }
    if (drag) {
      e.preventDefault();
      drag.ghost.style.left = e.clientX - drag.dx + "px";
      drag.ghost.style.top = e.clientY - drag.dy + "px";
      locate(e.clientX, e.clientY);
      // Auto-scroll the sheet near edges.
      const sr = sheet.getBoundingClientRect();
      if (e.clientY < sr.top + 70) sheet.scrollTop -= 8;
      else if (e.clientY > sr.bottom - 70) sheet.scrollTop += 8;
    }
  });
  const end = () => { if (drag) { drop(); } cancelDrag(); if (draft && !root.hidden) render(); };
  root.addEventListener("pointerup", end);
  root.addEventListener("pointercancel", () => { cancelDrag(); if (draft && !root.hidden) render(); });
  root.addEventListener("touchmove", (e) => { if (drag) e.preventDefault(); }, { passive: false });
  root.addEventListener("contextmenu", (e) => { if (drag || pressTimer) e.preventDefault(); });

  return {
    open,
    close,
    save,
    isOpen: () => !root.hidden,
    reloadForUser() { prefs = loadPrefs(localStorage, uid(), allIds); applyPrefsToHome(prefs); },
    getPrefs: () => prefs,
  };
}
