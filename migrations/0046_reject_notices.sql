CREATE TABLE IF NOT EXISTS gp_reject_notices (
 id TEXT PRIMARY KEY,
 uid TEXT NOT NULL,
 kind TEXT NOT NULL,
 target_id TEXT NOT NULL,
 amount INTEGER NOT NULL DEFAULT 0,
 reason TEXT NOT NULL,
 created INTEGER NOT NULL,
 updated INTEGER NOT NULL,
 UNIQUE(kind,target_id)
);
CREATE INDEX IF NOT EXISTS gp_reject_notices_uid ON gp_reject_notices(uid, created DESC);
