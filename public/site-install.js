/* Global Pay website: 1-tap app install.
   - Campaign links https://globalpay.agency/install and https://globalpay.agency/?install=1
     open the full website and immediately show the centered install popup.
   - The popup's "অ্যাপ ইনস্টল করুন" button opens Chrome/Edge/Samsung's native
     install dialog over the page (the website stays open behind it); after the
     user accepts, the popup closes and the open website is right there.
   - Facebook / Messenger / Instagram in-app browser on Android: jumps to Chrome at /install.
   - iPhone/iPad: the popup switches to the Share -> Add to Home Screen steps.
   - Already installed or unsupported browser: wallet button + browser menu tip.
   - Normal homepage (no /install, no ?install=1): no auto popup; header/hero buttons open it. */
(() => {
  if (window.__gpSiteInstall) return;
  window.__gpSiteInstall = true;
  const ua = navigator.userAgent || '';
  const inAppSocial = /FBAN|FBAV|FB_IAB|FB4A|FBIOS|Instagram|Messenger/i.test(ua);
  const isAndroid = /Android/i.test(ua);
  const isIOS = /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  const standaloneMq = matchMedia('(display-mode: standalone), (display-mode: fullscreen), (display-mode: minimal-ui)');
  const installed = () => standaloneMq.matches || navigator.standalone === true;
  let deferred = window.__gpInstallPrompt || null;
  let installedNow = false;

  const modal = document.getElementById('gp-install-dialog');
  const params = new URLSearchParams(location.search);
  const path = location.pathname.replace(/\/+$/, '') || '/';
  const campaign = path === '/install' || params.get('install') === '1';

  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    deferred = event;
    window.__gpInstallPrompt = event;
  });
  window.addEventListener('appinstalled', () => {
    installedNow = true;
    deferred = null;
    window.__gpInstallPrompt = null;
    if (modal && modal.open) modal.close();
  });

  function showMode(mode) {
    if (!modal) return;
    modal.querySelectorAll('[data-gp-install-mode]').forEach(el => { el.hidden = el.getAttribute('data-gp-install-mode') !== mode; });
    if (!modal.open) modal.showModal();
  }

  function initialMode() {
    if (installed() || installedNow) return 'installed';
    if (isIOS && !inAppSocial) return 'main';
    return 'main';
  }

  function openPopup() { showMode(initialMode()); }

  function openInChrome() {
    const url = new URL(location.href);
    url.searchParams.delete('install');
    const search = url.search || '';
    location.href = 'intent://' + url.host + '/install' + search + '#Intent;scheme=https;package=com.android.chrome;end';
  }

  // Wait briefly for beforeinstallprompt if Chrome has not fired it yet.
  function waitForPrompt(ms) {
    const ready = deferred || window.__gpInstallPrompt;
    if (ready) return Promise.resolve(ready);
    return new Promise(resolve => {
      let done = false;
      const finish = value => { if (done) return; done = true; clearTimeout(timer); window.removeEventListener('beforeinstallprompt', onPrompt); resolve(value); };
      const onPrompt = () => setTimeout(() => finish(deferred || window.__gpInstallPrompt || null), 0);
      const timer = setTimeout(() => finish(null), ms);
      window.addEventListener('beforeinstallprompt', onPrompt);
    });
  }

  async function install() {
    if (installed() || installedNow) { showMode('installed'); return; }
    if (inAppSocial && isAndroid) { openInChrome(); return; }
    if (isIOS) { showMode('ios'); return; }
    const promptEvent = await waitForPrompt(2500);
    if (promptEvent) {
      deferred = null;
      window.__gpInstallPrompt = null;
      try {
        await promptEvent.prompt();
        const choice = await promptEvent.userChoice;
        if (choice && choice.outcome === 'accepted') {
          installedNow = true;
          if (modal && modal.open) modal.close();
        }
      } catch { showMode('fallback'); }
      return;
    }
    if (inAppSocial) { showMode('ios'); return; }
    showMode('fallback');
  }

  document.addEventListener('click', event => {
    if (!(event.target instanceof Element)) return;
    if (event.target.closest('[data-gp-install-confirm]')) { event.preventDefault(); install(); return; }
    // Header / hero "অ্যাপ ইনস্টল করুন": 1-tap install directly (popup modes shown only when needed).
    if (event.target.closest('[data-gp-install]')) { event.preventDefault(); install(); }
  });

  if (modal) {
    modal.addEventListener('click', event => { if (event.target === modal) modal.close(); });
  }

  if ('serviceWorker' in navigator && window.isSecureContext && /(^|\.)globalpay\.agency$|^localhost$|^127\.0\.0\.1$/.test(location.hostname)
      && location.hostname !== 'wallet.globalpay.agency' && location.hostname !== 'admin.globalpay.agency') {
    const register = () => navigator.serviceWorker.register('/site-sw.js', { scope: '/', updateViaCache: 'none' }).catch(() => {});
    if (document.readyState === 'complete') register();
    else window.addEventListener('load', register, { once: true });
  }

  if (campaign && modal) {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', openPopup, { once: true });
    else openPopup();
  }
})();
