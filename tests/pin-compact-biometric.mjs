import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createLockLifecycle, STAY_KEY } from '../src/lib/wallet-lock-lifecycle.js';
import { resolveWebAuthnRegisterRpId, isCompatibleWebAuthnRp, selectPasskeysForHost } from '../src/lib/wallet-auth.js';
import { formatBiometricError, isSilentAutoPromptError } from '../src/lib/biometric-errors.js';

const read = (p) => fs.readFileSync(p, 'utf8');

// 1. Fail-closed lock gate BEFORE first paint on BOTH /app/ (wallet.globalpay.agency/) AND /app/wallet/
const appIndex = read('src/pages/app/index.astro');
const walletAstro = read('src/pages/app/wallet.astro');
const pinCss = read('src/styles/pin-lock.css');
const bootJs = read('public/wallet-lock-boot.js');
const homeLockJs = read('src/lib/wallet-home-lock.js');
const ledgerUi = read('src/lib/ledger-ui.js');
const swJs = read('public/app-sw.js');

for (const [name, src] of [['/app/index.astro', appIndex], ['/app/wallet.astro', walletAstro]]) {
  assert.ok(src.includes('walletNeedsPinLock'), name + ' computes SSR walletNeedsPinLock');
  assert.ok(src.includes('gp-lock-required'), name + ' marks body with fail-closed gp-lock-required class');
  assert.ok(src.includes('<script is:inline src="/wallet-lock-boot.js"></script>'), name + ' loads synchronous head lock boot script');
  assert.ok(src.includes('<WalletPinLockOverlay'), name + ' renders shared WalletPinLockOverlay');
  assert.ok(src.includes('pin-lock.css'), name + ' imports fail-closed pin-lock.css');
}
assert.ok(appIndex.includes('wallet-home-lock.js'), '/app/index.astro wires wallet-home-lock.js');
assert.ok(pinCss.includes('visibility: hidden !important') && pinCss.includes('pointer-events: none !important'), 'CSS hides wallet behind overlay even when JS fails');
assert.ok(bootJs.includes('gp-force-locked') && bootJs.includes('visibilitychange') && bootJs.includes('pageshow'), 'boot script enforces lock on cold open, background return, and bfcache');
assert.ok(swJs.includes("const ASSET_CACHE = 'gp-wallet-assets-v22';") && swJs.includes("'/wallet-lock-boot.js'"), 'SW bumped to v11 and precaches wallet-lock-boot.js');

// 2. Lock lifecycle behavioural tests (cold open, reload, expired stay, internal nav, visibilitychange, bfcache)
{
  let nowVal = 1_000_000;
  const store = new Map();
  const mk = (opts = {}) => {
    const calls = [];
    const lc = createLockLifecycle({
      storage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: (k) => store.delete(k) },
      lockServer: async (reason) => { calls.push(reason || 'lock'); },
      isBiometricActive: () => Boolean(opts.bio && opts.bio()),
      now: () => nowVal,
      bootStayNav: Boolean(opts.bootStayNav),
    });
    return { lc, calls };
  };
  // Cold open locks
  const cold = mk();
  assert.equal(await cold.lc.onEntry({ navigationType: 'navigate' }), true);
  assert.equal(cold.calls.length, 1);

  // Internal nav sets timestamped stay flag and stays unlocked within 4s
  const navA = mk();
  assert.equal(navA.lc.markInternalNav('/app/wallet/', 'https://wallet.globalpay.agency/'), true);
  assert.equal(await navA.lc.onLeave('pagehide'), 'internal');
  const navB = mk();
  assert.equal(await navB.lc.onEntry({ navigationType: 'navigate' }), false);
  assert.equal(navB.calls.length, 0);

  // Expired stay flag (> 4s) ALWAYS locks
  store.set(STAY_KEY, String(nowVal - 5000));
  const stale = mk();
  assert.equal(await stale.lc.onEntry({ navigationType: 'navigate' }), true);
  assert.equal(stale.calls.length, 1);

  // Reload ALWAYS locks even with fresh stay flag
  store.set(STAY_KEY, String(nowVal));
  const rel = mk();
  assert.equal(await rel.lc.onEntry({ navigationType: 'reload' }), true);
  assert.equal(rel.calls.length, 1);

  // Background hidden -> return visible triggers relock
  const bg = mk();
  assert.equal(await bg.lc.onLeave('hidden'), 'locked');
  assert.equal(bg.lc.onReturnVisible(), true);
}

