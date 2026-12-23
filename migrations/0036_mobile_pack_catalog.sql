-- Admin-managed mobile internet pack catalogue + admin alert when a pack payment is submitted.
-- statement
CREATE TABLE IF NOT EXISTS gp_mobile_pack_catalog (
 id TEXT PRIMARY KEY,
 title TEXT NOT NULL DEFAULT '',
 gb INTEGER NOT NULL DEFAULT 0 CHECK(gb>=0 AND gb<=100000),
 days INTEGER NOT NULL CHECK(days BETWEEN 1 AND 3650),
 price INTEGER NOT NULL CHECK(price BETWEEN 1 AND 1000000),
 network TEXT NOT NULL DEFAULT '' CHECK(network IN ('','gp','robi','airtel','banglalink','teletalk')),
 logo TEXT NOT NULL DEFAULT '',
 sort INTEGER NOT NULL DEFAULT 0,
 enabled INTEGER NOT NULL DEFAULT 1,
 deleted INTEGER NOT NULL DEFAULT 0,
 updated INTEGER NOT NULL DEFAULT 0
);
-- statement
INSERT OR IGNORE INTO gp_mobile_pack_catalog(id,title,gb,days,price,sort) VALUES
 ('unlimited-7','',0,7,99,1),
 ('unlimited-15','',0,15,150,2),
 ('unlimited-30','',0,30,550,3),
 ('unlimited-60','',0,60,880,4),
 ('unlimited-90','',0,90,1408,5),
 ('gb-100','',100,30,99,6),
 ('gb-200','',200,30,150,7),
 ('gb-500','',500,30,300,8),
 ('gb-1000','',1000,30,500,9);
-- statement
CREATE TRIGGER IF NOT EXISTS gp_admin_notif_on_mobile_pack_submit AFTER UPDATE OF status ON gp_mobile_pack_orders
WHEN NEW.status='pending' AND OLD.status='checkout'
BEGIN
 INSERT INTO gp_admin_notifications(created, kind, title, detail, amount, actor)
 VALUES(NEW.submitted, 'other', 'মোবাইল প্যাক অর্ডার', NEW.network||' · '||NEW.phone||' · '||NEW.pack||' · TrxID '||NEW.trx, NEW.amount, NEW.uid);
END;
