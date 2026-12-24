-- Auto-Recharge 5-minute countdown (05:00 -> 00:00).
-- After PIN/biometric verification the request is saved immediately with countdown_ends_at = now + 5 min.
-- While now < countdown_ends_at the request shows as "অপেক্ষমাণ" (waiting) and the user may cancel;
-- once the deadline passes it shows as "পেন্ডিং" and is ready for Admin validation.
-- Balance is still deducted ONLY on Admin approval.
ALTER TABLE gp_auto_recharge_requests ADD COLUMN countdown_ends_at INTEGER;
