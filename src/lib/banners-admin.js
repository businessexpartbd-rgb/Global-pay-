// Admin panel controller for Homepage Banner Slider Manager (#home-banners-admin).
// Auto-optimizes uploaded images to WebP (max width 1200px) on the client before saving to D1.

async function optimizeBannerFile(file) {
  const origBytes = file.size || 0;
  const bitmap = await createImageBitmap(file);
  const maxW = 1200;
  const scale = bitmap.width > maxW ? maxW / bitmap.width : 1;
  const w = Math.max(1, Math.round(bitmap.width * scale));
  const h = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(bitmap, 0, 0, w, h);
  if (typeof bitmap.close === 'function') bitmap.close();

  const tryEncode = (mime, q) => canvas.toDataURL(mime, q);
  let dataUrl = tryEncode('image/webp', 0.83);
  if (!dataUrl.startsWith('data:image/webp;base64,')) {
    dataUrl = tryEncode('image/jpeg', 0.82);
  }
  const mime = dataUrl.startsWith('data:image/webp;') ? 'image/webp' : 'image/jpeg';
  // Step quality down if above 280KB binary ceiling (~375KB base64)
  let q = 0.78;
  while (dataUrl.length > 375000 && q >= 0.45) {
    dataUrl = tryEncode(mime, q);
    q -= 0.08;
  }
  const b64 = dataUrl.slice(dataUrl.indexOf(',') + 1);
  const optBytes = Math.floor((b64.length * 3) / 4);
  return { dataUrl, w, h, origBytes, optBytes, mime };
}

