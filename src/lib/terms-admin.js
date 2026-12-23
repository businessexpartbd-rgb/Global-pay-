// Admin panel controller for Bilingual Global Terms & Conditions (#terms-admin)
// Uses the exact same renderTermsContent() auto-formatter as the live Wallet modal!
import { renderTermsContent } from './terms-format.js';

export function wireTermsAdmin({ api, t, isActive }) {
  const $ = (id) => document.getElementById(id);
  const statusEl = $('terms-admin-status');
  const form = $('terms-admin-form');
  const titleBn = $('ta-title-bn');
  const titleEn = $('ta-title-en');
  const bodyBn = $('ta-body-bn');
  const bodyEn = $('ta-body-en');
  const cBadgeBn = $('ta-custom-badge-bn');
  const cBadgeEn = $('ta-custom-badge-en');
  const cTitleBn = $('ta-custom-title-bn');
  const cTitleEn = $('ta-custom-title-en');
  const cRef = $('ta-custom-ref');
  const cBodyBn = $('ta-custom-body-bn');
  const cBodyEn = $('ta-custom-body-en');
  const saveBtn = $('ta-save-btn');
  const updatedEl = $('ta-updated-at');
  const prevBox = $('ta-preview-box');
  const prevBnBtn = $('ta-prev-bn');
  const prevEnBtn = $('ta-prev-en');

  if (!form || !prevBox) return { refresh: async () => {}, clear: () => {} };

  let previewLang = 'bn';
  let generation = 0;

  const fmtDhaka = (iso) => {
    if (!iso) return '';
    try {
      const d = new Date(iso);
      if (!Number.isFinite(d.getTime())) return '';
      return d.toLocaleString(document.documentElement.lang === 'en' ? 'en-BD' : 'bn-BD', { timeZone: 'Asia/Dhaka' }) + ' (UTC+6)';
    } catch { return iso; }
  };

  const readDraft = () => ({
    title_bn: titleBn?.value || '',
    title_en: titleEn?.value || '',
    body_bn: bodyBn?.value || '',
    body_en: bodyEn?.value || '',
    custom_badge_bn: cBadgeBn?.value || '',
    custom_badge_en: cBadgeEn?.value || '',
    custom_title_bn: cTitleBn?.value || '',
    custom_title_en: cTitleEn?.value || '',
    custom_ref: cRef?.value || '',
    custom_body_bn: cBodyBn?.value || '',
    custom_body_en: cBodyEn?.value || '',
  });

  function updatePreview() {
    prevBnBtn?.setAttribute('aria-selected', String(previewLang === 'bn'));
    prevEnBtn?.setAttribute('aria-selected', String(previewLang === 'en'));
    renderTermsContent(prevBox, readDraft(), previewLang);
  }

  prevBnBtn?.addEventListener('click', () => { previewLang = 'bn'; updatePreview(); });
  prevEnBtn?.addEventListener('click', () => { previewLang = 'en'; updatePreview(); });

  for (const inp of [titleBn, titleEn, bodyBn, bodyEn, cBadgeBn, cBadgeEn, cTitleBn, cTitleEn, cRef, cBodyBn, cBodyEn]) {
    inp?.addEventListener('input', updatePreview);
  }

  async function refresh() {
    const rev = ++generation;
    statusEl.textContent = t('লোড হচ্ছে...', 'Loading...');
    try {
      const data = await api('ledger-terms-get');
      if (!isActive() || rev !== generation) return;
      const tm = data.terms || {};
      if (titleBn) titleBn.value = tm.title_bn || '';
      if (titleEn) titleEn.value = tm.title_en || '';
      if (bodyBn) bodyBn.value = tm.body_bn || '';
      if (bodyEn) bodyEn.value = tm.body_en || '';
      if (cBadgeBn) cBadgeBn.value = tm.custom_badge_bn || '';
      if (cBadgeEn) cBadgeEn.value = tm.custom_badge_en || '';
      if (cTitleBn) cTitleBn.value = tm.custom_title_bn || '';
      if (cTitleEn) cTitleEn.value = tm.custom_title_en || '';
      if (cRef) cRef.value = tm.custom_ref || '';
      if (cBodyBn) cBodyBn.value = tm.custom_body_bn || '';
      if (cBodyEn) cBodyEn.value = tm.custom_body_en || '';
      if (updatedEl) updatedEl.textContent = tm.updated_at ? t('সর্বশেষ আপডেট: ', 'Last updated: ') + fmtDhaka(tm.updated_at) : '';
      updatePreview();
      statusEl.textContent = '';
    } catch {
      if (isActive() && rev === generation) statusEl.textContent = t('শর্তাবলি লোড হয়নি।', 'Could not load Terms & Conditions.');
    }
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    saveBtn.disabled = true;
    statusEl.textContent = t('লাইভ সেভ হচ্ছে...', 'Publishing live...');
    try {
      const data = await api('ledger-terms-save', readDraft());
      const ts = fmtDhaka(data?.terms?.updated_at);
      if (updatedEl && ts) updatedEl.textContent = t('সর্বশেষ আপডেট: ', 'Last updated: ') + ts;
      statusEl.textContent = t('লাইভ সেভ সম্পন্ন! ', 'Published live! ') + (ts ? '(' + ts + ')' : '');
      updatePreview();
    } catch {
      statusEl.textContent = t('সেভ করা যায়নি। আবার চেষ্টা করুন।', 'Could not save. Try again.');
    } finally {
      saveBtn.disabled = false;
    }
  });

  return {
    refresh,
    clear() {
      generation++;
      statusEl.textContent = '';
      prevBox.replaceChildren();
    },
  };
}
