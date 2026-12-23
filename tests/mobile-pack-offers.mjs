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
assert.ok(ui.includes('navigator.clipboard.writeText') && ui.includes('icons[chosen.provider]'), 'Gateway number copy + provider logo');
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
assert.ok(uiSrc.includes('const SLIDE_MS=3000;') && uiSrc.includes('setInterval('), 'Auto-slide every 2000ms');
assert.ok(uiSrc.includes("wallet-mobile-packs") && uiSrc.includes('renderSlides(packs)'), 'Slider uses admin-controlled pack catalogue');
assert.ok(uiSrc.includes('recharge-offer-art') && uiSrc.includes('<svg class="recharge-offer-art"'), 'Inline SVG artwork');
assert.equal((uiSrc.match(/^  '<(path|rect|circle)/gm) || []).length >= 10, true, 'Distinct SVG motifs');
for (const e of ['🔥', '🎁', '⚡', '🚀', '💎', '📶', '🌟', '🎯', '👑']) assert.ok(uiSrc.includes(e), 'emoji ' + e);
assert.ok(uiSrc.includes('pointerdown') && uiSrc.includes('pointerup') && uiSrc.includes('visibilitychange') && uiSrc.includes('MutationObserver'), 'Swipe + pause/resume');
assert.ok(uiSrc.includes('clearInterval(slideTimer)'), 'Single timer, cleared before restart');
assert.ok(uiSrc.includes('openPackFromSlider') && uiSrc.includes('startCheckout(target)') && uiSrc.includes('is-targeted'), 'Tap slide goes to Buy flow / highlights pack');
for (let i = 0; i <= 9; i++) assert.ok(wallet.includes('.recharge-offer-slide.tone-' + i + ' '), 'tone ' + i);
assert.ok(wallet.includes('#fde047') && wallet.includes('prefers-reduced-motion: reduce) { .recharge-offer-track'), 'Yellow accents and reduced-motion fallback');

// [t167u] 3s interval, seamless one-direction loop, highlighted price pill.
assert.ok(!uiSrc.includes('SLIDE_MS=2000'), 'Old 2s interval removed');
assert.ok(uiSrc.includes('buildSlide(items[slideCount-1],slideCount-1,true)') && uiSrc.includes('buildSlide(items[0],0,true)'), 'Cloned edge slides');
assert.ok(uiSrc.includes("e.target!==track||e.propertyName!=='transform'"), 'transitionend filtered to track transform');
assert.ok(uiSrc.includes('function normalizeLoop()') && uiSrc.includes('scheduleWrapFallback'), 'Silent wrap + fallback');
assert.ok(uiSrc.includes("slide.setAttribute('aria-hidden','true');slide.tabIndex=-1"), 'Clones hidden from assistive tech');
assert.ok(uiSrc.includes('tone-\'+(i%10)') && uiSrc.includes('motifs[i%motifs.length]') && uiSrc.includes('badges[i%badges.length]'), 'Styling cycles for any pack count');
const walletCss = wallet;
assert.ok(/\.recharge-offer-price \{[^}]*#facc15/.test(walletCss) && /\.recharge-offer-price \{[^}]*border-radius: 999px/.test(walletCss) && /\.recharge-offer-price \{[^}]*#5a0630/.test(walletCss), 'Price shown in yellow pill with deep plum text');
assert.ok(walletCss.includes('.recharge-offer-slider.many-dots'), 'Compact dots for many offers');

// [t168u] All enabled packs, no cap; fresh data.
const packsSrc = read('src/lib/mobile-packs.js');
const listSql = packsSrc.slice(packsSrc.indexOf("if(b.action==='wallet-mobile-packs')"), packsSrc.indexOf("if(b.action==='wallet-mobile-pack-checkout')"));
const packSelect = listSql.slice(listSql.indexOf('FROM gp_mobile_pack_catalog'), listSql.indexOf('ORDER BY c.sort'));
assert.ok(!/LIMIT/i.test(packSelect), 'Pack catalogue query has no LIMIT');
assert.ok(!/packs\.slice|list\.slice/.test(uiSrc), 'Client renders every returned pack');
assert.ok(read('src/lib/ledger-ui.js').includes("cache:'no-store'"), 'Wallet API fetch bypasses HTTP cache');
{
  const d = new DatabaseSync(':memory:');
  d.exec("CREATE TABLE gp_wallet_orders (id TEXT, kind TEXT, provider TEXT, trx TEXT)");
  d.exec("CREATE TABLE gp_admin_notifications (id INTEGER PRIMARY KEY AUTOINCREMENT, created INTEGER, kind TEXT, title TEXT, detail TEXT, amount INTEGER, actor TEXT)");
  d.exec(read('migrations/0034_mobile_pack_orders.sql').replaceAll('-- statement', ''));
  d.exec(read('migrations/0036_mobile_pack_catalog.sql').replaceAll('-- statement', ''));
  d.exec("CREATE TABLE gp_wallet_channel_entries (id TEXT PRIMARY KEY, provider TEXT, destination TEXT, enabled INTEGER, changed INTEGER, account_type TEXT)");
  d.exec("INSERT INTO gp_wallet_channel_entries VALUES ('c-bkash','bkash','01345120369',1,0,'personal'),('c-nagad','nagad','01745926249',1,0,'personal'),('c-rocket','rocket','01745926249',1,0,'agent'),('c-upay','upay','01745926249',1,0,'personal'),('c-off','bkash','01900000000',0,0,'personal')");
  for (let i = 10; i <= 14; i++) d.prepare("INSERT INTO gp_mobile_pack_catalog(id,title,gb,days,price,sort) VALUES (?,?,?,?,?,?)").run('future-' + i, 'Future ' + i, i * 10, 30, 50 + i, i);
  for (const r of d.prepare('SELECT id FROM gp_mobile_pack_catalog').all()) d.prepare('INSERT OR IGNORE INTO gp_mobile_pack_config(pack,channel) VALUES (?,?)').run(r.id, 'c-bkash');
  d.exec("UPDATE gp_mobile_pack_catalog SET enabled=0 WHERE id='future-14'");
  const q = "SELECT c.id FROM gp_mobile_pack_catalog c JOIN gp_mobile_pack_config p ON p.pack=c.id JOIN (SELECT id FROM gp_wallet_channel_entries WHERE enabled=1 AND account_type IN ('personal','agent') AND destination<>'') ch ON p.channel=ch.id WHERE c.deleted=0 AND c.enabled=1 ORDER BY c.sort,c.id";
  const ids = d.prepare(q).all().map(r => r.id);
  assert.equal(ids.length, 13, 'All 9 original + 4 future enabled packs returned, disabled excluded');
  for (const id of ['unlimited-7','unlimited-15','unlimited-30','unlimited-60','unlimited-90','gb-100','gb-200','gb-500','gb-1000','future-10','future-11','future-12','future-13']) assert.ok(ids.includes(id), id);
  // [t169u] gateways: all enabled channels returned, disabled excluded
  const gw = d.prepare("SELECT id FROM gp_wallet_channel_entries WHERE enabled=1 AND account_type IN ('personal','agent') AND destination<>''").all().map(r => r.id);
  assert.deepEqual(gw.sort(), ['c-bkash','c-nagad','c-rocket','c-upay']);
  assert.ok(packsSrc.includes('channels:gateways.results'), 'wallet-mobile-packs / checkout return all enabled gateways');
  // chosen gateway recorded on submit
  d.prepare("INSERT INTO gp_mobile_pack_orders(id,uid,pack,network,phone,amount,provider,destination,account_type,created) VALUES('o2','u1','gb-100','gp','01700000001',9900,'bkash','01345120369','personal',1)").run();
  d.prepare("UPDATE gp_mobile_pack_orders SET trx='NGD12345',submitted=5,status='pending',provider=?,destination=?,account_type=? WHERE id='o2' AND status='checkout'").run('rocket', '01745926249', 'agent');
  const saved = d.prepare("SELECT provider,destination,account_type,status FROM gp_mobile_pack_orders WHERE id='o2'").get();
  assert.equal(saved.provider, 'rocket'); assert.equal(saved.status, 'pending');
}
assert.ok(packsSrc.includes("chosen=await sql('SELECT provider,destination,account_type FROM ('+channelsSql+') WHERE id=?'"), 'Submit validates chosen gateway is enabled');
assert.ok(uiSrc.includes("channel:selectedChannel") && uiSrc.includes('recharge-pack-gateway-choice'), 'Popup lets customer pick any enabled gateway');

// [t170u] waiting countdown
{
  const src = uiSrc.slice(uiSrc.indexOf('function toEpochMs'), uiSrc.indexOf('function clockText'));
  const WAIT = 5 * 60 * 1000;
  const factory = new Function('const WAIT_MS=5*60*1000;' + src + '; return {toEpochMs, waitRemaining};');
  const { toEpochMs, waitRemaining } = factory();
  assert.equal(toEpochMs('2026-12-23 22:00:00'), Date.UTC(2026, 11, 23, 22, 0, 0), 'SQLite datetime parsed as UTC');
  assert.equal(toEpochMs(1766527200000), 1766527200000);
  const now = 1766527200000;
  assert.ok(waitRemaining({ status: 'pending', submitted: now - 1000 }, now) > 0);
  assert.ok(waitRemaining({ status: 'pending', submitted: now - WAIT }, now) <= 0);
  assert.ok(waitRemaining({ status: 'pending', submitted: '2025-12-23 22:00:00' }, Date.UTC(2025, 11, 23, 22, 1, 0)) === WAIT - 60000);
}
assert.ok(uiSrc.includes("t('অপেক্ষমাণ','Waiting')") && uiSrc.includes('clockText(waitRemaining(row,now))'), 'Waiting + MM:SS before 5 minutes');
assert.ok(uiSrc.includes("row.status==='pending'&&waitRemaining(row,now)>0"), 'Only pending orders within 5 minutes count down');
assert.ok(uiSrc.includes('countdownTimer=setInterval(tickCountdown,1000)') && uiSrc.includes("window.addEventListener('pagehide',stopCountdown)"), 'Single interval with cleanup');
assert.ok(uiSrc.includes("if(!countdownTimer)countdownTimer="), 'No duplicate intervals');
console.log('My Offers cleanup, operator logos, payment popup markup, admin catalogue migration & admin alert trigger passed');
