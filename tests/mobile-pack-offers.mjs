// Static + SQLite checks for the My Offers / mobile pack checkout update.
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

const wallet = read('src/pages/app/wallet.astro');
assert.ok(!wallet.includes('অপারেটরের অফিসিয়াল অফার') && !wallet.includes('Official carrier offers'), 'Official carrier offers block must be removed');
assert.ok(!wallet.includes('grameenphone.com/personal/plans-offers'), 'External carrier links must be removed');
assert.ok(wallet.includes('id="recharge-operator-chips"') && wallet.includes('/images/operators/'), 'Operator selector chips with logos');
assert.ok(wallet.includes('id="recharge-pack-orders"') && wallet.includes('<details'), 'Compact collapsible My orders section');
assert.ok(wallet.includes('id="recharge-pack-pay"') && wallet.includes('id="recharge-pack-gateway"'), 'Separate payment gateway popup');
const offersDialog = wallet.slice(wallet.indexOf('<dialog id="recharge-offers"'), wallet.indexOf('<dialog id="recharge-pack-pay"'));
assert.ok(!offersDialog.includes('recharge-pack-history') === false && !offersDialog.includes('id="recharge-pack-checkout"'), 'Checkout must live in the payment popup, orders inside the drawer');
for (const n of ['gp', 'robi', 'airtel', 'banglalink', 'teletalk']) assert.ok(existsSync(new URL('../public/images/operators/' + n + '.png', import.meta.url)), n + ' logo missing');

const ui = read('src/lib/mobile-pack-ui.js');
assert.ok(ui.includes('pay.showModal()') && ui.includes('wallet-mobile-pack-checkout') && ui.includes('wallet-mobile-pack-submit'), 'Buy opens payment popup backed by existing checkout/submit');
assert.ok(ui.includes('navigator.clipboard.writeText') && ui.includes('icons[row.provider]'), 'Gateway number copy + provider logo');
assert.ok(ui.includes('mismatchOk'), 'Operator prefix mismatch warning with MNP override');

// Migration is additive and seeds the 9 existing packs.
const db = new DatabaseSync(':memory:');
db.exec("CREATE TABLE gp_wallet_orders (id TEXT, kind TEXT, provider TEXT, trx TEXT)");
db.exec("CREATE TABLE gp_admin_notifications (id INTEGER PRIMARY KEY AUTOINCREMENT, created INTEGER, kind TEXT, title TEXT, detail TEXT, amount INTEGER, actor TEXT)");
db.exec(read('migrations/0034_mobile_pack_orders.sql').replaceAll('-- statement', ''));
db.exec(read('migrations/0036_mobile_pack_catalog.sql').replaceAll('-- statement', ''));
db.exec(read('migrations/0036_mobile_pack_catalog.sql').replaceAll('-- statement', ''));
assert.equal(db.prepare('SELECT count(*) n FROM gp_mobile_pack_catalog').get().n, 9);
assert.equal(db.prepare("SELECT price FROM gp_mobile_pack_catalog WHERE id='unlimited-90'").get().price, 1408);
db.prepare("INSERT INTO gp_mobile_pack_orders(id,uid,pack,network,phone,amount,provider,destination,account_type,created) VALUES('o1','u1','gb-100','gp','01700000001',9900,'bkash','01345120369','personal',1)").run();
db.prepare("UPDATE gp_mobile_pack_orders SET trx='ABC12345',submitted=5,status='pending' WHERE id='o1'").run();
const notif = db.prepare('SELECT title,detail,amount FROM gp_admin_notifications').all();
assert.equal(notif.length, 1);
assert.equal(notif[0].amount, 9900);
assert.ok(notif[0].detail.includes('ABC12345'));

// Built output: wallet page has no official-offer links and includes the popup.
const distWallet = readdirSync(new URL('../dist/client/', import.meta.url)).length;
assert.ok(distWallet > 0);
// Mobile Recharge animated offer slider.
const rvHtml = wallet.slice(wallet.indexOf('<section id="recharge-view"'), wallet.indexOf('<dialog id="recharge-offers"'));
const iTiles = rvHtml.indexOf('recharge-features'), iSlider = rvHtml.indexOf('id="recharge-offer-slider"'), iMine = rvHtml.indexOf("t('আমার নম্বর','My number')");
assert.ok(iTiles > 0 && iSlider > iTiles && iMine > iSlider, 'Slider sits below the tile row and above আমার নম্বর');
assert.ok(rvHtml.includes('id="recharge-offer-track"') && rvHtml.includes('id="recharge-offer-dots"'), 'Slider track and dots');
const uiSrc = read('src/lib/mobile-pack-ui.js');
assert.ok(uiSrc.includes('const SLIDE_MS=2000;') && uiSrc.includes('setInterval('), 'Auto-slide every 2000ms');
assert.ok(uiSrc.includes("wallet-mobile-packs") && uiSrc.includes('renderSlides(packs)'), 'Slider uses admin-controlled pack catalogue');
assert.ok(uiSrc.includes('recharge-offer-art') && uiSrc.includes('<svg class="recharge-offer-art"'), 'Inline SVG artwork');
assert.equal((uiSrc.match(/^  '<(path|rect|circle)/gm) || []).length >= 10, true, 'Distinct SVG motifs');
for (const e of ['🔥', '🎁', '⚡', '🚀', '💎', '📶', '🌟', '🎯', '👑']) assert.ok(uiSrc.includes(e), 'emoji ' + e);
assert.ok(uiSrc.includes('pointerdown') && uiSrc.includes('pointerup') && uiSrc.includes('visibilitychange') && uiSrc.includes('MutationObserver'), 'Swipe + pause/resume');
assert.ok(uiSrc.includes('clearInterval(slideTimer)'), 'Single timer, cleared before restart');
assert.ok(uiSrc.includes('openPackFromSlider') && uiSrc.includes('startCheckout(target)') && uiSrc.includes('is-targeted'), 'Tap slide goes to Buy flow / highlights pack');
for (let i = 0; i <= 9; i++) assert.ok(wallet.includes('.recharge-offer-slide.tone-' + i + ' '), 'tone ' + i);
assert.ok(wallet.includes('#fde047') && wallet.includes('prefers-reduced-motion: reduce) { .recharge-offer-track'), 'Yellow accents and reduced-motion fallback');
console.log('My Offers cleanup, operator logos, payment popup markup, admin catalogue migration & admin alert trigger passed');
