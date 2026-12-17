-- Mobile ownership verification and passkeys; no biometric or identity document storage.
CREATE TABLE gp_wallet_profiles (
 uid TEXT PRIMARY KEY REFERENCES gp_wallet_users(id),
 phone TEXT NOT NULL UNIQUE, name TEXT NOT NULL,
 phone_verified INTEGER NOT NULL, terms_version TEXT NOT NULL, accepted INTEGER NOT NULL
);
CREATE TABLE gp_wallet_enrollment (
 hash TEXT PRIMARY KEY, phone TEXT NOT NULL UNIQUE, name TEXT NOT NULL,
 uid TEXT, session_hash TEXT NOT NULL, sid TEXT NOT NULL DEFAULT '',
 expires INTEGER NOT NULL, verified INTEGER NOT NULL DEFAULT 0,
 attempts INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX gp_wallet_enrollment_expires ON gp_wallet_enrollment(expires);
CREATE TABLE gp_wallet_passkeys (
 id TEXT PRIMARY KEY, uid TEXT NOT NULL REFERENCES gp_wallet_users(id),
 rp TEXT NOT NULL, public_key TEXT NOT NULL, counter INTEGER NOT NULL,
 created INTEGER NOT NULL
);
CREATE INDEX gp_wallet_passkeys_uid ON gp_wallet_passkeys(uid,rp);
CREATE TABLE gp_wallet_passkey_challenges (
 hash TEXT PRIMARY KEY, challenge TEXT NOT NULL, origin TEXT NOT NULL,
 purpose TEXT NOT NULL CHECK(purpose IN ('register','login')),
 uid TEXT, session_hash TEXT NOT NULL, expires INTEGER NOT NULL
);
CREATE INDEX gp_wallet_passkey_challenges_exp ON gp_wallet_passkey_challenges(expires);
-- A successful enrollment is consumed in the same D1 transaction as the profile.
CREATE TRIGGER gp_wallet_profile_guard BEFORE INSERT ON gp_wallet_profiles BEGIN
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM gp_wallet_enrollment
 WHERE phone=NEW.phone AND name=NEW.name AND verified=1 AND expires>NEW.accepted
 AND (uid IS NULL OR uid=NEW.uid)) THEN RAISE(ABORT,'verification_required') END;
END;
CREATE TRIGGER gp_wallet_profile_consume AFTER INSERT ON gp_wallet_profiles BEGIN
 DELETE FROM gp_wallet_enrollment WHERE phone=NEW.phone;
END;
