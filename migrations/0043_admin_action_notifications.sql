-- GB-40: admin notifications for every meaningful wallet user action.
-- Existing triggers already cover: signup (gp_wallet_profiles), wallet orders
-- (deposit / send money / cash out / recharge), bank receipts, mobile pack submit,
-- auto-recharge submit, new support tickets. These add the missing actions.
-- All rows use kind 'other' (existing CHECK) and never store PINs, OTPs or secrets.

CREATE TRIGGER IF NOT EXISTS gp_admin_notif_on_bill_order AFTER INSERT ON gp_bill_orders BEGIN
  INSERT INTO gp_admin_notifications(created, kind, title, detail, amount, actor)
  VALUES(NEW.created, 'other', 'বিল পেমেন্ট', coalesce((SELECT name FROM gp_bill_catalog WHERE id=NEW.biller_id), NEW.biller_id) || ' · ' || NEW.account, NEW.amount, NEW.uid);
END;

CREATE TRIGGER IF NOT EXISTS gp_admin_notif_on_support_reply AFTER INSERT ON gp_support_messages
WHEN NEW.sender='user' AND (SELECT count(*) FROM gp_support_messages WHERE ticket_id=NEW.ticket_id AND sender='user') > 1
BEGIN
  INSERT INTO gp_admin_notifications(created, kind, title, detail, amount, actor)
  VALUES(NEW.created, 'other', 'সাপোর্ট মেসেজ', coalesce((SELECT user_name FROM gp_support_tickets WHERE id=NEW.ticket_id), ''), NULL, NEW.ticket_id);
END;

CREATE TRIGGER IF NOT EXISTS gp_admin_notif_on_pin_change AFTER UPDATE OF verifier ON gp_wallet_users
WHEN OLD.verifier <> NEW.verifier
BEGIN
  INSERT INTO gp_admin_notifications(created, kind, title, detail, amount, actor)
  VALUES(CAST(strftime('%s','now') AS INTEGER)*1000, 'other', 'পিন পরিবর্তন', coalesce((SELECT phone FROM gp_wallet_profiles WHERE uid=NEW.id), ''), NULL, NEW.id);
END;

CREATE TRIGGER IF NOT EXISTS gp_admin_notif_on_profile_name AFTER UPDATE OF name ON gp_wallet_profiles
WHEN OLD.name <> NEW.name
BEGIN
  INSERT INTO gp_admin_notifications(created, kind, title, detail, amount, actor)
  VALUES(CAST(strftime('%s','now') AS INTEGER)*1000, 'other', 'প্রোফাইল পরিবর্তন', OLD.name || ' → ' || NEW.name, NULL, NEW.uid);
END;

CREATE TRIGGER IF NOT EXISTS gp_admin_notif_on_passkey AFTER INSERT ON gp_wallet_passkeys BEGIN
  INSERT INTO gp_admin_notifications(created, kind, title, detail, amount, actor)
  VALUES(NEW.created, 'other', 'ফিঙ্গারপ্রিন্ট চালু', coalesce((SELECT phone FROM gp_wallet_profiles WHERE uid=NEW.uid), ''), NULL, NEW.uid);
END;

CREATE TRIGGER IF NOT EXISTS gp_admin_notif_on_recovery_email_add AFTER INSERT ON gp_wallet_recovery_emails BEGIN
  INSERT INTO gp_admin_notifications(created, kind, title, detail, amount, actor)
  VALUES(NEW.updated, 'other', 'রিকভারি ইমেইল', coalesce((SELECT phone FROM gp_wallet_profiles WHERE uid=NEW.uid), ''), NULL, NEW.uid);
END;

CREATE TRIGGER IF NOT EXISTS gp_admin_notif_on_recovery_email_change AFTER UPDATE OF email ON gp_wallet_recovery_emails
WHEN OLD.email <> NEW.email
BEGIN
  INSERT INTO gp_admin_notifications(created, kind, title, detail, amount, actor)
  VALUES(NEW.updated, 'other', 'রিকভারি ইমেইল পরিবর্তন', coalesce((SELECT phone FROM gp_wallet_profiles WHERE uid=NEW.uid), ''), NULL, NEW.uid);
END;

CREATE TRIGGER IF NOT EXISTS gp_admin_notif_on_referral AFTER INSERT ON gp_referral_signups BEGIN
  INSERT INTO gp_admin_notifications(created, kind, title, detail, amount, actor)
  VALUES(NEW.created, 'other', 'রেফারেল সাইনআপ', NEW.referral_code, NULL, NEW.referrer_uid);
END;
