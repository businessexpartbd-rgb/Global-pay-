-- statement
CREATE TABLE IF NOT EXISTS gp_mobile_pack_config (
 pack TEXT PRIMARY KEY,
 channel TEXT NOT NULL
);
-- statement
CREATE TABLE IF NOT EXISTS gp_mobile_pack_orders (
 id TEXT PRIMARY KEY,
 uid TEXT NOT NULL,
 pack TEXT NOT NULL,
 network TEXT NOT NULL,
 phone TEXT NOT NULL,
 amount INTEGER NOT NULL CHECK(amount>0),
 provider TEXT NOT NULL,
 destination TEXT NOT NULL,
 account_type TEXT NOT NULL,
 created INTEGER NOT NULL,
 submitted INTEGER,
 trx TEXT,
 status TEXT NOT NULL DEFAULT 'checkout' CHECK(status IN ('checkout','pending','processing','completed','rejected')),
 provider_ref TEXT,
 reviewed_by TEXT
);
-- statement
CREATE UNIQUE INDEX IF NOT EXISTS gp_mobile_pack_payment ON gp_mobile_pack_orders(provider,trx) WHERE trx IS NOT NULL;
-- statement
CREATE UNIQUE INDEX IF NOT EXISTS gp_mobile_pack_open_checkout ON gp_mobile_pack_orders(uid,pack,network,phone) WHERE status='checkout';
-- statement
CREATE INDEX IF NOT EXISTS gp_mobile_pack_customer ON gp_mobile_pack_orders(uid,created DESC);
-- statement
CREATE TRIGGER IF NOT EXISTS gp_mobile_pack_no_deposit_replay BEFORE UPDATE OF trx ON gp_mobile_pack_orders
WHEN EXISTS(SELECT 1 FROM gp_wallet_orders WHERE kind='deposit' AND provider=NEW.provider AND trx=NEW.trx)
BEGIN SELECT RAISE(ABORT,'mobile_pack_payment_used'); END;
-- statement
CREATE TRIGGER IF NOT EXISTS gp_deposit_no_mobile_pack_replay BEFORE INSERT ON gp_wallet_orders
WHEN NEW.kind='deposit' AND EXISTS(SELECT 1 FROM gp_mobile_pack_orders WHERE provider=NEW.provider AND trx=NEW.trx)
BEGIN SELECT RAISE(ABORT,'mobile_pack_payment_used'); END;
