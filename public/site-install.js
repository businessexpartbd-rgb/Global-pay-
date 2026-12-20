/* Global Pay website: 1-tap app install.
   - Captures beforeinstallprompt and opens Chrome/Edge/Samsung's native install dialog
     over the page (the website stays open behind it).
   - Facebook / Messenger / Instagram in-app browser on Android: jumps to Chrome.
   - iPhone/iPad: shows a small Share -> Add to Home Screen guide.
   - Already installed or no prompt available: shows wallet button + browser menu tip.
   - ?install=1 (ad landing) shows the top 1-tap install bar. */
(() => {
  if (window.__gpSiteInstall) return;
  window.__gpSiteInstall = true;
  const ua = navigator.userAgent || '';
  const en = (document.documentElement.lang || '').toLowerCase().startsWith('en');
  const inAppSocial = /FBAN|FBAV|FB_IAB|FB4A|FBIOS|Instagram|Messenger/i.test(ua);
  const isAndroid = /Android/i.test(ua);
  const isIOS = /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  const standaloneMq = matchMedia('(display-mode: standalone), (display-mode: fullscreen), (display-mode: minimal-ui)');
  const installed = () => standaloneMq.matches || navigator.standalone === true;
  let deferred = window.__gpInstallPrompt || null;
  let installedNow = false;

  const bar = document.getElementById('gp-install-bar');
  const modal = document.getElementById('gp-install-dialog');
  const params = new URLSearchParams(location.search);
  const wantsBar = params.get('install') === '1';
  let barDismissed = false;
  try { barDismissed = sessionStorage.getItem('gp-install-bar-dismissed') === '1'; } catch {}

  function refreshBar() {
    if (!bar) return;
    bar.hidden = !(wantsBar && !barDismissed && !installed() && !installedNow);
    document.body.classList.toggle('gp-has-install-bar', !bar.hidden);
    document.body.style.setProperty('--gp-install-bar-h', bar.hidden ? '0px' : bar.offsetHeight + 'px');
  }

  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    deferred = event;
    window.__gpInstallPrompt = event;
  });
  window.addEventListener('appinstalled', () => {
    installedNow = true;
    deferred = null;
    window.__gpInstallPrompt = null;
    refreshBar();
    if (modal && modal.open) showMode('done');
  });
  standaloneMq.addEventListener?.('change', refreshBar);

  function showMode(mode) {
    if (!modal) return;
    modal.querySelectorAll('[data-gp-install-mode]').forEach(el => { el.hidden = el.getAttribute('data-gp-install-mode') !== mode; });
    if (!modal.open) modal.showModal();
  }

  function openInChrome() {
    const url = new URL(location.href);
    url.searchParams.set('install', '1');
    const target = 'intent://' + url.host + url.pathname + url.search + '#Intent;scheme=https;package=com.android.chrome;end';
    location.href = target;
  }

  async function install() {
    if (installed() || installedNow) { showMode('installed'); return; }
    if (inAppSocial && isAndroid) { openInChrome(); return; }
    const promptEvent = deferred || window.__gpInstallPrompt;
    if (promptEvent) {
      deferred = null;
      window.__gpInstallPrompt = null;
      try {
        await promptEvent.prompt();
        const choice = await promptEvent.userChoice;
        if (choice && choice.outcome === 'accepted') { installedNow = true; refreshBar(); }
      } catch { showMode('fallback'); }
      return;
    }
    if (isIOS) { showMode('ios'); return; }
    if (inAppSocial) { showMode('ios'); return; }
    showMode('fallback');
  }

  document.addEventListener('click', event => {
    const trigger = event.target instanceof Element ? event.target.closest('[data-gp-install]') : null;
    if (trigger) { event.preventDefault(); install(); return; }
    const dismiss = event.target instanceof Element ? event.target.closest('[data-gp-install-dismiss]') : null;
    if (dismiss) {
      barDismissed = true;
      try { sessionStorage.setItem('gp-install-bar-dismissed', '1'); } catch {}
      refreshBar();
    }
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

  refreshBar();
  window.addEventListener('resize', refreshBar);
})();
