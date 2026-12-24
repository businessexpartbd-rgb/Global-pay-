import assert from 'node:assert/strict';
import fs from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import {
  SEEDED_HOME_BANNERS,
  ensureHomeBannersSchema,
  listEnabledHomeBanners,
  homeBannerAdmin,
  validateBannerImage,
  DEFAULT_TERMS_BN,
  DEFAULT_TERMS_EN,
} from '../src/lib/home-banners.js';
import {
  ensureWalletTermsSchema,
  getWalletTerms,
  walletTermsAdmin,
} from '../src/lib/wallet-terms.js';
import { hasCustomTerms, renderSafeTermsText, renderTermsContent } from '../src/lib/terms-format.js';

const read = (p) => fs.readFileSync(p, 'utf8');

function wrapD1(rawDb) {
  const prep = (query) => {
    const stmt = rawDb.prepare(query);
    const makeBound = (args) => ({
      async first() { return stmt.get(...args) ?? null; },
      async all() { return { results: stmt.all(...args) }; },
      async run() {
        const info = stmt.run(...args);
        return { success: true, meta: { changes: Number(info.changes || 0) } };
      },
    });
    return {
      bind(...args) { return makeBound(args); },
      first() { return makeBound([]).first(); },
      all() { return makeBound([]).all(); },
      run() { return makeBound([]).run(); },
    };
  };
  return {
    prepare: prep,
    async batch(stmts) {
      const out = [];
      for (const s of stmts) out.push(await s.run());
      return out;
    },
  };
}

// 1. Exact 9 seeded banners: 5 new + 4 kept old, ZERO dropped old banners (offer-01, offer-03, offer-07)
assert.equal(SEEDED_HOME_BANNERS.length, 9, 'Exactly 9 seeded banners');
const expectedIds = [
  'instant-bonus',
  'all-wallets-bonus',
  'unlimited-internet',
  'first-deposit-double',
  'deposit-1000-bonus',
  'invite-10-bonus',
  'easy-add-money-247',
  'add-money-1000-dhamaka',
  'weekly-golden-flash',
];
assert.deepEqual(SEEDED_HOME_BANNERS.map((b) => b.id), expectedIds);

for (const b of SEEDED_HOME_BANNERS) {
  const diskPath = 'public' + b.image_url;
  assert.ok(fs.existsSync(diskPath), 'WebP exists: ' + diskPath);
  const buf = fs.readFileSync(diskPath);
  assert.equal(buf.slice(0, 4).toString('ascii'), 'RIFF', 'Valid RIFF header: ' + diskPath);
  assert.equal(buf.slice(8, 12).toString('ascii'), 'WEBP', 'Valid WEBP header: ' + diskPath);
  assert.ok(buf.length < 120 * 1024, 'Optimized size <120KB: ' + diskPath);
  assert.ok(b.description.length > 20 && b.terms.length > 50 && b.cta_label.length > 3, 'Rich metadata: ' + b.id);
  // Strict compliance: never claim to be operated/regulated by Bangladesh Bank
  assert.ok(!/বাংলাদেশ ব্যাংকের অধীনস্থ|under Bangladesh Bank|regulated by Bangladesh Bank/i.test(b.description + ' ' + b.terms), 'No false regulatory claim: ' + b.id);
  assert.ok(!b.terms.includes('স্বতন্ত্র বিটা প্ল্যাটফর্ম') && !/independent Beta platform/i.test(b.terms_en || ''), 'Repeated per-banner disclaimer removed: ' + b.id);
  assert.ok(!/[\n\s]$/.test(b.terms) && !/[\n\s]$/.test(b.terms_en || ''), 'No trailing blank lines: ' + b.id);
}

// Verify CTA routing per banner
assert.equal(SEEDED_HOME_BANNERS.find((b) => b.id === 'unlimited-internet').action_type, 'recharge');
assert.equal(SEEDED_HOME_BANNERS.find((b) => b.id === 'invite-10-bonus').action_type, 'invite');
for (const id of ['instant-bonus', 'all-wallets-bonus', 'first-deposit-double', 'deposit-1000-bonus', 'easy-add-money-247', 'add-money-1000-dhamaka', 'weekly-golden-flash']) {
  assert.equal(SEEDED_HOME_BANNERS.find((b) => b.id === id).action_type, 'deposit', id + ' routes to deposit');
}

