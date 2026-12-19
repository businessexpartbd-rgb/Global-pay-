// Global Pay offer banners: seamless infinite right-to-left slider (every 3s) + tap-to-open offer detail popup.
// Used by the shared Wallet Home (guest + signed-in) and the Offers tab.
const en = () => document.documentElement.lang === "en";
const t = (bn, english) => (en() ? english : bn);
const langQ = () => (en() ? "en" : "bn");

export const GP_OFFERS = [
  { id: 1, src: "/images/offers/offer-01.webp", w: 960, h: 347, action: "add-money", mode: "deposit",
    title: ["স্বল্প মূল্যে ৫% ক্যাশ আউট ও ০% ইন্টারেস্ট অ্যাড মানি", "Low-Cost 5% Cash Out & 0% Interest Add Money"],
    details: ["গ্লোবাল পে ওয়ালেটে এখন পাচ্ছেন মাত্র ৫% চার্জে দ্রুত ক্যাশ আউট এবং ০% ইন্টারেস্টে অ্যাড মানি সুবিধা। বিকাশ, নগদ, রকেট বা ব্যাংক দিয়ে অ্যাড মানি করলে কোনো অতিরিক্ত ইন্টারেস্ট বা লুকানো চার্জ নেই। ক্যাশ আউট করার আগে মোট ৫% চার্জ ও কর্তন অঙ্ক স্পষ্টভাবে দেখতে পারবেন।", "Global Pay wallet now gives you fast cash out at only a 5% charge and add money with 0% interest. Adding money through bKash, Nagad, Rocket or bank has no extra interest or hidden charge. Before you cash out, the total 5% charge and the deducted amount are shown clearly."],
    cta: ["অ্যাড মানি / ক্যাশ আউট করুন", "Add Money / Cash Out"] },
  { id: 2, src: "/images/offers/offer-02.webp", w: 960, h: 322, action: "add-money", mode: "deposit",
    title: ["৳১,০০০ টাকা অ্যাড মানিতে অবিশ্বাস্য ধামাকা", "৳1,000 Add Money Dhamaka Offer"],
    details: ["মিস করবেন না! আপনার ওয়ালেটে অনুমোদিত যেকোনো মাধ্যমে (বিকাশ, নগদ, রকেট বা ব্যাংক) ৳১,০০০ টাকা অ্যাড মানি করলেই থাকছে স্পেশাল ধামাকা অফার। টাকা পাঠিয়ে আসল ট্রানজ্যাকশন আইডি জমা দিন, যাচাই সম্পন্ন হলেই ব্যালেন্স ও অফারের সুবিধা উপভোগ করুন।", "Don't miss it! Add ৳1,000 to your wallet through any approved method (bKash, Nagad, Rocket or bank) and get the special dhamaka offer. Send the money and submit the real transaction ID; once verification is complete, enjoy your balance and the offer benefit."],
    cta: ["এখনই অ্যাড মানি করুন", "Add Money Now"] },
  { id: 3, src: "/images/offers/offer-03.webp", w: 960, h: 336, action: "add-money", mode: "deposit",
    title: ["অ্যাড মানি Friday Special — ৳৫,০০০ টাকায় ২০% অফার*", "Add Money Friday Special — 20% Offer on ৳5,000*"],
    details: ["প্রতি শুক্রবারের স্পেশাল অ্যাড মানি অফার! ৳৫,০০০ টাকা অ্যাড মানি করলে ২০% স্পেশাল বোনাসসহ মোট ৳৬,০০০ টাকা পাওয়ার দারুণ সুযোগ। শর্তাবলি: অফারটি শুধুমাত্র শুক্রবারের নির্ধারিত ক্যাম্পেইন সময়ে যাচাইকৃত ৳৫,০০০ টাকা অ্যাড মানির ক্ষেত্রে প্রযোজ্য (*শর্ত প্রযোজ্য)।", "The special add money offer every Friday! Add ৳5,000 and get a great chance to receive ৳6,000 in total, including a 20% special bonus. Terms: the offer applies only to a verified ৳5,000 add money made during the scheduled Friday campaign time (*terms apply)."],
    cta: ["অ্যাড মানি করুন", "Add Money"] },
  { id: 4, src: "/images/offers/offer-04.webp", w: 960, h: 325, action: "add-money", mode: "deposit",
    title: ["উইকলি অ্যাড মানি গোল্ডেন ফ্ল্যাশ অফার", "Weekly Add Money Golden Flash Offer"],
    details: ["সাপ্তাহিক গোল্ডেন ফ্ল্যাশ অফার! সপ্তাহজুড়ে নির্ধারিত অ্যাড মানি ক্যাম্পেইনে অংশ নিয়ে আকর্ষণীয় গোল্ডেন রিওয়ার্ড ও স্পেশাল বোনাস জেতার সুযোগ। ক্যাম্পেইন চলাকালীন প্রতিটি যাচাইকৃত অ্যাড মানি স্বয়ংক্রিয়ভাবে হিসাবভুক্ত হবে।", "The weekly golden flash offer! Join the scheduled add money campaign during the week for a chance to win attractive golden rewards and special bonuses. Every verified add money during the campaign is counted automatically."],
    cta: ["অ্যাড মানি করুন", "Add Money"] },
  { id: 5, src: "/images/offers/offer-05.webp", w: 960, h: 326, action: "add-money", mode: "deposit",
    title: ["সহজ প্রক্রিয়ায় সরাসরি মূল ওয়ালেটে ব্যালেন্স যুক্ত (২৪/৭ আনলিমিটেড)", "Easy Direct Balance Credit to Main Wallet (24/7 Unlimited)"],
    details: ["দিন-রাত ২৪ ঘণ্টা, সপ্তাহে ৭ দিন আনলিমিটেড লেনদেন সুবিধা। অনুমোদিত বিকাশ, নগদ, রকেট বা ব্যাংক নম্বরে টাকা পাঠিয়ে আসল ট্রানজ্যাকশন আইডি জমা দিলেই যাচাই শেষে সরাসরি আপনার মূল ওয়ালেটে ব্যালেন্স যুক্ত হবে (*শর্ত প্রযোজ্য)।", "Unlimited transactions 24 hours a day, 7 days a week. Send money to an approved bKash, Nagad, Rocket or bank number and submit the real transaction ID; after verification the balance is credited directly to your main wallet (*terms apply)."],
    cta: ["অ্যাড মানি করুন", "Add Money"] },
  { id: 6, src: "/images/offers/offer-06.webp", w: 960, h: 324, action: "profile", mode: "profile",
    title: ["ইনভাইটে অ্যাকাউন্ট খুললেই ১০% অফার*", "10% Offer on Invited Account Sign-Up*"],
    details: ["আপনার বন্ধু বা পরিচিতজনকে ইনভাইট করে গ্লোবাল পে ওয়ালেটে নতুন অ্যাকাউন্ট খোলালেই পাচ্ছেন ১০% স্পেশাল রেফারেল অফার। আমন্ত্রিত নতুন ইউজার অ্যাকাউন্ট খুলে প্রথম যাচাইকৃত লেনদেন সম্পন্ন করলে অফারটি কার্যকর হবে (*শর্ত প্রযোজ্য)।", "Invite a friend or someone you know to open a new Global Pay wallet account and get a 10% special referral offer. The offer becomes effective when the invited new user opens an account and completes their first verified transaction (*terms apply)."],
    cta: ["অ্যাকাউন্ট / প্রোফাইল দেখুন", "View Account / Profile"] },
  { id: 7, src: "/images/offers/offer-07.webp", w: 960, h: 324, action: "recharge", mode: "recharge",
    title: ["আজকের স্পেশাল — ৳৫০০ রিচার্জে ৳৫০ ইনস্ট্যান্ট ক্যাশব্যাক", "Today's Special — ৳50 Instant Cashback on ৳500 Recharge"],
    details: ["আজকের স্পেশাল মোবাইল রিচার্জ অফার! একবারে কিংবা কয়েকবারে সর্বমোট ৳৫০০ বা তার বেশি মোবাইল রিচার্জ করলেই পাচ্ছেন ৳৫০ তাৎক্ষণিক ক্যাশব্যাক। শর্তাবলি: অফারটি সীমিত সময়ের জন্য প্রযোজ্য, সর্বমোট ৳৫০০ বা বেশি রিচার্জে ৳৫০ ক্যাশব্যাক সরাসরি ওয়ালেটে যুক্ত হবে এবং নীতিমালা প্রযোজ্য।", "Today's special mobile recharge offer! Recharge a total of ৳500 or more, in one go or over several recharges, and get ৳50 instant cashback. Terms: the offer is valid for a limited time; on a total recharge of ৳500 or more, the ৳50 cashback is added directly to the wallet, and terms and conditions apply."],
    cta: ["মোবাইল রিচার্জ করুন", "Mobile Recharge"] },
];

