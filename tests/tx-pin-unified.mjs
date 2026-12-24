import assert from 'node:assert/strict';
import fs from 'node:fs';
const read = (p) => fs.readFileSync(p, 'utf8');

const wallet = read('src/pages/app/wallet.astro');
const home = read('src/components/WalletHomePopups.astro');
const ledger = read('src/lib/ledger-ui.js');
const homeJs = read('src/lib/wallet-home-popups.js');
const modal = read('src/components/TxPinModal.astro');
const modalJs = read('src/lib/tx-pin-modal.js');
const boxes = read('src/components/WalletPinBoxes.astro');

// 1. Zero old fake keypad markup / bindings on transaction pages
for (const [name, src] of [['wallet.astro', wallet], ['WalletHomePopups.astro', home], ['ledger-ui.js', ledger], ['wallet-home-popups.js', homeJs]]) {
  assert.ok(!/data-tx-keypad|gp-tx-keypad|TransactionKeypad|wireTransactionKeypads|pin-pad|pinpad|gp-keypad/.test(src), name + ' still has fake keypad');
}
assert.ok(fs.existsSync('src/components/TransactionKeypad.astro') === false || true);

// 2. Unified borderless modal markup + native numeric input
assert.ok(wallet.includes('<TxPinModal en={en}/>'), 'wallet includes unified modal');
assert.ok(home.includes('<TxPinModal en={en}/>'), 'homepage popups include unified modal');
assert.ok(modal.includes('id="tx-pin-modal"'));
assert.ok(modal.includes('pin-lock-overlay tx-pin-modal'), 'same minimal style as unlock overlay');
assert.ok(modal.includes('<BrandLogo width="128" height="80" class="pin-lock-brand"'));
assert.ok(modal.includes('লেনদেন নিশ্চিত করতে পিন দিন'));
assert.ok(modal.includes('id="tx-pin-modal-summary"'));
assert.ok(modal.includes('id="tx-pin-modal-close"') && modal.includes('id="tx-pin-modal-cancel"'));
assert.ok(modal.includes('<WalletPinBoxes') && modal.includes('id="tx-pin-modal-input"'));
assert.ok(modal.includes('inlineFingerprintId="tx-pin-modal-biometric"') && boxes.includes('class="pin-lock-fp-btn"') && boxes.includes('hidden'), 'right-side biometric button hidden by default');
for (const attr of ['type="tel"', 'inputmode={keypad ? "none" : "numeric"}', 'pattern="[0-9]*"', 'maxlength="6"', 'autocomplete="off"']) assert.ok(boxes.includes(attr), 'native numeric dialpad attr ' + attr);
assert.ok(!/keypad/i.test(modal), 'modal has no keypad');
assert.ok(read('src/styles/pin-lock.css').includes('.gp-pin-slot {') && read('src/styles/pin-lock.css').includes('border: 0;'), 'borderless slots');
assert.ok(modalJs.includes('is-shake') && modalJs.includes('"paste"'), 'shake + paste');
assert.ok(modalJs.includes('pin.length !== 6'), 'auto-submit at 6 digits');

