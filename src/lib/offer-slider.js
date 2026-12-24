// Global Pay homepage banner slider: 3s continuous one-way seamless infinite loop,
// frosted-glass white elongated indicator dots, #home-banner-detail popup & #wallet-terms-dialog bilingual modal.
import { SEEDED_HOME_BANNERS, DEFAULT_TERMS_BN, DEFAULT_TERMS_EN } from './home-banners.js';
import { renderSafeTermsText, renderTermsContent } from './terms-format.js';

const en = () => document.documentElement.lang === 'en';
const t = (bn, english) => (en() ? english : bn);
const langQ = () => (en() ? 'en' : 'bn');

export const GP_OFFERS = SEEDED_HOME_BANNERS.map((b) => ({
  id: b.id,
  src: b.image_url,
  w: 1200,
  h: 375,
  action_type: b.action_type,
  action_url: b.action_url || '',
  mode: b.action_type === 'invite' ? 'profile' : b.action_type === 'recharge' || b.action_type === 'offers' ? 'recharge' : 'deposit',
  title: [b.title, b.title_en || b.title],
  alt: b.alt_text || b.title,
  details: [b.description, b.description_en || b.description],
  terms: [b.terms || DEFAULT_TERMS_BN, b.terms_en || DEFAULT_TERMS_EN],
  cta: [b.cta_label, b.cta_label_en || b.cta_label],
}));

const SLIDE_MS = 3000;
const ANIM_MS = 460;
const sliders = new Set();
let detailPopup = null;
let termsPopup = null;
let popupOpen = false;
let lastFocus = null;
let cachedTerms = null;

function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
}

function pick(v) {
  return Array.isArray(v) ? (en() ? (v[1] || v[0] || '') : (v[0] || v[1] || '')) : (v || '');
}

function defaultCtaFor(actionType) {
  switch (actionType) {
    case 'deposit': return [t('অ্যাড মানি / ডিপোজিট করুন →', 'Add Money / Deposit →')][0];
    case 'recharge':
    case 'offers': return t('ইন্টারনেট প্যাক দেখুন →', 'View Internet Packs →');
    case 'invite': return t('ইনভাইট করুন →', 'Invite Now →');
    case 'send': return t('টাকা পাঠান →', 'Send Money →');
    case 'withdraw': return t('ক্যাশ আউট করুন →', 'Cash Out →');
    case 'support': return t('সাপোর্টে যোগাযোগ করুন →', 'Contact Support →');
    case 'url': return t('বিস্তারিত দেখুন →', 'Open Link →');
    default: return '';
  }
}

function resolveActionUrl(item) {
  const a = item.action_type || 'none';
  const q = '?lang=' + langQ();
  if (a === 'deposit') return '/app/wallet/' + q + '&mode=deposit';
  if (a === 'recharge' || a === 'offers') return '/app/wallet/' + q + '&mode=recharge';
  if (a === 'invite') return '/app/wallet/' + q + '&mode=profile#referral-card';
  if (a === 'send') return '/app/wallet/' + q + '&mode=internal';
  if (a === 'withdraw') return '/app/wallet/' + q + '&mode=external';
  if (a === 'support') return '/app/wallet/' + q + '&mode=support';
  if (a === 'url' && item.action_url) return item.action_url;
  return '';
}

function navigateToAction(item) {
  const a = item.action_type || 'none';
  if (a === 'none') return;
  const onWallet = location.pathname.startsWith('/app/wallet');
  if (onWallet) {
    if (a === 'deposit') { document.querySelector('[data-mode="deposit"]')?.click(); return; }
    if (a === 'recharge') { document.querySelector('[data-mode="recharge"]')?.click(); return; }
    if (a === 'offers') {
      document.querySelector('[data-mode="recharge"]')?.click();
      setTimeout(() => document.getElementById('recharge-offers-open')?.click(), 60);
      return;
    }
    if (a === 'invite') {
      const ref = document.getElementById('referral-card');
      if (ref) { ref.scrollIntoView({ behavior: 'smooth', block: 'center' }); return; }
    }
    if (a === 'send') { document.querySelector('[data-mode="internal"]')?.click(); return; }
    if (a === 'withdraw') { document.querySelector('[data-mode="external"]')?.click(); return; }
  }
  const url = resolveActionUrl(item);
  if (url) location.href = url;
}

