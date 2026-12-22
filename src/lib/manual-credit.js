const uuid=()=>crypto.randomUUID();
const clean=s=>typeof s==='string'?s.trim():'';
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
 // Read-only, bounded directory from the canonical wallet users table. No
 // password hashes, phone numbers, contact details or balance mutations.
 if(a==='ledger-manual-users'){
  const query=clean(b.query).toLowerCase(),after=clean(b.after).toLowerCase();
  if(!/^[a-f0-9-]{0,36}$/.test(query)|| (after&&!/^[a-f0-9-]{36}$/.test(after)))return reply(400);
  const rows=(await sql('SELECT id AS uid,created FROM gp_wallet_users WHERE id>? AND id LIKE ? ORDER BY id ASC LIMIT 51',after,query+'%').all()).results||[];
  const users=rows.slice(0,50);
  return reply(200,{users,next:rows.length>50?users.at(-1).uid:null});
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
  const id=uuid();
  await sql('INSERT INTO gp_manual_credits(id,uid,amount,note,created) VALUES(?,?,?,?,?)',id,uid,amount,note,now).run();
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
