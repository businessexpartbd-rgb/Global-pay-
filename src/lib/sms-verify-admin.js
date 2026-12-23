// Admin panel controller for Layer 2 SMS TrxID Auto-Verification (#sms-verify-admin).
export function wireSmsVerifyAdmin({ api, t, isActive }) {
  const $ = (id) => document.getElementById(id);
  const statusEl = $('sms-verify-status');
  const toggleBtn = $('sms-verify-toggle');
  const modeBadge = $('sms-verify-mode-badge');
  const webhookUrlInput = $('sms-verify-webhook-url');
  const copyUrlBtn = $('sms-verify-copy-url');
  const secretHintEl = $('sms-verify-secret-hint');
  const rotateBtn = $('sms-verify-rotate-secret');
  const newSecretBox = $('sms-verify-new-secret-box');
  const newSecretInput = $('sms-verify-new-secret');
  const copySecretBtn = $('sms-verify-copy-secret');
  const testProvider = $('sms-verify-test-provider');
  const testBtn = $('sms-verify-send-test');
  const clearTestBtn = $('sms-verify-clear-tests');
  const refreshBtn = $('sms-verify-refresh');
  const listEl = $('sms-verify-list');
  const countsEl = $('sms-verify-counts');

  if (!statusEl || !listEl) return { refresh: async () => {}, clear: () => {} };

  const providerLabels = { bkash: 'bKash', nagad: t('নগদ', 'Nagad'), rocket: t('রকেট', 'Rocket'), upay: t('উপায়', 'Upay') };
  let state = { enforce_mode: 'off', real_count: 0, test_count: 0, has_secret: false, secret_hint: '' };
  let generation = 0;

  const webhookUrl = 'https://globalpay.agency/api/sms-verify/ingest';
  if (webhookUrlInput) webhookUrlInput.value = webhookUrl;

  const fmtBdt = (paisa) => '৳' + (Number(paisa || 0) / 100).toLocaleString(document.documentElement.lang === 'en' ? 'en-BD' : 'bn-BD', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const fmtTime = (ms) => {
    if (!Number.isFinite(Number(ms)) || Number(ms) <= 0) return '';
    try {
      return new Date(Number(ms)).toLocaleString(document.documentElement.lang === 'en' ? 'en-BD' : 'bn-BD', { timeZone: 'Asia/Dhaka' }) + ' (UTC+6)';
    } catch { return new Date(Number(ms)).toLocaleString(); }
  };

  function paintControls() {
    const strict = state.enforce_mode === 'strict';
    if (modeBadge) {
      modeBadge.textContent = strict ? t('কড়া যাচাই চালু (STRICT)', 'Strict mode ON') : t('কড়া যাচাই বন্ধ (OFF)', 'Strict mode OFF');
      modeBadge.className = 'sms-mode-pill ' + (strict ? 'is-on' : 'is-off');
    }
    if (toggleBtn) {
      toggleBtn.textContent = strict
        ? t('কড়া SMS যাচাই বন্ধ করুন (OFF)', 'Turn Strict SMS Verify OFF')
        : t('কড়া SMS যাচাই চালু করুন (ON)', 'Turn Strict SMS Verify ON');
    }
    if (secretHintEl) {
      secretHintEl.textContent = state.has_secret
        ? t('সিক্রেট সেট আছে: ', 'Secret configured: ') + (state.secret_hint || '••••')
        : t('কোনো ওয়েবহুক সিক্রেট এখনো তৈরি করা হয়নি।', 'No webhook secret generated yet.');
    }
    if (countsEl) {
      countsEl.textContent = t('রিয়েল SMS: ', 'Real SMS: ') + state.real_count + ' · ' + t('টেস্ট SMS: ', 'Test SMS: ') + state.test_count;
    }
  }

  function renderList(rows) {
    listEl.replaceChildren();
    if (!rows.length) {
      const p = document.createElement('p');
      p.textContent = t('এখনো কোনো পেমেন্ট SMS পাওয়া যায়নি।', 'No payment SMS received yet.');
      listEl.append(p);
      return;
    }
    for (const row of rows) {
      const card = document.createElement('article');
      card.className = 'sms-log-card';
      const head = document.createElement('div');
      head.className = 'sms-log-head';
      const prov = document.createElement('strong');
      prov.textContent = (providerLabels[row.provider] || row.provider) + ' · ' + row.trx;
      const amt = document.createElement('b');
      amt.textContent = fmtBdt(row.amount);
      head.append(prov, amt);

      const meta = document.createElement('div');
      meta.className = 'sms-log-meta';
      const statusTag = document.createElement('span');
      statusTag.className = 'sms-tag ' + (row.is_test ? 'is-test' : row.used_order_id ? 'is-used' : 'is-free');
      statusTag.textContent = row.is_test
        ? t('টেস্ট', 'Test')
        : row.used_order_id
          ? t('ব্যবহৃত', 'Used')
          : t('ব্যবহারযোগ্য', 'Unused');
      const senderTxt = document.createElement('small');
      senderTxt.textContent = (row.sender ? t('প্রেরক: ', 'From: ') + row.sender + ' · ' : '') + fmtTime(row.received_at);
      meta.append(statusTag, senderTxt);

      card.append(head, meta);
      listEl.append(card);
    }
  }

  async function refresh() {
    const rev = ++generation;
    statusEl.textContent = t('লোড হচ্ছে...', 'Loading...');
    try {
      const data = await api('ledger-sms-status');
      if (!isActive() || rev !== generation) return;
      state = {
        enforce_mode: data.enforce_mode === 'strict' ? 'strict' : 'off',
        real_count: Number(data.real_count || 0),
        test_count: Number(data.test_count || 0),
        has_secret: Boolean(data.has_secret),
        secret_hint: data.secret_hint || '',
      };
      paintControls();
      renderList(Array.isArray(data.recent) ? data.recent : []);
      statusEl.textContent = '';
    } catch {
      if (isActive() && rev === generation) statusEl.textContent = t('SMS স্ট্যাটাস লোড হয়নি।', 'Could not load SMS status.');
    }
  }

  copyUrlBtn?.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(webhookUrl);
      statusEl.textContent = t('ওয়েবহুক URL কপি হয়েছে।', 'Webhook URL copied.');
    } catch {
      statusEl.textContent = t('কপি করা যায়নি।', 'Could not copy.');
    }
  });

  copySecretBtn?.addEventListener('click', async () => {
    if (!newSecretInput?.value) return;
    try {
      await navigator.clipboard.writeText(newSecretInput.value);
      statusEl.textContent = t('সিক্রেট কপি হয়েছে। এখন এটি Android SMS ফরোয়ার্ডারে পেস্ট করুন।', 'Secret copied. Paste it into your Android SMS forwarder now.');
    } catch {
      statusEl.textContent = t('কপি করা যায়নি।', 'Could not copy.');
    }
  });

  toggleBtn?.addEventListener('click', async () => {
    const next = state.enforce_mode === 'strict' ? 'off' : 'strict';
    if (next === 'strict' && state.real_count === 0) {
      const ok = confirm(t(
        'এখনো কোনো রিয়েল পেমেন্ট SMS আসেনি! এখনই কড়া যাচাই চালু করলে নতুন অর্ডারের TrxID মেলানো যাবে না যতক্ষণ না আপনার Android ফোনে SMS ফরোয়ার্ডার যুক্ত করেন। তবুও চালু করবেন?',
        '0 real payment SMS have been received yet! Turning Strict Mode ON now will reject orders until your Android SMS forwarder is connected. Continue anyway?'
      ));
      if (!ok) return;
    }
    toggleBtn.disabled = true;
    try {
      await api('ledger-sms-toggle', { enforce_mode: next });
      await refresh();
      statusEl.textContent = next === 'strict' ? t('কড়া SMS যাচাই চালু হয়েছে।', 'Strict SMS verification enabled.') : t('কড়া SMS যাচাই বন্ধ করা হয়েছে।', 'Strict SMS verification disabled.');
    } catch {
      statusEl.textContent = t('পরিবর্তন সেভ হয়নি।', 'Could not save mode.');
    } finally {
      toggleBtn.disabled = false;
    }
  });

  rotateBtn?.addEventListener('click', async () => {
    if (state.has_secret && !confirm(t('নতুন সিক্রেট তৈরি করলে পুরনো সিক্রেট আর কাজ করবে না। এগোবেন?', 'Generating a new secret invalidates the previous one. Continue?'))) return;
    rotateBtn.disabled = true;
    try {
      const data = await api('ledger-sms-secret-rotate');
      if (newSecretInput && newSecretBox && data.secret) {
        newSecretInput.value = data.secret;
        newSecretBox.hidden = false;
      }
      await refresh();
      statusEl.textContent = t('নতুন সিক্রেট তৈরি হয়েছে — এটি শুধু একবারই দেখানো হবে, এখনই কপি করে রাখুন।', 'New secret generated — shown only once, copy it now.');
    } catch {
      statusEl.textContent = t('সিক্রেট তৈরি করা যায়নি।', 'Could not generate secret.');
    } finally {
      rotateBtn.disabled = false;
    }
  });

  testBtn?.addEventListener('click', async () => {
    testBtn.disabled = true;
    try {
      const provider = testProvider?.value || 'bkash';
      const data = await api('ledger-sms-test', { provider });
      await refresh();
      statusEl.textContent = t('টেস্ট SMS পার্স সফল: ', 'Test SMS parsed: ') + (data.sample?.trx || '');
    } catch {
      statusEl.textContent = t('টেস্ট SMS পাঠানো যায়নি।', 'Test SMS failed.');
    } finally {
      testBtn.disabled = false;
    }
  });

  clearTestBtn?.addEventListener('click', async () => {
    clearTestBtn.disabled = true;
    try {
      await api('ledger-sms-clear-tests');
      await refresh();
      statusEl.textContent = t('সব টেস্ট SMS মুছে ফেলা হয়েছে।', 'All test SMS cleared.');
    } catch {
      statusEl.textContent = t('টেস্ট SMS মোছা যায়নি।', 'Could not clear test SMS.');
    } finally {
      clearTestBtn.disabled = false;
    }
  });

  refreshBtn?.addEventListener('click', () => void refresh());

  return {
    refresh,
    clear() {
      generation++;
      statusEl.textContent = '';
      if (newSecretInput) newSecretInput.value = '';
      if (newSecretBox) newSecretBox.hidden = true;
      listEl.replaceChildren();
    },
  };
}