function formatDhakaTime(iso) {
  if (!iso) return '';
  try {
    const d = new Date(iso);
    if (!Number.isFinite(d.getTime())) return '';
    return d.toLocaleString(en() ? 'en-BD' : 'bn-BD', { timeZone: 'Asia/Dhaka', dateStyle: 'medium', timeStyle: 'short' }) + ' (UTC+6)';
  } catch { return ''; }
}

// ============================================================
// Global Bilingual Terms & Conditions Modal (#wallet-terms-dialog)
// ============================================================
function ensureTermsDialog() {
  if (termsPopup) return termsPopup;
  const existing = document.getElementById('wallet-terms-dialog');
  if (existing) existing.remove();

  termsPopup = el('dialog', 'gp-offer-popup gp-terms-popup');
  termsPopup.id = 'wallet-terms-dialog';
  termsPopup.setAttribute('aria-labelledby', 'gp-wallet-terms-title');

  const sheet = el('div', 'gp-offer-sheet gp-terms-sheet');
  const head = el('div', 'gp-terms-head');
  const headLeft = el('div', 'gp-terms-head-left');
  const brandPill = el('span', 'gp-terms-brand-pill', 'Global Pay · Beta');
  const titleEl = el('h2', 'gp-terms-modal-title', t('শর্তাবলি ও নীতিমালা', 'Terms & Conditions'));
  titleEl.id = 'gp-wallet-terms-title';
  headLeft.append(brandPill, titleEl);

  const closeBtn = el('button', 'gp-terms-close', '×');
  closeBtn.type = 'button';
  closeBtn.setAttribute('aria-label', t('বন্ধ করুন', 'Close'));
  closeBtn.onclick = () => termsPopup.close();
  head.append(headLeft, closeBtn);

  const langBar = el('div', 'gp-terms-lang-bar');
  langBar.setAttribute('role', 'tablist');
  const btnBn = el('button', 'gp-terms-lang-btn', 'বাংলা');
  btnBn.type = 'button';
  const btnEn = el('button', 'gp-terms-lang-btn', 'English');
  btnEn.type = 'button';
  langBar.append(btnBn, btnEn);

  const contentEl = el('div', 'gp-terms-scroll-body');
  const footerEl = el('div', 'gp-terms-footer');
  const updatedEl = el('small', 'gp-terms-updated');
  const doneBtn = el('button', 'gp-offer-cta-btn', t('বুঝেছি / বন্ধ করুন', 'Got it / Close'));
  doneBtn.type = 'button';
  doneBtn.onclick = () => termsPopup.close();
  footerEl.append(updatedEl, doneBtn);

  sheet.append(head, langBar, contentEl, footerEl);
  termsPopup.append(sheet);

  let activeLang = en() ? 'en' : 'bn';
  const paintTerms = (data) => {
    btnBn.setAttribute('aria-selected', String(activeLang === 'bn'));
    btnEn.setAttribute('aria-selected', String(activeLang === 'en'));
    const title = activeLang === 'en'
      ? (data?.title_en || data?.title_bn || 'Terms & Conditions')
      : (data?.title_bn || data?.title_en || 'শর্তাবলি ও নীতিমালা');
    titleEl.textContent = title;
    renderTermsContent(contentEl, data, activeLang);
    const ts = formatDhakaTime(data?.updated_at);
    updatedEl.textContent = ts ? (activeLang === 'en' ? 'Last updated: ' + ts : 'সর্বশেষ আপডেট: ' + ts) : '';
  };

  btnBn.onclick = () => { activeLang = 'bn'; paintTerms(cachedTerms); };
  btnEn.onclick = () => { activeLang = 'en'; paintTerms(cachedTerms); };

  termsPopup.addEventListener('click', (e) => { if (e.target === termsPopup) termsPopup.close(); });
  termsPopup.addEventListener('close', () => {
    if (!detailPopup?.open) {
      popupOpen = false;
      for (const s of sliders) s.resume();
    }
  });

  document.body.append(termsPopup);
  termsPopup._paint = paintTerms;
  termsPopup._setLang = (l) => { activeLang = l === 'en' ? 'en' : 'bn'; };
  return termsPopup;
}

