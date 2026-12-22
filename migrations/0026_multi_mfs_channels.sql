-- statement
-- MFS multi-number support, additive and safe for deployments without 0025 applied.
-- Preserve legacy providers and all past transactions; never drop their table.
CREATE TABLE IF NOT EXISTS gp_wallet_channel_entries (
 id TEXT PRIMARY KEY,
 provider TEXT NOT NULL CHECK(provider IN ('bkash','nagad','rocket','upay')),
 destination TEXT NOT NULL CHECK(
  (enabled=0 AND destination='') OR
  (provider='nagad' AND length(destination)=16 AND destination NOT GLOB '*[^0-9]*') OR
  (length(destination) BETWEEN 11 AND 12) -- Retain historical rows; API validates new digits.
 ),
 enabled INTEGER NOT NULL CHECK(enabled IN (0,1)),
 changed INTEGER NOT NULL,
 account_type TEXT NOT NULL DEFAULT 'unclassified' CHECK(account_type IN ('personal','agent','unclassified')),
 -- Legacy enabled/unclassified entries must survive; Wallet filters them until edited.
 UNIQUE(provider,destination)
);
-- statement
CREATE INDEX IF NOT EXISTS gp_mfs_entries_provider ON gp_wallet_channel_entries(provider,enabled,changed DESC);
-- statement
CREATE TABLE IF NOT EXISTS gp_wallet_channel_upgrade(version INTEGER PRIMARY KEY);
-- statement
INSERT OR IGNORE INTO gp_wallet_channel_entries(id,provider,destination,enabled,changed,account_type)
SELECT 'legacy-'||provider,provider,destination,enabled,changed,account_type
FROM gp_wallet_channels WHERE NOT EXISTS (SELECT 1 FROM gp_wallet_channel_upgrade WHERE version=1);
-- statement
DROP TRIGGER IF EXISTS gp_wallet_deposit_type_guard;
-- statement
DROP TRIGGER IF EXISTS gp_wallet_on_order;
-- statement
CREATE TRIGGER gp_wallet_deposit_type_guard BEFORE INSERT ON gp_wallet_orders WHEN NEW.kind='deposit' BEGIN
 SELECT CASE WHEN NEW.destination_type NOT IN ('personal','agent') OR NOT EXISTS(SELECT 1 FROM gp_wallet_channel_entries WHERE provider=NEW.provider AND destination=NEW.destination AND enabled=1 AND account_type=NEW.destination_type) THEN RAISE(ABORT,'channel_changed') END;
END;
-- statement
CREATE TRIGGER gp_wallet_on_order AFTER INSERT ON gp_wallet_orders BEGIN
 SELECT CASE WHEN NEW.kind='internal' AND NOT EXISTS(SELECT 1 FROM gp_wallet_users WHERE id=NEW.destination)
 THEN RAISE(ABORT,'unknown_recipient') END;
 SELECT CASE WHEN NEW.kind='deposit' AND NOT EXISTS(SELECT 1 FROM gp_wallet_channel_entries WHERE provider=NEW.provider AND destination=NEW.destination AND enabled=1)
 THEN RAISE(ABORT,'channel_changed') END;
 INSERT INTO gp_wallet_journal(order_id,phase,debit,credit,amount,created)
 SELECT NEW.id,'transfer','user:'||NEW.uid,'user:'||NEW.destination,NEW.amount,NEW.created WHERE NEW.kind='internal';
 INSERT INTO gp_wallet_journal(order_id,phase,debit,credit,amount,created)
 SELECT NEW.id,'reserve','user:'||NEW.uid,'reserve:'||NEW.id,NEW.amount,NEW.created WHERE NEW.kind IN ('external','recharge');
 INSERT INTO gp_wallet_journal(order_id,phase,debit,credit,amount,created)
 SELECT NEW.id,'fee_reserve','user:'||NEW.uid,'fee_reserve:'||NEW.id,NEW.fee,NEW.created WHERE NEW.kind='external' AND NEW.fee>0;
 INSERT INTO gp_wallet_audit(actor,action,target,created) VALUES(NEW.uid,NEW.kind,NEW.id,NEW.created);
 INSERT INTO gp_events(created,kind,actor,amount) SELECT NEW.created,
 CASE WHEN NEW.kind='deposit' THEN 'deposit' ELSE 'withdrawal' END,'ledger',NULL WHERE NEW.kind<>'internal';
END;
-- statement
CREATE TRIGGER IF NOT EXISTS gp_mfs_entry_audit_insert AFTER INSERT ON gp_wallet_channel_entries BEGIN
 INSERT INTO gp_wallet_audit(actor,action,target,created) VALUES('owner','channel-config',NEW.provider||':'||NEW.destination,NEW.changed);
END;
-- statement
CREATE TRIGGER IF NOT EXISTS gp_mfs_entry_audit_update AFTER UPDATE ON gp_wallet_channel_entries BEGIN
 INSERT INTO gp_wallet_audit(actor,action,target,created) VALUES('owner','channel-config',NEW.provider||':'||NEW.destination,NEW.changed);
END;
-- statement
CREATE TRIGGER IF NOT EXISTS gp_mfs_entry_audit_delete AFTER DELETE ON gp_wallet_channel_entries BEGIN
 INSERT INTO gp_wallet_audit(actor,action,target,created) VALUES('owner','channel-delete',OLD.provider||':'||OLD.destination,unixepoch()*1000);
END;
-- statement
INSERT OR IGNORE INTO gp_wallet_channel_upgrade(version) VALUES(1);
