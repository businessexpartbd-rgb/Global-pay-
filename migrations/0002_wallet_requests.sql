CREATE TABLE IF NOT EXISTS gp_requests(
 seq INTEGER PRIMARY KEY AUTOINCREMENT,
 id TEXT NOT NULL UNIQUE,
 guest TEXT NOT NULL,
 nonce TEXT NOT NULL,
 created INTEGER NOT NULL,
 kind TEXT NOT NULL,
 provider TEXT NOT NULL,
 plan TEXT NOT NULL,
 suffix TEXT NOT NULL CHECK(length(suffix)=4),
 amount INTEGER NOT NULL CHECK(amount BETWEEN 1 AND 100000),
 UNIQUE(guest,nonce),
 CHECK((kind='send' AND provider IN ('bkash','nagad','rocket','globalpay') AND plan='')
 OR (kind='mobile' AND provider IN ('gp','robi','airtel','banglalink','teletalk') AND plan IN ('prepaid','postpaid')))
);
CREATE INDEX IF NOT EXISTS gp_guest_history ON gp_requests(guest,seq);
CREATE TABLE IF NOT EXISTS gp_decisions(
 id TEXT PRIMARY KEY REFERENCES gp_requests(id),
 status TEXT NOT NULL CHECK(status IN ('simulated','rejected')),
 decided INTEGER NOT NULL,
 reviewer TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS gp_request_cursor(
 session TEXT PRIMARY KEY REFERENCES gp_sessions(hash) ON DELETE CASCADE,
 delivered INTEGER NOT NULL
);
CREATE TRIGGER IF NOT EXISTS gp_requests_fixed BEFORE UPDATE ON gp_requests BEGIN SELECT RAISE(ABORT,'immutable'); END;
CREATE TRIGGER IF NOT EXISTS gp_decisions_fixed BEFORE UPDATE ON gp_decisions BEGIN SELECT RAISE(ABORT,'immutable'); END;
CREATE TRIGGER IF NOT EXISTS gp_requests_preserve BEFORE DELETE ON gp_requests BEGIN SELECT RAISE(ABORT,'immutable'); END;
CREATE TRIGGER IF NOT EXISTS gp_decisions_preserve BEFORE DELETE ON gp_decisions BEGIN SELECT RAISE(ABORT,'immutable'); END;
