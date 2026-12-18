-- 0009_admin_calculator_panel.sql
-- Adds admin email verification, OTP storage, and live admin notifications for registrations & all transactions.
ALTER TABLE gp_owner ADD COLUMN email_verified INTEGER NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS gp_owner_otp(
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  salt TEXT NOT NULL,
  code_hash TEXT NOT NULL,
  created INTEGER NOT NULL,
  expires INTEGER NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  consumed INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS gp_owner_otp_exp ON gp_owner_otp(expires);

CREATE TABLE IF NOT EXISTS gp_admin_notifications(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  created INTEGER NOT NULL,
  kind TEXT NOT NULL CHECK(kind IN ('registration','deposit','external','recharge','internal','other')),
  title TEXT NOT NULL,
  detail TEXT NOT NULL DEFAULT '',
  amount INTEGER,
  actor TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS gp_admin_notif_id ON gp_admin_notifications(id DESC);

CREATE TABLE IF NOT EXISTS gp_notif_cursor(
  session TEXT PRIMARY KEY REFERENCES gp_sessions(hash) ON DELETE CASCADE,
  seen INTEGER NOT NULL DEFAULT 0,
  delivered INTEGER NOT NULL DEFAULT 0
);

CREATE TRIGGER IF NOT EXISTS gp_admin_notif_on_signup AFTER INSERT ON gp_wallet_profiles BEGIN
  INSERT INTO gp_admin_notifications(created, kind, title, detail, amount, actor)
  VALUES(NEW.accepted, 'registration', NEW.name, NEW.phone, NULL, NEW.uid);
END;

CREATE TRIGGER IF NOT EXISTS gp_admin_notif_on_order AFTER INSERT ON gp_wallet_orders BEGIN
  INSERT INTO gp_admin_notifications(created, kind, title, detail, amount, actor)
  VALUES(
    NEW.created,
    NEW.kind,
    NEW.provider,
    NEW.destination || CASE WHEN NEW.trx <> '' THEN ' · ' || NEW.trx ELSE '' END,
    NEW.amount,
    NEW.uid
  );
END;