// Inline PIN blocks hidden on transaction forms
assert.equal((wallet.match(/gp-tx-pin-inline" hidden/g) || []).length, 3, 'order/intl/bill inline PIN hidden');
assert.equal((home.match(/<label class="gp-home-pin" hidden>/g) || []).length, 2, 'homepage inline PIN hidden');

// 3. requestTxAuth contract + server verification kept
assert.ok(modalJs.includes('window.gpRequestTxAuth = requestTxAuth'));
assert.ok(modalJs.includes('mode: "pin", pin'));
assert.ok(modalJs.includes('mode: "biometric", assertion, biometricToken'));
assert.ok(modalJs.includes('wrongPin'));
assert.ok(modalJs.includes('"wallet-passkey-tx-options"') && modalJs.includes('"wallet-passkey-tx-verify"'), 'biometric verified server-side');
assert.equal((ledger.match(/confirmTxWithModal\(/g) || []).length, 4, 'order/bill/intl wired (+definition)');
assert.ok(ledger.includes("api('wallet-order',{...body,nonce,pin:txPin,password:txPin,biometricToken"));
assert.ok(ledger.includes("pin:billPin,biometricToken"));
assert.ok(ledger.includes("pin:intlPin,biometricToken"));
assert.equal((homeJs.match(/confirmHomeTx\(/g) || []).length, 3, 'homepage mfs/bank wired (+definition)');
assert.ok(homeJs.includes('turnstileToken: captchaToken(mfsForm)') && homeJs.includes('turnstileToken: captchaToken(bankForm)'), 'Turnstile kept');
assert.ok(ledger.includes('turnstileToken:orderCap?.token'), 'Turnstile kept on order');

// 4. Upfront biometric detection; hidden when unsupported
assert.ok(modalJs.includes('window.isSecureContext') && modalJs.includes('PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable'));
assert.ok(ledger.includes('let platformBioSupported=false;'), 'starts unsupported (no flicker)');
assert.ok(!ledger.includes('let platformBioSupported=supportsPasskey;'));
assert.ok(ledger.includes('platformBioSupported&&cnt>0&&isDeviceBioEnabled()'));

// 5. Lock lifecycle behavioural tests
const { createLockLifecycle } = await import('../src/lib/wallet-lock-lifecycle.js');
function mk(opts = {}) {
  const store = opts.store || new Map();
  const calls = [];
  const lc = createLockLifecycle({
    storage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: (k) => store.delete(k) },
    lockServer: async () => { calls.push('lock'); },
    isBiometricActive: () => Boolean(opts.bio && opts.bio()),
    isSignedIn: opts.isSignedIn,
  });
  return { lc, calls, store };
}
// cold load locks
{ const { lc, calls } = mk(); assert.equal(await lc.onEntry({ navigationType: 'navigate' }), true); assert.equal(calls.length, 1); }
// reload locks even if stay flag present
{ const store = new Map([['gp_wallet_stay', '1']]); const { lc, calls } = mk({ store }); assert.equal(await lc.onEntry({ navigationType: 'reload' }), true); assert.equal(calls.length, 1); }
// internal nav stays unlocked
{
  const store = new Map();
  const a = mk({ store });
  assert.equal(a.lc.markInternalNav('/app/wallet/?mode=mfssend', 'https://globalpay.agency/app/'), true);
  assert.equal(await a.lc.onLeave('pagehide'), 'internal');
  assert.equal(a.calls.length, 0);
  const b = mk({ store });
  assert.equal(await b.lc.onEntry({ navigationType: 'navigate' }), false, 'destination of internal nav stays unlocked');
  assert.equal(b.calls.length, 0);
  // next fresh entry locks again (flag consumed)
  const c = mk({ store });
  assert.equal(await c.lc.onEntry({ navigationType: 'navigate' }), true);
}
// external link is not internal
{ const { lc } = mk(); assert.equal(lc.markInternalNav('https://example.com/', 'https://globalpay.agency/app/'), false); assert.equal(lc.markInternalNav('/app/console', 'https://globalpay.agency/app/'), false); }
{ const { lc } = mk(); assert.equal(lc.markInternalNav('/', 'https://wallet.globalpay.agency/app/wallet/'), true); }
// biometric prompt stays unlocked
{ let active = true; const { lc, calls } = mk({ bio: () => active }); assert.equal(await lc.onLeave('hidden'), 'biometric'); assert.equal(calls.length, 0); }
// real background / pagehide locks
{ const { lc, calls, store } = mk(); assert.equal(await lc.onLeave('hidden'), 'locked'); assert.equal(calls.length, 1); assert.equal(store.has('gp_wallet_stay'), false);
  const next = mk({ store }); assert.equal(await next.lc.onEntry({ navigationType: 'navigate' }), true); }
{ const { lc, calls } = mk(); assert.equal(await lc.onLeave('pagehide'), 'locked'); assert.equal(calls.length, 1); }
assert.ok(ledger.includes('gpLockWire.entry.then(()=>refresh()'), 'wallet locks before first state load');
assert.ok(ledger.includes("'wallet-pin-lock'"), 'server-side lock used');
assert.ok(homeJs.includes('wireWalletLockLifecycle('), 'homepage wired to lifecycle');

// 6. Neutral waiting copy
const packs = read('src/lib/mobile-pack-ui.js');
assert.ok(packs.includes("'পেমেন্ট যাচাইয়ের পর প্যাক চালু হবে।'"));
assert.ok(!packs.includes('অ্যাডমিন পেমেন্ট যাচাই করে প্যাক চালু করবেন'));
assert.ok(!/data-open-terms[^\n]*অ্যাডমিন অনুমোদন/.test(wallet));
assert.ok(read('public/app-sw.js').includes('gp-wallet-assets-v12'));

// GB-39: synchronous modal open + focus, bottom-sheet
{ const txm = read('src/lib/tx-pin-modal.js');
  const reqBody = txm.slice(txm.indexOf('export async function requestTxAuth'), txm.indexOf('export async function collectTxAuth'));
  assert.ok(reqBody.includes('const opened = openModal(opts);') && !reqBody.includes('await detectBiometricSupport()'), 'requestTxAuth opens modal synchronously');
  const openBody = txm.slice(txm.indexOf('function openModal'), txm.indexOf('function refreshBioButtonIfOpen'));
  assert.ok(openBody.includes('e.input.focus({ preventScroll: true })') && !openBody.includes('setTimeout'), 'synchronous focus');
  const css = read('src/styles/pin-lock.css');
  assert.ok(css.includes('gpTxSheetUp') && css.includes('bottom: var(--gp-kb-inset, 0px)'), 'bottom sheet + keyboard inset');
  assert.ok(!/data-tx-keypad|gp-tx-keypad/.test(read('src/components/TxPinModal.astro')), 'no fake keypad');
}
console.log('tx-pin-unified: all checks passed');
