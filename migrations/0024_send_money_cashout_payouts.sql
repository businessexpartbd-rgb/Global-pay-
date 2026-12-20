-- Send Money (MFS: bKash/Nagad/Rocket/Upay) and Cash Out payout metadata: flow + recipient account type (personal/merchant/agent).
-- statement
CREATE TABLE IF NOT EXISTS gp_wallet_payout_meta (
 order_id TEXT PRIMARY KEY REFERENCES gp_wallet_orders(id),
 flow TEXT NOT NULL CHECK(flow IN ('send','cashout')),
 account_type TEXT NOT NULL CHECK(account_type IN ('personal','merchant','agent')),
 created INTEGER NOT NULL
);
