// Admin panel Offer & Section Push Notification sender and history manager.
export function wireOfferPushAdmin({ api, t, isActive }) {
  const $ = (id) => document.getElementById(id);
  const form = $('offer-push-form');
  const targetMode = $('offer-push-target-mode');
  const targetUidWrap = $('offer-push-uid-wrap');
  const targetUidInput = $('offer-push-uid');
  const statusEl = $('offer-push-status');
  const listEl = $('offer-push-list');
  const subCountEl = $('offer-push-sub-count');
  const refreshBtn = $('offer-push-refresh');
  let generation = 0;

  if (!form || !listEl) {
    return { refresh: async () => {}, clear: () => {} };
  }

  const updateTargetVisibility = () => {
    const isSingle = targetMode?.value === 'single';
    if (targetUidWrap) targetUidWrap.hidden = !isSingle;
    if (targetUidInput) targetUidInput.required = isSingle;
  };
  targetMode?.addEventListener('change', updateTargetVisibility);
  updateTargetVisibility();

  const sectionNames = {
    offers: t('অফার', 'Offers'),
    mobile: t('মোবাইল প্যাক', 'Mobile packs'),
    bill: t('বিল পে', 'Bill Pay'),
    bank: t('ব্যাংক ট্রান্সফার', 'Bank transfer'),
    deposit: t('অ্যাড মানি', 'Add Money'),
    withdraw: t('ক্যাশ আউট', 'Cash Out'),
    send: t('সেন্ড মানি', 'Send Money'),
    payment: t('পেমেন্ট', 'Payment'),
    history: t('হিসাব', 'History'),
    support: t('সাপোর্ট', 'Support'),
    notices: t('ঘোষণা', 'Notice'),
  };

  function clear() {
    ++generation;
    listEl.replaceChildren();
    if (statusEl) statusEl.textContent = '';
  }

  async function refresh() {
    if (!isActive()) return;
    const rev = ++generation;
    if (statusEl) statusEl.textContent = t('তালিকা লোড হচ্ছে…', 'Loading sent offers…');
    try {
      const data = await api('ledger-offer-push-list');
      if (rev !== generation || !isActive()) return;
      if (subCountEl) {
        subCountEl.textContent = t(
          'সক্রিয় পুশ ডিভাইস: ' + Number(data.subscribedDevices || 0),
          'Active push devices: ' + Number(data.subscribedDevices || 0),
        );
      }
      listEl.replaceChildren();
      const items = Array.isArray(data.items) ? data.items : [];
      if (!items.length) {
        const empty = document.createElement('p');
        empty.className = 'small';
        empty.textContent = t('এখনো কোনো অফার বা পুশ পাঠানো হয়নি।', 'No offers or push notifications sent yet.');
        listEl.append(empty);
      }
      for (const item of items) {
        const card = document.createElement('article');
        card.className = 'arb-card';
        const head = document.createElement('div');
        head.className = 'arb-head';
        const strong = document.createElement('strong');
        const secLabel = sectionNames[item.section] || item.section;
        strong.textContent = '[' + secLabel + '] ' + item.title;
        const del = document.createElement('button');
        del.type = 'button';
        del.textContent = t('মুছুন', 'Delete');
        del.onclick = async () => {
          del.disabled = true;
          try {
            await api('ledger-offer-push-delete', { id: item.id });
            if (isActive()) void refresh();
          } catch {
            del.disabled = false;
          }
        };
        head.append(strong, del);
        const sum = document.createElement('p');
        sum.textContent = item.summary;
        const meta = document.createElement('small');
        const targetLabel = item.target === 'all'
          ? t('সকল ইউজার (' + item.recipients + ')', 'All users (' + item.recipients + ')')
          : t('নির্দিষ্ট ইউজার: ' + item.target, 'User: ' + item.target);
        const when = Number.isFinite(item.created) ? new Date(item.created).toLocaleString() : '';
        meta.textContent =
          targetLabel +
          ' · ' +
          t('পড়েছে: ' + Number(item.read_count || 0) + '/' + Number(item.recipients || 0),
            'Read: ' + Number(item.read_count || 0) + '/' + Number(item.recipients || 0)) +
          (when ? ' · ' + when : '');
        card.append(head, sum, meta);
        listEl.append(card);
      }
      if (statusEl) statusEl.textContent = '';
    } catch {
      if (rev === generation && statusEl) {
        statusEl.textContent = t('তালিকা পাওয়া যায়নি।', 'Could not load sent offers.');
      }
    }
  }

  refreshBtn?.addEventListener('click', () => void refresh());

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!isActive()) return;
    const submit = form.querySelector('button[type="submit"]');
    const f = form.elements;
    const target = targetMode?.value === 'single' ? String(targetUidInput?.value || '').trim() : 'all';
    const payload = {
      target,
      section: String(f.section.value || 'offers'),
      category: String(f.category.value || '').trim(),
      title: String(f.title.value || '').trim(),
      summary: String(f.summary.value || '').trim(),
      details: String(f.details.value || '').trim(),
    };
    if (submit) submit.disabled = true;
    if (statusEl) statusEl.textContent = t('পুশ নোটিফিকেশন পাঠানো হচ্ছে…', 'Sending push notification…');
    try {
      const res = await api('ledger-offer-push-send', payload);
      form.reset();
      updateTargetVisibility();
      const push = res.push || {};
      const pushNote = push.queued
        ? t('পুশ ডেলিভারি কিউ হয়েছে', 'push queued')
        : t(
            'পুশ পাঠানো: ' + Number(push.sent || 0) + '/' + Number(push.attempted || 0) + ' ডিভাইস',
            'push sent: ' + Number(push.sent || 0) + '/' + Number(push.attempted || 0) + ' devices',
          );
      if (statusEl) {
        statusEl.textContent = t(
          'সফলভাবে পাঠানো হয়েছে · প্রাপক: ' + Number(res.recipients || 0) + ' জন · ' + pushNote,
          'Sent successfully · Recipients: ' + Number(res.recipients || 0) + ' · ' + pushNote,
        );
      }
      void refresh();
    } catch (err) {
      if (statusEl) {
        statusEl.textContent =
          err?.code === 'customer_not_found'
            ? t('এই ইউজার আইডি বা সাপোর্ট কোড পাওয়া যায়নি।', 'User ID or support code not found.')
            : t('পাঠানো যায়নি। সব ঘর সঠিকভাবে পূরণ করুন।', 'Could not send. Check all fields.');
      }
    } finally {
      if (submit) submit.disabled = false;
    }
  });

  return { refresh, clear };
}
