// Web/PWA Privacy Shield for PIN, password & authentication screens.
// Blurs sensitive views on tab switch/blur/app-switcher, blocks print/copy/context-menu,
// and flashes a privacy veil on screenshot keyboard shortcuts.
export function initPrivacyShield({ isSensitiveActive, containers = [], t }) {
 if (typeof document === 'undefined' || document.getElementById('gp-privacy-veil')) return;

 const veil = document.createElement('div');
 veil.id = 'gp-privacy-veil';
 veil.className = 'gp-privacy-veil';
 veil.hidden = true;
 veil.setAttribute('aria-hidden', 'true');
 const card = document.createElement('div');
 card.className = 'gp-privacy-veil-card';
 const icon = document.createElement('div');
 icon.className = 'gp-privacy-veil-icon';
 icon.textContent = '🛡️';
 const title = document.createElement('strong');
 title.textContent = t ? t('নিরাপত্তা সুরক্ষা চালু', 'Privacy Shield Active') : 'Privacy Shield Active';
 const sub = document.createElement('p');
 sub.textContent = t
  ? t('পিন ও পাসওয়ার্ড সুরক্ষিত রাখতে স্ক্রিনটি আড়াল করা হয়েছে।', 'Screen hidden to protect your PIN and password.')
  : 'Screen hidden to protect your PIN and password.';
 card.append(icon, title, sub);
 veil.append(card);
 document.body.append(veil);

 let flashTimer = null;
 const showVeil = (autoClearMs = 0) => {
  if (flashTimer) { clearTimeout(flashTimer); flashTimer = null; }
  veil.hidden = false;
  document.documentElement.classList.add('gp-privacy-blurred');
  if (autoClearMs > 0) {
   flashTimer = setTimeout(() => {
    if (!document.hidden && document.hasFocus()) hideVeil();
   }, autoClearMs);
  }
 };
 const hideVeil = () => {
  if (flashTimer) { clearTimeout(flashTimer); flashTimer = null; }
  veil.hidden = true;
  document.documentElement.classList.remove('gp-privacy-blurred');
 };

 const checkAndShield = () => {
  try {
   if (isSensitiveActive()) showVeil();
  } catch {}
 };

 document.addEventListener('visibilitychange', () => {
  if (document.hidden) checkAndShield();
  else hideVeil();
 });
 window.addEventListener('blur', checkAndShield);
 window.addEventListener('pagehide', checkAndShield);
 window.addEventListener('focus', hideVeil);
 window.addEventListener('pageshow', hideVeil);
 window.addEventListener('beforeprint', checkAndShield);
 window.addEventListener('afterprint', hideVeil);

 const handleCaptureKey = (e) => {
  if (!isSensitiveActive()) return;
  const key = String(e.key || '');
  const meta = e.metaKey || e.ctrlKey;
  const isPrintScreen = key === 'PrintScreen' || e.code === 'PrintScreen';
  const isPrint = meta && key.toLowerCase() === 'p';
  const isSnip = meta && e.shiftKey && ['s', '3', '4', '5'].includes(key.toLowerCase());
  if (isPrintScreen || isPrint || isSnip) {
   e.preventDefault();
   e.stopPropagation();
   showVeil(1500);
   if (isPrintScreen && navigator.clipboard?.writeText) {
    navigator.clipboard.writeText('').catch(() => {});
   }
  }
 };
 window.addEventListener('keydown', handleCaptureKey, true);
 window.addEventListener('keyup', handleCaptureKey, true);

 // Block copy/cut/contextmenu/dragstart on sensitive containers
 const blockSensitiveEvent = (e) => {
  const target = e.target;
  if (!target || typeof target.closest !== 'function') return;
  for (const sel of containers) {
   if (target.closest(sel)) {
    e.preventDefault();
    return;
   }
  }
 };
 for (const evt of ['contextmenu', 'copy', 'cut', 'dragstart']) {
  document.addEventListener(evt, blockSensitiveEvent, true);
 }
}