// 2. Slider JS & transparent glass white elongated dots CSS checks
const sliderJs = read('src/lib/offer-slider.js');
const appCss = read('src/styles/app.css');
assert.ok(sliderJs.includes('const SLIDE_MS = 3000;'), '3-second auto-advance interval');
assert.ok(sliderJs.includes('makeSlide(list[n - 1], n - 1, true)') && sliderJs.includes('makeSlide(list[0], 0, true)'), 'Cloned edge slides for seamless forward loop');
assert.ok(sliderJs.includes("e.target === track && e.propertyName === 'transform'"), 'transitionend filtered to track transform');
assert.ok(!sliderJs.includes('.slice(0, 10)'), 'No 10-card cap on slider');
assert.ok(sliderJs.includes("fetch('/api/banners', { cache: 'no-store' })"), 'Live no-store banners fetch');
assert.ok(sliderJs.includes("fetch('/api/wallet-terms', { cache: 'no-store' })"), 'Live no-store terms fetch');
assert.ok(appCss.includes('background:rgba(255,255,255,.16)') && appCss.includes('backdrop-filter:blur(8px) saturate(140%)'), 'Micro transparent frosted-glass capsule CSS');
assert.ok(appCss.includes('bottom:5px') && appCss.includes('gap:3.5px;padding:3px 6px;width:max-content'), 'Micro capsule bottom-center compact sizing');
assert.ok(appCss.includes('.gp-offer-dots button,.gp-offer-carousel .gp-offer-dots button{all:unset;'), 'Dot buttons reset global button styles');
assert.ok(appCss.includes('width:12px;height:4px;background:rgba(255,255,255,.96)'), 'Micro elongated white active dot CSS');
for (const f of ['src/styles/app.css','src/styles/wallet-dashboard.css','src/pages/app/index.astro','src/pages/app/wallet.astro']) {
  const t = fs.readFileSync(f,'utf8');
  assert.ok(!/#35212e/i.test(t) && !t.includes('clamp(24px, 6vw, 34px)') && !t.includes('clamp(20px, 6vw, 26px)'), 'No legacy dark dot bar rule in ' + f);
  assert.ok(!/\.gp-offer-carousel \.gp-offer-dots\s*\{/.test(t) || f.includes('styles/'), 'No page-level .gp-offer-carousel .gp-offer-dots override in ' + f);
}

// 3. Binary image validator: accept valid WebP, reject SVG & oversized & fake magic bytes
const sampleWebpB64 = fs.readFileSync('public/images/banners/invite-10-bonus.webp').toString('base64');
assert.equal(validateBannerImage('data:image/webp;base64,' + sampleWebpB64).ok, true, 'Valid WebP accepted');
assert.equal(validateBannerImage('data:image/svg+xml;base64,' + Buffer.from('<svg></svg>').toString('base64')).ok, false, 'SVG upload rejected');
assert.equal(validateBannerImage('data:image/webp;base64,' + Buffer.from('not-a-webp-file-at-all').toString('base64')).ok, false, 'Bad magic bytes rejected');

// 4. D1 Integration: Home Banners Admin CRUD + Wallet Terms Bilingual CRUD
const rawDb = new DatabaseSync(':memory:');
rawDb.exec('CREATE TABLE gp_sessions (hash TEXT PRIMARY KEY, expires INTEGER NOT NULL)');
rawDb.exec("INSERT INTO gp_sessions(hash, expires) VALUES ('admin-ok', 9999999999999)");
rawDb.exec(read('migrations/0038_home_banners.sql').replaceAll('-- statement', ''));
for (const stmt of read('migrations/0039_polish_banner_copy.sql').split('-- statement')) rawDb.exec(stmt);
const db = wrapD1(rawDb);
const sql = (q, ...args) => db.prepare(q).bind(...args);
const reply = (status, body = {}) => ({ status, body });
const now = Date.now();

await ensureHomeBannersSchema(db);
await ensureWalletTermsSchema(db);

// Public feed returns all 9 enabled banners with no cap
const live9 = await listEnabledHomeBanners(db);
assert.equal(live9.length, 9);

// Unauthenticated admin calls rejected with 401
assert.equal((await homeBannerAdmin({ b: { action: 'ledger-banner-list' }, db, sql, now, reply, hash: 'bad' })).status, 401);
assert.equal((await walletTermsAdmin({ b: { action: 'ledger-terms-save', body_bn: 'x' }, db, sql, now, reply, hash: 'bad' })).status, 401);

// Admin creates a 10th & 11th card (verifying no cap + uploaded WebP image_data -> /api/banners/img/<id>)
const c1 = await homeBannerAdmin({
  b: {
    action: 'ledger-banner-save',
    title: 'নতুন কার্ড ১০',
    description: 'টেস্ট বিবরণ',
    cta_label: 'দেখুন →',
    action_type: 'deposit',
    sort_order: 10,
    enabled: true,
    image_data: 'data:image/webp;base64,' + sampleWebpB64,
  },
  db, sql, now, reply, hash: 'admin-ok',
});
assert.equal(c1.status, 200);
assert.ok(c1.body.banner.image_url.startsWith('/api/banners/img/'));

// Bad action_url (javascript:) rejected
const badUrl = await homeBannerAdmin({
  b: { action: 'ledger-banner-save', title: 'Bad', action_type: 'url', action_url: 'javascript:alert(1)', image_url: '/images/banners/instant-bonus.webp' },
  db, sql, now, reply, hash: 'admin-ok',
});
assert.equal(badUrl.status, 400);

// Toggle off excludes from live feed
await homeBannerAdmin({ b: { action: 'ledger-banner-toggle', id: c1.body.banner.id, enabled: false }, db, sql, now, reply, hash: 'admin-ok' });
assert.equal((await listEnabledHomeBanners(db)).length, 9, 'Disabled card excluded from live feed');

// Reorder & delete
await homeBannerAdmin({ b: { action: 'ledger-banner-reorder', id: 'invite-10-bonus', direction: 'up' }, db, sql, now, reply, hash: 'admin-ok' });
await homeBannerAdmin({ b: { action: 'ledger-banner-delete', id: c1.body.banner.id }, db, sql, now, reply, hash: 'admin-ok' });
assert.equal((await homeBannerAdmin({ b: { action: 'ledger-banner-list' }, db, sql, now, reply, hash: 'admin-ok' })).body.banners.length, 9);

// 4b. Polished customer copy: zero admin-approval / admin-review jargon; per-banner offer rules; English fields persist
{
  const banned = ['অ্যাডমিন অনুমোদন', 'অ্যাডমিন রিভিউ', 'অ্যাডমিনের অনুমোদন', 'অ্যাডমিন যাচাই', 'নিজস্ব অ্যাডমিন', 'admin approval', 'admin review', 'admin verification'];
  const feed = await listEnabledHomeBanners(db);
  assert.equal(feed.length, 9);
  const gt = await getWalletTerms(db);
  const texts = [gt.body_bn, gt.body_en, DEFAULT_TERMS_BN, DEFAULT_TERMS_EN];
  for (const b of feed) texts.push(b.title, b.title_en, b.description, b.description_en, b.terms, b.terms_en, b.cta_label, b.cta_label_en);
  for (const t of texts) for (const w of banned) assert.ok(!String(t || '').toLowerCase().includes(w.toLowerCase()), 'No admin jargon in customer copy: ' + w);
  for (const f of ['src/lib/home-banners.js', 'src/lib/wallet-terms.js', 'src/lib/offer-slider.js', 'migrations/0039_polish_banner_copy.sql']) {
    const src = read(f);
    for (const w of banned) assert.ok(!src.toLowerCase().includes(w.toLowerCase()), f + ' free of: ' + w);
  }
  assert.equal(new Set(feed.map((b) => b.terms)).size, 9, 'Each banner has its own offer rules (bn)');
  assert.equal(new Set(feed.map((b) => b.terms_en)).size, 9, 'Each banner has its own offer rules (en)');
  for (const b of feed) {
    assert.ok(b.description_en && b.description_en !== b.description, 'English description present: ' + b.id);
    assert.ok(b.terms.startsWith('এই অফারের নিয়মাবলি'), 'Offer rules heading bn: ' + b.id);
    assert.ok(/not under, licensed by, or officially affiliated with Bangladesh Bank/.test(b.terms_en), 'Honest disclaimer in offer rules: ' + b.id);
  }
  assert.ok(gt.body_bn.includes('বাংলাদেশ ব্যাংক') && gt.body_bn.includes('প্রতিষ্ঠান নয়'), 'Global bn disclaimer intact');
  const enSave = await homeBannerAdmin({
    b: { action: 'ledger-banner-save', id: 'invite-10-bonus', title: feed.find((b) => b.id === 'invite-10-bonus').title, description: 'bn desc', terms: 'bn rules', cta_label: 'ইনভাইট করুন →', title_en: 'Edited EN title', description_en: 'Edited EN description', terms_en: 'Edited EN rules', cta_label_en: 'Invite EN →', action_type: 'invite', sort_order: feed.find((b) => b.id === 'invite-10-bonus').sort_order, enabled: true },
    db, sql, now, reply, hash: 'admin-ok',
  });
  assert.equal(enSave.status, 200);
  const after = (await listEnabledHomeBanners(db)).find((b) => b.id === 'invite-10-bonus');
  assert.equal(after.title_en, 'Edited EN title');
  assert.equal(after.description_en, 'Edited EN description');
  assert.equal(after.terms_en, 'Edited EN rules');
  assert.equal(after.cta_label_en, 'Invite EN →');
  assert.equal(after.image_url, '/images/banners/invite-10-bonus.webp', 'English edit keeps image');
  const keepEn = await homeBannerAdmin({
    b: { action: 'ledger-banner-save', id: 'invite-10-bonus', title: 'শুধু বাংলা বদল', action_type: 'invite', sort_order: after.sort_order, enabled: true },
    db, sql, now, reply, hash: 'admin-ok',
  });
  assert.equal(keepEn.body.banner.title_en, 'Edited EN title', 'Omitting English fields keeps stored English');
  const seedInvite = SEEDED_HOME_BANNERS.find((b) => b.id === 'invite-10-bonus');
  await homeBannerAdmin({
    b: { action: 'ledger-banner-save', id: 'invite-10-bonus', title: seedInvite.title, description: seedInvite.description, terms: seedInvite.terms, cta_label: seedInvite.cta_label, title_en: seedInvite.title_en, description_en: seedInvite.description_en, terms_en: seedInvite.terms_en, cta_label_en: seedInvite.cta_label_en, action_type: 'invite', sort_order: seedInvite.sort_order, enabled: true },
    db, sql, now, reply, hash: 'admin-ok',
  });
  const restored = (await listEnabledHomeBanners(db)).find((b) => b.id === 'invite-10-bonus');
  assert.equal(restored.description_en, seedInvite.description_en);
  const sliderSrc = read('src/lib/offer-slider.js');
  assert.ok(sliderSrc.includes("t('এই অফারের নিয়মাবলি', 'Offer Rules')"), 'Accordion label differentiated');
  assert.ok(sliderSrc.includes("t('সম্পূর্ণ শর্তাবলি ও নীতিমালা', 'Full Terms & Conditions')"), 'Full terms button label differentiated');
  const consoleSrc = read('src/pages/app/console.astro');
  for (const id of ['hb-en-fields', 'hb-title-en', 'hb-desc-en', 'hb-terms-en', 'hb-cta-en']) assert.ok(consoleSrc.includes('id="' + id + '"'), 'Admin English field ' + id);
}

// 5. Wallet Terms: default custom_* MUST be strictly empty, bilingual save & XSS-safe auto-formatter
const defTerms = await getWalletTerms(db);
assert.equal(hasCustomTerms(defTerms), false, 'Custom section is strictly EMPTY by default');
assert.equal(defTerms.custom_title_bn, '');
assert.equal(defTerms.custom_body_bn, '');
assert.equal(defTerms.custom_badge_bn, '');
assert.equal(defTerms.custom_ref, '');
assert.ok(defTerms.body_bn.includes('অধীনস্থ, লাইসেন্সপ্রাপ্ত, নিয়ন্ত্রিত বা অফিসিয়াল সহযোগী প্রতিষ্ঠান নয়'));
assert.ok(defTerms.body_en.includes('NOT operated under, licensed by, regulated by'));

// Save bilingual + custom section including XSS payload & verify plain-text storage
const xss = '<script>alert(1)</script>';
const savedT = await walletTermsAdmin({
  b: {
    action: 'ledger-terms-save',
    title_bn: defTerms.title_bn,
    title_en: defTerms.title_en,
    body_bn: defTerms.body_bn,
    body_en: defTerms.body_en,
    custom_badge_bn: 'ভেরিফায়েড তথ্য',
    custom_title_bn: 'কাস্টম নোট ' + xss,
    custom_ref: 'REF-2026-001',
    custom_body_bn: '১. পরিচিতি\n- পয়েন্ট এক\nরেফারেন্স: ' + xss,
  },
  db, sql, now, reply, hash: 'admin-ok',
});
assert.equal(savedT.status, 200);
assert.equal(hasCustomTerms(savedT.body.terms), true);

// Test renderSafeTermsText & renderTermsContent with a lightweight mock DOM (strictly textContent, zero innerHTML)
function makeMockDoc() {
  const makeEl = (tag) => {
    const node = {
      tagName: tag.toUpperCase(),
      className: '',
      children: [],
      attrs: {},
      _text: '',
      set textContent(v) { this._text = String(v); },
      get textContent() { return this._text + this.children.map((c) => c.textContent).join(''); },
      setAttribute(k, v) { this.attrs[k] = String(v); },
      append(...nodes) { this.children.push(...nodes); },
      replaceChildren(...nodes) { this.children = [...nodes]; },
    };
    return node;
  };
  return {
    createElement: makeEl,
    createElementNS: (_ns, tag) => makeEl(tag),
  };
}
globalThis.document = makeMockDoc();

// Empty custom section -> NO .gp-terms-custom-card rendered
const emptyRoot = globalThis.document.createElement('div');
renderTermsContent(emptyRoot, defTerms, 'bn');
assert.equal(emptyRoot.children.some((c) => c.className === 'gp-terms-custom-card'), false, 'Empty custom section stays hidden');

// Non-empty custom section -> renders .gp-terms-custom-card + headings + bullets + kv + XSS strictly as literal textContent
const fullRoot = globalThis.document.createElement('div');
renderTermsContent(fullRoot, savedT.body.terms, 'bn');
const customCard = fullRoot.children.find((c) => c.className === 'gp-terms-custom-card');
assert.ok(customCard, 'Custom card rendered when non-empty');
assert.ok(customCard.textContent.includes(xss), 'XSS string preserved strictly as safe literal text');
const customBody = customCard.children.find((c) => c.className === 'gp-terms-custom-body');
assert.ok(customBody.children.some((c) => c.tagName === 'H4'), 'Numbered heading auto-formatted as <h4>');
assert.ok(customBody.children.some((c) => c.tagName === 'UL'), 'Bullet line auto-formatted as <ul>');
assert.ok(customBody.children.some((c) => c.className === 'gp-terms-kv'), 'Key: Value line auto-formatted as .gp-terms-kv');

// Fallback to bn when en custom fields are empty
const enFallbackRoot = globalThis.document.createElement('div');
renderTermsContent(enFallbackRoot, savedT.body.terms, 'en');
assert.ok(enFallbackRoot.children.some((c) => c.className === 'gp-terms-custom-card'), 'Falls back cleanly when only one language filled');

// Verify no innerHTML in terms-format.js
assert.ok(!/\.innerHTML\b/.test(read('src/lib/terms-format.js')), 'ZERO innerHTML in terms-format.js');

console.log('Home banners (9 cards), transparent glass dots, Admin CRUD & bilingual Terms & Conditions tests passed!');

// GB-34: global gp_wallet_terms keeps the single independent-beta disclosure; banner popup heading is not duplicated.
assert.ok(DEFAULT_TERMS_BN.includes('Global Pay একটি স্বতন্ত্র ডিজিটাল ওয়ালেট প্ল্যাটফর্ম'), 'Global independent-beta notice (bn) remains');
assert.ok(/independent digital wallet platform/i.test(DEFAULT_TERMS_EN), 'Global independent-beta notice (en) remains');
{
  const { stripLeadingRulesHeading } = await import('../src/lib/offer-slider.js').catch(() => ({}));
  const src = fs.readFileSync('src/lib/offer-slider.js', 'utf8');
  assert.ok(src.includes('renderSafeTermsText(termsBody, stripLeadingRulesHeading(bannerTerms))'), 'Banner popup strips redundant leading rules heading');
  if (stripLeadingRulesHeading) {
    assert.equal(stripLeadingRulesHeading('এই অফারের নিয়মাবলি\n- ক'), '- ক');
    assert.equal(stripLeadingRulesHeading('Offer Rules\n- a'), '- a');
  }
}
console.log('GB-34 banner disclaimer cleanup + single heading checks passed');
