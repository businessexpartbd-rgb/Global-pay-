// Global Wallet Terms & Conditions (bilingual bn + en, empty custom section by default).
import { DEFAULT_TERMS_BN, DEFAULT_TERMS_EN } from './home-banners.js';

export const DEFAULT_WALLET_TERMS = {
  title_bn: 'শর্তাবলি ও নীতিমালা (Terms & Conditions)',
  title_en: 'Terms & Conditions',
  body_bn: DEFAULT_TERMS_BN,
  body_en: DEFAULT_TERMS_EN,
  custom_title_bn: '',
  custom_title_en: '',
  custom_body_bn: '',
  custom_body_en: '',
  custom_badge_bn: '',
  custom_badge_en: '',
  custom_ref: '',
  updated_at: '',
};

export async function ensureWalletTermsSchema(db) {
  await db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS gp_wallet_terms (
      id INTEGER PRIMARY KEY CHECK(id = 1),
      title_bn TEXT NOT NULL DEFAULT 'শর্তাবলি ও নীতিমালা (Terms & Conditions)',
      title_en TEXT NOT NULL DEFAULT 'Terms & Conditions',
      body_bn TEXT NOT NULL,
      body_en TEXT NOT NULL,
      custom_title_bn TEXT NOT NULL DEFAULT '',
      custom_title_en TEXT NOT NULL DEFAULT '',
      custom_body_bn TEXT NOT NULL DEFAULT '',
      custom_body_en TEXT NOT NULL DEFAULT '',
      custom_badge_bn TEXT NOT NULL DEFAULT '',
      custom_badge_en TEXT NOT NULL DEFAULT '',
      custom_ref TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL DEFAULT '',
      updated_by TEXT NOT NULL DEFAULT ''
    )`),
    db.prepare(`INSERT OR IGNORE INTO gp_wallet_terms(
      id, title_bn, title_en, body_bn, body_en,
      custom_title_bn, custom_title_en, custom_body_bn, custom_body_en,
      custom_badge_bn, custom_badge_en, custom_ref, updated_at, updated_by
    ) VALUES (1, ?, ?, ?, ?, '', '', '', '', '', '', '', ?, 'system')`)
      .bind(DEFAULT_WALLET_TERMS.title_bn, DEFAULT_WALLET_TERMS.title_en, DEFAULT_TERMS_BN, DEFAULT_TERMS_EN, '2026-12-23T23:00:00Z'),
  ]);
}

export async function getWalletTerms(db) {
  await ensureWalletTermsSchema(db);
  const row = await db
    .prepare('SELECT title_bn, title_en, body_bn, body_en, custom_title_bn, custom_title_en, custom_body_bn, custom_body_en, custom_badge_bn, custom_badge_en, custom_ref, updated_at FROM gp_wallet_terms WHERE id=1')
    .first();
  return row ? { ...DEFAULT_WALLET_TERMS, ...row } : { ...DEFAULT_WALLET_TERMS };
}

const cleanStr = (v, max) => (typeof v === 'string' ? v.replace(/\r\n?/g, '\n').trim().slice(0, max) : '');

export async function walletTermsAdmin({ b, db, sql, now, reply, hash, adminId = null }) {
  await ensureWalletTermsSchema(db);
  const authed = await sql('SELECT 1 AS ok FROM gp_sessions WHERE hash=? AND expires>?', hash, now).first();
  if (!authed) return reply(401);

  if (b.action === 'ledger-terms-get') {
    const terms = await getWalletTerms(db);
    return reply(200, { terms });
  }

  if (b.action === 'ledger-terms-save') {
    const title_bn = cleanStr(b.title_bn, 160) || DEFAULT_WALLET_TERMS.title_bn;
    const title_en = cleanStr(b.title_en, 160) || DEFAULT_WALLET_TERMS.title_en;
    const body_bn = cleanStr(b.body_bn, 12000);
    const body_en = cleanStr(b.body_en, 12000);
    if (!body_bn && !body_en) return reply(400, { code: 'terms_body_required' });
    const custom_title_bn = cleanStr(b.custom_title_bn, 160);
    const custom_title_en = cleanStr(b.custom_title_en, 160);
    const custom_body_bn = cleanStr(b.custom_body_bn, 6000);
    const custom_body_en = cleanStr(b.custom_body_en, 6000);
    const custom_badge_bn = cleanStr(b.custom_badge_bn, 60);
    const custom_badge_en = cleanStr(b.custom_badge_en, 60);
    const custom_ref = cleanStr(b.custom_ref, 120);
    const updated_at = new Date(now).toISOString();
    const updated_by = adminId == null ? 'owner' : 'admin:' + adminId;

    await sql(
      `UPDATE gp_wallet_terms SET
        title_bn=?, title_en=?, body_bn=?, body_en=?,
        custom_title_bn=?, custom_title_en=?, custom_body_bn=?, custom_body_en=?,
        custom_badge_bn=?, custom_badge_en=?, custom_ref=?, updated_at=?, updated_by=?
       WHERE id=1`,
      title_bn, title_en, body_bn, body_en,
      custom_title_bn, custom_title_en, custom_body_bn, custom_body_en,
      custom_badge_bn, custom_badge_en, custom_ref, updated_at, updated_by
    ).run();

    const terms = await getWalletTerms(db);
    return reply(200, { ok: true, terms });
  }

  return reply(400);
}
