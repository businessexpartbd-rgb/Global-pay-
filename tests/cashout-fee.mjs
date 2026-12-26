import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const { CASHOUT_FEE_RATE, calcCashoutFee } = await import('../src/lib/ledger.js').catch(() => ({}));
const cases = [[100000, 500], [50000, 250], [10000, 50], [250000, 1250], [1000000, 5000], [100, 1]];
const ledger = read('src/lib/ledger.js');
assert.ok(ledger.includes('export const CASHOUT_FEE_RATE = 0.005;'), 'server rate is 0.5%');
const server = CASHOUT_FEE_RATE !== undefined ? calcCashoutFee : (a => { const m = /calcCashoutFee = amount => ([^;]+);/.exec(ledger); return new Function('amount', 'CASHOUT_FEE_RATE', 'return ' + m[1])(a, 0.005); });
const ui = read('src/lib/ledger-ui.js');
const clientExprs = [...ui.matchAll(/Math\.round\((?:body\.)?(?:amount|paisa)\*[^)]+\)/g)].map(m => m[0]);
assert.equal(clientExprs.length, 4, 'four client fee computations');
for (const expr of clientExprs) assert.ok(expr.includes('*5/1000'), 'client uses 0.5%: ' + expr);
for (const [amt, fee] of cases) {
  assert.equal(server(amt), fee, 'server fee ' + amt);
  for (const name of ['amount', 'body.amount', 'paisa']) {
    const src = clientExprs.find(e => e.startsWith('Math.round(' + name + '*')) || clientExprs[0];
    assert.equal(new Function('amount', 'body', 'paisa', 'return ' + src)(amt, { amount: amt }, amt), fee, 'client fee ' + amt);
  }
  assert.equal(amt + fee, amt + Math.round(amt * 5 / 1000));
}
assert.equal(50000 + server(50000), 50250);
// No stale 5% cash out fee math or labels
for (const f of ['src/lib/ledger.js', 'src/lib/ledger-ui.js', 'src/lib/ledger-admin.js', 'src/lib/support-chat.js', 'src/lib/site-offer-slider.js', 'src/pages/app/index.astro', 'src/pages/app/wallet.astro', 'src/components/WalletHomePopups.astro', 'src/data/site.ts']) {
  const s = read(f);
  assert.ok(!/\*0\.05\b|CASHOUT_FEE_RATE = 0\.05/.test(s), f + ' no 5% math');
  assert.ok(!/(?<!০.)৫%|(?<![০-৯.0-9])5% /.test(s.replace(/৫০%/g, '')), f + ' no stale 5% label');
}
// Single consolidated Cash Out summary card
const astro = read('src/pages/app/wallet.astro');
assert.equal((astro.match(/id="order-fee-box"/g) || []).length, 1);
assert.equal((astro.match(/id="order-tx-summary"/g) || []).length, 1);
assert.ok(ui.includes("dup.hidden=kind==='external'"), 'duplicate summary hidden for Cash Out');
assert.ok(ui.includes('box.append(rcp,r1,r2,r3)'), 'recipient row inside the single card');
assert.ok(ui.includes("ক্যাশ আউট চার্জ (০.৫%)"));
assert.ok(read('public/app-sw.js').includes("gp-wallet-assets-v24"), 'SW v15');
console.log('cashout-fee: ok');
