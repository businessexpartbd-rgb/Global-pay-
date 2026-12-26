import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const { validateTrx } = await import('../src/lib/trx-validate.js');
// Legit samples still pass
for (const [t, p] of [['DE23P0YC09','bkash'],['BJ74K92MP1','bkash'],['CA82N41XQ6','bkash'],['72AB3CD4','nagad'],['7391K4MZ','nagad'],['8472910536','rocket'],['RKT9283746','rocket'],['UP1234AB98'.replace('1234','5671'),'upay'],['7B3D9F2A61','upay']]) assert.equal(validateTrx(t, p).ok, true, 'legit passes ' + t);
// Repeating blocks
for (const [t, p] of [['ABABABABAB','bkash'],['12121212','nagad'],['ABCABCABC','rocket'],['ABABABAB','nagad']]) assert.equal(validateTrx(t, p).ok, false, 'repeat rejected ' + t);
// Keyboard walks dominating the ID
for (const t of ['ASDFASDF','QWERQWER','23452345','67896789']) assert.equal(validateTrx(t, 'nagad').ok, false, 'walk rejected ' + t);
// Dummy words
for (const w of ['DUMMY','SAMPLE','HELLO','WORLD','ERROR','NULL','NONE','FREE','CASH','PAID','MONEY','GLOBAL','PAY123']) assert.equal(validateTrx(w + '12', 'nagad').ok, false, 'dummy rejected ' + w);
// Live signal wired everywhere MFS TrxIDs are entered
for (const f of ['src/lib/ledger-ui.js', 'src/lib/wallet-home-popups.js', 'src/lib/mobile-pack-ui.js']) {
  const s = read(f);
  assert.ok(s.includes("trx-signal.js"), f + ' imports trx-signal');
  assert.ok(s.includes('wireTrxInput('), f + ' wires live input/blur validation');
  assert.ok(s.includes('checkTrxInput('), f + ' validates on submit');
  assert.ok(s.includes('showTrxInvalid('), f + ' shows red signal on server errors');
  assert.ok(s.includes('duplicateTrxMessage'), f + ' duplicate TrxID signal');
}
const sig = read('src/lib/trx-signal.js');
assert.ok(sig.includes('validateTrx(') && sig.includes("addEventListener('input'") && sig.includes("addEventListener('blur'"), 'signal uses shared validateTrx on input and blur');
assert.ok(sig.includes('aria-invalid'), 'aria-invalid set');
assert.ok(sig.includes('সতর্কতা: এটি সঠিক/আসল TrxID নয়'), 'Bengali warning text');
assert.ok(!/verified paid|যাচাইকৃত পেমেন্ট/.test(sig), 'never claims verified paid');
const css = read('src/styles/trx-signal.css');
assert.ok(css.includes('gp-trx-signal-shake') && css.includes('prefers-reduced-motion'), 'shake respects reduced motion');
for (const f of ['src/pages/app/wallet.astro', 'src/pages/app/index.astro']) assert.ok(read(f).includes('trx-signal.css'), f + ' loads signal css');
// Server Layer 1 on Add Money and Mobile Pack
assert.ok(read('src/lib/ledger.js').includes('validateTrx(rawTrx,provider)'));
assert.ok(read('src/lib/mobile-packs.js').includes('validateTrx('));
assert.ok(read('src/lib/ledger.js').includes("code:'payment_used'"));
assert.ok(read('public/app-sw.js').includes('gp-wallet-assets-v25'), 'SW v17');
console.log('trx-instant-signal: ok');