export function wireHomeBannersAdmin({ api, t, isActive }) {
  const $ = (id) => document.getElementById(id);
  const statusEl = $('hb-admin-status');
  const form = $('hb-admin-form');
  const idInput = $('hb-id');
  const fileInput = $('hb-file');
  const urlInput = $('hb-image-url');
  const previewWrap = $('hb-preview-wrap');
  const previewImg = $('hb-preview-img');
  const previewMeta = $('hb-preview-meta');
  const titleInput = $('hb-title');
  const altInput = $('hb-alt');
  const descInput = $('hb-desc');
  const termsInput = $('hb-terms');
  const ctaInput = $('hb-cta');
  const titleEnInput = $('hb-title-en');
  const descEnInput = $('hb-desc-en');
  const termsEnInput = $('hb-terms-en');
  const ctaEnInput = $('hb-cta-en');
  const enFields = $('hb-en-fields');
  const actionSelect = $('hb-action-type');
  const actionUrlWrap = $('hb-action-url-wrap');
  const actionUrlInput = $('hb-action-url');
  const sortInput = $('hb-sort');
  const enabledInput = $('hb-enabled');
  const submitBtn = $('hb-submit');
  const cancelBtn = $('hb-cancel');
  const refreshBtn = $('hb-refresh');
  const listEl = $('hb-admin-list');

  if (!form || !listEl) return { refresh: async () => {}, clear: () => {} };

  const actionLabels = {
    none: t('কোনোটি নয়', 'None'),
    deposit: t('অ্যাড মানি / ডিপোজিট', 'Add Money / Deposit'),
    recharge: t('মোবাইল রিচার্জ', 'Mobile Recharge'),
    offers: t('মাই অফার', 'My Offers'),
    invite: t('ইনভাইট / রেফারেল', 'Invite / Referral'),
    send: t('সেন্ড মানি', 'Send Money'),
    withdraw: t('ক্যাশ আউট', 'Cash Out'),
    support: t('সাপোর্ট', 'Support'),
    url: t('কাস্টম লিংক', 'Custom URL'),
  };

  let pendingImageData = '';
  let generation = 0;

  const syncActionUrl = () => {
    const isUrl = actionSelect?.value === 'url';
    if (actionUrlWrap) actionUrlWrap.hidden = !isUrl;
    if (actionUrlInput) actionUrlInput.required = isUrl;
  };
  actionSelect?.addEventListener('change', syncActionUrl);
  syncActionUrl();

  function resetForm() {
    form.reset();
    if (idInput) idInput.value = '';
    pendingImageData = '';
    if (previewWrap) previewWrap.hidden = true;
    if (previewImg) previewImg.src = '';
    if (previewMeta) previewMeta.textContent = '';
    if (enabledInput) enabledInput.checked = true;
    if (submitBtn) submitBtn.textContent = t('কার্ড সেভ ও লাইভ করুন', 'Save & Publish Card');
    if (cancelBtn) cancelBtn.hidden = true;
    syncActionUrl();
  }

  fileInput?.addEventListener('change', async () => {
    const file = fileInput.files?.[0];
    if (!file) return;
    if (!/^image\/(jpeg|png|webp)$/i.test(file.type)) {
      statusEl.textContent = t('শুধুমাত্র JPG, PNG বা WebP ছবি আপলোড করুন।', 'Only JPG, PNG, or WebP images are allowed.');
      fileInput.value = '';
      return;
    }
    statusEl.textContent = t('ছবি অপ্টিমাইজ হচ্ছে...', 'Optimizing image...');
    try {
      const opt = await optimizeBannerFile(file);
      if (opt.optBytes > 300 * 1024) {
        statusEl.textContent = t('ছবি অনেক বড় (৩০০ KB-এর নিচে রাখুন)।', 'Image is too large (must be under 300 KB after optimization).');
        return;
      }
      pendingImageData = opt.dataUrl;
      if (previewImg) previewImg.src = opt.dataUrl;
      if (previewMeta) {
        previewMeta.textContent = `${(opt.origBytes / 1024).toFixed(1)} KB → ${(opt.optBytes / 1024).toFixed(1)} KB · ${opt.w}×${opt.h} (${opt.mime.replace('image/', '').toUpperCase()})`;
      }
      if (previewWrap) previewWrap.hidden = false;
      statusEl.textContent = t('ছবি অপ্টিমাইজ সম্পন্ন!', 'Image optimized!');
    } catch {
      statusEl.textContent = t('ছবি প্রসেস করা যায়নি। অন্য ছবি চেষ্টা করুন।', 'Could not process image. Try another file.');
    }
  });

  function fillForEdit(b) {
    if (idInput) idInput.value = b.id;
    pendingImageData = '';
    if (fileInput) fileInput.value = '';
    if (urlInput) urlInput.value = b.image_url || '';
    if (previewImg) previewImg.src = b.image_url || '';
    if (previewMeta) previewMeta.textContent = b.image_url || '';
    if (previewWrap) previewWrap.hidden = !b.image_url;
    if (titleInput) titleInput.value = b.title || '';
    if (altInput) altInput.value = b.alt_text || '';
    if (descInput) descInput.value = b.description || '';
    if (termsInput) termsInput.value = b.terms || '';
    if (ctaInput) ctaInput.value = b.cta_label || '';
    if (titleEnInput) titleEnInput.value = b.title_en || '';
    if (descEnInput) descEnInput.value = b.description_en || '';
    if (termsEnInput) termsEnInput.value = b.terms_en || '';
    if (ctaEnInput) ctaEnInput.value = b.cta_label_en || '';
    if (enFields) enFields.open = Boolean(b.title_en || b.description_en || b.terms_en || b.cta_label_en);
    if (actionSelect) actionSelect.value = b.action_type || 'none';
    if (actionUrlInput) actionUrlInput.value = b.action_url || '';
    if (sortInput) sortInput.value = String(b.sort_order ?? 0);
    if (enabledInput) enabledInput.checked = Number(b.enabled) === 1;
    if (submitBtn) submitBtn.textContent = t('পরিবর্তন সেভ করুন', 'Update Card');
    if (cancelBtn) cancelBtn.hidden = false;
    syncActionUrl();
    titleInput?.focus();
  }

  function renderList(banners) {
    listEl.replaceChildren();
    if (!banners.length) {
      const p = document.createElement('p');
      p.textContent = t('কোনো ব্যানার কার্ড নেই।', 'No banner cards yet.');
      listEl.append(p);
      return;
    }
    for (let i = 0; i < banners.length; i++) {
      const b = banners[i];
      const card = document.createElement('article');
      card.className = 'hb-list-card';

      const thumb = document.createElement('img');
      thumb.src = b.image_url;
      thumb.alt = b.alt_text || b.title || '';
      thumb.className = 'hb-list-thumb';

      const info = document.createElement('div');
      info.className = 'hb-list-info';
      const ttl = document.createElement('strong');
      ttl.textContent = b.title || b.id;
      const meta = document.createElement('div');
      meta.className = 'hb-list-meta';
      const act = document.createElement('span');
      act.className = 'sms-tag is-free';
      act.textContent = actionLabels[b.action_type] || b.action_type;
      const st = document.createElement('span');
      st.className = 'sms-tag ' + (Number(b.enabled) === 1 ? 'is-used' : 'is-manual');
      st.textContent = Number(b.enabled) === 1 ? t('চালু', 'Live') : t('বন্ধ', 'Hidden');
      meta.append(act, st);
      info.append(ttl, meta);

      const controls = document.createElement('div');
      controls.className = 'hb-list-actions';

      const mkBtn = (label, onClick, disabled = false) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.textContent = label;
        btn.disabled = disabled;
        btn.onclick = onClick;
        return btn;
      };

      controls.append(
        mkBtn('↑', async () => { await api('ledger-banner-reorder', { id: b.id, direction: 'up' }); await refresh(); }, i === 0),
        mkBtn('↓', async () => { await api('ledger-banner-reorder', { id: b.id, direction: 'down' }); await refresh(); }, i === banners.length - 1),
        mkBtn(Number(b.enabled) === 1 ? t('বন্ধ করুন', 'Hide') : t('চালু করুন', 'Show'), async () => {
          await api('ledger-banner-toggle', { id: b.id, enabled: Number(b.enabled) !== 1 });
          await refresh();
        }),
        mkBtn(t('এডিট', 'Edit'), () => fillForEdit(b)),
        mkBtn(t('ডিলিট', 'Delete'), async () => {
          if (!confirm(t('এই ব্যানার কার্ডটি স্থায়ীভাবে মুছবেন?', 'Permanently delete this banner card?'))) return;
          await api('ledger-banner-delete', { id: b.id });
          if (idInput?.value === b.id) resetForm();
          await refresh();
          statusEl.textContent = t('কার্ড মুছে ফেলা হয়েছে।', 'Banner card deleted.');
        })
      );

      card.append(thumb, info, controls);
      listEl.append(card);
    }
  }

  async function refresh() {
    const rev = ++generation;
    statusEl.textContent = t('লোড হচ্ছে...', 'Loading...');
    try {
      const data = await api('ledger-banner-list');
      if (!isActive() || rev !== generation) return;
      renderList(Array.isArray(data.banners) ? data.banners : []);
      statusEl.textContent = '';
    } catch {
      if (isActive() && rev === generation) statusEl.textContent = t('ব্যানার তালিকা লোড হয়নি।', 'Could not load banners.');
    }
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    submitBtn.disabled = true;
    statusEl.textContent = t('সেভ হচ্ছে...', 'Saving...');
    try {
      const payload = {
        id: idInput?.value || undefined,
        title: titleInput?.value || '',
        alt_text: altInput?.value || '',
        description: descInput?.value || '',
        terms: termsInput?.value || '',
        cta_label: ctaInput?.value || '',
        title_en: titleEnInput?.value || '',
        description_en: descEnInput?.value || '',
        terms_en: termsEnInput?.value || '',
        cta_label_en: ctaEnInput?.value || '',
        action_type: actionSelect?.value || 'none',
        action_url: actionUrlInput?.value || '',
        sort_order: Number(sortInput?.value || 0),
        enabled: enabledInput ? enabledInput.checked : true,
      };
      if (pendingImageData) payload.image_data = pendingImageData;
      else if (urlInput?.value?.trim()) payload.image_url = urlInput.value.trim();
      await api('ledger-banner-save', payload);
      resetForm();
      await refresh();
      statusEl.textContent = t('ব্যানার কার্ড সেভ ও লাইভ হয়েছে!', 'Banner card saved & published live!');
    } catch (err) {
      statusEl.textContent = err?.code === 'image_required'
        ? t('একটি ব্যানার ছবি আপলোড করুন অথবা ইমেজ URL দিন।', 'Upload a banner image or provide an image URL.')
        : t('ব্যানার সেভ হয়নি। ছবি ও তথ্য যাচাই করুন।', 'Could not save banner. Check image and fields.');
    } finally {
      submitBtn.disabled = false;
    }
  });

  cancelBtn?.addEventListener('click', resetForm);
  refreshBtn?.addEventListener('click', () => void refresh());

  return {
    refresh,
    clear() {
      generation++;
      resetForm();
      statusEl.textContent = '';
      listEl.replaceChildren();
    },
  };
}
