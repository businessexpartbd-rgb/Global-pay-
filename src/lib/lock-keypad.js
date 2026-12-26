// Built-in compact 3x4 numeric keypad for #pin-lock-overlay ONLY.
// Layout: 1 2 3 / 4 5 6 / 7 8 9 / (empty) 0 ⌫. Original Global Pay styling.
// Instant response on pointerdown; dot renders on the same frame. Physical keyboard supported.

const BN = "০১২৩৪৫৬৭৮৯";
function norm(v) {
  return String(v || "").replace(/[০-৯]/g, (d) => String(BN.indexOf(d))).replace(/\D/g, "").slice(0, 6);
}

export function wireLockKeypad(overlay = typeof document !== "undefined" ? document.getElementById("pin-lock-overlay") : null) {
  if (!overlay || overlay.__gpKeypadWired) return;
  const pad = overlay.querySelector("[data-lock-keypad]");
  const input = overlay.querySelector("#pin-unlock-input");
  const form = overlay.querySelector("#pin-unlock-form");
  if (!pad || !input || !form) return;
  overlay.__gpKeypadWired = true;
  // GB-48: digits typed before this module loaded (early boot handler) are kept;
  // if all 6 were entered, submit once the form's own submit handler is attached.
  if (window.__gpEarlyPinComplete) {
    window.__gpEarlyPinComplete = false;
    setTimeout(() => {
      const digits = norm(input.value);
      paint();
      if (digits.length === 6 && !overlay.hidden) {
        // The lock modules' own input listeners auto-submit at 6 digits (single submit path).
        input.dispatchEvent(new Event("input", { bubbles: true }));
      }
    }, 0);
  }

  const slots = Array.from(overlay.querySelectorAll("[data-pin-slot]"));
  const backBtn = pad.querySelector('[data-lock-key="back"]');
  const paint = () => {
    const digits = norm(input.value);
    if (backBtn) backBtn.classList.toggle("is-idle", digits.length === 0);
    if (input.value !== digits) input.value = digits;
    for (let i = 0; i < slots.length; i++) {
      slots[i].classList.toggle("is-filled", i < digits.length);
      slots[i].classList.toggle("is-active", digits.length < 6 && i === digits.length);
    }
    return digits;
  };
  const commit = (next) => {
    input.value = next;
    const digits = paint();
    // Existing input listeners auto-submit at 6 digits (single submit path).
    input.dispatchEvent(new Event("input", { bubbles: true }));
    void digits;
  };
  const press = (key) => {
    if (overlay.hidden) return;
    const cur = norm(input.value);
    if (key === "clear") { input.value = ""; paint(); input.dispatchEvent(new Event("input", { bubbles: true })); return; }
    if (key === "back") { commit(cur.slice(0, -1)); return; }
    if (/^[0-9]$/.test(key) && cur.length < 6) commit(cur + key);
  };
  const haptic = () => { try { navigator.vibrate?.(6); } catch {} };

  pad.addEventListener("pointerdown", (ev) => {
    const btn = ev.target && ev.target.closest ? ev.target.closest("[data-lock-key]") : null;
    if (!btn) return;
    ev.preventDefault();
    haptic();
    press(btn.dataset.lockKey);
  });
  // Keyboard / assistive click (pointerdown already handled pointer activations).
  pad.addEventListener("click", (ev) => {
    const btn = ev.target && ev.target.closest ? ev.target.closest("[data-lock-key]") : null;
    if (!btn) return;
    if (ev.detail !== 0) { ev.preventDefault(); return; }
    press(btn.dataset.lockKey);
  });

  input.addEventListener("input", () => { if (backBtn) backBtn.classList.toggle("is-idle", norm(input.value).length === 0); });
  paint();

  overlay.addEventListener("keydown", (ev) => {
    if (overlay.hidden) return;
    const upgrade = overlay.querySelector("#pin-upgrade-fields");
    if (upgrade && !upgrade.hidden && ev.target !== input) return;
    const k = ev.key;
    if (/^[0-9]$/.test(k)) { ev.preventDefault(); press(k); }
    else if (/^[০-৯]$/.test(k)) { ev.preventDefault(); press(String(BN.indexOf(k))); }
    else if (k === "Backspace") { ev.preventDefault(); press("back"); }
    else if (k === "Delete") { ev.preventDefault(); press("clear"); }
    else if (k === "Enter") { ev.preventDefault(); if (norm(input.value).length === 6) form.requestSubmit(); }
  });
}
