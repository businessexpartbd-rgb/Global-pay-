import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  ADMIN_TAB_STATE_KEY,
  WALLET_TAB_STATE_KEY,
  isSafeFieldMeta,
  sanitizeAdminState,
  saveAdminTabState,
  loadAdminTabState,
  clearAdminTabState,
  sanitizeWalletState,
  saveWalletTabState,
  loadWalletTabState,
  clearWalletTabState,
} from '../src/lib/tab-state.js';

const read = (p) => fs.readFileSync(p, 'utf8');

function mockStorage() {
  const map = new Map();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
    _map: map,
  };
}

// 1. All 5 admin accounts (owner + 4 delegated admins) persist & restore identically with ZERO hardcoding
const adminTabs = [
  { admin: 'owner-1', sectionId: 'gemini-training-admin', title: 'Gemini প্রশ্ন', scrollTop: 320, filters: { search: 'fee' }, drafts: { question_bn: 'চার্জ কত?' } },
  { admin: 'admin-2', sectionId: 'auto-recharge-admin', title: 'অটো রিচার্জ', scrollTop: 140, filters: { status: 'pending_approval' }, drafts: { note: 'verified' } },
  { admin: 'admin-3', sectionId: 'home-banners-admin', title: 'হোম ব্যানার', scrollTop: 80, filters: { activeOnly: true }, drafts: { title_bn: 'বোনাস অফার' } },
  { admin: 'admin-4', sectionId: 'ledger-admin', title: 'অ্যাড মানি ও নম্বর', scrollTop: 510, filters: { waiting: true }, drafts: {} },
  { admin: 'admin-5', sectionId: 'mobile-pack-admin', title: 'মোবাইল প্যাক', scrollTop: 220, filters: { operator: 'gp' }, drafts: { packTitle: '১ জিবি প্যাক' } },
];

for (const tc of adminTabs) {
  const st = mockStorage();
  // Save before calculator lock / reload
  saveAdminTabState({
    sectionId: tc.sectionId,
    title: tc.title,
    scrollTop: tc.scrollTop,
    pageScrollY: 95,
    filters: { ...tc.filters, password: 'LEAK', apiKey: 'LEAK', calculatorPin: '123456', setupToken: 'LEAK' },
    drafts: { ...tc.drafts, currentCode: '999999', newCode: '111111', otp: '445566', secret: 'NOPE' },
  }, st);

  // Restore after unlock / full reload
  const restored = loadAdminTabState(st);
  assert.equal(restored.sectionId, tc.sectionId, tc.admin + ' restores exact section');
  assert.equal(restored.title, tc.title, tc.admin + ' restores title');
  assert.equal(restored.scrollTop, tc.scrollTop, tc.admin + ' restores scrollTop');
  assert.equal(restored.pageScrollY, 95, tc.admin + ' restores pageScrollY');
  for (const [k, v] of Object.entries(tc.filters)) assert.equal(restored.filters[k], v);
  for (const [k, v] of Object.entries(tc.drafts)) assert.equal(restored.drafts[k], v);

  // STRICT SECURITY: zero secret fields stored
  const rawStored = st.getItem(ADMIN_TAB_STATE_KEY);
  for (const bad of ['LEAK', '123456', '999999', '111111', '445566', 'NOPE']) {
    assert.ok(!rawStored.includes(bad), 'Secret value leaked into sessionStorage: ' + bad);
  }

  // Clear on explicit logout
  clearAdminTabState(st);
  assert.equal(loadAdminTabState(st), null, tc.admin + ' state cleared on logout');
}

// Hash fallback when sessionStorage empty
{
  const st = mockStorage();
  const fromHash = loadAdminTabState(st, '#sec=auto-recharge-admin');
  assert.equal(fromHash.sectionId, 'auto-recharge-admin');
  // Invalid hash ignored
  assert.equal(loadAdminTabState(st, '#sec=../../evil<script>'), null);
}

// 2. Field safety filter blocks all sensitive inputs
assert.equal(isSafeFieldMeta({ type: 'password', name: 'q' }), false);
assert.equal(isSafeFieldMeta({ type: 'text', name: 'pin' }), false);
assert.equal(isSafeFieldMeta({ type: 'text', name: 'trxId' }), false);
assert.equal(isSafeFieldMeta({ type: 'text', name: 'otpCode' }), false);
assert.equal(isSafeFieldMeta({ type: 'text', name: 'apiKey' }), false);
assert.equal(isSafeFieldMeta({ type: 'text', name: 'searchQuery' }), true);
assert.equal(isSafeFieldMeta({ type: 'textarea', name: 'answer_bn' }), true);

