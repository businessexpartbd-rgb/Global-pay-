// GB-52: SVG internet pack slider, auto-slide every 3 seconds, touch swipe.
export function mountHomePackSlider(root) {
  if (!root || root.dataset.mounted) return;
  root.dataset.mounted = "1";
  const viewport = root.querySelector(".gp-pack-viewport");
  const track = root.querySelector(".gp-pack-track");
  if (!viewport || !track) return;
  const cards = [...track.children];
  if (cards.length < 2) return;
  let index = 0, timer = null, startX = 0, dragging = false;
  const step = () => {
    const card = cards[0];
    const gap = 14;
    return (card.getBoundingClientRect().width || 280) + gap;
  };
  const paint = (animate = true) => {
    track.style.transition = animate ? "transform .45s ease" : "none";
    track.style.transform = "translateX(" + (-index * step()) + "px)";
  };
  const next = () => { index = (index + 1) % cards.length; paint(); };
  const prev = () => { index = (index - 1 + cards.length) % cards.length; paint(); };
  const stop = () => { clearInterval(timer); timer = null; };
  const start = () => { stop(); if (!matchMedia("(prefers-reduced-motion: reduce)").matches) timer = setInterval(next, 3000); };
  viewport.addEventListener("pointerdown", (e) => { dragging = true; startX = e.clientX; stop(); });
  viewport.addEventListener("pointerup", (e) => {
    if (!dragging) return;
    dragging = false;
    const dx = e.clientX - startX;
    if (dx < -40) next(); else if (dx > 40) prev();
    start();
  });
  viewport.addEventListener("pointercancel", () => { dragging = false; start(); });
  window.addEventListener("resize", () => paint(false), { passive: true });
  document.addEventListener("visibilitychange", () => (document.hidden ? stop() : start()));
  paint(false);
  start();
}
