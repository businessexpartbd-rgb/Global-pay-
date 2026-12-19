-- Admin live notifications for international bank transfer receipts (pending until admin approval).
CREATE TRIGGER IF NOT EXISTS gp_admin_notif_on_bank_receipt AFTER INSERT ON gp_bank_receipts BEGIN
  INSERT INTO gp_admin_notifications(created, kind, title, detail, amount, actor)
  VALUES(NEW.created, 'other', (SELECT bank_name FROM gp_wallet_international_banks WHERE id=NEW.bank_id), NEW.transfer_ref, NEW.bdt_paisa, NEW.id);
END;
