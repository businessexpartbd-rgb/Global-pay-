-- Session-bound five-minute calculator unlock; additive migration, no changes to
-- wallet ledger, existing administrator PINs, sessions or historical data.
CREATE TABLE IF NOT EXISTS gp_admin_calc_lease (
 session_hash TEXT PRIMARY KEY,
 unlock_until INTEGER NOT NULL DEFAULT 0
);