export async function openWalletTermsModal(initialLang) {
  const dlg = ensureTermsDialog();
  dlg._setLang(initialLang || (en() ? 'en' : 'bn'));
  const fallback = {
    title_bn: 'শর্তাবলি ও নীতিমালা (Terms & Conditions)',
    title_en: 'Terms & Conditions',
    body_bn: DEFAULT_TERMS_BN,
    body_en: DEFAULT_TERMS_EN,
    custom_title_bn: '', custom_title_en: '',
    custom_body_bn: '', custom_body_en: '',
    custom_badge_bn: '', custom_badge_en: '',
    custom_ref: '', updated_at: '',
  };
  cachedTerms = cachedTerms || fallback;
  dlg._paint(cachedTerms);
  popupOpen = true;
  for (const s of sliders) s.pause();
  if (!dlg.open) dlg.showModal();
  try {
    const res = await fetch('/api/wallet-terms', { cache: 'no-store' });
    if (res.ok) {
      const fresh = await res.json();
      if (fresh && typeof fresh === 'object') {
        cachedTerms = { ...fallback, ...fresh };
        dlg._paint(cachedTerms);
      }
    }
  } catch {}
}

// ============================================================
export function stripLeadingRulesHeading(text) {
  const lines = String(text || '').replace(/\r\n?/g, '\n').split('\n');
  let i = 0;
  while (i < lines.length && !lines[i].trim()) i++;
  const first = (lines[i] || '').trim().replace(/^#{1,3}\s+/, '').replace(/[:：]$/, '').trim();
  if (/^(?:এই অফারের নিয়মাবলি|এই অফারের নিয়মাবলি|Offer Rules)$/i.test(first)) lines.splice(i, 1);
  return lines.join('\n').trim();
}

// Banner Detail Popup (#home-banner-detail)
// ============================================================
function ensureDetailPopup() {
  if (detailPopup) return detailPopup;
  const existing = document.getElementById('home-banner-detail');
  if (existing) existing.remove();

  detailPopup = el('dialog', 'gp-offer-popup');
  detailPopup.id = 'home-banner-detail';
  detailPopup.setAttribute('aria-labelledby', 'gp-offer-popup-title');

  const sheet = el('div', 'gp-offer-sheet');
  const close = el('button', 'gp-offer-close', '×');
  close.type = 'button';
  close.setAttribute('aria-label', t('বন্ধ করুন', 'Close'));
  close.onclick = () => detailPopup.close();

  const img = document.createElement('img');
  img.className = 'gp-offer-popup-img';
  img.decoding = 'async';

  const body = el('div', 'gp-offer-popup-body');
  const badge = el('span', 'gp-offer-popup-badge', t('গ্লোবাল পে অফার · বিটা', 'Global Pay Offer · Beta'));
  const title = el('h3', 'gp-offer-popup-title');
  title.id = 'gp-offer-popup-title';
  const detailsWrap = el('div', 'gp-offer-popup-details');

  const termsDetails = el('details', 'gp-offer-terms');
  const termsSummary = el('summary', '', t('এই অফারের নিয়মাবলি', 'Offer Rules'));
  const termsBody = el('div', 'gp-offer-terms-body');
  termsDetails.append(termsSummary, termsBody);

  const actionsRow = el('div', 'gp-offer-popup-actions');
  const ctaBtn = el('button', 'gp-offer-cta-btn');
  ctaBtn.type = 'button';
  const fullTermsBtn = el('button', 'gp-offer-terms-link', t('সম্পূর্ণ শর্তাবলি ও নীতিমালা', 'Full Terms & Conditions'));
  fullTermsBtn.type = 'button';
  fullTermsBtn.onclick = () => void openWalletTermsModal();
  const closeBottom = el('button', 'gp-offer-popup-dismiss', t('বন্ধ করুন', 'Close'));
  closeBottom.type = 'button';
  closeBottom.onclick = () => detailPopup.close();

  actionsRow.append(ctaBtn, fullTermsBtn, closeBottom);
  body.append(badge, title, detailsWrap, termsDetails, actionsRow);
  sheet.append(close, img, body);
  detailPopup.append(sheet);

  detailPopup.addEventListener('click', (e) => { if (e.target === detailPopup) detailPopup.close(); });
  detailPopup.addEventListener('close', () => {
    if (!termsPopup?.open) {
      popupOpen = false;
      for (const s of sliders) s.resume();
    }
    try { lastFocus?.focus?.({ preventScroll: true }); } catch {}
  });
  document.body.append(detailPopup);
  detailPopup._parts = { img, title, detailsWrap, termsDetails, termsBody, ctaBtn, fullTermsBtn, close };
  return detailPopup;
}

export function openOfferPopup(offer) {
  const p = ensureDetailPopup();
  const { img, title, detailsWrap, termsDetails, termsBody, ctaBtn, fullTermsBtn, close } = p._parts;
  img.src = offer.src || offer.image_url;
  img.alt = offer.alt || pick(offer.title);
  title.textContent = pick(offer.title);
  renderSafeTermsText(detailsWrap, pick(offer.details));
  const bannerTerms = pick(offer.terms);
  if (bannerTerms) {
    termsDetails.hidden = false;
    termsDetails.open = false;
    // The pink <summary> is the single heading: drop a redundant leading "এই অফারের নিয়মাবলি" / "Offer Rules" line.
    renderSafeTermsText(termsBody, stripLeadingRulesHeading(bannerTerms));
  } else {
    termsDetails.hidden = true;
  }
  fullTermsBtn.textContent = t('সম্পূর্ণ শর্তাবলি ও নীতিমালা', 'Full Terms & Conditions');
  const actionType = offer.action_type || 'none';
  const ctaText = pick(offer.cta) || defaultCtaFor(actionType);
  if (actionType !== 'none' && ctaText) {
    ctaBtn.hidden = false;
    ctaBtn.textContent = ctaText;
    ctaBtn.onclick = () => {
      p.close();
      navigateToAction(offer);
    };
  } else {
    ctaBtn.hidden = true;
  }
  lastFocus = document.activeElement;
  popupOpen = true;
  for (const s of sliders) s.pause();
  if (!p.open) p.showModal();
  close.focus({ preventScroll: true });
}

// ============================================================
// Normalize API banner rows into slider items
// ============================================================
export function normalizeBannerItems(rows) {
  if (!Array.isArray(rows) || !rows.length) return [];
  return rows.map((b) => ({
    id: b.id,
    src: b.image_url || b.src,
    w: 1200,
    h: 375,
    action_type: b.action_type || 'none',
    action_url: b.action_url || '',
    title: [b.title || '', b.title_en || b.title || ''],
    alt: b.alt_text || b.title || '',
    details: [b.description || '', b.description_en || b.description || ''],
    terms: [b.terms || DEFAULT_TERMS_BN, b.terms_en || b.terms || DEFAULT_TERMS_EN],
    cta: [b.cta_label || '', b.cta_label_en || b.cta_label || ''],
  }));
}

export function buildOfferItems(banners) {
  const normalized = normalizeBannerItems(banners);
  return normalized.length ? normalized : GP_OFFERS;
}

// ============================================================
// Continuous 3-second One-Direction Seamless Infinite Slider
// ============================================================
function makeSlide(item, index, clone) {
  const b = el('button', 'gp-offer-slide');
  b.type = 'button';
  b.dataset.offerIndex = String(index);
  if (clone) {
    b.setAttribute('aria-hidden', 'true');
    b.tabIndex = -1;
    b.dataset.clone = '1';
  } else {
    b.setAttribute('aria-label', pick(item.title) + ' — ' + t('বিস্তারিত দেখুন', 'view details'));
  }
  const img = document.createElement('img');
  const eager = index === 0 && !clone;
  if (eager) {
    img.src = item.src;
    img.setAttribute('fetchpriority', 'high');
    img.loading = 'eager';
  } else {
    img.src = 'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 375"%3E%3C/svg%3E';
    img.dataset.src = item.src;
    img.loading = 'lazy';
  }
  img.alt = item.alt || pick(item.title);
  img.decoding = 'async';
  img.width = item.w || 1200;
  img.height = item.h || 375;
  img.draggable = false;
  b.append(img);
  return b;
}

export function mountOfferSlider(root, items) {
  if (!root) return null;
  if (root._gpSliderCleanup) {
    root._gpSliderCleanup();
    root._gpSliderCleanup = null;
  }
  const list = Array.isArray(items) ? items : [];
  const n = list.length;
  if (!n) {
    root.hidden = true;
    root.replaceChildren();
    return null;
  }
  root.hidden = false;
  root.dataset.gpOfferMounted = '1';
  root.classList.add('gp-offer-slider');
  root.classList.toggle('many-dots', n > 10);

  const viewport = el('div', 'gp-offer-viewport');
  const track = el('div', 'gp-offer-track');
  const loop = n > 1;
  if (loop) track.append(makeSlide(list[n - 1], n - 1, true));
  list.forEach((it, i) => track.append(makeSlide(it, i, false)));
  if (loop) track.append(makeSlide(list[0], 0, true));

  const dots = el('div', 'gp-offer-dots');
  dots.setAttribute('role', 'tablist');
  dots.setAttribute('aria-label', t('ব্যানার নির্বাচন', 'Choose banner'));
  if (!loop) dots.hidden = true;
  list.forEach((it, i) => {
    const d = el('button');
    d.type = 'button';
    d.setAttribute('aria-label', pick(it.title));
    d.setAttribute('aria-pressed', String(i === 0));
    d.onclick = (e) => { e.stopPropagation(); goToReal(i); start(); };
    dots.append(d);
  });

  viewport.append(track, dots);
  root.replaceChildren(viewport);

  let pos = loop ? 1 : 0;
  let timer = null;
  let animating = false;
  let touching = false;
  let fallback = null;
  let visible = true;

  const reduce = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const realIndex = () => (!loop ? 0 : (pos - 1 + n) % n);

  function hydrateSlide(elSlide) {
    const img = elSlide?.querySelector?.('img[data-src]');
    if (img && img.dataset.src) {
      img.src = img.dataset.src;
      delete img.dataset.src;
    }
  }

  function hydrateAround(r) {
    const targets = new Set([r, (r + 1) % n, (r - 1 + n) % n]);
    for (const sEl of track.children) {
      const idx = Number(sEl.dataset.offerIndex);
      if (targets.has(idx)) hydrateSlide(sEl);
    }
  }

  function paint() {
    const r = realIndex();
    [...dots.children].forEach((d, i) => d.setAttribute('aria-pressed', String(i === r)));
  }

  function place(animate, dx = 0) {
    track.style.transition = animate && !reduce() ? 'transform ' + ANIM_MS + 'ms cubic-bezier(.22,.61,.36,1)' : 'none';
    track.style.transform = dx ? 'translate3d(calc(' + (-pos * 100) + '% + ' + dx + 'px),0,0)' : 'translate3d(' + (-pos * 100) + '%,0,0)';
  }

  function snap() {
    clearTimeout(fallback);
    fallback = null;
    animating = false;
    if (!loop) return;
    if (pos === n + 1) { pos = 1; place(false); }
    else if (pos === 0) { pos = n; place(false); }
  }

  function step(delta) {
    if (!loop) return;
    hydrateAround((realIndex() + delta + n) % n);
    if (animating) snap();
    pos += delta;
    animating = !reduce();
    paint();
    place(true);
    if (animating) fallback = setTimeout(snap, ANIM_MS + 100);
    else snap();
  }

  function goToReal(idx) {
    if (!loop) return;
    hydrateAround(((idx % n) + n) % n);
    snap();
    pos = ((idx % n) + n) % n + 1;
    animating = !reduce();
    paint();
    place(true);
    if (animating) fallback = setTimeout(snap, ANIM_MS + 100);
    else snap();
  }

  function stop() {
    if (timer) { clearInterval(timer); timer = null; }
  }

  let prewarmTimer = null;
  function start() {
    stop();
    if (!loop || reduce() || popupOpen || touching || document.hidden || !visible) return;
    if (!prewarmTimer) prewarmTimer = setTimeout(() => { hydrateAround(realIndex()); }, 2000);
    timer = setInterval(() => step(1), SLIDE_MS);
  }

  track.addEventListener('transitionend', (e) => {
    if (e.target === track && e.propertyName === 'transform') snap();
  });

  // Swipe & tap handling
  let sx = 0, sy = 0, dx = 0, dragging = false, moved = false;
  viewport.addEventListener('pointerdown', (e) => {
    if (e.target.closest('.gp-offer-dots')) return;
    hydrateAround(realIndex());
    touching = true;
    stop();
    sx = e.clientX; sy = e.clientY; dx = 0; dragging = true; moved = false;
    if (animating) snap();
  });
  viewport.addEventListener('pointermove', (e) => {
    if (!dragging || !loop) return;
    const mx = e.clientX - sx, my = e.clientY - sy;
    if (!moved && Math.abs(mx) > 8 && Math.abs(mx) > Math.abs(my)) moved = true;
    if (moved) { dx = mx; place(false, dx); }
  });
  const endDrag = () => {
    if (!dragging) return;
    dragging = false;
    touching = false;
    if (moved && loop) {
      const w = viewport.clientWidth || 320;
      if (dx < -Math.min(50, w * 0.14)) step(1);
      else if (dx > Math.min(50, w * 0.14)) step(-1);
      else place(true);
    }
    start();
  };
  viewport.addEventListener('pointerup', endDrag);
  viewport.addEventListener('pointercancel', endDrag);
  viewport.addEventListener('mouseenter', () => { touching = true; stop(); });
  viewport.addEventListener('mouseleave', () => { touching = false; start(); });

  track.addEventListener('click', (e) => {
    if (moved) { moved = false; return; }
    const btn = e.target.closest('.gp-offer-slide');
    if (!btn) return;
    const idx = Number(btn.dataset.offerIndex);
    if (Number.isInteger(idx) && list[idx]) openOfferPopup(list[idx]);
  });

  const onVis = () => { if (document.hidden) stop(); else start(); };
  document.addEventListener('visibilitychange', onVis);

  let io = null;
  if (typeof IntersectionObserver === 'function') {
    io = new IntersectionObserver((entries) => {
      visible = entries[0]?.isIntersecting !== false;
      if (visible) start(); else stop();
    }, { threshold: 0.15 });
    io.observe(root);
  }

  const ctrl = { pause: stop, resume: start };
  sliders.add(ctrl);
  place(false);
  paint();
  start();

  root._gpSliderCleanup = () => {
    stop();
    clearTimeout(fallback);
    if (prewarmTimer) { clearTimeout(prewarmTimer); prewarmTimer = null; }
    sliders.delete(ctrl);
    document.removeEventListener('visibilitychange', onVis);
    if (io) io.disconnect();
  };

  return ctrl;
}

export async function syncLiveHomeBanners(root) {
  if (!root) return;
  try {
    const res = await fetch('/api/banners', { cache: 'no-store' });
    if (!res.ok) return;
    const data = await res.json();
    if (!Array.isArray(data?.banners)) return;
    const key = JSON.stringify(data.banners.map((b) => [b.id, b.updated_at, b.sort_order, b.image_url, b.title]));
    if (root.dataset.gpBannersKey === key) return;
    root.dataset.gpBannersKey = key;
    mountOfferSlider(root, normalizeBannerItems(data.banners));
  } catch {}
}
