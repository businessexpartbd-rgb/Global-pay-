// Account-scoped, section-aware notice & Web Push UI.
// Only authenticated records are rendered; no invented rewards.
const iconPaths = {
  gift: 'M4 10h16v11H4z M3 6h18v4H3z M12 6v15 M12 6c-7 0-7-6-3-5 2 1 3 5 3 5s1-4 3-5c4-1 4 5-3 5',
  check: 'M20 11a8 8 0 1 1-4-7 M9 11l3 3 8-8',
  pending: 'M12 7v5l4 2 M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18',
  notice: 'M18 8a6 6 0 1 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9 M10 21h4'
};

const sectionLabels = {
  offers: ['অফার', 'Offers'],
  mobile: ['মোবাইল প্যাক', 'Mobile'],
  bill: ['বিল পে', 'Bill Pay'],
  bank: ['ব্যাংক', 'Bank'],
  deposit: ['অ্যাড মানি', 'Add Money'],
  withdraw: ['ক্যাশ আউট', 'Cash Out'],
  send: ['সেন্ড মানি', 'Send Money'],
  payment: ['পেমেন্ট', 'Payment'],
  history: ['হিসাব', 'History'],
  support: ['সাপোর্ট', 'Support'],
  notices: ['ঘোষণা', 'Notice'],
};

function icon(kind) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '1.7');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS(svg.namespaceURI, 'path');
  p.setAttribute('d', iconPaths[kind] || iconPaths.notice);
  svg.append(p);
  return svg;
}

