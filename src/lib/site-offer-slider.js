// Main website (globalpay.agency) below-hero offer banner slider + website-style centered offer modal.
// Reuses the shared 7 optimized offer banners (GP_OFFERS). The wallet keeps its own slider/bottom-sheet code untouched.
import { GP_OFFERS } from "./offer-slider.js";

const en = () => document.documentElement.lang.startsWith("en");
const t = (bn, english) => (en() ? english : bn);
const pick = (pair) => (Array.isArray(pair) ? pair[en() ? 1 : 0] : String(pair || ""));
const INTERVAL = 3000, ANIM = 550;

const CHIPS = {
  1: [["০.৫% ক্যাশ আউট", "0.5% Cash Out"], ["০% ইন্টারেস্ট অ্যাড মানি", "0% Interest Add Money"]],
  2: [["৳১,০০০ অ্যাড মানি", "৳1,000 Add Money"], ["স্পেশাল ধামাকা অফার", "Special Dhamaka Offer"]],
  3: [["শুক্রবার স্পেশাল", "Friday Special"], ["৳৫,০০০ → ৳৬,০০০", "৳5,000 → ৳6,000"], ["২০% বোনাস*", "20% Bonus*"]],
  4: [["সাপ্তাহিক অফার", "Weekly Offer"], ["গোল্ডেন রিওয়ার্ড", "Golden Rewards"]],
  5: [["২৪/৭ আনলিমিটেড", "24/7 Unlimited"], ["সরাসরি মূল ওয়ালেটে", "Direct to Main Wallet"]],
  6: [["ইনভাইট করুন", "Invite Friends"], ["১০% রেফারেল অফার*", "10% Referral Offer*"]],
  7: [["৳৫০০ রিচার্জে ৳৫০ ক্যাশব্যাক", "৳50 Cashback on ৳500 Recharge"], ["ইনস্ট্যান্ট ক্যাশব্যাক", "Instant Cashback"]],
};

function el(tag, cls, text) { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }

let modal = null, modalOpen = false, lastFocus = null, sliderApi = null;

function ensureModal() {
  if (modal) return modal;
  modal = el("dialog", "gp-site-offer-modal");
  modal.id = "gp-site-offer-modal";
  modal.setAttribute("aria-labelledby", "gp-site-offer-modal-title");
  const card = el("div", "gp-site-offer-card");
  const media = el("div", "gp-site-offer-media");
  const img = document.createElement("img"); img.decoding = "async"; img.alt = "";
  const close = el("button", "gp-site-offer-x", "✕"); close.type = "button";
  close.setAttribute("aria-label", t("বন্ধ করুন", "Close"));
  close.onclick = () => modal.close();
  media.append(img, close);
  const body = el("div", "gp-site-offer-body");
  const badge = el("span", "gp-site-offer-badge", t("স্পেশাল অফার", "Special Offer"));
  const title = el("h2", "gp-site-offer-title"); title.id = "gp-site-offer-modal-title";
  const chips = el("ul", "gp-site-offer-chips");
  const terms = el("div", "gp-site-offer-terms");
  const termsHead = el("h3", "", t("অফারের বিস্তারিত ও শর্তাবলি", "Offer details & terms"));
  const details = el("p", "gp-site-offer-details");
  terms.append(termsHead, details);
  const actions = el("div", "gp-site-offer-actions");
  const cta = el("a", "button gp-site-offer-cta", t("ওয়ালেটে যান ও অফার নিন", "Go to Wallet & Get the Offer"));
  cta.href = "https://wallet.globalpay.agency/" + (en() ? "?lang=en" : "");
  cta.rel = "noopener";
  const dismiss = el("button", "gp-site-offer-dismiss", t("বন্ধ করুন", "Close")); dismiss.type = "button";
  dismiss.onclick = () => modal.close();
  actions.append(cta, dismiss);
  body.append(badge, title, chips, terms, actions);
  card.append(media, body);
  modal.append(card);
  modal.addEventListener("click", (e) => { if (e.target === modal) modal.close(); });
  modal.addEventListener("close", () => { modalOpen = false; sliderApi?.resume(); try { lastFocus?.focus?.({ preventScroll: true }); } catch {} });
  document.body.append(modal);
  modal._p = { img, title, chips, details, close };
  return modal;
}

