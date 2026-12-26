(() => {
  if (!window.isSecureContext) return;
  if ('serviceWorker' in navigator) {
    // wallet.globalpay.agency serves the wallet at "/" (outside /app/), so on that
    // host control the whole origin; elsewhere keep the /app/ scope.
    const walletHost = location.hostname === 'wallet.globalpay.agency';
    navigator.serviceWorker.register('/app-sw.js', {scope: walletHost ? '/' : '/app/', updateViaCache:'none'})
      .catch(() => console.warn('Global Pay worker registration failed'));
  }
  const panels = document.querySelectorAll('[data-install-wallet]');
  const standalone = matchMedia('(display-mode: standalone)');
  let pending;
  function refresh() {
    for (const panel of panels) panel.hidden = standalone.matches || navigator.standalone === true;
  }
  refresh();
  standalone.addEventListener('change', refresh);
  window.addEventListener('appinstalled', () => {
    pending = null;
    for (const panel of panels) panel.hidden = true;
  });
  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    pending = event;
  });
  for (const panel of panels) {
    const button = panel.querySelector('button');
    const guide = panel.querySelector('p');
    button.addEventListener('click', async () => {
      if (pending) {
        const prompt = pending;
        pending = null;
        guide.hidden = true;
        button.setAttribute('aria-expanded','false');
        try {
          await prompt.prompt();
          return;
        } catch { /* Browser menu guidance remains available. */ }
      }
      guide.hidden = !guide.hidden;
      button.setAttribute('aria-expanded', String(!guide.hidden));
    });
  }
})();

// GB-47: pick up new deployments for every existing user without clearing cache.
(() => {
  if (!('serviceWorker' in navigator) || !window.isSecureContext) return;
  const hadController = !!navigator.serviceWorker.controller;
  let reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController || reloading) return;
    // GB-48: a new worker taking over during launch must not reload the page the
    // user just opened (that doubled the launch and flashed the logo again).
    // The current navigation already fetched fresh HTML (no-store).
    try { if (performance.now() < 10000) return; } catch {}
    try {
      const pin = document.getElementById('pin-unlock-input');
      if (pin && pin.value) return;
    } catch {}
    reloading = true;
    try {
      if (sessionStorage.getItem('gp_sw_reload_v19') === '1') return;
      sessionStorage.setItem('gp_sw_reload_v19', '1');
      // Same-tab reload keeps an already-unlocked wallet unlocked (GB-39/GB-45 rule).
    } catch {}
    location.reload();
  });
  let lastCheck = 0;
  const checkForUpdate = () => {
    const now = Date.now();
    if (now - lastCheck < 30000) return;
    lastCheck = now;
    navigator.serviceWorker.getRegistration().then(reg => { if (reg) return reg.update(); }).catch(() => {});
  };
  window.addEventListener('load', checkForUpdate);
  window.addEventListener('focus', checkForUpdate);
  window.addEventListener('pageshow', checkForUpdate);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) checkForUpdate(); });
})();
