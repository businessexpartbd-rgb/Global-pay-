-- Admin-controlled biller destination; does not imply provider API settlement.
ALTER TABLE gp_bill_catalog ADD COLUMN payment_number TEXT NOT NULL DEFAULT '';
