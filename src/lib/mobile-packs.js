import schema from '../../migrations/0034_mobile_pack_orders.sql?raw';

import {mobilePacks,rechargeNetworks as networks} from './mobile-pack-catalog.js';
const channels="SELECT id,provider,destination,account_type FROM gp_wallet_channel_entries WHERE enabled=1 AND account_type IN ('personal','agent') AND destination<>''";
const validRef=value=>typeof value==='string'&&/^[A-Z0-9]{5,40}$/.test(value);
const validOrder=value=>typeof value==='string'&&/^[a-f0-9-]{36}$/.test(value);
async function ensureSchema(db){
 if(await db.prepare("SELECT name FROM sqlite_master WHERE type='trigger' AND name='gp_deposit_no_mobile_pack_replay'").first())return;
 await db.batch(schema.split('-- statement').map(x=>x.trim()).filter(Boolean).map(x=>db.prepare(x)));
}
export async function mobilePackCustomer({b,db,sql,uid,now,reply,limited}){
 if(await limited('mobile-pack:'+uid,60,60000))return reply(429);
 await ensureSchema(db);
 if(b.action==='wallet-mobile-packs'){
  const [packs,orders]=await Promise.all([
   sql('SELECT p.pack FROM gp_mobile_pack_config p JOIN ('+channels+') c ON p.channel=c.id').all(),
   sql('SELECT id,pack,network,phone,amount,provider,destination,account_type,submitted,status FROM gp_mobile_pack_orders WHERE uid=? ORDER BY created DESC LIMIT 30',uid).all()
  ]);
  return reply(200,{available:packs.results.map(row=>row.pack),orders:orders.results});
 }
 if(b.action==='wallet-mobile-pack-checkout'){
  const pack=mobilePacks.find(p=>p.id===b.pack);
  if(!pack||!networks.includes(b.network)||typeof b.phone!=='string'||!/^01[3-9][0-9]{8}$/.test(b.phone))return reply(400);
  const order=await sql("INSERT INTO gp_mobile_pack_orders(id,uid,pack,network,phone,amount,provider,destination,account_type,created) SELECT ?,?,?,?,?,?,c.provider,c.destination,c.account_type,? FROM gp_mobile_pack_config p JOIN ("+channels+") c ON p.channel=c.id WHERE p.pack=? ON CONFLICT(uid,pack,network,phone) WHERE status='checkout' DO NOTHING RETURNING *",crypto.randomUUID(),uid,pack.id,b.network,b.phone,pack.price*100,now,pack.id).first();
  const existing=order||await sql("SELECT * FROM gp_mobile_pack_orders WHERE uid=? AND pack=? AND network=? AND phone=? AND status='checkout'",uid,pack.id,b.network,b.phone).first();
  return existing?reply(200,{order:existing}):reply(409,{code:'pack_unavailable'});
 }
 if(!validOrder(b.id)||typeof b.trx!=='string')return reply(400);
 const trx=b.trx.trim().toUpperCase();
 if(!validRef(trx))return reply(400,{code:'invalid_trx'});
 try{
  const order=await sql("UPDATE gp_mobile_pack_orders SET trx=?,submitted=?,status='pending' WHERE id=? AND uid=? AND status='checkout' RETURNING id,status,submitted",trx,now,b.id,uid).first();
  const result=order||await sql('SELECT id,status,submitted FROM gp_mobile_pack_orders WHERE id=? AND uid=? AND trx=?',b.id,uid,trx).first();
  return result?reply(200,{order:result}):reply(409);
 }catch(e){
  if(/mobile_pack_payment_used|UNIQUE constraint/.test(String(e)))return reply(409,{code:'payment_used'});
  throw e;
 }
}
export async function mobilePackAdmin({b,db,sql,now,reply,hash,adminId}){
 await ensureSchema(db);
 const reviewer=adminId==null?'owner':'admin:'+adminId;
 if(b.action==='ledger-mobile-packs'){
  const [config,numbers,orders]=await Promise.all([
   sql('SELECT * FROM gp_mobile_pack_config').all(),
   sql(channels+' ORDER BY provider,destination').all(),
   sql("SELECT id,pack,network,phone,amount,provider,destination,trx,status,provider_ref,reviewed_by FROM gp_mobile_pack_orders WHERE status<>'checkout' ORDER BY CASE status WHEN 'processing' THEN 0 WHEN 'pending' THEN 1 ELSE 2 END,submitted DESC LIMIT 100").all()
  ]);
  return reply(200,{config:config.results,channels:numbers.results,orders:orders.results.map(({reviewed_by,...row})=>({...row,canReview:reviewed_by===reviewer||reviewer==='owner'}))});
 }
 const session='EXISTS(SELECT 1 FROM gp_sessions WHERE hash=? AND expires>?)';
 if(b.action==='ledger-mobile-pack-publish'){
  if(!mobilePacks.some(p=>p.id===b.pack)||typeof b.channel!=='string')return reply(400);
  if(!b.channel){
   await sql('DELETE FROM gp_mobile_pack_config WHERE pack=? AND '+session,b.pack,hash,now).run();
   return reply(200,{ok:true});
  }
  const result=await sql('INSERT INTO gp_mobile_pack_config(pack,channel) SELECT ?,id FROM ('+channels+') WHERE id=? AND '+session+' ON CONFLICT(pack) DO UPDATE SET channel=excluded.channel RETURNING pack',b.pack,b.channel,hash,now).first();
  return result?reply(200,{ok:true}):reply(409);
 }
 if(!validOrder(b.id)||!['claim','complete','reject'].includes(b.decision))return reply(400);
 const reference=typeof b.reference==='string'?b.reference.trim():'';
 if(b.decision!=='claim'&&!/^[A-Za-z0-9 .:_/-]{5,100}$/.test(reference))return reply(400,{code:'provider_reference_required'});
 const [next,previous]=b.decision==='claim'?['processing','pending']:b.decision==='complete'?['completed','processing']:['rejected','processing'];
 const row=await sql('UPDATE gp_mobile_pack_orders SET status=?,provider_ref=?,reviewed_by=? WHERE id=? AND status=? AND (status=? OR reviewed_by=? OR ?=?) AND '+session+' RETURNING id',next,reference||null,reviewer,b.id,previous,'pending',reviewer,reviewer,'owner',hash,now).first();
 return row?reply(200,{ok:true}):reply(409);
}