// 3. WebAuthn rpID parent domain + legacy wallet.globalpay.agency compatibility + honest error messages
assert.equal(resolveWebAuthnRegisterRpId('wallet.globalpay.agency'), 'globalpay.agency');
assert.equal(resolveWebAuthnRegisterRpId('globalpay.agency'), 'globalpay.agency');
assert.equal(resolveWebAuthnRegisterRpId('www.globalpay.agency'), 'globalpay.agency');
assert.equal(isCompatibleWebAuthnRp('globalpay.agency', 'wallet.globalpay.agency'), true);
assert.equal(isCompatibleWebAuthnRp('wallet.globalpay.agency', 'wallet.globalpay.agency'), true);
assert.equal(isCompatibleWebAuthnRp('wallet.globalpay.agency', 'globalpay.agency'), false);

// Legacy passkey on wallet.globalpay.agency continues to work on wallet.globalpay.agency
const legacyOnWallet = selectPasskeysForHost([{ id: 'cred1', rp: 'wallet.globalpay.agency' }], 'wallet.globalpay.agency');
assert.equal(legacyOnWallet.status, 'ok');
assert.equal(legacyOnWallet.rpID, 'wallet.globalpay.agency');

// Legacy wallet.globalpay.agency passkey accessed from globalpay.agency returns explicit rp_mismatch (409)
const legacyOnRoot = selectPasskeysForHost([{ id: 'cred1', rp: 'wallet.globalpay.agency' }], 'globalpay.agency');
assert.equal(legacyOnRoot.status, 'rp_mismatch');
assert.equal(legacyOnRoot.registeredRp, 'wallet.globalpay.agency');

// Parent globalpay.agency passkey works on BOTH wallet.globalpay.agency and globalpay.agency
const parentOnWallet = selectPasskeysForHost([{ id: 'cred2', rp: 'globalpay.agency' }], 'wallet.globalpay.agency');
const parentOnRoot = selectPasskeysForHost([{ id: 'cred2', rp: 'globalpay.agency' }], 'globalpay.agency');
assert.equal(parentOnWallet.status, 'ok');
assert.equal(parentOnWallet.rpID, 'globalpay.agency');
assert.equal(parentOnRoot.status, 'ok');
assert.equal(parentOnRoot.rpID, 'globalpay.agency');

// Honest error differentiation
assert.ok(formatBiometricError({ code: 'no_passkey', status: 404 }, false).includes('সেটিংস'));
assert.ok(formatBiometricError({ code: 'passkey_rp_mismatch', status: 409 }, false).includes('পুনরায় চালু'));
assert.ok(formatBiometricError({ name: 'NotAllowedError' }, false).includes('বাতিল'));
assert.ok(formatBiometricError({ name: 'NotSupportedError' }, true).includes('not supported'));
assert.ok(formatBiometricError({ status: 401, code: 'passkey_verify_failed' }, true).includes('Server biometric verification failed'));
assert.equal(isSilentAutoPromptError({ name: 'NotAllowedError' }), true);
assert.equal(isSilentAutoPromptError({ status: 409, code: 'passkey_rp_mismatch' }), false);

// 4. Compact 6-dash PIN row + RIGHT-side fingerprint icon + keyboard-aware viewport + pure numeric dialpad
const pinBoxes = read('src/components/WalletPinBoxes.astro');
const overlayAstro = read('src/components/WalletPinLockOverlay.astro');
const txModalAstro = read('src/components/TxPinModal.astro');
const pinViewport = read('src/lib/pin-viewport.js');

assert.ok(pinBoxes.includes('gp-pin-inline-row') && pinBoxes.includes('inlineFingerprintId'), 'compact 6-dash row places fingerprint icon on the RIGHT side of the same horizontal row');
assert.ok(overlayAstro.includes('inlineFingerprintId="pin-lock-biometric-btn"'), 'unlock overlay uses right-side fingerprint icon');
assert.ok(txModalAstro.includes('inlineFingerprintId="tx-pin-modal-biometric"'), 'tx modal uses right-side fingerprint icon');
assert.ok(pinBoxes.includes('type="tel"') && (pinBoxes.includes('inputmode={keypad ? "none" : "numeric"}') || pinBoxes.includes('inputmode={keypad ? "none" : "numeric"}')) && pinBoxes.includes('pattern="[0-9]*"'), 'pure mobile numeric dialpad attributes');
assert.ok(pinCss.includes('-webkit-text-security: disc'), 'masked numeric tel input');
assert.ok(pinCss.includes('top: 50%;') && pinCss.includes('transform: translate(-50%, -50%) scale(1)'), 'filled dot vertically centered on slot midline');
assert.ok(pinViewport.includes('window.visualViewport') && pinCss.includes('var(--gp-vv-height') && pinCss.includes('html.gp-kb-open'), 'keyboard-aware visualViewport top-shifted layout');
assert.ok(homeLockJs.includes('silentOnGestureBlock: true') && ledgerUi.includes('silentOnGestureBlock:true'), 'first-entry gentle biometric prompt with silent gesture fallback');