// 3. Wallet non-sensitive view/tab persistence across PIN lock/unlock & reload
for (const view of ['history', 'offers', 'profile', 'send', 'recharge', 'payment']) {
  const st = mockStorage();
  saveWalletTabState({
    view,
    historyFilter: 'deposit',
    settingsOpen: view === 'profile',
    scrollY: 260,
    pin: '123456',
    otp: '998877',
    trxId: 'TRX999',
    biometricToken: 'SECRET_BIO',
    password: 'SECRET_PW',
  }, st);
  const restored = loadWalletTabState(st);
  assert.equal(restored.view, view);
  assert.equal(restored.historyFilter, 'deposit');
  assert.equal(restored.settingsOpen, view === 'profile');
  assert.equal(restored.scrollY, 260);
  const rawStored = st.getItem(WALLET_TAB_STATE_KEY);
  for (const bad of ['123456', '998877', 'TRX999', 'SECRET_BIO', 'SECRET_PW']) {
    assert.ok(!rawStored.includes(bad), 'Wallet secret leaked: ' + bad);
  }
  clearWalletTabState(st);
  assert.equal(loadWalletTabState(st), null);
}
// Invalid wallet view sanitized back to 'home'
assert.equal(sanitizeWalletState({ view: 'evil' }).view, 'home');

// 4. Wiring checks in console.js, ledger-ui.js, wallet-home-lock.js, tab-state.js
const consoleJs = read('src/lib/console.js');
const ledgerJs = read('src/lib/ledger-ui.js');
const homeLockJs = read('src/lib/wallet-home-lock.js');
const tabStateSrc = read('src/lib/tab-state.js');

assert.ok(consoleJs.includes('persistCurrentAdminSection()') && consoleJs.includes('closeAdminPopup({ preserveState: true })'), 'coverToCalculator preserves active admin section');
assert.ok(consoleJs.includes('restoreAdminSectionAfterUnlock()'), 'unlockPanel restores active admin section ONLY after unlock');
assert.ok(consoleJs.includes('clearAdminTabState(') && consoleJs.includes('setAdminHash("")'), 'explicit admin logout clears saved state and hash');
assert.ok(tabStateSrc.includes('location.hostname !== "admin.globalpay.agency"'), 'admin hash never leaks outside admin.globalpay.agency');

assert.ok(ledgerJs.includes('saveWalletTabState(') && ledgerJs.includes('loadWalletTabState()'), 'wallet saves & restores active view after unlock');
assert.ok(ledgerJs.includes('if(state&&!pinLocked)saveWalletTabState'), 'wallet only saves view while unlocked');
assert.ok(ledgerJs.includes('clearWalletTabState()') && homeLockJs.includes('clearWalletTabState()'), 'wallet logout clears saved view state');

// GB-36 fail-closed lock gate still intact
const appIdx = read('src/pages/app/index.astro');
const walletAstro = read('src/pages/app/wallet.astro');
assert.ok(appIdx.includes('/wallet-lock-boot.js') && walletAstro.includes('/wallet-lock-boot.js'), 'GB-36 pre-paint lock gate preserved');
assert.ok(read('public/app-sw.js').includes("const ASSET_CACHE = 'gp-wallet-assets-v24';"), 'SW bumped to v11');


// ===== GB-39 additions =====
const { createLockLifecycle, UNLOCKED_TAB_KEY } = await import('../src/lib/wallet-lock-lifecycle.js');
const { adminTabStateKey } = await import('../src/lib/tab-state.js');
function mkLc(store, opts = {}) {
  const calls = [];
  const lc = createLockLifecycle({
    storage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: (k) => store.delete(k) },
    lockServer: async () => { calls.push('lock'); },
    isBiometricActive: () => false,
    bootReloadStay: Boolean(opts.bootReloadStay),
  });
  return { lc, calls };
}
// (a) cold open -> locked
{ const s = new Map(); const { lc, calls } = mkLc(s); assert.equal(await lc.onEntry({ navigationType: 'navigate' }), true); assert.equal(calls.length, 1); }
// (b) reload while unlocked -> stays unlocked
{ const s = new Map([[UNLOCKED_TAB_KEY, '1']]); const { lc, calls } = mkLc(s); assert.equal(await lc.onEntry({ navigationType: 'reload' }), false); assert.equal(calls.length, 0); }
// (b2) reload while locked tab -> locked
{ const s = new Map(); const { lc, calls } = mkLc(s); assert.equal(await lc.onEntry({ navigationType: 'reload' }), true); assert.equal(calls.length, 1); }
// (c) background -> return -> locked (flag cleared)
{ const s = new Map([[UNLOCKED_TAB_KEY, '1']]); const { lc, calls } = mkLc(s); assert.equal(await lc.onLeave('hidden'), 'locked'); assert.equal(calls.length, 1); assert.equal(s.has(UNLOCKED_TAB_KEY), false); }
// (d) new tab / reopened shortcut (empty sessionStorage, navigate) -> locked
{ const s = new Map(); const { lc, calls } = mkLc(s); assert.equal(await lc.onEntry({ navigationType: 'navigate' }), true); assert.equal(calls.length, 1); }
// reload unload does not lock server
{ const s = new Map([[UNLOCKED_TAB_KEY, '1']]); const { lc, calls } = mkLc(s); assert.equal(lc.onUnloadForReload(), 'reload_or_unload'); assert.equal(calls.length, 0); assert.equal(s.get(UNLOCKED_TAB_KEY), '1'); }

