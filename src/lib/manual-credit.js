import { ensureWalletPushSchema, computeUnreadCounts } from './wallet-offers-push.js';
const uuid=()=>crypto.randomUUID();
const clean=s=>typeof s==='string'?s.trim():'';
export async function ensureNameHistory(sql){
 await sql('CREATE TABLE IF NOT EXISTS gp_wallet_name_history (seq INTEGER PRIMARY KEY AUTOINCREMENT,uid TEXT NOT NULL,old_name TEXT NOT NULL,new_name TEXT NOT NULL,changed INTEGER NOT NULL)').run();
 await sql("CREATE TRIGGER IF NOT EXISTS gp_wallet_name_history_update AFTER UPDATE OF name ON gp_wallet_profiles WHEN OLD.name<>NEW.name BEGIN INSERT INTO gp_wallet_name_history(uid,old_name,new_name,changed) VALUES(NEW.uid,OLD.name,NEW.name,CAST(strftime('%s','now') AS INTEGER)*1000); END").run();
}
export async function manualCustomer({b,db,sql,uid,reply,now}){
 const action=b.action;
 if(db)await ensureWalletPushSchema(db);
 else await sql('CREATE TABLE IF NOT EXISTS gp_wallet_notice_reads (uid TEXT NOT NULL, message_id TEXT NOT NULL, seen INTEGER NOT NULL, PRIMARY KEY(uid,message_id))').run();
 if(action==='wallet-notice-status'||action==='wallet-notice-read'){
  if(action==='wallet-notice-read'){
   const ids=Array.isArray(b.ids)?b.ids:[];
   const notificationIds=Array.isArray(b.notificationIds)?b.notificationIds:[];
   if(ids.length>50||ids.some(id=>typeof id!=='string'||!/^[0-9a-f-]{36}$/i.test(id)))return reply(400);
   if(notificationIds.length>50||notificationIds.some(id=>typeof id!=='string'||!/^[0-9a-f-]{36}$/i.test(id)))return reply(400);
   if(ids.length)await sql('INSERT OR IGNORE INTO gp_wallet_notice_reads(uid,message_id,seen) SELECT uid,id,? FROM gp_wallet_messages WHERE uid=? AND id IN ('+ids.map(()=>'?').join(',')+')',now,uid,...ids).run();
   if(notificationIds.length)await sql('UPDATE gp_wallet_notifications SET read_at=CASE WHEN read_at=0 THEN ? ELSE read_at END, delivered=CASE WHEN delivered=0 THEN ? ELSE delivered END WHERE uid=? AND id IN ('+notificationIds.map(()=>'?').join(',')+')',now,now,uid,...notificationIds).run();
  }
  const status=await computeUnreadCounts(sql,uid);
  return reply(200,{unread:status.unread,count:status.count,counts:status.counts});
 }
 if(action!=='wallet-manual-history')return reply(400);
 const section=typeof b.section==='string'?b.section.trim().toLowerCase():'';
 const [credits,messages,notifications,status]=await Promise.all([
  sql('SELECT id,amount,status,note,created,reviewed FROM gp_manual_credits WHERE uid=? ORDER BY created DESC LIMIT 50',uid).all(),
  sql('SELECT m.id,m.credit_id,m.message,m.created,EXISTS(SELECT 1 FROM gp_wallet_notice_reads r WHERE r.uid=m.uid AND r.message_id=m.id) AS is_read FROM gp_wallet_messages m WHERE m.uid=? ORDER BY m.created DESC,m.id DESC LIMIT 50',uid).all(),
  section
   ? sql('SELECT id,section,title,summary,details,category,cta_label,cta_url,created,delivered,read_at FROM gp_wallet_notifications WHERE uid=? AND section=? ORDER BY created DESC,id DESC LIMIT 50',uid,section).all()
   : sql('SELECT id,section,title,summary,details,category,cta_label,cta_url,created,delivered,read_at FROM gp_wallet_notifications WHERE uid=? ORDER BY created DESC,id DESC LIMIT 50',uid).all(),
  computeUnreadCounts(sql,uid)
 ]);
 return reply(200,{
  credits:credits.results,
  messages:messages.results,
  notifications:notifications.results||[],
  unread:status.unread,
  count:status.count,
  counts:status.counts
 });
}
export async function manualAdmin({b,sql,db,now,reply,hash,limited}){
 if(await limited('manual-credit:'+hash,30,60000))return reply(429);
 const a=b.action;
 // Read-only directory from canonical records. Contact values are masked
 // in this shared administrative view; no passwords, OTPs or balance mutations.
 if(a==='ledger-manual-users'){
  // Support codes are separate from login credentials and referral links.
  await sql("CREATE TABLE IF NOT EXISTS gp_wallet_support_codes (uid TEXT PRIMARY KEY, code TEXT NOT NULL UNIQUE CHECK(length(code)=8), created INTEGER NOT NULL)").run();
  const query=clean(b.query).toLowerCase(),after=clean(b.after).toLowerCase(),rich=b.rich===true;
  if(query.length>64||/[%_\x00-\x1f]/.test(query)||(after&&!/^[a-f0-9-]{36}$/.test(after)))return reply(400);
  const rows=(await sql(`SELECT u.id AS uid,u.created,coalesce(d.display_name,p.name,'') AS name,CASE WHEN ?=1 THEN coalesce(p.phone,'') WHEN p.phone IS NULL THEN '' ELSE '••••'||substr(p.phone,-4) END AS phone,CASE WHEN e.email IS NULL THEN '' ELSE substr(e.email,1,1)||'•••'||substr(e.email,instr(e.email,'@')) END AS email,coalesce(r.code,'') AS referral,coalesce(sc.code,'') AS support_code FROM gp_wallet_users u LEFT JOIN gp_wallet_profiles p ON p.uid=u.id LEFT JOIN gp_wallet_display d ON d.uid=u.id LEFT JOIN gp_wallet_recovery_emails e ON e.uid=u.id LEFT JOIN gp_wallet_referrals r ON r.uid=u.id LEFT JOIN gp_wallet_support_codes sc ON sc.uid=u.id WHERE u.id>? AND (?='' OR u.id LIKE ? OR sc.code=? OR instr(lower(coalesce(d.display_name,p.name,'')||' '||coalesce(p.phone,'')),?)>0) ORDER BY u.id ASC LIMIT 51`,rich?1:0,after,query,query+'%',query,query).all()).results||[];
  const users=rows.slice(0,50);
  for(let attempt=0;attempt<8&&users.some(u=>!u.support_code);attempt++){
   const missing=users.filter(u=>!u.support_code);
   await db.batch(missing.map(u=>{
    const code=String(10000000+(crypto.getRandomValues(new Uint32Array(1))[0]%90000000));
    return sql("INSERT OR IGNORE INTO gp_wallet_support_codes(uid,code,created) VALUES(?,?,?)",u.uid,code,now);
   }));
   const assigned=await sql("SELECT uid,code FROM gp_wallet_support_codes WHERE uid IN ("+missing.map(()=>"?").join(",")+")",...missing.map(u=>u.uid)).all();
   const map=new Map((assigned.results||[]).map(r=>[r.uid,r.code]));
   for(const u of missing)u.support_code=map.get(u.uid)||"";
  }
  if(rich&&users.length){
   const ph=users.map(()=>'?').join(',');
   const uids=users.map(u=>u.uid);
   const [balRes,pendRes,ordersRes,manRes,manCredRes]=await Promise.all([
    sql(`SELECT substr(account,6) AS uid, balance FROM gp_wallet_balances WHERE account IN (${uids.map(()=>'?').join(',')})`,...uids.map(id=>'user:'+id)).all().catch(()=>({results:[]})),
    sql(`SELECT uid, count(*) AS n FROM gp_wallet_order_state WHERE uid IN (${ph}) AND status IN ('pending','processing') GROUP BY uid`,...uids).all().catch(()=>({results:[]})),
    sql(`SELECT s.id,s.uid,s.kind,s.provider,s.destination,s.sender,s.trx,s.amount,s.fee,s.status,s.created,coalesce(pm.flow,'') AS flow,coalesce(pm.account_type,'') AS payout_type FROM gp_wallet_order_state s LEFT JOIN gp_wallet_payout_meta pm ON pm.order_id=s.id WHERE s.uid IN (${ph}) ORDER BY CASE WHEN s.status IN ('pending','processing') THEN 0 ELSE 1 END, s.created DESC LIMIT 250`,...uids).all().catch(()=>({results:[]})),
    sql(`SELECT uid,coalesce(sum(CASE WHEN credit='user:'||uid THEN amount ELSE -amount END),0) AS manual_bal FROM gp_manual_postings WHERE uid IN (${ph}) GROUP BY uid`,...uids).all().catch(()=>({results:[]})),
    sql(`SELECT uid,coalesce(sum(amount),0) AS vc FROM gp_manual_credits WHERE uid IN (${ph}) AND status='approved' GROUP BY uid`,...uids).all().catch(()=>({results:[]})),
   ]);
   const balMap=new Map((balRes.results||[]).map(r=>[r.uid,Number(r.balance||0)]));
   const pendMap=new Map((pendRes.results||[]).map(r=>[r.uid,Number(r.n||0)]));
   const byUid=new Map();
   for(const o of (ordersRes.results||[])){
    const arr=byUid.get(o.uid)||[];
    if(arr.length<8){arr.push(o);byUid.set(o.uid,arr);}
   }
   const manMap=new Map((manRes.results||[]).map(r=>[r.uid,Number(r.manual_bal||0)]));
   const vcMap=new Map((manCredRes.results||[]).map(r=>[r.uid,Number(r.vc||0)]));
   for(const u of users){
    u.real_balance=balMap.get(u.uid)||0;
    u.virtual_credit=manMap.has(u.uid)?manMap.get(u.uid):(vcMap.get(u.uid)||0);
    u.total_balance=u.real_balance+u.virtual_credit;
    u.pending_count=pendMap.get(u.uid)||0;
    u.recent_orders=byUid.get(u.uid)||[];
   }
  }
  return reply(200,{users,next:rows.length>50?users.at(-1).uid:null});
 }
 if(a==='ledger-user-history'){
  const uid=clean(b.uid),status=clean(b.status),cursor=b.cursor;
  if(uid&&!/^[0-9a-f-]{36}$/i.test(uid))return reply(400);
  if(!['','pending','processing','completed','rejected','refunded'].includes(status))return reply(400);
  if(cursor&&(!Number.isSafeInteger(cursor.created)||typeof cursor.key!=='string'||cursor.key.length>100))return reply(400);
  const created=cursor?.created??Number.MAX_SAFE_INTEGER,key=cursor?.key??'~';
  const rows=(await sql(`WITH history AS (
    SELECT 'wallet:'||id AS key,id,uid,kind,status,amount,created FROM gp_wallet_order_state WHERE (?='' OR uid=? OR (kind='internal' AND destination=?))
    UNION ALL SELECT 'bank:'||id,id,uid,'bank',CASE status WHEN 'approved' THEN 'processing' WHEN 'settled' THEN 'completed' ELSE status END,bdt_paisa,created FROM gp_bank_receipts WHERE (?='' OR uid=?)
    UNION ALL SELECT 'bill:'||id,id,uid,'bill',status,amount,created FROM gp_bill_orders WHERE (?='' OR uid=?)
    UNION ALL SELECT 'credit:'||id,id,uid,'credit',CASE status WHEN 'approved' THEN 'completed' ELSE status END,amount,created FROM gp_manual_credits WHERE (?='' OR uid=?)
  ) SELECT * FROM history WHERE (?='' OR status=?) AND (created<? OR (created=? AND key<?)) ORDER BY created DESC,key DESC LIMIT 51`,uid,uid,uid,uid,uid,uid,uid,uid,uid,status,status,created,created,key).all()).results||[];
  const page=rows.slice(0,50),last=page.at(-1);
  let names=[];
  if(uid){
   await ensureNameHistory(sql);
   names=(await sql('SELECT old_name,new_name,changed FROM gp_wallet_name_history WHERE uid=? ORDER BY seq DESC LIMIT 50',uid).all()).results||[];
  }
  return reply(200,{rows:page,next:rows.length>50?{created:last.created,key:last.key}:null,names});
 }
 if(a==='ledger-manual-list'){
  const uid=clean(b.uid);
  if(uid&&!/^[0-9a-f-]{36}$/i.test(uid))return reply(400);
  const [credits,messages]=await Promise.all([
   sql("SELECT c.*,p.name AS customer_name FROM gp_manual_credits c LEFT JOIN gp_wallet_profiles p ON p.uid=c.uid WHERE (?='' OR c.uid=?) ORDER BY c.created DESC LIMIT 100",uid,uid).all(),
   sql("SELECT id,uid,credit_id,message,created FROM gp_wallet_messages WHERE (?='' OR uid=?) ORDER BY created DESC LIMIT 50",uid,uid).all()
  ]);
  return reply(200,{credits:credits.results,messages:messages.results});
 }
 if(a==='ledger-manual-balance'){
  const key=clean(b.uid);
  if(!/^(?:[0-9]{8}|[0-9a-f-]{36})$/i.test(key))return reply(400);
  await sql("CREATE TABLE IF NOT EXISTS gp_wallet_support_codes (uid TEXT PRIMARY KEY, code TEXT NOT NULL UNIQUE CHECK(length(code)=8), created INTEGER NOT NULL)").run();
  const user=await sql(`SELECT u.id AS uid,coalesce(d.display_name,p.name,'') AS name,p.phone,coalesce(sc.code,'') AS support_code,
   coalesce((SELECT balance FROM gp_wallet_balances WHERE account='user:'||u.id),0) AS balance
   FROM gp_wallet_users u LEFT JOIN gp_wallet_profiles p ON p.uid=u.id
   LEFT JOIN gp_wallet_display d ON d.uid=u.id LEFT JOIN gp_wallet_support_codes sc ON sc.uid=u.id
   WHERE u.id=? OR sc.code=?`,key.toLowerCase(),key).first();
  return user?reply(200,{uid:user.uid,name:user.name,supportCode:user.support_code,phoneLast4:(user.phone||'').slice(-4),balance:user.balance}):reply(404,{code:'customer_not_found'});
 }
 if(a==='ledger-manual-create'){
  const uid=clean(b.uid),amount=b.amount,note=clean(b.note);
  if(!/^[0-9a-f-]{36}$/i.test(uid)||!Number.isSafeInteger(amount)||amount<100||amount>10000000||note.length<1||note.length>500)return reply(400);
  const user=await sql('SELECT id FROM gp_wallet_users WHERE id=?',uid).first();
  if(!user)return reply(404,{code:'customer_not_found'});
  const id=b.nonce===undefined?uuid():clean(b.nonce);
  if(!/^[0-9a-f-]{36}$/i.test(id))return reply(400);
  const inserted=await sql('INSERT INTO gp_manual_credits(id,uid,amount,note,created) VALUES(?,?,?,?,?) ON CONFLICT(id) DO NOTHING RETURNING id',id,uid,amount,note,now).first();
  if(!inserted){
   const old=await sql('SELECT uid,amount,note,status FROM gp_manual_credits WHERE id=?',id).first();
   return old&&old.uid===uid&&old.amount===amount&&old.note===note?reply(200,{id,status:old.status}):reply(409,{code:'conflict'});
  }
  // A duplicate request must not send another message or post a credit.
  await sql('INSERT INTO gp_wallet_messages(id,uid,credit_id,message,created) VALUES(?,?,?,?,?)',uuid(),uid,id,note,now).run();
  return reply(200,{id,status:'pending'});
 }
 if(a==='ledger-manual-review'){
  const id=clean(b.id),decision=b.decision;
  if(!/^[0-9a-f-]{36}$/i.test(id)||!['approved','rejected'].includes(decision))return reply(400);
  const requestedMessage=clean(b.message);
  if(requestedMessage.length>500)return reply(400);
  const result=await sql("UPDATE gp_manual_credits SET status=?,reviewed=?,reviewer=? WHERE id=? AND status='pending' RETURNING uid,amount,note",decision,now,hash,id).first();
  if(!result)return reply(409,{code:'already_reviewed'});
  const num='৳'+(result.amount/100).toFixed(2);
  const approved=/উপহার|gift/i.test(result.note)?'আসসালামু আলাইকুম স্যার। 🎁 আপনি '+num+' উপহার ক্রেডিট পেয়েছেন। আপনার ওয়ালেটে যোগ হয়েছে।':
    /স্বাগত|welcome/i.test(result.note)?'আসসালামু আলাইকুম স্যার। 🌟 Global Pay-তে স্বাগতম! আপনার অনুমোদিত '+num+' স্বাগত ক্রেডিট ওয়ালেটে যোগ হয়েছে।':
    'আসসালামু আলাইকুম স্যার। ✅ আপনার অনুমোদিত '+num+' ক্রেডিট ওয়ালেটে যোগ হয়েছে।';
  const message=requestedMessage||(decision==='approved'?approved:'আসসালামু আলাইকুম স্যার। আপনার ক্রেডিট অনুরোধটি অনুমোদিত হয়নি।');
  await sql('INSERT INTO gp_wallet_messages(id,uid,credit_id,message,created) VALUES(?,?,?,?,?)',uuid(),result.uid,id,message,now).run();
  return reply(200,{ok:true,status:decision});
 }
 if(a==='ledger-manual-message'){
  const uid=clean(b.uid),message=clean(b.message);
  if(!/^[0-9a-f-]{36}$/i.test(uid)||message.length<1||message.length>500)return reply(400);
  if(!await sql('SELECT id FROM gp_wallet_users WHERE id=?',uid).first())return reply(404);
  await sql('INSERT INTO gp_wallet_messages(id,uid,message,created) VALUES(?,?,?,?)',uuid(),uid,message,now).run();
  return reply(200,{ok:true});
 }
 return reply(400);
}