const INTERVAL = 3000, ANIM = 500;
const pick = (pair) => (Array.isArray(pair) ? pair[en() ? 1 : 0] : String(pair || ""));
const sliders = new Set();
let popup = null, popupOpen = false, lastFocus = null;

function el(tag, cls, text) { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }

function ensurePopup() {
  if (popup) return popup;
  popup = el("dialog", "gp-offer-popup");
  popup.id = "gp-offer-popup";
  popup.setAttribute("aria-labelledby", "gp-offer-popup-title");
  const sheet = el("div", "gp-offer-sheet");
  const close = el("button", "gp-offer-close", "✕");
  close.type = "button"; close.setAttribute("aria-label", t("বন্ধ করুন", "Close"));
  close.onclick = () => popup.close();
  const img = el("img", "gp-offer-popup-img"); img.decoding = "async"; img.alt = "";
  const body = el("div", "gp-offer-popup-body");
  const badge = el("small", "gp-offer-popup-badge", t("অফারের বিস্তারিত", "Offer details"));
  const title = el("h2", "gp-offer-popup-title"); title.id = "gp-offer-popup-title";
  const details = el("p", "gp-offer-popup-details");
  // The banner artwork already carries its own "ট্যাপ করুন" button, so the popup image itself is the link to the offer action (no extra CTA button or hint text).
  const cta = el("a", "gp-offer-popup-imglink");
  const closeBottom = el("button", "gp-offer-popup-dismiss", t("বন্ধ করুন", "Close")); closeBottom.type = "button";
  closeBottom.onclick = () => popup.close();
  body.append(badge, title, details, closeBottom);
  cta.append(img);
  sheet.append(close, cta, body);
  popup.append(sheet);
  popup.addEventListener("click", (e) => { if (e.target === popup) popup.close(); });
  popup.addEventListener("close", () => { popupOpen = false; for (const s of sliders) s.resume(); try { lastFocus?.focus?.({ preventScroll: true }); } catch {} });
  popup.addEventListener("cancel", () => {});
  document.body.append(popup);
  popup._parts = { img, title, details, cta, close };
  return popup;
}

