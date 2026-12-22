-- Allow Nagad's 16-digit virtual number as an Add Money destination.
-- Retain every existing channel and its enabled/account-type settings, and keep
-- 11-12 digit legacy constraints (plus the disabled/blank Upay option) unchanged.
-- statement
CREATE TABLE _tmp_channels_25 AS SELECT * FROM gp_wallet_channels;
-- statement
DROP TRIGGER IF EXISTS gp_wallet_channel_audit_insert;
-- statement
DROP TRIGGER IF EXISTS gp_wallet_channel_audit_update;
-- statement
DROP TRIGGER IF EXISTS gp_wallet_channel_audit_delete;
-- statement
DROP TABLE gp_wallet_channels;
-- statement
CREATE TABLE gp_wallet_channels (
 provider TEXT PRIMARY KEY CHECK(provider IN ('bkash','nagad','rocket','upay')),
 destination TEXT NOT NULL CHECK(
  (enabled=0 AND destination='') OR length(destination) BETWEEN 11 AND 12 OR
  (provider='nagad' AND length(destination)=16 AND destination NOT GLOB '*[^0-9]*')
 ),
 enabled INTEGER NOT NULL CHECK(enabled IN (0,1)),
 changed INTEGER NOT NULL,
 account_type TEXT NOT NULL DEFAULT 'unclassified' CHECK(account_type IN ('personal','agent','unclassified'))
);
-- statement
INSERT INTO gp_wallet_channels(provider,destination,enabled,changed,account_type)
SELECT provider,destination,enabled,changed,account_type FROM _tmp_channels_25;
-- statement
DROP TABLE _tmp_channels_25;
-- statement
CREATE TRIGGER gp_wallet_channel_audit_insert AFTER INSERT ON gp_wallet_channels BEGIN
 INSERT INTO gp_wallet_audit(actor,action,target,created) VALUES('owner','channel-config',NEW.provider,NEW.changed);
END;
-- statement
CREATE TRIGGER gp_wallet_channel_audit_update AFTER UPDATE ON gp_wallet_channels BEGIN
 INSERT INTO gp_wallet_audit(actor,action,target,created) VALUES('owner','channel-config',NEW.provider,NEW.changed);
END;
-- statement
CREATE TRIGGER gp_wallet_channel_audit_delete AFTER DELETE ON gp_wallet_channels BEGIN
 INSERT INTO gp_wallet_audit(actor,action,target,created) VALUES('owner','channel-delete',OLD.provider,unixepoch()*1000);
END;
