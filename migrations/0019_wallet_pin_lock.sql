-- Unified 6-digit numeric PIN lock tracking on wallet users and sessions.
ALTER TABLE gp_wallet_users ADD COLUMN pin_is_six_digit INTEGER NOT NULL DEFAULT 0;
-- statement
ALTER TABLE gp_wallet_sessions ADD COLUMN pin_unlocked_at INTEGER NOT NULL DEFAULT 0;
