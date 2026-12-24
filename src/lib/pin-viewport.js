// Keyboard-aware visualViewport layout controller for #pin-lock-overlay and #tx-pin-modal.
// Keeps the compact 6-dash PIN row, right-side fingerprint icon, and error line cleanly
// visible above the mobile numeric keyboard with zero overlap.
let wired = false;

export function syncPinViewport() {
  if (typeof window === "undefined" || typeof document === "undefined") return;
  const vv = window.visualViewport;
  const root = document.documentElement;
  if (!vv) {
    root.style.removeProperty("--gp-vv-height");
    root.style.removeProperty("--gp-kb-inset");
    root.classList.remove("gp-kb-open");
    return;
  }
  const vh = Math.round(vv.height);
  const fullH = Math.round(window.innerHeight || vh);
  const kbInset = Math.max(0, fullH - vh - Math.round(vv.offsetTop || 0));
  root.style.setProperty("--gp-vv-height", vh + "px");
  root.style.setProperty("--gp-kb-inset", kbInset + "px");
  root.classList.toggle("gp-kb-open", kbInset > 90 || vh < 520);
}

export function wirePinViewport() {
  if (wired || typeof window === "undefined") return;
  wired = true;
  syncPinViewport();
  const vv = window.visualViewport;
  if (vv) {
    vv.addEventListener("resize", syncPinViewport);
    vv.addEventListener("scroll", syncPinViewport);
  }
  window.addEventListener("resize", syncPinViewport);
  window.addEventListener("orientationchange", () => setTimeout(syncPinViewport, 120));
}