// Mobile Chrome can widen its layout viewport to off-screen fixed bars (e.g. the bottom tab bar),
// which makes a centered <dialog> drift sideways when it opens. Pin the modal to the visible viewport instead.
function alignModalToVisualViewport() {
  if (!modal || !modal.open) return;
  const vv = window.visualViewport;
  if (!vv) return;
  const layoutW = document.documentElement.clientWidth;
  if (Math.abs(vv.width - layoutW) < 1 && Math.abs(vv.offsetLeft) < 1) { modal.style.left = ""; modal.style.right = ""; modal.style.marginLeft = ""; modal.style.marginRight = ""; return; }
  const w = modal.offsetWidth;
  modal.style.right = "auto";
  modal.style.marginLeft = "0"; modal.style.marginRight = "0";
  modal.style.left = Math.round(vv.offsetLeft + (vv.width - w) / 2) + "px";
}
if (typeof window !== "undefined" && window.visualViewport) {
  window.visualViewport.addEventListener("resize", alignModalToVisualViewport);
  window.addEventListener("resize", alignModalToVisualViewport, { passive: true });
}

export function openSiteOfferModal(offer) {
  const m = ensureModal();
  const p = m._p;
  p.img.src = offer.src; p.img.alt = pick(offer.title);
  if (offer.w && offer.h) { p.img.width = offer.w; p.img.height = offer.h; }
  p.title.textContent = pick(offer.title);
  p.details.textContent = pick(offer.details);
  p.chips.replaceChildren(...(CHIPS[offer.id] || []).map((c) => el("li", "", pick(c))));
  p.chips.hidden = !p.chips.children.length;
  lastFocus = document.activeElement;
  modalOpen = true;
  sliderApi?.pause();
  if (!m.open) m.showModal();
  m.scrollTop = 0;
  alignModalToVisualViewport();
  p.close.focus({ preventScroll: true });
}

function makeSlide(item, index, clone) {
  const b = el("button", "gp-site-offer-slide");
  b.type = "button";
  b.dataset.offerIndex = String(index);
  if (clone) { b.setAttribute("aria-hidden", "true"); b.tabIndex = -1; }
  else b.setAttribute("aria-label", pick(item.title) + " — " + t("বিস্তারিত দেখুন", "view details"));
  const img = document.createElement("img");
  img.src = item.src; img.alt = pick(item.title); img.decoding = "async";
  img.loading = "eager"; // all 7 banners together are ~325 KB
  img.width = item.w || 960; img.height = item.h || 330;
  img.draggable = false;
  b.append(img);
  return b;
}

