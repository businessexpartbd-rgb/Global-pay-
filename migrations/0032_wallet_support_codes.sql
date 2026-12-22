-- Stable, non-authentication eight-digit identifiers for administrative support.
CREATE TABLE IF NOT EXISTS gp_wallet_support_codes (
  uid TEXT PRIMARY KEY, code TEXT NOT NULL UNIQUE CHECK(length(code)=8), created INTEGER NOT NULL
);
