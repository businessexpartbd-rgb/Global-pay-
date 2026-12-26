import assert from 'node:assert/strict';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';

const read = (p) => fs.readFileSync(p, 'utf8');
const home = read('src/pages/index.astro');
const sw = read('public/app-sw.js');
assert.ok(sw.includes("gp-wallet-assets-v26"), 'SW v25');

const files = {
  'public/favicon.ico': null,
  'public/favicon-48x48.png': [48, 48],
  'public/favicon-96x96.png': [96, 96],
  'public/favicon-192x192.png': [192, 192],
  'public/apple-touch-icon.png': [180, 180],
  'public/favicon-512x512.png': [512, 512],
};
for (const [file, size] of Object.entries(files)) {
  assert.ok(fs.existsSync(file) && fs.statSync(file).size > 100, file + ' exists');
  if (size) {
    const buf = fs.readFileSync(file);
    assert.equal(buf.readUInt32BE(16), size[0], file + ' width');
    assert.equal(buf.readUInt32BE(20), size[1], file + ' height');
  }
}
const ico = execFileSync('python3', ['-c', "from PIL import Image; im=Image.open('public/favicon.ico'); print(sorted(im.ico.sizes()))"], { encoding: 'utf8' });
assert.ok(ico.includes('(16, 16)') && ico.includes('(32, 32)') && ico.includes('(48, 48)'), 'ico frames ' + ico);

for (const tag of ['href="/favicon.ico"', 'href="/favicon-48x48.png"', 'href="/favicon-96x96.png"', 'href="/favicon-192x192.png"', 'href="/apple-touch-icon.png"']) {
  assert.ok(home.includes(tag), 'head ' + tag);
}
assert.ok(home.includes('https://globalpay.agency/favicon-512x512.png'), 'Organization logo');
assert.ok(home.includes('"@type":"Organization"') && home.includes('"@type":"WebSite"'), 'JSON-LD');
const robots = read('public/robots.txt');
assert.ok(!/Disallow:\s*\/(favicon|images)/.test(robots), 'robots allows favicon');
const manifest = read('public/site.webmanifest');
assert.ok(manifest.includes('/favicon-192x192.png') && manifest.includes('/favicon-512x512.png'), 'manifest icons');

assert.ok(home.includes('/images/operators/') && home.includes('gp-pack-svg'), 'operator logos on pack cards');
assert.ok(home.includes('data-pack-buy') && home.includes('id="gp-pack-buy-dialog"'), 'buy opens dialog');
const dialog = home.slice(home.indexOf('id="gp-pack-buy-dialog"'), home.indexOf('id="gp-wallet-benefits"'));
assert.ok(dialog.includes('ইনস্টল করুন') && dialog.includes('data-gp-install'), 'install first in pack popup');
assert.ok(dialog.includes('ওয়ালেটে কিনুন') && dialog.includes('packBuyHref') || home.includes('mode=recharge'), 'wallet buy link');
assert.ok(dialog.indexOf('ইনস্টল করুন') < dialog.indexOf('ওয়ালেটে কিনুন'), 'install before wallet buy');

const bonus = 'প্রথম ডিপোজিটে ৫০% থেকে ১০০% পর্যন্ত ইনস্ট্যান্ট বোনাস (বিটা ভার্সন · শর্ত প্রযোজ্য)';
assert.ok(home.includes('id="gp-bonus-badge"') && home.includes(bonus), 'homepage bonus badge');
const benefits = home.slice(home.indexOf('id="gp-wallet-benefits"'), home.indexOf('id="payment-methods-dialog"'));
assert.ok(benefits.includes(bonus), 'offer popup bonus');
assert.ok(benefits.includes('ইনস্টল করুন') && benefits.includes('ওয়ালেট খুলুন'), 'offer popup buttons');
for (const name of ['অ্যাড মানি','সেন্ড মানি','ক্যাশ আউট','মোবাইল রিচার্জ','ইন্টারনেট প্যাক','বিল পে','ব্যাংক','রেফারেল','হিসাব','নিরাপত্তা']) {
  assert.ok(home.includes(name), name);
}
const cards = home.slice(home.indexOf("alignedServices.map((s,i)=><dialog"), home.indexOf("alignedServices.map((s,i)=><dialog") + 1800);
assert.ok(cards.includes('ইনস্টল করুন') && cards.includes('ওয়ালেট খুলুন'), 'card popups have install and wallet');
assert.ok(home.includes(bonus), 'add money bonus');
assert.ok(!home.includes('Bangladesh Bank') && !home.includes('বাংলাদেশ ব্যাংক'), 'no regulatory claim');
console.log('PASS tests/gb53-favicon-packs-popups.mjs');
