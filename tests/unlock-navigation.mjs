import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const { createLockLifecycle, UNLOCKED_TAB_KEY, INAPP_KEY } = await import('../src/lib/wallet-lock-lifecycle.js');
function mk(store, opts = {}) {
  const calls = [];
  const lc = createLockLifecycle({
    storage: { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: k => store.delete(k) },
    lockServer: async () => { calls.push('lock'); },
    isBiometricActive: () => false,
    bootReloadStay: Boolean(opts.bootReloadStay),
    bootStayNav: Boolean(opts.bootStayNav),
    bootInAppStay: Boolean(opts.bootInAppStay),
  });
  return { lc, calls };
}
// (a) cold open / new tab -> locked
{ const s = new Map(); const { lc, calls } = mk(s); assert.equal(await lc.onEntry({ navigationType: 'navigate' }), true); assert.equal(calls.length, 1); }
// (b) unlocked tab in-app navigation / -> /app/wallet/?open=send -> stays unlocked, no server lock
for (const boot of [{ bootInAppStay: true }, { bootStayNav: true }]) {
  const s = new Map([[UNLOCKED_TAB_KEY, '1']]); const { lc, calls } = mk(s, boot);
  assert.equal(await lc.onEntry({ navigationType: 'navigate' }), false); assert.equal(calls.length, 0);
}
{ const s = new Map([[UNLOCKED_TAB_KEY, '1'], [INAPP_KEY, String(Date.now())]]); const { lc, calls } = mk(s);
  assert.equal(await lc.onEntry({ navigationType: 'navigate' }), false); assert.equal(calls.length, 0); }
// in-app flag on a LOCKED tab must not unlock
{ const s = new Map([[INAPP_KEY, String(Date.now())]]); const { lc, calls } = mk(s);
  assert.equal(await lc.onEntry({ navigationType: 'navigate' }), true); assert.equal(calls.length, 1); }
// stale in-app flag -> locked
{ const s = new Map([[UNLOCKED_TAB_KEY, '1'], [INAPP_KEY, String(Date.now() - 60000)]]); const { lc, calls } = mk(s);
  assert.equal(await lc.onEntry({ navigationType: 'navigate' }), true); }
// marking internal nav stores the in-app flag; leaving via that navigation never locks server
{ const s = new Map([[UNLOCKED_TAB_KEY, '1']]); const { lc, calls } = mk(s);
  assert.equal(lc.markInternalNav('/app/wallet/?mode=mfssend', 'https://wallet.globalpay.agency/'), true);
  assert.ok(s.has(INAPP_KEY));
  assert.equal(await lc.onLeave('pagehide'), 'internal'); assert.equal(calls.length, 0); assert.equal(s.get(UNLOCKED_TAB_KEY), '1'); }
// pagehide after boot-marked navigation (location.href) with fresh flag: no server lock
{ const s = new Map([[UNLOCKED_TAB_KEY, '1'], [INAPP_KEY, String(Date.now())]]); const { lc, calls } = mk(s);
  assert.equal(await lc.onLeave('hidden'), 'internal'); assert.equal(calls.length, 0); }
// (c) reload unlocked -> stays unlocked
{ const s = new Map([[UNLOCKED_TAB_KEY, '1']]); const { lc, calls } = mk(s); assert.equal(await lc.onEntry({ navigationType: 'reload' }), false); assert.equal(calls.length, 0); }
// (e) real background return -> locked
{ const s = new Map([[UNLOCKED_TAB_KEY, '1']]); const { lc, calls } = mk(s); assert.equal(await lc.onLeave('hidden'), 'locked'); assert.equal(calls.length, 1); assert.equal(s.has(UNLOCKED_TAB_KEY), false); }

const boot = read('public/wallet-lock-boot.js');
assert.ok(boot.includes('gp_wallet_inapp_nav'), 'boot reads in-app nav flag');
assert.ok(boot.includes('inAppStay = navType !== "reload" && tabUnlocked()'), 'boot in-app stay requires unlocked tab');
assert.ok(boot.includes('"href"'), 'boot tracks location.href navigation');
assert.ok(boot.includes('unloading || inAppNavPending()'), 'boot hidden during in-app nav does not clear unlocked flag');
assert.ok(boot.includes('window.__gpBfStay = ok'), 'bfcache in-app return stays unlocked');
assert.ok(read('public/app-sw.js').includes("gp-wallet-assets-v16"), 'SW v16');

// (d) opening options / forms / balance never prompts PIN; (f) final confirm does
const ledger = read('src/lib/ledger-ui.js');
const confirms = [...ledger.matchAll(/confirmTxWithModal\(/g)].length;
assert.equal(confirms, 4, 'ledger confirmTxWithModal: definition + order submit + bill + bank');
assert.ok(/order'??\)?\.onsubmit|\$\('order'\)\.onsubmit/.test(ledger));
const home = read('src/lib/wallet-home-popups.js');
assert.equal([...home.matchAll(/confirmHomeTx\(/g)].length, 3, 'home popups: definition + add money + bank submit');
const homeLock = read('src/lib/wallet-home-lock.js');
assert.ok(!homeLock.includes('collectTxAuth'), 'homepage lock module never opens tx pin modal');
for (const f of ['src/lib/wallet-ui.js', 'src/lib/shortcut-editor.js']) assert.ok(!read(f).includes('collectTxAuth'), f + ' never opens tx pin modal');
console.log('unlock-navigation: ok');
