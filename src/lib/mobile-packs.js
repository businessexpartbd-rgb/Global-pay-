import schema from '../../migrations/0034_mobile_pack_orders.sql?raw';
import catalogSchema from '../../migrations/0036_mobile_pack_catalog.sql?raw';

import {mobilePacks,rechargeNetworks as networks} from './mobile-pack-catalog.js';
import {notifyWalletUsers} from './wallet-push.js';
import {validateTrx,normalizeTrx} from './trx-validate.js';
import {ORDER_COUNTDOWN_MS} from './order-countdown.js';
import {ensureSmsSchema,getSmsSettings,recordTrxFailure,resetTrxFailure,checkCrossOrderDuplicate,receiverMatchesChannels} from './sms-verify.js';
const channelsSql="SELECT id,provider,destination,account_type FROM gp_wallet_channel_entries WHERE enabled=1 AND account_type IN ('personal','agent') AND destination<>'' ORDER BY CASE provider WHEN 'bkash' THEN 1 WHEN 'nagad' THEN 2 WHEN 'rocket' THEN 3 WHEN 'upay' THEN 4 ELSE 5 END, destination";
const channels="SELECT id,provider,destination,account_type FROM gp_wallet_channel_entries WHERE enabled=1 AND account_type IN ('personal','agent') AND destination<>''";
const validRef=value=>typeof value==='string'&&/^[A-Z0-9]{5,40}$/.test(value);
const validOrder=value=>typeof value==='string'&&/^[a-f0-9-]{36}$/.test(value);
const validPackId=value=>typeof value==='string'&&/^[a-z0-9-]{1,64}$/.test(value);
const clean=s=>typeof s==='string'?s.trim():'';
async function ensureSchema(db){
 if(!await db.prepare("SELECT name FROM sqlite_master WHERE type='trigger' AND name='gp_deposit_no_mobile_pack_replay'").first())
  await db.batch(schema.split('-- statement').map(x=>x.trim()).filter(Boolean).map(x=>db.prepare(x)));
 if(!await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='gp_mobile_pack_catalog'").first())
  await db.batch(catalogSchema.split('-- statement').map(x=>x.trim()).filter(Boolean).map(x=>db.prepare(x)));
 await ensureSmsSchema(db);
 try{
  const cols=await db.prepare('PRAGMA table_info(gp_mobile_pack_orders)').all();
  if((cols.results||[]).length>0 && !(cols.results||[]).some(c=>c.name==='countdown_ends_at')){
   await db.prepare('ALTER TABLE gp_mobile_pack_orders ADD COLUMN countdown_ends_at INTEGER').run();
  }
 }catch{}
}
const catalogCols='id,title,gb,days,price,network,logo,sort,enabled';
async function findPack(sql,id){
 if(!validPackId(id))return null;
 const row=await sql('SELECT '+catalogCols+' FROM gp_mobile_pack_catalog WHERE id=? AND deleted=0 AND enabled=1',id).first();
 if(row)return row;
 return null;
}
const logoOK=v=>v===''||(/^\/images\/[A-Za-z0-9_./-]{1,160}$/.test(v)&&!v.includes('..'));

export async function mobilePackCustomer({b,db,sql,uid,now,reply,limited,env=null,waitUntil=null}){
 if(await limited('mobile-pack:'+uid,60,60000))return reply(429);
 await ensureSchema(db);
 if(b.action==='wallet-mobile-packs'){
  const [packs,orders,gateways]=await Promise.all([
   sql('SELECT c.'+catalogCols.split(',').join(',c.')+' FROM gp_mobile_pack_catalog c JOIN gp_mobile_pack_config p ON p.pack=c.id JOIN ('+channels+') ch ON p.channel=ch.id WHERE c.deleted=0 AND c.enabled=1 ORDER BY c.sort,c.id').all(),
   sql('SELECT id,pack,network,phone,amount,provider,destination,account_type,submitted,countdown_ends_at,status,created,trx,sms_verified FROM gp_mobile_pack_orders WHERE uid=? ORDER BY created DESC LIMIT 30',uid).all(),
   sql(channelsSql).all()
  ]);
  const list=packs.results;
  return reply(200,{available:list.map(row=>row.id),packs:list,orders:orders.results,channels:gateways.results});
 }
 if(b.action==='wallet-mobile-pack-checkout'){
  if(!validPackId(b.pack)||!networks.includes(b.network)||typeof b.phone!=='string'||!/^01[3-9][0-9]{8}$/.test(b.phone))return reply(400);
  const pack=await findPack(sql,b.pack);
  if(!pack)return reply(409,{code:'pack_unavailable'});
  if(pack.network&&pack.network!==b.network)return reply(409,{code:'operator_mismatch'});
  const order=await sql("INSERT INTO gp_mobile_pack_orders(id,uid,pack,network,phone,amount,provider,destination,account_type,created) SELECT ?,?,?,?,?,?,c.provider,c.destination,c.account_type,? FROM gp_mobile_pack_config p JOIN ("+channels+") c ON p.channel=c.id WHERE p.pack=? ON CONFLICT(uid,pack,network,phone) WHERE status='checkout' DO NOTHING RETURNING *",crypto.randomUUID(),uid,pack.id,b.network,b.phone,pack.price*100,now,pack.id).first();
  // A still-open checkout keeps the price the customer was quoted only if the
  // admin has not changed it; refresh the amount from the live catalogue.
  if(!order)await sql("UPDATE gp_mobile_pack_orders SET amount=? WHERE uid=? AND pack=? AND network=? AND phone=? AND status='checkout'",pack.price*100,uid,pack.id,b.network,b.phone).run();
  const existing=order||await sql("SELECT * FROM gp_mobile_pack_orders WHERE uid=? AND pack=? AND network=? AND phone=? AND status='checkout'",uid,pack.id,b.network,b.phone).first();
  if(!existing)return reply(409,{code:'pack_unavailable'});
  const gateways=await sql(channelsSql).all();
  return reply(200,{order:existing,channels:gateways.results});
 }
 if(!validOrder(b.id)||typeof b.trx!=='string')return reply(400);
 const existing=await sql('SELECT id,pack,amount,provider,destination,account_type,status,trx,submitted,countdown_ends_at,sms_verified FROM gp_mobile_pack_orders WHERE id=? AND uid=?',b.id,uid).first();
 if(!existing)return reply(409);
 const trx=normalizeTrx(b.trx);
 if(existing.status!=='checkout'){
  if(existing.trx&&existing.trx===trx){
   return reply(200,{order:{id:existing.id,status:existing.status,submitted:existing.submitted,provider:existing.provider,destination:existing.destination,account_type:existing.account_type,sms_verified:Number(existing.sms_verified||0)},sms_verified:Boolean(existing.sms_verified)});
  }
  return reply(409);
 }
 try{
  // The customer may pay through any currently enabled admin gateway.
  let chosen=null;
  if(b.channel!==undefined&&b.channel!==null&&b.channel!==''){
   if(typeof b.channel!=='string'||!/^[A-Za-z0-9_-]{1,64}$/.test(b.channel))return reply(400,{code:'invalid_channel'});
   chosen=await sql('SELECT provider,destination,account_type FROM ('+channelsSql+') WHERE id=?',b.channel).first();
   if(!chosen)return reply(409,{code:'channel_unavailable'});
  }
  const effectiveProvider=chosen?chosen.provider:existing.provider;
  const check=validateTrx(trx,effectiveProvider);
  if(!check.ok){
   const strike=await recordTrxFailure({db,sql,env,uid,pack:existing.pack,now,waitUntil});
   return reply(400,{code:check.code,message_bn:check.message_bn,message_en:check.message_en,fail_count:strike.fail_count,warned:strike.warned});
  }
  const dup=await checkCrossOrderDuplicate({sql,trx,excludePackOrderId:existing.id});
  if(dup){
   const strike=await recordTrxFailure({db,sql,env,uid,pack:existing.pack,now,waitUntil});
   return reply(409,{code:'payment_used',fail_count:strike.fail_count,warned:strike.warned});
  }
  const [settings,smsRow,activeChannels]=await Promise.all([
   getSmsSettings(db),
   sql('SELECT id,amount,receiver FROM gp_sms_transactions WHERE is_test=0 AND provider=? AND trx=? AND used_order_id IS NULL LIMIT 1',effectiveProvider,trx).first(),
   sql(channelsSql).all(),
  ]);
  let smsVerified=0,smsTxId=null;
  if(smsRow){
   const channelDests=(activeChannels.results||[]).map(c=>c.destination);
   if(Number(smsRow.amount)!==Number(existing.amount)||!receiverMatchesChannels(smsRow.receiver,channelDests)){
    const strike=await recordTrxFailure({db,sql,env,uid,pack:existing.pack,now,waitUntil});
    return reply(409,{code:'amount_mismatch',fail_count:strike.fail_count,warned:strike.warned});
   }
   const claimed=await sql("UPDATE gp_sms_transactions SET used_order_type='mobile_pack',used_order_id=?,used_at=? WHERE id=? AND used_order_id IS NULL RETURNING id",existing.id,now,smsRow.id).first();
   if(!claimed){
    const strike=await recordTrxFailure({db,sql,env,uid,pack:existing.pack,now,waitUntil});
    return reply(409,{code:'payment_used',fail_count:strike.fail_count,warned:strike.warned});
   }
   smsVerified=1;
   smsTxId=smsRow.id;
  }
  // GB-51: Smart Layer 2 SMS matching — if no forwarded SMS is found in D1, submit cleanly as pending (sms_verified=0).
  const order=chosen
   ?await sql("UPDATE gp_mobile_pack_orders SET trx=?,submitted=?,countdown_ends_at=?,status='pending',sms_verified=?,sms_tx_id=?,provider=?,destination=?,account_type=? WHERE id=? AND uid=? AND status='checkout' RETURNING id,status,submitted,countdown_ends_at,provider,destination,account_type,sms_verified",trx,now,now+ORDER_COUNTDOWN_MS,smsVerified,smsTxId,chosen.provider,chosen.destination,chosen.account_type,b.id,uid).first()
   :await sql("UPDATE gp_mobile_pack_orders SET trx=?,submitted=?,countdown_ends_at=?,status='pending',sms_verified=?,sms_tx_id=? WHERE id=? AND uid=? AND status='checkout' RETURNING id,status,submitted,countdown_ends_at,provider,destination,account_type,sms_verified",trx,now,now+ORDER_COUNTDOWN_MS,smsVerified,smsTxId,b.id,uid).first();
  if(!order){
   if(smsTxId)await sql('UPDATE gp_sms_transactions SET used_order_type=NULL,used_order_id=NULL,used_at=NULL WHERE id=? AND used_order_id=?',smsTxId,existing.id).run().catch(()=>{});
   return reply(409);
  }
  await resetTrxFailure(sql,uid,existing.pack);
  return reply(200,{order,sms_verified:Boolean(smsVerified)});
 }catch(e){
  if(/mobile_pack_payment_used|UNIQUE constraint/.test(String(e))){
   const strike=await recordTrxFailure({db,sql,env,uid,pack:existing.pack,now,waitUntil});
   return reply(409,{code:'payment_used',fail_count:strike.fail_count,warned:strike.warned});
  }
  throw e;
 }
}
export async function mobilePackAdmin({b,db,sql,now,reply,hash,adminId,env,waitUntil}){
 await ensureSchema(db);
 const reviewer=adminId==null?'owner':'admin:'+adminId;
 if(b.action==='ledger-mobile-packs'){
  const [config,numbers,orders,catalog]=await Promise.all([
   sql('SELECT * FROM gp_mobile_pack_config').all(),
   sql(channels+' ORDER BY provider,destination').all(),
   sql("SELECT o.id,o.uid,o.pack,o.network,o.phone,o.amount,o.provider,o.destination,o.account_type,o.trx,o.status,o.provider_ref,o.submitted,o.countdown_ends_at,o.reviewed_by,coalesce(o.sms_verified,0) AS sms_verified,coalesce(c.title,'') AS title,c.gb,c.days FROM gp_mobile_pack_orders o LEFT JOIN gp_mobile_pack_catalog c ON c.id=o.pack WHERE o.status<>'checkout' ORDER BY CASE o.status WHEN 'processing' THEN 0 WHEN 'pending' THEN 1 ELSE 2 END,o.submitted DESC LIMIT 100").all(),
   sql('SELECT '+catalogCols+',deleted FROM gp_mobile_pack_catalog WHERE deleted=0 ORDER BY sort,id').all()
  ]);
  return reply(200,{config:config.results,channels:numbers.results,catalog:catalog.results,orders:orders.results.map(({reviewed_by,...row})=>({...row,canReview:reviewed_by===reviewer||reviewer==='owner'}))});
 }
 const session='EXISTS(SELECT 1 FROM gp_sessions WHERE hash=? AND expires>?)';
 if(b.action==='ledger-mobile-pack-save'){
  const id=clean(b.id),title=clean(b.title).slice(0,60),network=clean(b.network),logo=clean(b.logo);
  const gb=Number(b.gb),days=Number(b.days),price=Number(b.price),sort=b.sort===undefined||b.sort===''?0:Number(b.sort);
  if(id&&!validPackId(id))return reply(400);
  if(!Number.isInteger(gb)||gb<0||gb>100000||!Number.isInteger(days)||days<1||days>3650||!Number.isInteger(price)||price<1||price>1000000||!Number.isInteger(sort)||sort<-1000||sort>10000)return reply(400,{code:'invalid_pack'});
  if(!['',...networks].includes(network)||!logoOK(logo)||/[\x00-\x1f\x7f]/.test(title))return reply(400,{code:'invalid_pack'});
  const enabled=b.enabled===false||b.enabled===0?0:1;
  if(id){
   const row=await sql('UPDATE gp_mobile_pack_catalog SET title=?,gb=?,days=?,price=?,network=?,logo=?,sort=?,enabled=?,updated=? WHERE id=? AND deleted=0 AND '+session+' RETURNING id',title,gb,days,price,network,logo,sort,enabled,now,id,hash,now).first();
   return row?reply(200,{ok:true,id}):reply(404);
  }
  const newId='pack-'+crypto.randomUUID().slice(0,12);
  const next=await sql('SELECT coalesce(max(sort),0)+1 AS s FROM gp_mobile_pack_catalog').first();
  const row=await sql('INSERT INTO gp_mobile_pack_catalog(id,title,gb,days,price,network,logo,sort,enabled,updated) SELECT ?,?,?,?,?,?,?,?,?,? WHERE '+session+' RETURNING id',newId,title,gb,days,price,network,logo,sort||Number(next?.s||0),enabled,now,hash,now).first();
  return row?reply(200,{ok:true,id:newId}):reply(401);
 }
 if(b.action==='ledger-mobile-pack-delete'){
  if(!validPackId(b.id))return reply(400);
  const row=await sql('UPDATE gp_mobile_pack_catalog SET deleted=1,enabled=0,updated=? WHERE id=? AND deleted=0 AND '+session+' RETURNING id',now,b.id,hash,now).first();
  if(!row)return reply(404);
  await sql('DELETE FROM gp_mobile_pack_config WHERE pack=?',b.id).run();
  return reply(200,{ok:true});
 }
 if(b.action==='ledger-mobile-pack-publish'){
  if(!validPackId(b.pack)||typeof b.channel!=='string')return reply(400);
  if(!b.channel){
   await sql('DELETE FROM gp_mobile_pack_config WHERE pack=? AND '+session,b.pack,hash,now).run();
   return reply(200,{ok:true});
  }
  if(!await sql('SELECT id FROM gp_mobile_pack_catalog WHERE id=? AND deleted=0',b.pack).first())return reply(404);
  const result=await sql('INSERT INTO gp_mobile_pack_config(pack,channel) SELECT ?,id FROM ('+channels+') WHERE id=? AND '+session+' ON CONFLICT(pack) DO UPDATE SET channel=excluded.channel RETURNING pack',b.pack,b.channel,hash,now).first();
  return result?reply(200,{ok:true}):reply(409);
 }
 if(!validOrder(b.id)||!['claim','complete','reject'].includes(b.decision))return reply(400);
 const isDirect=b.direct===true&&(b.decision==='complete'||b.decision==='reject');
 let reference=typeof b.reference==='string'?b.reference.trim():'';
 if(isDirect&&!reference)reference=b.decision==='complete'?'ADMIN-APPROVED':'ADMIN-REJECTED';
 if(b.decision!=='claim'&&!/^[A-Za-z0-9 .:_/-]{5,100}$/.test(reference))return reply(400,{code:'provider_reference_required'});
 const [next,previous]=b.decision==='claim'?['processing','pending']:b.decision==='complete'?['completed','processing']:['rejected','processing'];
 const row=isDirect
   ? await sql("UPDATE gp_mobile_pack_orders SET status=?,provider_ref=?,reviewed_by=? WHERE id=? AND status IN ('pending','processing') AND (status='pending' OR reviewed_by=? OR ?=?) AND "+session+' RETURNING id,uid,pack,network,phone,amount',next,reference||null,reviewer,b.id,reviewer,reviewer,'owner',hash,now).first()
   : await sql('UPDATE gp_mobile_pack_orders SET status=?,provider_ref=?,reviewed_by=? WHERE id=? AND status=? AND (status=? OR reviewed_by=? OR ?=?) AND '+session+' RETURNING id,uid,pack,network,phone,amount',next,reference||null,reviewer,b.id,previous,'pending',reviewer,reviewer,'owner',hash,now).first();
 if(!row)return reply(409);
 if(b.decision!=='claim'){
  // Notify the customer's wallet Offers/Mobile section; never blocks the review.
  const job=(async()=>{
   const cat=await sql('SELECT title,gb,days FROM gp_mobile_pack_catalog WHERE id=?',row.pack).first().catch(()=>null);
   const name=cat?(cat.title||(cat.gb?cat.gb+' জিবি':'আনলিমিটেড')+' · '+cat.days+' দিন'):row.pack;
   const done=b.decision==='complete';
   const id=crypto.randomUUID();
   await sql('INSERT INTO gp_wallet_notifications(id,uid,section,title,summary,details,category,cta_label,cta_url,created,delivered,read_at) VALUES(?,?,?,?,?,?,?,?,?,?,0,0)',
    id,row.uid,'mobile',
    done?'অভিনন্দন! ইন্টারনেট প্যাক চালু হয়েছে':'ইন্টারনেট প্যাক অর্ডার বাতিল',
    name+' · '+row.phone,
    done?'অভিনন্দন! আপনার ৳'+(Number(row.amount||0)/100).toFixed(2)+' ইন্টারনেট প্যাক ('+name+' · নম্বর: '+row.phone+') সফলভাবে চালু হয়েছে। রেফারেন্স: '+reference:'আপনার '+name+' প্যাক ('+row.phone+') অর্ডারটি বাতিল করা হয়েছে। বিস্তারিত জানতে সাপোর্টে যোগাযোগ করুন। রেফারেন্স: '+reference,
    'মোবাইল প্যাক','','',now).run();
   if(done){const congrats='অভিনন্দন! আপনার ৳'+(Number(row.amount||0)/100).toFixed(2)+' ইন্টারনেট প্যাক ('+name+' · নম্বর: '+row.phone+') সফলভাবে চালু হয়েছে।';await sql('INSERT INTO gp_wallet_messages(id,uid,message,created) VALUES(?,?,?,?)',crypto.randomUUID(),row.uid,congrats,now).run().catch(()=>{});}
   if(env)await notifyWalletUsers(env,db,[row.uid],now);
  })().catch(()=>console.error('Mobile pack customer notification unavailable'));
  if(typeof waitUntil==='function')waitUntil(job);else await job;
 }
 return reply(200,{ok:true});
}
