-- User-scoped read receipts; never mutate monetary records.
CREATE TABLE IF NOT EXISTS gp_wallet_notice_reads (uid TEXT NOT NULL, message_id TEXT NOT NULL, seen INTEGER NOT NULL, PRIMARY KEY(uid,message_id));
