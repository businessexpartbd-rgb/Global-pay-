-- Track future name changes without inventing historical records.
-- statement
CREATE TABLE IF NOT EXISTS gp_wallet_name_history (
  seq INTEGER PRIMARY KEY AUTOINCREMENT, uid TEXT NOT NULL,
  old_name TEXT NOT NULL, new_name TEXT NOT NULL, changed INTEGER NOT NULL
);
-- statement
CREATE TRIGGER IF NOT EXISTS gp_wallet_name_history_update
AFTER UPDATE OF name ON gp_wallet_profiles WHEN OLD.name<>NEW.name
BEGIN
  INSERT INTO gp_wallet_name_history(uid,old_name,new_name,changed)
  VALUES(NEW.uid,OLD.name,NEW.name,CAST(strftime('%s','now') AS INTEGER)*1000);
END;
