-- New admin contact details; not a credential or identity verification record.
CREATE TABLE IF NOT EXISTS gp_admin_contacts (
  account_id TEXT PRIMARY KEY, phone TEXT NOT NULL, created INTEGER NOT NULL
);