function b64ToBytes(value) {
  const pad = '='.repeat((4 - (value.length % 4)) % 4);
  const raw = atob((value + pad).replaceAll('-', '+').replaceAll('_', '/'));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

function bytesToB64Url(buf) {
  if (!buf) return '';
  return btoa(String.fromCharCode(...new Uint8Array(buf)))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replace(/=+$/, '');
}

function formatBadge(n) {
  if (!Number.isFinite(n) || n <= 0) return '';
  return n > 99 ? '99+' : String(Math.floor(n));
}

export function walletNotices({ dialog, list, closeButton, api, allowed, t, lang, onUnavailable }) {
  let generation = 0;
  let badgeGeneration = 0;
  let checking = false;
  let pushSyncing = false;
  let lastTotal = 0;
  let lastCounts = {};
  let pendingFocus = null;
  let activeFilterSection = '';

  // Create reusable full-detail popup modal once per instance
  const detailDialog = document.createElement('dialog');
  detailDialog.className = 'gp-notice-detail-dialog';
  detailDialog.setAttribute('aria-labelledby', 'gp-notice-detail-title');
  const detailHead = document.createElement('header');
  detailHead.className = 'gp-notice-detail-head';
  const detailTitleWrap = document.createElement('div');
  const detailCat = document.createElement('span');
  detailCat.className = 'gp-notice-cat';
  const detailTitle = document.createElement('h3');
  detailTitle.id = 'gp-notice-detail-title';
  detailTitleWrap.append(detailCat, detailTitle);
  const detailCloseTop = document.createElement('button');
  detailCloseTop.type = 'button';
  detailCloseTop.textContent = '×';
  detailCloseTop.setAttribute('aria-label', t('বন্ধ করুন', 'Close'));
  detailHead.append(detailTitleWrap, detailCloseTop);

  const detailBody = document.createElement('div');
  detailBody.className = 'gp-notice-detail-body';
  const detailTime = document.createElement('small');
  detailTime.className = 'gp-notice-detail-time';
  const detailText = document.createElement('p');
  detailText.className = 'gp-notice-detail-text';
  const detailActions = document.createElement('div');
  detailActions.className = 'gp-notice-detail-actions';
  const detailCta = document.createElement('a');
  detailCta.className = 'gp-notice-detail-cta';
  detailCta.hidden = true;
  const detailCloseBtn = document.createElement('button');
  detailCloseBtn.type = 'button';
  detailCloseBtn.className = 'gp-notice-detail-close-btn';
  detailCloseBtn.textContent = t('বন্ধ করুন', 'Close');
  detailActions.append(detailCta, detailCloseBtn);
  detailBody.append(detailTime, detailText, detailActions);
  detailDialog.append(detailHead, detailBody);
  document.body.append(detailDialog);

  const closeDetail = () => {
    if (detailDialog.open) detailDialog.close();
  };
  detailCloseTop.addEventListener('click', closeDetail);
  detailCloseBtn.addEventListener('click', closeDetail);

  function applyBadges(total, counts = {}) {
    lastTotal = Number.isFinite(total) ? Math.max(0, Math.floor(total)) : 0;
    lastCounts = counts && typeof counts === 'object' ? { ...counts } : {};
    document.querySelectorAll('[data-wallet-notice-badge]').forEach((el) => {
      const sec = el.getAttribute('data-wallet-section-badge');
      const n = sec ? Number(lastCounts[sec] || 0) : lastTotal;
      const text = formatBadge(n);
      el.textContent = text;
      el.hidden = !text;
      if (text) {
        el.setAttribute('aria-label', t(text + 'টি অপঠিত নোটিফিকেশন', text + ' unread notifications'));
      }
    });
    try {
      if (lastTotal > 0 && typeof navigator.setAppBadge === 'function') {
        void navigator.setAppBadge(lastTotal);
      } else if (lastTotal === 0 && typeof navigator.clearAppBadge === 'function') {
        void navigator.clearAppBadge();
      }
    } catch {}
  }

  function clearBadges() {
    applyBadges(0, {});
  }

  const empty = (text) => {
    list.replaceChildren();
    const p = document.createElement('p');
    p.className = 'gp-notice-empty';
    p.textContent = text;
    list.append(p);
  };

  function dismiss(clearBadge = false) {
    ++generation;
    ++badgeGeneration;
    closeDetail();
    if (dialog.open) dialog.close();
    list.replaceChildren();
    if (clearBadge) clearBadges();
  }

  dialog.addEventListener('close', () => {
    if (!dialog.open) {
      ++generation;
      list.replaceChildren();
    }
  });
  closeButton.addEventListener('click', () => dismiss());

  function pushSupported() {
    return (
      typeof window !== 'undefined' &&
      window.isSecureContext &&
      'serviceWorker' in navigator &&
      'PushManager' in window &&
      'Notification' in window
    );
  }

  async function getWalletSwReg() {
    const walletHost = location.hostname === 'wallet.globalpay.agency';
    const scope = walletHost ? '/' : '/app/';
    let reg = await navigator.serviceWorker.getRegistration(scope);
    if (!reg) {
      reg = await navigator.serviceWorker.register('/app-sw.js', { scope, updateViaCache: 'none' });
    }
    await navigator.serviceWorker.ready;
    return reg;
  }

  async function triggerSwPushSync() {
    if (!pushSupported() || Notification.permission !== 'granted') return;
    try {
      const reg = await navigator.serviceWorker.getRegistration(
        location.hostname === 'wallet.globalpay.agency' ? '/' : '/app/',
      );
      if (reg?.active) {
        reg.active.postMessage({ type: 'gp-sync-push' });
      }
    } catch {}
  }

  async function syncPushSubscription(requestPermission = false) {
    if (!allowed() || !pushSupported() || pushSyncing) return { ok: false };
    if (!requestPermission && Notification.permission !== 'granted') return { ok: false };
    pushSyncing = true;
    try {
      let perm = Notification.permission;
      if (requestPermission && perm === 'default') {
        perm = await Notification.requestPermission();
      }
      if (perm !== 'granted') return { ok: false, permission: perm };
      const keyRes = await api('wallet-push-key');
      if (!keyRes?.publicKey) return { ok: false, reason: 'no_key' };
      const reg = await getWalletSwReg();
      let sub = await reg.pushManager.getSubscription();
      if (!sub) {
        sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: b64ToBytes(keyRes.publicKey),
        });
      }
      const p256dh = bytesToB64Url(sub.getKey?.('p256dh'));
      const auth = bytesToB64Url(sub.getKey?.('auth'));
      await api('wallet-push-subscribe', {
        endpoint: sub.endpoint,
        p256dh,
        auth,
        en: lang.startsWith('en'),
      });
      if (reg.active) reg.active.postMessage({ type: 'gp-sync-push' });
      return { ok: true, permission: 'granted' };
    } catch {
      return { ok: false };
    } finally {
      pushSyncing = false;
    }
  }

  function buildPushBar() {
    if (!pushSupported()) return null;
    const perm = Notification.permission;
    const bar = document.createElement('div');
    bar.className = 'gp-push-bar' + (perm === 'granted' ? ' is-active' : perm === 'denied' ? ' is-blocked' : '');
    const text = document.createElement('span');
    if (perm === 'granted') {
      text.textContent = t('মোবাইল পুশ নোটিফিকেশন চালু আছে', 'Mobile push notifications are active');
      bar.append(text);
      return bar;
    }
    if (perm === 'denied') {
      text.textContent = t(
        'ব্রাউজার সেটিংস থেকে নোটিফিকেশন অনুমতি চালু করুন',
        'Enable notification permission in browser settings',
      );
      bar.append(text);
      return bar;
    }
    text.textContent = t(
      'অফার ও আপডেট সরাসরি মোবাইলে পেতে পুশ চালু করুন',
      'Enable push to get offers & updates directly on your phone',
    );
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = t('চালু করুন', 'Enable');
    btn.addEventListener('click', async () => {
      btn.disabled = true;
      btn.textContent = t('চালু হচ্ছে…', 'Enabling…');
      const res = await syncPushSubscription(true);
      if (res.ok) {
        bar.className = 'gp-push-bar is-active';
        text.textContent = t('মোবাইল পুশ নোটিফিকেশন চালু হয়েছে', 'Mobile push notifications enabled');
        btn.remove();
      } else if (Notification.permission === 'denied') {
        bar.className = 'gp-push-bar is-blocked';
        text.textContent = t(
          'নোটিফিকেশন অনুমতি বন্ধ আছে — ব্রাউজার সেটিংস থেকে চালু করুন',
          'Notifications blocked — enable in browser settings',
        );
        btn.remove();
      } else {
        btn.disabled = false;
        btn.textContent = t('চালু করুন', 'Enable');
      }
    });
    bar.append(text, btn);
    return bar;
  }

  async function markItemRead(item, cardEl) {
    if (item.isRead) return;
    item.isRead = true;
    if (cardEl) {
      cardEl.classList.remove('is-unread');
      cardEl.querySelector('.gp-notice-unread-dot')?.remove();
    }
    const rev = ++badgeGeneration;
    try {
      const payload = item.source === 'notification'
        ? { notificationIds: [item.id] }
        : { ids: [item.id] };
      const res = await api('wallet-notice-read', payload);
      if (rev === badgeGeneration && allowed() && !document.hidden) {
        const count = Number.isFinite(res?.count) ? res.count : res?.unread ? 1 : 0;
        applyBadges(count, res?.counts || {});
      }
    } catch {}
  }

  function openDetailPopup(item, cardEl) {
    const secLabel = sectionLabels[item.section]
      ? t(sectionLabels[item.section][0], sectionLabels[item.section][1])
      : t('অফার', 'Offers');
    detailCat.textContent = item.category || secLabel;
    detailTitle.textContent = item.title;
    detailTime.textContent = Number.isFinite(item.created)
      ? new Date(item.created).toLocaleString(lang)
      : '';
    detailText.textContent = item.details || item.summary;
    if (item.ctaUrl) {
      detailCta.href = item.ctaUrl;
      detailCta.textContent = item.ctaLabel || t('দেখুন', 'Open');
      detailCta.hidden = false;
    } else {
      detailCta.hidden = true;
      detailCta.removeAttribute('href');
    }
    if (!detailDialog.open) detailDialog.showModal();
    if (item.id && /^[0-9a-f-]{36}$/i.test(item.id)) {
      void markItemRead(item, cardEl);
    }
  }

  async function refreshBadge() {
    if (!allowed() || document.hidden || checking) return;
    const v = ++badgeGeneration;
    checking = true;
    try {
      const data = await api('wallet-notice-status');
      if (v === badgeGeneration && allowed() && !document.hidden) {
        const count = Number.isFinite(data?.count)
          ? data.count
          : data?.unread === true
            ? 1
            : 0;
        applyBadges(count, data?.counts || (count ? { offers: count } : {}));
      }
      // Keep push subscription fresh and flush any offline-queued OS pushes
      if (Notification.permission === 'granted') {
        void syncPushSubscription(false);
        void triggerSwPushSync();
      }
      if (pendingFocus && allowed()) {
        const next = pendingFocus;
        pendingFocus = null;
        void open(next);
      }
    } catch (e) {
      if (v === badgeGeneration) {
        clearBadges();
        if (e?.status === 401 || e?.status === 423 || e === 401 || e === 423) {
          if (dialog.open) {
            dismiss(true);
            onUnavailable?.(e);
          }
        }
      }
    } finally {
      checking = false;
    }
  }

  async function open(options = {}) {
    const opts = typeof options === 'string' ? { section: options } : options || {};
    const filterSection = typeof opts.section === 'string' ? opts.section.trim().toLowerCase() : '';
    const focusId = typeof opts.focusId === 'string' ? opts.focusId.trim() : '';

    if (!allowed()) {
      if (focusId) pendingFocus = { section: filterSection, focusId };
      onUnavailable?.(401);
      return;
    }
    activeFilterSection = filterSection;
    if (!dialog.open) dialog.showModal();
    const v = ++generation;
    empty(t('বার্তা দেখা হচ্ছে…', 'Loading notifications…'));
    try {
      const data = await api('wallet-manual-history', filterSection ? { section: filterSection } : {});
      if (v !== generation || !dialog.open || !allowed() || document.hidden) return;
      list.replaceChildren();

      if (Number.isFinite(data?.count)) {
        applyBadges(data.count, data.counts || {});
      }

      const pushBar = buildPushBar();
      if (pushBar) list.append(pushBar);

      if (activeFilterSection && sectionLabels[activeFilterSection]) {
        const filterRow = document.createElement('div');
        filterRow.className = 'gp-notice-filter-row';
        const lbl = document.createElement('span');
        lbl.textContent =
          t('সেকশন: ', 'Section: ') +
          t(sectionLabels[activeFilterSection][0], sectionLabels[activeFilterSection][1]);
        const showAll = document.createElement('button');
        showAll.type = 'button';
        showAll.textContent = t('সব দেখুন', 'Show all');
        showAll.addEventListener('click', () => void open({ section: '' }));
        filterRow.append(lbl, showAll);
        list.append(filterRow);
      }

      const normalized = [];

      // 1. Section-aware admin offers & push notifications
      const notifications = Array.isArray(data.notifications) ? data.notifications : [];
      for (const n of notifications) {
        if (!n || typeof n.title !== 'string') continue;
        normalized.push({
          source: 'notification',
          id: typeof n.id === 'string' ? n.id : '',
          section: typeof n.section === 'string' && n.section ? n.section : 'offers',
          category: typeof n.category === 'string' ? n.category : '',
          title: n.title,
          summary: typeof n.summary === 'string' ? n.summary : n.title,
          details: typeof n.details === 'string' && n.details ? n.details : n.summary || n.title,
          ctaLabel: typeof n.cta_label === 'string' ? n.cta_label : '',
          ctaUrl: typeof n.cta_url === 'string' ? n.cta_url : '',
          created: Number(n.created),
          isRead: Number(n.read_at || 0) > 0,
          kind: n.section === 'offers' ? 'gift' : 'notice',
        });
      }

      // 2. Legacy account messages (credits / welcome notices)
      const messages = !activeFilterSection || activeFilterSection === 'offers'
        ? Array.isArray(data.messages) ? data.messages : []
        : [];
      for (const m of messages) {
        if (typeof m.message !== 'string') continue;
        const pending = /যাচাইাধীন|under review/i.test(m.message);
        const gift = /উপহার|স্বাগত|gift|welcome/i.test(m.message);
        const kind = pending ? 'pending' : gift ? 'gift' : /যোগ হয়েছে|credited|approved/i.test(m.message) ? 'check' : 'notice';
        const title =
          kind === 'pending'
            ? t('যাচাই চলছে', 'Under review')
            : kind === 'gift'
              ? t('উপহার ও স্বাগত বার্তা', 'Gift and welcome notice')
              : kind === 'check'
                ? t('ক্রেডিট আপডেট', 'Credit update')
                : t('ওয়ালেট বার্তা', 'Wallet notice');
        normalized.push({
          source: 'message',
          id: typeof m.id === 'string' ? m.id : '',
          section: 'offers',
          category: kind === 'gift' ? t('উপহার', 'Gift') : t('বার্তা', 'Notice'),
          title,
          summary: m.message,
          details: m.message,
          ctaLabel: '',
          ctaUrl: '',
          created: Number(m.created),
          isRead: Boolean(m.is_read),
          kind,
        });
      }

      normalized.sort((a, b) => (b.created || 0) - (a.created || 0));

      let focusedItem = null;
      let focusedCard = null;

      for (const item of normalized) {
        const card = document.createElement('article');
        card.className = 'gp-notice-card' + (item.isRead ? '' : ' is-unread');
        card.tabIndex = 0;

        const symbol = document.createElement('span');
        symbol.className = 'gp-notice-symbol';
        symbol.append(icon(item.kind));
        if (!item.isRead) {
          const dot = document.createElement('span');
          dot.className = 'gp-notice-unread-dot';
          dot.setAttribute('aria-hidden', 'true');
          symbol.append(dot);
        }

        const detail = document.createElement('div');
        const meta = document.createElement('div');
        meta.className = 'gp-notice-meta';
        const cat = document.createElement('span');
        cat.className = 'gp-notice-cat';
        const secPair = sectionLabels[item.section];
        cat.textContent = item.category || (secPair ? t(secPair[0], secPair[1]) : t('অফার', 'Offers'));
        meta.append(cat);

        const titleEl = document.createElement('strong');
        titleEl.textContent = item.title;

        const previewEl = document.createElement('p');
        previewEl.className = 'gp-notice-preview';
        previewEl.textContent = item.summary;

        const foot = document.createElement('div');
        foot.className = 'gp-notice-foot';
        const timeEl = document.createElement('small');
        if (Number.isFinite(item.created) && item.created > 0) {
          timeEl.textContent = new Date(item.created).toLocaleString(lang);
        }
        const detailBtn = document.createElement('button');
        detailBtn.type = 'button';
        detailBtn.className = 'gp-notice-detail-btn';
        detailBtn.textContent = t('বিস্তারিত', 'Details');
        detailBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          openDetailPopup(item, card);
        });
        foot.append(timeEl, detailBtn);

        detail.append(meta, titleEl, previewEl, foot);
        card.append(symbol, detail);
        card.addEventListener('click', () => openDetailPopup(item, card));
        card.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            openDetailPopup(item, card);
          }
        });
        list.append(card);

        if (focusId && item.id === focusId) {
          focusedItem = item;
          focusedCard = card;
        }
      }

      if (!normalized.length) {
        const p = document.createElement('p');
        p.className = 'gp-notice-empty';
        p.textContent = t('এখনো কোনো অফার বা নোটিফিকেশন নেই।', 'No offers or notifications yet.');
        list.append(p);
      }

      if (focusedItem) {
        openDetailPopup(focusedItem, focusedCard);
      }
    } catch (e) {
      if (v !== generation) return;
      if (e?.status === 401 || e?.status === 423 || e === 401 || e === 423) {
        if (focusId) pendingFocus = { section: filterSection, focusId };
        dismiss(true);
        onUnavailable?.(e);
        return;
      }
      empty(t('বার্তা পাওয়া যায়নি।', 'Notifications unavailable.'));
    }
  }

  function checkUrlNotice() {
    try {
      const url = new URL(location.href);
      const id = url.searchParams.get('notice') || url.searchParams.get('offer') || '';
      const sec = url.searchParams.get('section') || '';
      if (!id) return false;
      url.searchParams.delete('notice');
      url.searchParams.delete('offer');
      url.searchParams.delete('section');
      history.replaceState(null, '', url.pathname + url.search + url.hash);
      if (allowed()) {
        void open({ section: sec, focusId: id });
      } else {
        pendingFocus = { section: sec, focusId: id };
      }
      return true;
    } catch {
      return false;
    }
  }

  // Listen to Service Worker push & notificationclick messages for instant live sync
  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
    navigator.serviceWorker.addEventListener('message', (event) => {
      const msg = event.data;
      if (!msg || typeof msg !== 'object') return;
      if (msg.type === 'gp-wallet-push') {
        if (allowed()) {
          applyBadges(Number(msg.unreadCount || 0), msg.counts || {});
        }
      } else if (msg.type === 'gp-open-notice') {
        const id = typeof msg.id === 'string' ? msg.id : '';
        const section = typeof msg.section === 'string' ? msg.section : '';
        if (allowed()) {
          void open({ section, focusId: id });
        } else {
          pendingFocus = { section, focusId: id };
        }
      }
    });
  }

  return {
    open,
    refreshBadge,
    dismiss,
    syncPushSubscription,
    triggerSwPushSync,
    checkUrlNotice,
    getCounts: () => ({ total: lastTotal, counts: { ...lastCounts } }),
  };
}
