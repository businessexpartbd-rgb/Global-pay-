CREATE TABLE IF NOT EXISTS gp_owner(
 id INTEGER PRIMARY KEY CHECK(id=1), email TEXT NOT NULL UNIQUE,
 salt TEXT NOT NULL, verifier TEXT NOT NULL, gate TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS gp_sessions(
 hash TEXT PRIMARY KEY, expires INTEGER NOT NULL,
 seen INTEGER NOT NULL DEFAULT 0, delivered INTEGER NOT NULL DEFAULT 0,
 endpoint TEXT UNIQUE, lang TEXT NOT NULL DEFAULT 'bn'
);
CREATE TABLE IF NOT EXISTS gp_guests(hash TEXT PRIMARY KEY, alias TEXT UNIQUE, expires INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS gp_limits(bucket TEXT PRIMARY KEY, hits INTEGER NOT NULL, expires INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS gp_limits_exp ON gp_limits(expires);
CREATE TABLE IF NOT EXISTS gp_events(
 id INTEGER PRIMARY KEY AUTOINCREMENT, created INTEGER NOT NULL,
 kind TEXT NOT NULL CHECK(kind IN ('login','deposit','withdrawal','referral','setup','signin','denied','logout','revoke')),
 actor TEXT NOT NULL, amount INTEGER
);
CREATE INDEX IF NOT EXISTS gp_event_kind ON gp_events(kind,id);
CREATE TRIGGER IF NOT EXISTS gp_immutable_update BEFORE UPDATE ON gp_events BEGIN SELECT RAISE(ABORT,'append only'); END;
CREATE TRIGGER IF NOT EXISTS gp_immutable_delete BEFORE DELETE ON gp_events BEGIN SELECT RAISE(ABORT,'append only'); END;
