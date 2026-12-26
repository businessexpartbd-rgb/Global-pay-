import assert from 'node:assert/strict';
import fs from 'node:fs';
import { formatBalancePill, balancePillTaka } from '../src/lib/balance-display.js';

// Standard South Asian grouping + official ".00"
assert.equal(formatBalancePill(100000, true), '1,000.00');
assert.equal(formatBalancePill(10000000, true), '1,00,000.00');
assert.equal(formatBalancePill(1000000000, true), '1,00,00,000.00');
assert.equal(formatBalancePill(100000, false), '১,০০০.০০');
assert.equal(formatBalancePill(10000000, false), '১,০০,০০০.০০');
// Fractional paisa is dropped for the pill only (truncated, never rounded up)
assert.equal(formatBalancePill(21000950, true), '2,10,009.00');
assert.equal(formatBalancePill(50, true), '0.00');
assert.equal(balancePillTaka(21000950), 210009);

const ledgerUi = fs.readFileSync('src/lib/ledger-ui.js', 'utf8');
assert(ledgerUi.includes("formatBalancePill(state.balance,en)"), 'wallet balance pill uses GB-47 formatter');
assert(ledgerUi.includes("api('wallet-state').then(d=>{if(state&&freshRev===revision&&Number.isSafeInteger(d.balance))"), 'wallet pill fetches fresh balance on reveal');
assert(ledgerUi.includes("cache:'no-store'"), 'wallet api uses no-store');
const homeUi = fs.readFileSync('src/lib/wallet-ui.js', 'utf8');
assert(homeUi.includes('balance.lastElementChild.textContent = balancePill(data.balance);'), 'homepage pill uses GB-47 formatter');
assert(homeUi.includes('cache: "no-store"'), 'homepage pill fetch uses no-store');
// History / receipts keep exact paisa via money()/amountText
assert(ledgerUi.includes("minimumFractionDigits:2,maximumFractionDigits:2"), 'transaction amounts keep exact paisa');

const dash = fs.readFileSync('src/styles/wallet-dashboard.css', 'utf8');
const gb47 = dash.slice(dash.indexOf('/* GB-47'));
assert(gb47.includes('width:fit-content'), 'pill width follows content');
assert(gb47.includes('font-weight:700'), 'pill amount bold');
assert(gb47.includes('text-overflow:clip'), 'no ellipsis clipping');
const app = fs.readFileSync('src/styles/app.css', 'utf8');
assert(app.slice(app.indexOf('/* GB-47')).includes('width:fit-content'), 'homepage pill width follows content');

const sw = fs.readFileSync('public/app-sw.js', 'utf8');
assert(sw.includes("gp-wallet-assets-v26"), 'SW v19');
assert(sw.includes('self.skipWaiting()') && sw.includes('self.clients.claim()'), 'SW activates immediately');
assert(sw.includes('caches.delete(k)'), 'old caches deleted');
const headers = fs.readFileSync('public/_headers', 'utf8');
assert(/\/app-sw\.js\s*\n\s*Cache-Control: no-store/.test(headers), 'app-sw.js no-store');
const inst = fs.readFileSync('public/wallet-install.js', 'utf8');
assert(inst.includes('reg.update()') && inst.includes("controllerchange") && inst.includes('gp_sw_reload_v19'), 'update checks + one-shot reload');
assert(inst.includes("updateViaCache:'none'"));
const boot = fs.readFileSync('public/wallet-lock-boot.js', 'utf8');
assert(boot.includes('reloadStay = navType === "reload" && tabUnlocked()'), 'reload keeps unlocked tab unlocked');
console.log('balance-display: ALL ASSERTIONS PASSED');
