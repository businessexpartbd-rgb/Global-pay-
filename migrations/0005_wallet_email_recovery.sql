-- Recovery email and 6-digit email OTP for account / password recovery.
-- Email OTP codes are stored only as salted SHA-256 hashes; validity is capped at 5 minutes.
CREATE TABLE gp_wallet_recovery_emails (
 uid TEXT PRIMARY KEY REFERENCES gp_wallet_users(id),
 email TEXT NOT NULL UNIQUE CHECK(email = lower(email) AND length(email) BETWEEN 6 AND 254 AND instr(email,'@') > 1),
 updated INTEGER NOT NULL
);
CREATE TABLE gp_wallet_email_otp (
 id TEXT PRIMARY KEY,
 uid TEXT NOT NULL REFERENCES gp_wallet_users(id),
 email TEXT NOT NULL,
 salt TEXT NOT NULL,
 code_hash TEXT NOT NULL,
 created INTEGER NOT NULL,
 expires INTEGER NOT NULL,
 attempts INTEGER NOT NULL DEFAULT 0 CHECK(attempts >= 0),
 consumed INTEGER NOT NULL DEFAULT 0 CHECK(consumed IN (0,1)),
 CHECK(expires > created AND expires - created <= 300000)
);
CREATE INDEX gp_wallet_email_otp_uid ON gp_wallet_email_otp(uid, created);
CREATE INDEX gp_wallet_email_otp_email ON gp_wallet_email_otp(email, created);
CREATE INDEX gp_wallet_email_otp_expires ON gp_wallet_email_otp(expires);
