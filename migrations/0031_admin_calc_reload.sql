-- One-use, short-lived reload proof bound to an existing authenticated session.
CREATE TABLE IF NOT EXISTS gp_admin_calc_reload (
  session_hash TEXT PRIMARY KEY, nonce_hash TEXT NOT NULL,
  old_until INTEGER NOT NULL, expires INTEGER NOT NULL
);
