-- Section-aware wallet Web Push subscriptions and admin-sent offers/notifications.
-- statement
CREATE TABLE IF NOT EXISTS gp_wallet_push_subs (
  endpoint TEXT PRIMARY KEY,
  uid TEXT NOT NULL,
  p256dh TEXT NOT NULL DEFAULT '',
  auth TEXT NOT NULL DEFAULT '',
  lang TEXT NOT NULL DEFAULT 'bn',
  created INTEGER NOT NULL,
  updated INTEGER NOT NULL
);
-- statement
CREATE INDEX IF NOT EXISTS gp_wallet_push_subs_uid ON gp_wallet_push_subs(uid, updated DESC);
-- statement
CREATE TABLE IF NOT EXISTS gp_wallet_notifications (
  id TEXT PRIMARY KEY,
  uid TEXT NOT NULL,
  section TEXT NOT NULL DEFAULT 'offers',
  title TEXT NOT NULL,
  summary TEXT NOT NULL,
  details TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT '',
  cta_label TEXT NOT NULL DEFAULT '',
  cta_url TEXT NOT NULL DEFAULT '',
  created INTEGER NOT NULL,
  delivered INTEGER NOT NULL DEFAULT 0,
  read_at INTEGER NOT NULL DEFAULT 0
);
-- statement
CREATE INDEX IF NOT EXISTS gp_wallet_notifications_uid_created ON gp_wallet_notifications(uid, created DESC, id DESC);
-- statement
CREATE INDEX IF NOT EXISTS gp_wallet_notifications_uid_unread ON gp_wallet_notifications(uid, section, read_at);
-- statement
CREATE INDEX IF NOT EXISTS gp_wallet_notifications_uid_pending ON gp_wallet_notifications(uid, delivered, created ASC);