export function openOfferPopup(offer) {
  const p = ensurePopup();
  const { img, title, details, cta } = p._parts;
  img.src = offer.src; img.alt = pick(offer.title);
  if (offer.w && offer.h) { img.width = offer.w; img.height = offer.h; }
  title.textContent = pick(offer.title);
  details.textContent = pick(offer.details);
  cta.setAttribute("aria-label", pick(offer.title) + " — " + pick(offer.cta));
  cta.href = "/app/wallet/?lang=" + langQ() + "&mode=" + (offer.mode || "deposit");
  lastFocus = document.activeElement;
  popupOpen = true;
  for (const s of sliders) s.pause();
  if (!p.open) p.showModal();
  p._parts.close.focus({ preventScroll: true });
}

function makeSlide(item, index, clone) {
  const b = el("button", "gp-offer-slide");
  b.type = "button";
  b.dataset.offerIndex = String(index);
  if (clone) { b.setAttribute("aria-hidden", "true"); b.tabIndex = -1; b.dataset.clone = "1"; }
  else b.setAttribute("aria-label", pick(item.title) + " — " + t("বিস্তারিত দেখুন", "view details"));
  const img = document.createElement("img");
  img.src = item.src; img.alt = pick(item.title); img.decoding = "async";
  img.loading = index === 0 && !clone ? "eager" : "lazy";
  if (item.w && item.h) { img.width = item.w; img.height = item.h; }
  img.draggable = false;
  b.append(img);
  return b;
}