// 5. Settings Change PIN right next to Fingerprint/Biometric toggle
const idxPinSettings = walletAstro.indexOf('<details id="settings-pin">');
const idxBioSettings = walletAstro.indexOf('<details id="settings-biometric">');
const idxRecSettings = walletAstro.indexOf('<details id="settings-recovery">');
assert.ok(idxPinSettings > 0 && idxBioSettings > idxPinSettings && idxBioSettings < idxRecSettings, 'Settings Change PIN sits right next to Fingerprint / Biometric toggle');
assert.ok(walletAstro.includes('id="pin-change-form"') && ledgerUi.includes("api('wallet-pin-change'"), 'Settings Change PIN wired to server endpoint');

// 6. Balance viewing MUST NOT require PIN or biometric once unlocked ([t216u])
const balLedgerSlice = ledgerUi.slice(ledgerUi.indexOf("$('balance-toggle').onclick="), ledgerUi.indexOf("$('balance-toggle').onclick=") + 550);
const walletUi = read('src/lib/wallet-ui.js');
const balHomeSlice = walletUi.slice(walletUi.indexOf('balance.onclick = async () => {'), walletUi.indexOf('balance.onclick = async () => {') + 900);
assert.ok(!/gpRequestTxAuth|confirmTxWithModal|tx-pin-modal|wallet-passkey/.test(balLedgerSlice), 'wallet balance toggle never requires PIN or biometric');
assert.ok(!/gpRequestTxAuth|confirmHomeTx|tx-pin-modal|wallet-passkey/.test(balHomeSlice), 'home balance tap never requires PIN or biometric');

// GB-39 / t220u: reload while unlocked stays unlocked; cold open locks
{ const { createLockLifecycle } = await import('../src/lib/wallet-lock-lifecycle.js');
  const mkS = (init) => { const m = new Map(init); const calls = []; const lc = createLockLifecycle({ storage: { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) }, lockServer: async () => calls.push(1), isBiometricActive: () => false }); return { lc, calls, m }; };
  let x = mkS([['gp_wallet_unlocked_tab', '1']]); assert.equal(await x.lc.onEntry({ navigationType: 'reload' }), false);
  x = mkS([]); assert.equal(await x.lc.onEntry({ navigationType: 'navigate' }), true);
  assert.ok(read('public/wallet-lock-boot.js').includes('reloadStay'), 'boot reload stay');
}
// t228u/t230u: built-in lock keypad; tx modal stays native keyboard only
{ const ov = read('src/components/WalletPinLockOverlay.astro');
  const kp = read('src/lib/lock-keypad.js');
  const txm = read('src/components/TxPinModal.astro');
  assert.ok(ov.includes('data-lock-keypad') && ov.includes('pin-lock-key-spacer'), 'lock overlay has built-in keypad with empty bottom-left spacer');
  assert.ok(!ov.includes('data-lock-key="clear"') && !ov.includes(">{t('মুছুন','Clear')}<"), 'no persistent Clear button');
  assert.equal((ov.match(/data-lock-key="/g) || []).length, 11, '10 digits + backspace');
  assert.ok(ov.includes('data-lock-key="back"') && ov.includes('keypad={true}'), 'backspace + keypad input mode');
  assert.ok(read('src/components/WalletPinBoxes.astro').includes('inputmode={keypad ? "none" : "numeric"}'), 'lock input suppresses OS keyboard');
  assert.ok(!txm.includes('data-lock-keypad') && !txm.includes('keypad={true}'), 'tx modal keeps native keyboard, no built-in keypad');
  assert.ok(kp.includes('"pointerdown"') && kp.includes('keydown') && kp.includes('Backspace'), 'instant pointerdown + physical keyboard');
  assert.ok(read('src/styles/pin-lock.css').includes('#pin-lock-overlay .gp-pin-dot { transition: none; }'), 'dot fills without transition delay');
  assert.ok(read('src/lib/ledger-ui.js').includes('wireLockKeypad();') && read('src/lib/wallet-home-lock.js').includes('wireLockKeypad(overlay)'), 'keypad wired on both wallet pages');
  assert.ok(read('public/app-sw.js').includes("gp-wallet-assets-v22"), 'SW v11');
}
console.log('pin-compact-biometric: all checks passed');
