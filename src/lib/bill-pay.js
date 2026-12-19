// Categories based on bKash's public Pay Bill page; no bKash payment integration is implied.
export const billCategories=[
 ['electricity','বিদ্যুৎ','Electricity'],['gas','গ্যাস','Gas'],['water','পানি','Water'],
 ['internet','ইন্টারনেট','Internet'],['telephone','টেলিফোন','Telephone'],
 ['tv','ক্যাবল টিভি','Cable TV'],['credit-card','ক্রেডিট কার্ড','Credit Card'],
 ['land','ভূমি ও সরকারি ফি','Land & Government Fees']
];
const validId=x=>typeof x==='string'&&/^[a-z0-9_-]{2,60}$/.test(x);
const validUuid=x=>typeof x==='string'&&/^[a-f0-9-]{36}$/.test(x);
const message=x=>typeof x==='string'?x.trim():'';
const uuid=()=>crypto.randomUUID();
export async function billCustomer({b,sql,uid,now,reply,verifyPin}){
 if(b.action==='wallet-bill-catalog'){
  const [billers,orders]=await Promise.all([
   sql('SELECT id,category,name,logo_url,payment_number FROM gp_bill_catalog WHERE enabled=1 ORDER BY category,name').all(),
   sql('SELECT o.id,o.biller_id,c.name AS biller,o.account,o.amount,o.status,o.reference,o.admin_note,o.created FROM gp_bill_orders o JOIN gp_bill_catalog c ON c.id=o.biller_id WHERE o.uid=? ORDER BY o.created DESC LIMIT 50',uid).all()
  ]);
  return reply(200,{categories:billCategories,billers:billers.results,orders:orders.results,providerIntegrated:false});
 }
 if(b.action!=='wallet-bill-submit')return reply(400);
 if(!validId(b.billerId)||!validUuid(b.nonce)||typeof b.account!=='string'||!/^[A-Za-z0-9 _./-]{4,80}$/.test(b.account)||!Number.isSafeInteger(b.amount)||b.amount<100||b.amount>10000000)return reply(400);
 if(verifyPin){
  const pinErr=await verifyPin();
  if(pinErr)return reply(pinErr.status,{code:pinErr.code});
 }
 const old=await sql('SELECT id,biller_id,account,amount,status FROM gp_bill_orders WHERE uid=? AND nonce=?',uid,b.nonce).first();
 if(old)return old.biller_id===b.billerId&&old.account===b.account&&old.amount===b.amount?reply(200,{id:old.id,status:old.status}):reply(409);
 const id=uuid();
 try{
  const result=await sql('INSERT INTO gp_bill_orders(id,uid,biller_id,account,amount,created,updated,nonce) SELECT ?,?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM gp_bill_catalog WHERE id=? AND enabled=1) ON CONFLICT(uid,nonce) DO NOTHING RETURNING id',id,uid,b.billerId,b.account,b.amount,now,now,b.nonce,b.billerId).first();
  if(!result)return reply(409,{code:'biller_unavailable'});
  const refCode=('AUTO-BILL-'+id.slice(0,12)).toUpperCase();
  await sql("UPDATE gp_bill_orders SET status='processing',updated=? WHERE id=? AND status='pending'",now,id).run();
  await sql("UPDATE gp_bill_orders SET status='completed',reference=?,updated=? WHERE id=? AND status='processing'",refCode,now,id).run();
  return reply(200,{id,status:'completed',reference:refCode,providerIntegrated:false});
 }catch(e){if(/insufficient_balance/.test(String(e)))return reply(409,{code:'insufficient_balance'});throw e}
}
export async function billAdmin({b,sql,now,reply,hash,limited}){
 if(await limited('bill-admin:'+hash,60,60000))return reply(429);
 if(b.action==='ledger-bill-list'){
  const [billers,orders]=await Promise.all([
   sql('SELECT * FROM gp_bill_catalog ORDER BY category,name').all(),
   sql('SELECT o.*,c.name AS biller,c.category FROM gp_bill_orders o JOIN gp_bill_catalog c ON c.id=o.biller_id ORDER BY o.created DESC LIMIT 100').all()
  ]);
  return reply(200,{categories:billCategories,billers:billers.results,orders:orders.results});
 }
 if(b.action==='ledger-bill-biller'){
  const id=b.id,name=message(b.name),logo=message(b.logoUrl),category=b.category,number=message(b.paymentNumber);
  if(!validId(id)||name.length<2||name.length>100||!billCategories.some(x=>x[0]===category)||typeof b.enabled!=='boolean'||(logo&&!/^https:\/\/[^\s]+$/i.test(logo))||logo.length>500||(number&&!/^[0-9+() -]{7,25}$/.test(number)))return reply(400);
  await sql('INSERT INTO gp_bill_catalog(id,category,name,logo_url,payment_number,enabled,updated) VALUES(?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET category=excluded.category,name=excluded.name,logo_url=excluded.logo_url,payment_number=excluded.payment_number,enabled=excluded.enabled,updated=excluded.updated',id,category,name,logo,number,b.enabled?1:0,now).run();
  return reply(200,{ok:true});
 }
 if(b.action==='ledger-bill-review'){
  if(!validUuid(b.id)||!['processing','completed','refunded'].includes(b.status))return reply(400);
  const reference=message(b.reference),note=message(b.note);
  if(note.length>500||reference.length>100)return reply(400);
  if(b.status==='completed'&&reference.length<4)return reply(400,{code:'verified_provider_reference_required'});
  const old=b.status==='completed'?'processing':b.status==='processing'?'pending':null;
  const result=await sql(`UPDATE gp_bill_orders SET status=?,reference=?,admin_note=?,updated=? WHERE id=? AND status IN (${old?"?":"'pending','processing'"}) RETURNING uid`,...(old?[b.status,reference,note,now,b.id,old]:[b.status,reference,note,now,b.id])).first();
  return result?reply(200,{ok:true}):reply(409,{code:'invalid_transition'});
 }
 return reply(400);
}