const boot = read('public/wallet-lock-boot.js');
assert.ok(boot.includes('gp_wallet_unlocked_tab') && boot.includes('navType === "reload"'), 'boot keeps unlocked reload un-locked pre-paint');
assert.ok(boot.includes('beforeunload'), 'boot distinguishes reload from background');
const life = read('src/lib/wallet-lock-lifecycle.js');
assert.ok(life.includes('beforeunload') && life.includes('reload && unlockedTab()'), 'lifecycle reload-stay rule');
const ledgerSrc = read('src/lib/ledger-ui.js');
const homeLock = read('src/lib/wallet-home-lock.js');
assert.ok(ledgerSrc.includes('markTabUnlocked()') && ledgerSrc.includes("e.code==='pin_locked'){clearTabUnlocked();"), 'wallet marks unlocked tab and re-locks on server 423');
assert.ok(homeLock.includes('markTabUnlocked()') && homeLock.includes('clearTabUnlocked()'), 'home lock marks/clears unlocked tab');

// Admin
const consoleSrc = read('src/lib/console.js');
const consoleAstro = read('src/pages/app/console.astro');
// (a) Admin has NO fingerprint / biometric
assert.ok(!/PublicKeyCredential|navigator\.credentials|webauthn|fingerprint|passkey/i.test(consoleSrc + consoleAstro), 'Admin console has no fingerprint/biometric');
// (b) Admin reload stays unlocked and lands on homepage
assert.ok(consoleSrc.includes('adminNavType()==="reload"&&isAdminTabUnlocked()&&authenticatedSession&&Number(session.unlockUntil)>Date.now()'), 'admin reload stays unlocked only with valid server lease');
assert.ok(consoleSrc.includes('if(adminReloadHome){') && consoleSrc.includes('closeAdminPopup({preserveState:true});'), 'admin reload lands on homepage/main tab');
assert.ok(consoleSrc.includes('if(adminUnloading)return; // same-tab reload keeps the server lease alive'), 'admin reload does not lock server lease');
// (c) lock/leave -> unlock restores exact section, keyed per admin in localStorage, all 5 admins
assert.ok(consoleSrc.includes('restoreAdminSectionAfterUnlock();'), 'unlock restores previous admin section');
assert.ok(consoleSrc.includes('saveAdminTabState(s,undefined,currentAdminKey)'), 'admin state keyed by admin id');
assert.ok(read('src/pages/app/control.js').includes('adminKey:session.team_admin_id==null?"owner":"team-"+session.team_admin_id'), 'server returns non-secret admin key');
{
  const { saveAdminTabState, loadAdminTabState, clearAdminTabState } = await import('../src/lib/tab-state.js');
  const map = new Map();
  const ls = { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => map.set(k, String(v)), removeItem: (k) => map.delete(k), key: (i) => [...map.keys()][i] ?? null, get length() { return map.size; } };
  const keys = ['owner', 'team-1', 'team-2', 'team-3', 'team-4'];
  keys.forEach((k, i) => saveAdminTabState({ sectionId: 'sec-' + i, scrollTop: i * 10 }, ls, k));
  keys.forEach((k, i) => { assert.equal(loadAdminTabState(ls, '', k).sectionId, 'sec-' + i, k + ' keeps its own section'); assert.notEqual(adminTabStateKey(k), adminTabStateKey(keys[(i + 1) % 5])); });
  // (d) logout clears
  clearAdminTabState(ls, 'owner');
  keys.forEach((k) => assert.equal(loadAdminTabState(ls, '', k), null, 'logout clears ' + k));
}
assert.ok(consoleSrc.includes('clearAdminTabState(undefined,currentAdminKey)'), 'explicit admin logout clears saved state');

// TX modal synchronous open + focus
const txm = read('src/lib/tx-pin-modal.js');
const reqBody = txm.slice(txm.indexOf('export async function requestTxAuth'), txm.indexOf('export async function collectTxAuth'));
assert.ok(reqBody.includes('const opened = openModal(opts);') && !reqBody.includes('await detectBiometricSupport()'), 'requestTxAuth opens modal synchronously');
const openBody = txm.slice(txm.indexOf('function openModal'), txm.indexOf('function refreshBioButtonIfOpen'));
assert.ok(openBody.includes('e.input.focus({ preventScroll: true })') && !openBody.includes('setTimeout'), 'input focused synchronously without setTimeout');
const pinCss = read('src/styles/pin-lock.css');
assert.ok(pinCss.includes('gpTxSheetUp') && pinCss.includes('bottom: var(--gp-kb-inset, 0px)') && pinCss.includes('align-items: flex-end'), 'tx modal bottom sheet + keyboard inset');
assert.ok(pinCss.includes('@media (prefers-reduced-motion: no-preference)'), 'slide-up respects reduced motion');

console.log('tab-state-persistence: all checks passed');
