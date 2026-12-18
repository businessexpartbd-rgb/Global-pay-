-- International bank receiving directory; never credits wallet balances automatically.
-- statement
CREATE TABLE IF NOT EXISTS gp_wallet_international_banks (
 id TEXT PRIMARY KEY,
 country TEXT NOT NULL CHECK(country IN ('MY','SA','AE','OM','QA','KW')),
 bank_name TEXT NOT NULL CHECK(length(bank_name) BETWEEN 2 AND 100),
 beneficiary TEXT NOT NULL CHECK(length(beneficiary) BETWEEN 2 AND 150),
 account_number TEXT NOT NULL CHECK(length(account_number) BETWEEN 4 AND 80),
 iban TEXT NOT NULL DEFAULT '',
 swift TEXT NOT NULL CHECK(length(swift) IN (8,11)),
 branch TEXT NOT NULL DEFAULT '',
 instructions TEXT NOT NULL DEFAULT '',
 logo_url TEXT NOT NULL DEFAULT '',
 currency TEXT NOT NULL CHECK(currency IN ('MYR','SAR','AED','OMR','QAR','KWD')),
 enabled INTEGER NOT NULL DEFAULT 0 CHECK(enabled IN (0,1)),
 updated INTEGER NOT NULL
);
-- statement
CREATE INDEX IF NOT EXISTS gp_wallet_int_banks_country ON gp_wallet_international_banks(country,enabled);
