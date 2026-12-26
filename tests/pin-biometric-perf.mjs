import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (p) => fs.readFileSync(p, 'utf8');

// 1. Speed & 0ms Inline Logo checks
const brandLogo = read('src/components/BrandLogo.astro');
const indexAstro = read('src/pages/app/index.astro');
const walletAstro = read('src/pages/app/wallet.astro');
const popupsAstro = read('src/components/WalletHomePopups.astro');
const sliderJs = read('src/lib/offer-slider.js');
const ledgerUi = read('src/lib/ledger-ui.js');
const appSw = read('public/app-sw.js');

assert.ok(brandLogo.includes('<svg') && brandLogo.includes('gp-brand-logo'), 'Inline SVG BrandLogo component exists');
assert.ok(indexAstro.includes('<BrandLogo'), 'Wallet home uses 0ms inline BrandLogo');
assert.ok(indexAstro.includes('rel="preload" as="image" href="/images/banners/instant-bonus.webp" fetchpriority="high"'), 'Slide 1 preloaded with high priority');
assert.ok(!popupsAstro.includes('loading="eager"'), 'Hidden popup dialog images are lazy-loaded');
assert.ok(sliderJs.includes('img.dataset.src = item.src') && sliderJs.includes('hydrateAround'), 'Off-screen banner slides 2-9 deferred until needed');
assert.ok(!ledgerUi.includes("if($('offers-banner-host')){$('offers-banner-host').hidden=true;mountOffersSlider();}"), 'Offers slider is NOT eagerly mounted on /app/wallet/ initial load');
assert.ok(ledgerUi.includes("if(next==='offers')void mountOffersSlider();"), 'Offers slider mounts lazily on Offers tab');
assert.ok(appSw.includes("const ASSET_CACHE = 'gp-wallet-assets-v20';"), 'Service worker cache bumped to v11');
const precacheBlock = appSw.slice(appSw.indexOf('PRECACHE = ['), appSw.indexOf('];') + 2); assert.ok(!precacheBlock.includes('/api/') && !precacheBlock.includes('/app/control'), 'SW never precaches authenticated APIs');

// 2. Ultra-minimal Empty Borderless PIN Unlock Screen checks ([t191u] + [t192u])
const pinBoxes = read('src/components/WalletPinBoxes.astro');
assert.ok((pinBoxes.includes('inputmode={keypad ? "none" : "numeric"}') || pinBoxes.includes('inputmode={keypad ? "none" : "numeric"}')) && pinBoxes.includes('type="tel"') && pinBoxes.includes('maxlength="6"'), 'Native numeric keyboard + 6-digit masked PIN input');
assert.ok(pinBoxes.includes('data-pin-slot={i}') && !pinBoxes.includes('data-pin-box='), '6 borderless visual slots with single backing input');
assert.ok(walletAstro.includes('<WalletPinLockOverlay') && read('src/components/WalletPinLockOverlay.astro').includes('<BrandLogo width="128" height="80" class="pin-lock-brand"'), 'Large crisp inline Global Pay logo on PIN unlock screen');
assert.ok(read('src/components/WalletPinLockOverlay.astro').includes("label={t('আনলক করতে পিন দিন','Enter PIN to unlock')}"), 'Minimal single short label on PIN unlock screen');
assert.ok(read('src/styles/pin-lock.css').includes('.gp-pin-slot {') && read('src/styles/pin-lock.css').includes('border: 0;'), 'Zero boxy borders around PIN slots');
assert.ok(read('src/styles/pin-lock.css').includes('@keyframes gpPinShake') && ledgerUi.includes('triggerPinShake(f)'), 'Wrong PIN triggers horizontal shake animation');
assert.ok(!pinBoxes.toLowerCase().includes('bkash') && !brandLogo.toLowerCase().includes('bkash'), 'Zero bKash branding or trademark in new PIN/logo components');

// 3. Real Cross-Platform WebAuthn Biometric Unlock (Android + iPhone) & Settings Toggle
const walletAuth = read('src/lib/wallet-auth.js');
assert.ok(walletAuth.includes("authenticatorSelection:{authenticatorAttachment:'platform',residentKey:'preferred',userVerification:'required'}"), 'WebAuthn registration uses platform authenticatorAttachment + required UV');
assert.ok(walletAuth.includes('requireUserVerification:true'), 'Server-side WebAuthn verification requires userVerification');
const ledgerUiAll = ledgerUi + fs.readFileSync('src/lib/tx-pin-modal.js','utf8');
assert.ok(ledgerUiAll.includes('isUserVerifyingPlatformAuthenticatorAvailable'), 'Frontend detects real platform biometric authenticator');
assert.ok(walletAstro.includes('id="bio-unlock-switch"') && walletAstro.includes('role="switch"'), 'Settings has accessible Fingerprint / Biometric Unlock toggle');
assert.ok(walletAstro.includes('এই ডিভাইস বা ব্রাউজারে বায়োমেট্রিক আনলক সাপোর্ট করে না — পিন দিয়ে ব্যবহার করুন।'), 'Friendly unsupported-device fallback note in Settings');
assert.ok(ledgerUi.includes('isDeviceBioEnabled') && ledgerUi.includes('setDeviceBioEnabled'), 'Per-device biometric toggle preference wired');

console.log('GB-31 Speed, Borderless PIN & Cross-Platform Biometric tests passed!');
