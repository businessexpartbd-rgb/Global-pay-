import assert from 'node:assert/strict';
import fs from 'node:fs';
const read = (p) => fs.readFileSync(p, 'utf8');

const boot = read('public/wallet-lock-boot.js');
const overlay = read('src/components/WalletPinLockOverlay.astro');
const lockCss = read('src/styles/pin-lock.css');
const home = read('src/pages/app/index.astro');
const wallet = read('src/pages/app/wallet.astro');
const sw = read('public/app-sw.js');
const inst = read('public/wallet-install.js');
const keypad = read('src/lib/lock-keypad.js');

// No artificial splash / logo delay before the wallet or lock screen.
for (const [name, src] of [['boot', boot], ['home', home], ['wallet', wallet]]) {
  assert(!/splash/i.test(src), name + ' has no splash screen');
}
assert(!/setTimeout([^)]*,s*[1-9]d{3,})/.test(boot), 'boot script has no multi-second timer');

// Lock overlay is in the initial HTML and shown by CSS at first paint when locking is required.
assert(home.includes('<WalletPinLockOverlay en={en} initiallyVisible={walletNeedsPinLock}/>'), 'home renders lock overlay server-side');
assert(wallet.includes('<WalletPinLockOverlay en={en} initiallyVisible={walletNeedsPinLock}'), 'wallet renders lock overlay server-side');
assert(home.includes('gp-lock-required'), 'home marks lock required server-side');
assert(wallet.includes('gp-lock-required'), 'wallet marks lock required server-side');
assert(lockCss.includes('html.gp-force-locked body[data-wallet-signed-in="1"]:not([data-wallet-has-pin="0"]) #pin-lock-overlay'), 'CSS shows lock overlay when forced locked');
assert(boot.includes('html.classList.add("gp-force-locked")'), 'boot gate locks before first paint');
assert(home.includes('<script is:inline src="/wallet-lock-boot.js"></script>'), 'boot script is synchronous in head (home)');
assert(wallet.includes('<script is:inline src="/wallet-lock-boot.js">'), 'boot script is synchronous in head (wallet)');
assert(overlay.includes('data-lock-keypad'), 'built-in 3x4 keypad in overlay');

// Early keypad taps are captured before modules load and submitted once wired.
assert(boot.includes('__gpKeypadWired') && boot.includes('__gpEarlyPinComplete'), 'boot keypad handles early taps');
assert(keypad.includes('window.__gpEarlyPinComplete'), 'keypad submits PIN completed before hydration');

// Turnstile is not loaded in the head of wallet pages.
assert(!wallet.includes('challenges.cloudflare.com/turnstile/v0/api.js'), 'wallet page does not load Turnstile up front');
assert(!home.includes('challenges.cloudflare.com/turnstile/v0/api.js'), 'home page does not load Turnstile up front');
assert(read('src/lib/ledger-ui.js').includes("script.src='https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'"), 'Turnstile still loads on demand for auth forms');

// SSR banner query starts in parallel with the session lookup.
assert(home.includes('const homeBannersPromise'), 'banner query starts early');
assert(home.includes('uploadedBanners=await homeBannersPromise'), 'banner query awaited after session lookup');

// SW v20, immediate activation, no launch-time reload flash.
assert(sw.includes("gp-wallet-assets-v26"), 'SW v20');
assert(sw.includes('self.skipWaiting()') && sw.includes('self.clients.claim()'), 'SW activates immediately');
assert(sw.includes("'/wallet-lock-boot.js'"), 'lock boot script precached');
assert(inst.includes('performance.now() < 10000'), 'controllerchange does not reload during launch');
assert(inst.includes('gp_sw_reload_v19'), 'one-shot reload guard kept');
assert(boot.includes('reloadStay = navType === "reload" && tabUnlocked()'), 'reload keeps unlocked tab unlocked');
console.log('wallet-fast-boot: ALL ASSERTIONS PASSED');
