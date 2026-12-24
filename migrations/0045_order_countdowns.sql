-- Server-backed 5-minute countdown (05:00 -> 00:00) for Add Money, Send Money / Cash Out, and Mobile Pack orders.
-- While now < countdown_ends_at pending orders show "অপেক্ষমাণ" with a live timer, then switch to "পেন্ডিং".
-- Admin can review and approve immediately during or after the countdown.
ALTER TABLE gp_wallet_orders ADD COLUMN countdown_ends_at INTEGER;
ALTER TABLE gp_mobile_pack_orders ADD COLUMN countdown_ends_at INTEGER;
DROP VIEW IF EXISTS gp_wallet_order_state;
CREATE VIEW gp_wallet_order_state AS SELECT o.*,
 CASE WHEN o.kind='internal' THEN 'completed'
 WHEN a.action='approve' OR a.action='settle' THEN 'completed'
 WHEN a.action='reject' THEN 'rejected' WHEN a.action='refund' THEN 'refunded'
 WHEN a.action='claim' THEN 'processing' ELSE 'pending' END AS status
 FROM gp_wallet_orders o LEFT JOIN gp_wallet_actions a ON a.seq=(SELECT max(seq) FROM gp_wallet_actions WHERE order_id=o.id);