export function mountOfferSlider(root, items) {
  if (!root || root.dataset.gpOfferMounted) return null;
  root.dataset.gpOfferMounted = "1";
  items = items.slice(0, 10);
  const n = items.length;
  root.classList.add("gp-offer-slider");
  const viewport = el("div", "gp-offer-viewport");
  const track = el("div", "gp-offer-track");
  const loop = n > 1;
  if (loop) track.append(makeSlide(items[n - 1], n - 1, true));
  items.forEach((it, i) => track.append(makeSlide(it, i, false)));
  if (loop) track.append(makeSlide(items[0], 0, true));
  viewport.append(track);
  const dots = el("div", "gp-offer-dots");
  items.forEach((it, i) => { const d = el("button"); d.type = "button"; d.setAttribute("aria-label", pick(it.title)); d.setAttribute("aria-pressed", String(i === 0)); d.onclick = () => { goToReal(i); start(); }; dots.append(d); });
  root.replaceChildren(viewport, dots);

  let pos = loop ? 1 : 0, timer = null, animating = false, touching = false, fallback = null, visible = true;
  const reduce = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  const realIndex = () => (!loop ? 0 : (pos - 1 + n) % n);
  function paint() { const r = realIndex(); [...dots.children].forEach((d, i) => d.setAttribute("aria-pressed", String(i === r))); }
  function place(animate, dx = 0) {
    track.style.transition = animate && !reduce() ? "transform " + ANIM + "ms ease" : "none";
    track.style.transform = "translateX(calc(" + (-pos * 100) + "% + " + dx + "px))";
  }
  function settle() {
    if (!loop) return;
    if (pos === n + 1) { pos = 1; place(false); }
    else if (pos === 0) { pos = n; place(false); }
    animating = false; clearTimeout(fallback);
    track.style.transition = "";
    paint();
  }
  track.addEventListener("transitionend", (e) => { if (e.target === track && e.propertyName === "transform") settle(); });
  function move(delta) {
    if (!loop || animating) return;
    pos += delta; animating = true; place(true);
    clearTimeout(fallback); fallback = setTimeout(settle, ANIM + 120);
  }
  function goToReal(i) { if (!loop) return; pos = i + 1; animating = true; place(true); clearTimeout(fallback); fallback = setTimeout(settle, ANIM + 120); }
  function canRun() { return loop && visible && !popupOpen && !touching && !document.hidden && !reduce() && root.offsetParent !== null; }
  function stop() { clearInterval(timer); timer = null; }
  function start() { stop(); if (canRun()) timer = setInterval(() => { if (canRun()) move(1); else stop(); }, INTERVAL); }
  const api = { pause() { stop(); }, resume() { start(); } };
  sliders.add(api);

  // Touch / swipe: pause while held, swipe left/right to change slide, tap opens the popup.
  let sx = 0, sy = 0, st = 0, dragged = false, pid = null;
  viewport.addEventListener("pointerdown", (e) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    touching = true; stop(); sx = e.clientX; sy = e.clientY; st = Date.now(); dragged = false; pid = e.pointerId;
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
      if (dx < -Math.min(50, w * 0.18)) move(1); else if (dx > Math.min(50, w * 0.18)) move(-1); else { place(true); }
      suppressClick = true; setTimeout(() => (suppressClick = false), 350);
    }
    pid = null; start();
  }
  let suppressClick = false;
  viewport.addEventListener("pointerup", release);
  viewport.addEventListener("pointercancel", (e) => { if (dragged) place(true); touching = false; dragged = false; pid = null; start(); });
  viewport.addEventListener("click", (e) => {
    const slide = e.target.closest(".gp-offer-slide");
    if (!slide || suppressClick) { e.preventDefault(); return; }
    const item = items[Number(slide.dataset.offerIndex)];
    if (item) openOfferPopup(item);
  });
  viewport.addEventListener("mouseenter", () => stop());
  viewport.addEventListener("mouseleave", () => { if (!touching) start(); });
  document.addEventListener("visibilitychange", () => (document.hidden ? stop() : start()));
  if ("IntersectionObserver" in window) new IntersectionObserver((es) => { visible = es.some((x) => x.isIntersecting); visible ? start() : stop(); }, { threshold: 0.05 }).observe(root);
  place(false); paint(); start();
  return api;
}

// Admin-added banners (gp_wallet_banners) extend the slider, up to 10 banners in total.
export function adminBannerItems(banners) {
  return (Array.isArray(banners) ? banners : []).map((b, i) => ({
    id: "admin-" + (b.slot ?? i), src: b.image || ("/app/banner/" + b.slot + "?v=" + b.updated), title: [b.title, b.title],
    details: [b.title, b.title], cta: ["অ্যাড মানি করুন", "Add Money"], mode: "deposit",
  }));
}
export function buildOfferItems(adminBanners) { return [...GP_OFFERS, ...adminBannerItems(adminBanners)].slice(0, 10); }
