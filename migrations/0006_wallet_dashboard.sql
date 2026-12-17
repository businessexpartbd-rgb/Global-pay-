-- Display preferences are independent of verified identity fields.
CREATE TABLE gp_wallet_display (
 uid TEXT PRIMARY KEY REFERENCES gp_wallet_users(id),
 display_name TEXT NOT NULL CHECK(length(display_name) BETWEEN 2 AND 100),
 avatar TEXT CHECK(avatar IS NULL OR length(avatar)<=90000),
 updated INTEGER NOT NULL
);
CREATE TABLE gp_wallet_banners (
 slot INTEGER PRIMARY KEY CHECK(slot BETWEEN 1 AND 5),
 title TEXT NOT NULL CHECK(length(title) BETWEEN 1 AND 100),
 image TEXT NOT NULL CHECK(length(image)<=180000),
 updated INTEGER NOT NULL
);
CREATE INDEX gp_wallet_orders_recipient ON gp_wallet_orders(destination,seq) WHERE kind='internal';
CREATE TRIGGER gp_wallet_banner_insert AFTER INSERT ON gp_wallet_banners BEGIN
 INSERT INTO gp_wallet_audit(actor,action,target,created) VALUES('owner','banner-save',CAST(NEW.slot AS TEXT),NEW.updated);
END;
CREATE TRIGGER gp_wallet_banner_update AFTER UPDATE ON gp_wallet_banners BEGIN
 INSERT INTO gp_wallet_audit(actor,action,target,created) VALUES('owner','banner-save',CAST(NEW.slot AS TEXT),NEW.updated);
END;
CREATE TRIGGER gp_wallet_banner_remove AFTER DELETE ON gp_wallet_banners BEGIN
 INSERT INTO gp_wallet_audit(actor,action,target,created) VALUES('owner','banner-delete',CAST(OLD.slot AS TEXT),unixepoch()*1000);
END;
