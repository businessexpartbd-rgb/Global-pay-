/* Global Pay website: 1-tap app install popup with Google Play + App Store buttons.
   - https://globalpay.agency/ auto-opens the popup once per browser session
     (dismissal remembered in sessionStorage); /install and ?install=1 always
     auto-open. Never auto-opens when already running as the installed app.
   - Google Play button: Chrome/Edge/Samsung native install dialog over the page
     (website stays open behind it); Facebook/Instagram in-app browser on Android
     jumps to Chrome at /install; otherwise wallet + browser menu tip.
   - App Store button: iPhone/iPad shows the Share -> Add to Home Screen steps;
     on desktop / Android Chrome it triggers the native install dialog when available.
   - Header/hero "অ্যাপ ইনস্টল করুন" buttons run the 1-tap install directly. */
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
  const mainLink = path === '/' && !campaign;
  const SESSION_KEY = 'gp-install-popup-dismissed';
  const dismissedThisSession = () => { try { return sessionStorage.getItem(SESSION_KEY) === '1'; } catch { return false; } };
  const rememberDismissed = () => { try { sessionStorage.setItem(SESSION_KEY, '1'); } catch {} };

  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    deferred = event;
    window.__gpInstallPrompt = event;
  });
  window.addEventListener('appinstalled', () => {
    installedNow = true;
    deferred = null;
    window.__gpInstallPrompt = null;
    rememberDismissed();
    if (modal && modal.open) modal.close();
  });

  function showMode(mode) {
    if (!modal) return;
    modal.querySelectorAll('[data-gp-install-mode]').forEach(el => { el.hidden = el.getAttribute('data-gp-install-mode') !== mode; });
    if (!modal.open) modal.showModal();
  }

  function openPopup() { showMode(installed() || installedNow ? 'installed' : 'main'); }

  function openInChrome() {
    const url = new URL(location.href);
    url.searchParams.delete('install');
    location.href = 'intent://' + url.host + '/install' + (url.search || '') + '#Intent;scheme=https;package=com.android.chrome;end';
  }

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

  async function runPrompt(promptEvent) {
    deferred = null;
    window.__gpInstallPrompt = null;
    try {
      await promptEvent.prompt();
      const choice = await promptEvent.userChoice;
      if (choice && choice.outcome === 'accepted') {
        installedNow = true;
        rememberDismissed();
        if (modal && modal.open) modal.close();
      }
    } catch { showMode('fallback'); }
  }

  // Google Play / Android button and header/hero buttons.
  async function installAndroid() {
    if (installed() || installedNow) { showMode('installed'); return; }
    if (inAppSocial && isAndroid) { openInChrome(); return; }
    if (isIOS) { showMode('ios'); return; }
    const promptEvent = await waitForPrompt(2500);
    if (promptEvent) { await runPrompt(promptEvent); return; }
    showMode('fallback');
  }

  // App Store / iPhone button.
  async function installApple() {
    if (installed() || installedNow) { showMode('installed'); return; }
    if (isIOS) { showMode('ios'); return; }
    if (inAppSocial && isAndroid) { openInChrome(); return; }
    const promptEvent = deferred || window.__gpInstallPrompt;
    if (promptEvent) { await runPrompt(promptEvent); return; }
    showMode('ios');
  }

  document.addEventListener('click', event => {
    if (!(event.target instanceof Element)) return;
    if (event.target.closest('[data-gp-install-play]')) { event.preventDefault(); installAndroid(); return; }
    if (event.target.closest('[data-gp-install-apple]')) { event.preventDefault(); installApple(); return; }
    if (event.target.closest('[data-gp-install-back]')) { event.preventDefault(); showMode('main'); return; }
    if (event.target.closest('[data-gp-install]')) { event.preventDefault(); installAndroid(); }
  });

  if (modal) {
    modal.addEventListener('click', event => { if (event.target === modal) modal.close(); });
    modal.addEventListener('close', () => { if (mainLink) rememberDismissed(); });
  }

  if ('serviceWorker' in navigator && window.isSecureContext && /(^|\.)globalpay\.agency$|^localhost$|^127\.0\.0\.1$/.test(location.hostname)
      && location.hostname !== 'wallet.globalpay.agency' && location.hostname !== 'admin.globalpay.agency') {
    const register = () => navigator.serviceWorker.register('/site-sw.js', { scope: '/', updateViaCache: 'none' }).catch(() => {});
    if (document.readyState === 'complete') register();
    else window.addEventListener('load', register, { once: true });
  }

  const autoOpen = modal && !installed() && (campaign || (mainLink && !dismissedThisSession()));
  if (autoOpen) {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', openPopup, { once: true });
    else openPopup();
  }
})();
