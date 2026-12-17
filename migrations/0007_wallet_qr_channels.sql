-- statement
ALTER TABLE gp_wallet_channels ADD COLUMN account_type TEXT NOT NULL DEFAULT 'unclassified' CHECK(account_type IN ('personal','agent','unclassified'));
-- statement
ALTER TABLE gp_wallet_orders ADD COLUMN destination_type TEXT NOT NULL DEFAULT '' CHECK(destination_type IN ('','personal','agent'));
-- statement
CREATE TRIGGER gp_wallet_deposit_type_guard BEFORE INSERT ON gp_wallet_orders WHEN NEW.kind='deposit' BEGIN
 SELECT CASE WHEN NEW.destination_type NOT IN ('personal','agent') OR NOT EXISTS(SELECT 1 FROM gp_wallet_channels WHERE provider=NEW.provider AND destination=NEW.destination AND enabled=1 AND account_type=NEW.destination_type) THEN RAISE(ABORT,'channel_changed') END;
END;
-- statement
DROP TRIGGER gp_wallet_banner_insert;
-- statement
DROP TRIGGER gp_wallet_banner_update;
-- statement
DROP TRIGGER gp_wallet_banner_remove;
-- statement
ALTER TABLE gp_wallet_banners RENAME TO gp_wallet_banners_previous;
-- statement
CREATE TABLE gp_wallet_banners (
 slot INTEGER PRIMARY KEY CHECK(slot BETWEEN 1 AND 10),
 title TEXT NOT NULL CHECK(length(title) BETWEEN 1 AND 100),
 image TEXT NOT NULL CHECK(length(image)<=180000),
 updated INTEGER NOT NULL
);
-- statement
INSERT INTO gp_wallet_banners SELECT slot,title,image,updated FROM gp_wallet_banners_previous;
-- statement
DROP TABLE gp_wallet_banners_previous;
-- statement
CREATE TRIGGER gp_wallet_banner_insert AFTER INSERT ON gp_wallet_banners BEGIN
 INSERT INTO gp_wallet_audit(actor,action,target,created) VALUES('owner','banner-save',CAST(NEW.slot AS TEXT),NEW.updated);
END;
-- statement
CREATE TRIGGER gp_wallet_banner_update AFTER UPDATE ON gp_wallet_banners BEGIN
 INSERT INTO gp_wallet_audit(actor,action,target,created) VALUES('owner','banner-save',CAST(NEW.slot AS TEXT),NEW.updated);
END;
-- statement
CREATE TRIGGER gp_wallet_banner_remove AFTER DELETE ON gp_wallet_banners BEGIN
 INSERT INTO gp_wallet_audit(actor,action,target,created) VALUES('owner','banner-delete',CAST(OLD.slot AS TEXT),unixepoch()*1000);
END;
