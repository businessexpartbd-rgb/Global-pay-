-- Additive, expiring, email-bound administrator invitations.
-- Existing users, PINs, sessions, and financial ledgers are not migrated.
CREATE TABLE IF NOT EXISTS gp_admin_invites (
  digest TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  expires INTEGER NOT NULL,
  used INTEGER NOT NULL DEFAULT 0
);
