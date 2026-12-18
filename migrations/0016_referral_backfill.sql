-- Backfill permanent unique 12-char referral codes for all existing wallet users.
INSERT OR IGNORE INTO gp_wallet_referrals(uid, code, created)
SELECT id, UPPER(hex(randomblob(6))), created
FROM gp_wallet_users
WHERE id NOT IN (SELECT uid FROM gp_wallet_referrals);
