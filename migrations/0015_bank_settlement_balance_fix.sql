-- Settlement moves the bank clearing liability to owner clearing; it must not debit the customer's credited wallet.
DROP TRIGGER IF EXISTS gp_bank_receipt_settle;
CREATE TRIGGER gp_bank_receipt_settle AFTER UPDATE OF status ON gp_bank_receipts
WHEN OLD.status='approved' AND NEW.status='settled'
BEGIN
 INSERT INTO gp_bank_postings(receipt_id,phase,debit,credit,amount,created)
 VALUES(NEW.id,'settlement','clearing:bank:'||NEW.bank_id,'clearing:owner',NEW.bdt_paisa,NEW.settled);
END;
