-- One primary owner plus at most four additional administrators.
CREATE TABLE IF NOT EXISTS gp_team_admins (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 email TEXT NOT NULL COLLATE NOCASE UNIQUE,
 salt TEXT NOT NULL,
 verifier TEXT NOT NULL,
 enabled INTEGER NOT NULL DEFAULT 1 CHECK(enabled IN (0,1)),
 created INTEGER NOT NULL
);
CREATE TRIGGER IF NOT EXISTS gp_team_admin_limit BEFORE INSERT ON gp_team_admins
WHEN (SELECT count(*) FROM gp_team_admins) >= 4
BEGIN SELECT RAISE(ABORT, 'Maximum four additional admins'); END;
ALTER TABLE gp_sessions ADD COLUMN team_admin_id INTEGER REFERENCES gp_team_admins(id);
