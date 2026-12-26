import assert from 'node:assert/strict';
import fs from 'node:fs';
const read = (p) => fs.readFileSync(p, 'utf8');
const home = read('src/pages/index.astro');
const wallet = read('src/pages/app/wallet.astro');
const sw = read('public/app-sw.js');
const slider = read('src/lib/site-offer-slider.js');
const packs = read('src/lib/home-pack-slider.js');

assert.ok(sw.includes("gp-wallet-assets-v24"), 'SW v24');
assert.ok(home.indexOf('class="hero"') < home.indexOf('id="site-offer-slider"'), 'original slider is below hero');
assert.ok(home.indexOf('id="site-offer-slider"') < home.indexOf('id="gp-pack-slider"'), 'pack slider is below original slider');
assert.ok(home.includes('/images/banners/') || home.includes('GP_OFFERS'), 'original banner pictures');
assert.ok(slider.includes('INTERVAL = 3000'), 'offer slider 3s');
assert.ok(home.includes('gp-wallet-benefits'), 'tap popup for wallet benefits');
assert.ok(home.includes('অ্যাড মানি') && home.includes('ক্যাশ আউট') && home.includes('ইন্টারনেট প্যাক'), 'benefits list');
assert.ok(home.includes('gp-pack-svg') && home.includes('কিনুন'), 'SVG pack cards with Buy');
assert.ok(home.includes('mode=recharge'), 'Buy deep link');
assert.ok(packs.includes('3000'), 'pack slider 3s');
assert.ok(home.includes('id="gp-install-first"') && home.includes('বিটা (Beta)'), 'homepage install beta notice');
assert.ok(wallet.indexOf('id="gp-install-first"') < wallet.indexOf('id="auth"'), 'install comes before wallet login');
assert.ok(wallet.includes('Google Play Store'), 'beta play store message');
assert.ok(home.includes('alignedServices') && !home.includes('>কমিশন<'), 'legacy commission card not rendered');
assert.ok(home.includes('id="event" hidden'), 'inactive weekly event hidden');
for (const img of ['instant-bonus.webp','all-wallets-bonus.webp','unlimited-internet.webp']) {
  assert.ok(fs.existsSync('public/images/banners/' + img), img);
}
console.log('PASS tests/gb52-homepage-sliders-install.mjs');
