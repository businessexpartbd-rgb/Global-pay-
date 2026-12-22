const uuid=()=>crypto.randomUUID();
const clean=s=>typeof s==='string'?s.trim():'';
export async function ensureNameHistory(sql){
 await sql('CREATE TABLE IF NOT EXISTS gp_wallet_name_history (seq INTEGER PRIMARY KEY AUTOINCREMENT,uid TEXT NOT NULL,old_name TEXT NOT NULL,new_name TEXT NOT NULL,changed INTEGER NOT NULL)').run();
 await sql("CREATE TRIGGER IF NOT EXISTS gp_wallet_name_history_update AFTER UPDATE OF name ON gp_wallet_profiles WHEN OLD.name<>NEW.name BEGIN INSERT INTO gp_wallet_name_history(uid,old_name,new_name,changed) VALUES(NEW.uid,OLD.name,NEW.name,CAST(strftime('%s','now') AS INTEGER)*1000); END").run();
}
export async function manualCustomer({b,sql,uid,reply}){
 if(b.action!=='wallet-manual-history')return reply(400);
 const [credits,messages]=await Promise.all([
  sql('SELECT id,amount,status,note,created,reviewed FROM gp_manual_credits WHERE uid=? ORDER BY created DESC LIMIT 50',uid).all(),
  sql('SELECT id,credit_id,message,created FROM gp_wallet_messages WHERE uid=? ORDER BY created DESC LIMIT 50',uid).all()
 ]);
 return reply(200,{credits:credits.results,messages:messages.results});
}
export async function manualAdmin({b,sql,now,reply,hash,limited}){
 if(await limited('manual-credit:'+hash,30,60000))return reply(429);
 const a=b.action;
 // Read-only directory from canonical records. Contact values are masked
 // in this shared administrative view; no passwords, OTPs or balance mutations.
 if(a==='ledger-manual-users'){
  const query=clean(b.query).toLowerCase(),after=clean(b.after).toLowerCase();
  if(!/^[a-f0-9-]{0,36}$/.test(query)|| (after&&!/^[a-f0-9-]{36}$/.test(after)))return reply(400);
  const rows=(await sql(`SELECT u.id AS uid,u.created,coalesce(d.display_name,p.name,'') AS name,CASE WHEN p.phone IS NULL THEN '' ELSE '••••'||substr(p.phone,-4) END AS phone,CASE WHEN e.email IS NULL THEN '' ELSE substr(e.email,1,1)||'•••'||substr(e.email,instr(e.email,'@')) END AS email,coalesce(r.code,'') AS referral FROM gp_wallet_users u LEFT JOIN gp_wallet_profiles p ON p.uid=u.id LEFT JOIN gp_wallet_display d ON d.uid=u.id LEFT JOIN gp_wallet_recovery_emails e ON e.uid=u.id LEFT JOIN gp_wallet_referrals r ON r.uid=u.id WHERE u.id>? AND u.id LIKE ? ORDER BY u.id ASC LIMIT 51`,after,query+'%').all()).results||[];
  const users=rows.slice(0,50);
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
  const [credits,messages]=await Promise.all([
   sql('SELECT c.*,p.name AS customer_name,p.phone AS customer_phone FROM gp_manual_credits c LEFT JOIN gp_wallet_profiles p ON p.uid=c.uid ORDER BY c.created DESC LIMIT 100').all(),
   sql('SELECT id,uid,credit_id,message,created FROM gp_wallet_messages ORDER BY created DESC LIMIT 50').all()
  ]);
  return reply(200,{credits:credits.results,messages:messages.results});
 }
 if(a==='ledger-manual-balance'){
  const uid=clean(b.uid);
  if(!/^[0-9a-f-]{36}$/i.test(uid))return reply(400);
  const user=await sql('SELECT p.name,p.phone,coalesce((SELECT balance FROM gp_wallet_balances WHERE account=?),0) AS balance FROM gp_wallet_profiles p WHERE p.uid=?','user:'+uid,uid).first();
  return user?reply(200,{uid,name:user.name,phoneLast4:(user.phone||'').slice(-4),balance:user.balance}):reply(404,{code:'customer_not_found'});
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
  const message=clean(b.message)|| (decision==='approved'?'অ্যাডমিন ক্রেডিট আপনার ওয়ালেটে যোগ হয়েছে।':'অ্যাডমিন ক্রেডিট অনুরোধটি বাতিল হয়েছে।');
  if(message.length>500)return reply(400);
  const result=await sql("UPDATE gp_manual_credits SET status=?,reviewed=?,reviewer=? WHERE id=? AND status='pending' RETURNING uid,amount",decision,now,hash,id).first();
  if(!result)return reply(409,{code:'already_reviewed'});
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