export function mountSiteOfferSlider(root, items = GP_OFFERS) {
  if (!root || root.dataset.mounted) return null;
  root.dataset.mounted = "1";
  const n = items.length, loop = n > 1;
  const viewport = el("div", "gp-site-offer-viewport");
  const track = el("div", "gp-site-offer-track");
  if (loop) track.append(makeSlide(items[n - 1], n - 1, true));
  items.forEach((it, i) => track.append(makeSlide(it, i, false)));
  if (loop) track.append(makeSlide(items[0], 0, true));
  viewport.append(track);
  const prev = el("button", "gp-site-offer-arrow gp-site-offer-prev", "‹"); prev.type = "button";
  prev.setAttribute("aria-label", t("আগের অফার", "Previous offer"));
  const next = el("button", "gp-site-offer-arrow gp-site-offer-next", "›"); next.type = "button";
  next.setAttribute("aria-label", t("পরের অফার", "Next offer"));
  const stage = el("div", "gp-site-offer-stage");
  stage.append(viewport, prev, next);
  const dots = el("div", "gp-site-offer-dots");
  dots.setAttribute("role", "group");
  dots.setAttribute("aria-label", t("অফার নির্বাচন", "Choose offer"));
  items.forEach((it, i) => { const d = el("button"); d.type = "button"; d.setAttribute("aria-label", pick(it.title)); d.setAttribute("aria-current", String(i === 0)); d.onclick = () => { goToReal(i); start(); }; dots.append(d); });
  root.replaceChildren(stage, dots);

  let pos = loop ? 1 : 0, timer = null, animating = false, touching = false, fallback = null, visible = true, hover = false;
  const reduce = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  const realIndex = () => (!loop ? 0 : (pos - 1 + n) % n);
  function paint() { const r = realIndex(); [...dots.children].forEach((d, i) => d.setAttribute("aria-current", String(i === r))); }
  function place(animate, dx = 0) {
    track.style.transition = animate && !reduce() ? "transform " + ANIM + "ms cubic-bezier(.4,0,.2,1)" : "none";
    track.style.transform = "translateX(calc(" + (-pos * 100) + "% + " + dx + "px))";
  }
  function settle() {
    if (!loop) return;
    if (pos === n + 1) pos = 1; else if (pos === 0) pos = n;
    place(false);
    animating = false; clearTimeout(fallback);
    paint();
  }
  track.addEventListener("transitionend", (e) => { if (e.target === track && e.propertyName === "transform") settle(); });
  function move(delta) {
    if (!loop || animating) return;
    pos += delta; animating = true; place(true);
    clearTimeout(fallback); fallback = setTimeout(settle, ANIM + 120);
  }
  function goToReal(i) { if (!loop || animating) return; pos = i + 1; animating = true; place(true); clearTimeout(fallback); fallback = setTimeout(settle, ANIM + 120); }
  function canRun() { return loop && visible && !modalOpen && !touching && !hover && !document.hidden && !reduce() && root.offsetParent !== null; }
  function stop() { clearInterval(timer); timer = null; }
  function start() { stop(); if (canRun()) timer = setInterval(() => { if (canRun()) move(1); else stop(); }, INTERVAL); }
  sliderApi = { pause() { stop(); }, resume() { start(); } };

  prev.onclick = () => { move(-1); start(); };
  next.onclick = () => { move(1); start(); };

  let sx = 0, sy = 0, dragged = false, pid = null, suppressClick = false;
  viewport.addEventListener("pointerdown", (e) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    touching = true; stop(); sx = e.clientX; sy = e.clientY; dragged = false; pid = e.pointerId;
    if (animating) settle();
  });
  viewport.addEventListener("pointermove", (e) => {
    if (!touching || e.pointerId !== pid) return;
    const dx = e.clientX - sx, dy = e.clientY - sy;
    if (!dragged && Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy)) { dragged = true; try { viewport.setPointerCapture(pid); } catch {} }
    if (dragged && loop) place(false, dx);
  });
  function release(e) {
    if (!touching) return;
    touching = false;
    if (dragged) {
      const dx = e.clientX - sx, w = viewport.clientWidth || 1;
      if (dx < -Math.min(50, w * 0.18)) move(1); else if (dx > Math.min(50, w * 0.18)) move(-1); else place(true);
      suppressClick = true; setTimeout(() => (suppressClick = false), 350);
    }
    pid = null; start();
  }
  viewport.addEventListener("pointerup", release);
  viewport.addEventListener("pointercancel", () => { if (dragged) place(true); touching = false; dragged = false; pid = null; start(); });
  viewport.addEventListener("click", (e) => {
    const slide = e.target.closest(".gp-site-offer-slide");
    if (!slide || suppressClick) { e.preventDefault(); return; }
    const item = items[Number(slide.dataset.offerIndex)];
    if (item) openSiteOfferModal(item);
  });
  stage.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse") { hover = true; stop(); } });
  stage.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse") { hover = false; if (!touching) start(); } });
  stage.addEventListener("focusin", () => { hover = true; stop(); });
  stage.addEventListener("focusout", (e) => { if (!stage.contains(e.relatedTarget)) { hover = false; start(); } });
  document.addEventListener("visibilitychange", () => (document.hidden ? stop() : start()));
  if ("IntersectionObserver" in window) new IntersectionObserver((es) => { visible = es.some((x) => x.isIntersecting); visible ? start() : stop(); }, { threshold: 0.05 }).observe(root);
  let rt = null;
  window.addEventListener("resize", () => { clearTimeout(rt); rt = setTimeout(() => { animating = false; place(false); }, 80); }, { passive: true });
  place(false); paint(); start();
  return sliderApi;
}
