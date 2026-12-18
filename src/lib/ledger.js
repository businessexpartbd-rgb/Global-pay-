import {billCustomer,billAdmin} from './bill-pay.js';
import {manualCustomer,manualAdmin} from './manual-credit.js';
import {customerBank,adminBank} from "./bank-wallet.js";
import {customerDashboard,ownerBanners} from "./wallet-dashboard.js";
import { validateTurnstile, protectedAction } from "./wallet-turnstile.js";
import { walletAuth } from "./wallet-auth.js";
// All monetary state transitions occur in SQLite triggers in the same statement.
// No mutable client-side balances and no external transfer API.
const channels = ['bkash','nagad','rocket'];
const networks = ['gp','robi','airtel','banglalink','teletalk'];
const uuid = v => typeof v === 'string' && /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(v);
const phone = (v, provider) => typeof v === 'string' && (provider==='rocket' ? /^01[3-9][0-9]{8,9}$/ : /^01[3-9][0-9]{8}$/).test(v);
const ref = v => typeof v === 'string' && /^[A-Za-z0-9 .:_/-]{4,100}$/.test(v);
const amountOK = n => Number.isSafeInteger(n) && n>=100 && n<=10000000;
const accountTypes=['personal','agent'];
const passwordOK = p => typeof p==='string' && p.length>=8 && p.length<=128;
const sessionCookie = '__Host-gp-wallet';
const lifetime = 30 * 86400;
const mode = env => env.GP_WALLET_MODE === 'manual';
export async function customerLedger(c) {
 const {b,env,sql,db,cookies,now,reply,digest,random,verifier,equal,limited,ip,push}=c;
 const a=b.action;
 if (await limited('wallet:'+ip, 90,60000)) return reply(429);
 if (!mode(env)) return reply(503,{code:'not_enabled'});
 if(protectedAction(a)){
   const check=await validateTurnstile(env,c.request,a,b.turnstileToken);
   if(check)return reply(check.status,{code:check.code});
 }
 const token=await digest(cookies.get(sessionCookie)?.value||'');
 const user=await sql('SELECT uid FROM gp_wallet_sessions WHERE hash=? AND expires>?',token,now).first();
 const setCookie=(value)=>cookies.set(sessionCookie,value,{secure:true,httpOnly:true,sameSite:'lax',path:'/',maxAge:value?lifetime:0});
 if(a==='wallet-register')return reply(410,{code:'phone_required'});
 if(a!=='wallet-login' && (a.startsWith('wallet-otp-') || a.startsWith('wallet-passkey-') || ['wallet-signup','wallet-phone-login','wallet-profile','wallet-easy-signup','wallet-recover-start','wallet-recover-reset','wallet-recovery-email'].includes(a)))return walletAuth({...c,user,token});
 if(a==='wallet-login'){
   if(await limited('wallet-auth:'+ip,5,900000)||await limited('wallet-auth-all',100,900000))return reply(429);
   if(!uuid(b.id)||!passwordOK(b.password))return reply(400);
   const row=await sql('SELECT * FROM gp_wallet_users WHERE id=?',b.id).first();
   const actual=await verifier(b.password,'wallet-v1',row?.salt||'wallet-invalid');
   if(!row||!equal(actual,row.verifier))return reply(401);
   const key=random(),id=row.id;
   await db.batch([sql('DELETE FROM gp_wallet_sessions WHERE hash=? OR expires<=?',token,now),sql('INSERT INTO gp_wallet_sessions VALUES(?,?,?)',await digest(key),id,now+lifetime*1000)]);
   setCookie(key);return reply(200,{id});
 }
 if(!user)return reply(401);
 const uid=user.uid;
 if(['wallet-customization','wallet-display-save','wallet-banners','wallet-history'].includes(a)){
   if(a==='wallet-display-save'&&await limited('wallet-display:'+uid,30,600000))return reply(429);
   return customerDashboard({...c,uid,token});
 }
 if(a==='wallet-logout'||a==='wallet-revoke'){
   await (a==='wallet-revoke'?sql('DELETE FROM gp_wallet_sessions WHERE uid=?',uid):sql('DELETE FROM gp_wallet_sessions WHERE hash=?',token)).run();
   setCookie('');return reply(200);
 }
 if(a==='wallet-recipient'){
   if(!uuid(b.destination)||b.destination===uid)return reply(400,{code:'invalid_recipient'});
   if(await limited('wallet-recipient:'+uid,30,60000))return reply(429);
   const recipient=await sql('SELECT uid AS id,name,phone_verified FROM gp_wallet_profiles WHERE uid=?',b.destination).first();
   return recipient?reply(200,{recipient:{id:recipient.id,name:recipient.name,phoneVerified:!!recipient.phone_verified}}):reply(404,{code:'unknown_recipient'});
 }
 if(a==='wallet-receipt'){
   if(!uuid(b.id))return reply(400);
   const row=await sql("SELECT id,kind,provider,destination,amount,status,created,destination_type FROM gp_wallet_order_state WHERE id=? AND (uid=? OR (kind='internal' AND destination=?))",b.id,uid,uid).first();
   return row?reply(200,{receipt:row}):reply(404);
 }
 if(a==='wallet-loan-eligibility'){
   // Count only completed wallet transactions; no pending or rejected requests.
   const row=await sql("SELECT COUNT(*) AS count, COALESCE(SUM(amount),0) AS volume FROM gp_wallet_order_state WHERE uid=? AND status='completed' AND kind IN ('internal','external','recharge')",uid).first();
   const count=Number(row?.count||0),volume=Number(row?.volume||0);
   const eligible=count>=3&&volume>=1000000;
   const limit=eligible?Math.floor(volume/5):0;
   return reply(200,{count,volume,eligible,limit,termMonths:3,ratePercent:20,disbursementEnabled:false});
 }
 if(['wallet-bank-rates','wallet-bank-history','wallet-bank-submit'].includes(a))return customerBank({b,sql,uid,now,reply,limited});
 if(a==='wallet-international-banks'){
   const rows=await sql("SELECT id,country,bank_name,beneficiary,account_number,iban,swift,branch,instructions,logo_url,currency FROM gp_wallet_international_banks WHERE enabled=1 ORDER BY country,bank_name").all();
   return reply(200,{banks:rows.results,automaticCredit:false});
 }
 if(['wallet-bill-catalog','wallet-bill-submit'].includes(a))return billCustomer({b,sql,uid,now,reply});
 if(a==='wallet-referral-code'){
  let row=await sql('SELECT code FROM gp_wallet_referrals WHERE uid=?',uid).first();
  if(!row){
   const code=Array.from(crypto.getRandomValues(new Uint8Array(6)),x=>x.toString(16).padStart(2,'0')).join('').toUpperCase();
   await sql('INSERT INTO gp_wallet_referrals(uid,code,created) VALUES(?,?,?) ON CONFLICT(uid) DO NOTHING',uid,code,now).run();
   row=await sql('SELECT code FROM gp_wallet_referrals WHERE uid=?',uid).first();
  }
  const [cntRow,rewardRow,listRows]=await db.batch([
   sql('SELECT count(*) AS n FROM gp_referral_signups WHERE referrer_uid=?',uid),
   sql("SELECT coalesce(sum(CASE WHEN status='approved' THEN amount ELSE 0 END),0) AS approved,coalesce(sum(CASE WHEN status='pending' THEN amount ELSE 0 END),0) AS pending FROM gp_referral_rewards WHERE referrer_uid=?",uid),
   sql(`SELECT s.created, coalesce(d.display_name,p.name,'Wallet user') AS name, substr(coalesce(p.phone,''),-4) AS phone_last4
     FROM gp_referral_signups s
     LEFT JOIN gp_wallet_display d ON d.uid=s.referred_uid
     LEFT JOIN gp_wallet_profiles p ON p.uid=s.referred_uid
     WHERE s.referrer_uid=? ORDER BY s.created DESC LIMIT 20`,uid),
  ]);
  return reply(200,{
   code:row.code,
   link:'https://wallet.globalpay.agency/?ref='+row.code,
   referredCount:cntRow.results[0]?.n||0,
   commissionApproved:rewardRow.results[0]?.approved||0,
   commissionPending:rewardRow.results[0]?.pending||0,
   referrals:listRows.results||[],
  });
 }
 if(a==='wallet-manual-history')return manualCustomer({b,sql,uid,reply});
 if(a==='wallet-state'){
   const [balance,reserved,orders,incoming,providers]=await db.batch([
     sql('SELECT coalesce((SELECT balance FROM gp_wallet_balances WHERE account=?),0) AS amount','user:'+uid),
     sql("SELECT coalesce(sum(amount),0) AS amount FROM gp_wallet_order_state WHERE uid=? AND status IN ('pending','processing') AND kind IN ('external','recharge')",uid),
     sql('SELECT id,kind,provider,destination,amount,status,created FROM gp_wallet_order_state WHERE uid=? ORDER BY seq DESC LIMIT 50',uid),
     sql("SELECT o.id,o.amount,o.created FROM gp_wallet_orders o WHERE kind='internal' AND destination=? ORDER BY seq DESC LIMIT 50",uid),
     sql("SELECT provider,destination,account_type FROM gp_wallet_channels WHERE enabled=1 AND account_type IN ('personal','agent') ORDER BY provider")
   ]);
   return reply(200,{id:uid,balance:balance.results[0].amount,reserved:reserved.results[0].amount,orders:orders.results,incoming:incoming.results,providers:providers.results});
 }
 if(a!=='wallet-order')return reply(400);
 const {kind,provider,destination,amount,nonce}=b;
 const destination_type=kind==='deposit'?b.accountType:'';
 const sender=b.sender??'',trx=typeof b.trx==='string'?b.trx.trim().toUpperCase():'',plan=b.plan??'';
 if(!amountOK(amount)||!uuid(nonce))return reply(400);
 if(kind==='deposit'){
   if(!accountTypes.includes(destination_type)||!channels.includes(provider)||!phone(destination,provider)||!phone(sender,provider)||!/^[A-Z0-9]{5,40}$/.test(trx)||plan!=='')return reply(400);
 }else if(kind==='internal'){
   if(provider!=='globalpay'||!uuid(destination)||destination===uid||sender||trx||plan||b.confirmed!==true||!passwordOK(b.password)||typeof b.recipientName!=='string')return reply(400,{code:'confirmation_required'});
   if(await limited('wallet-transfer-auth:'+uid,20,300000)||await limited('wallet-transfer-ip:'+ip,40,300000))return reply(429);
   const receiver=await sql('SELECT name FROM gp_wallet_profiles WHERE uid=?',destination).first();
   if(!receiver||receiver.name!==b.recipientName)return reply(409,{code:'recipient_changed'});
   const senderAccount=await sql('SELECT salt,verifier FROM gp_wallet_users WHERE id=?',uid).first();
   if(!senderAccount||!equal(await verifier(b.password,'wallet-v1',senderAccount.salt),senderAccount.verifier))return reply(403,{code:'wrong_password'});
 }else if(kind==='external'){
   if(!channels.includes(provider)||!phone(destination,provider)||sender||trx||plan)return reply(400);
 }else if(kind==='recharge'){
   if(!networks.includes(provider)||!phone(destination)||!['prepaid','postpaid'].includes(plan)||sender||trx)return reply(400);
 }else return reply(400);
 const sameOrder=row=>row&&Object.entries({kind,provider,destination,sender,trx,plan,amount,destination_type}).every(([k,v])=>row[k]===v);
 const result=row=>reply(200,{id:row.id,status:row.status,receipt:{id:row.id,kind:row.kind,provider:row.provider,destination:row.destination,amount:row.amount,status:row.status,created:row.created,destination_type:row.destination_type}});
 // A confirmed retry returns its immutable order even if a provider was changed later.
 const previous=await sql('SELECT * FROM gp_wallet_order_state WHERE uid=? AND nonce=?',uid,nonce).first();
 if(previous)return sameOrder(previous)?result(previous):reply(409,{code:'conflict'});
 const id=crypto.randomUUID();
 try {
   const inserted=await sql(`INSERT INTO gp_wallet_orders(id,uid,nonce,created,kind,provider,destination,sender,trx,plan,amount,destination_type)
    SELECT ?,?,?,?,?,?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM gp_wallet_sessions WHERE hash=? AND uid=? AND expires>?)
    ON CONFLICT(uid,nonce) DO NOTHING RETURNING id`,id,uid,nonce,now,kind,provider,destination,sender,trx,plan,amount,destination_type,token,uid,now).first();
   const row=await sql('SELECT * FROM gp_wallet_order_state WHERE uid=? AND nonce=?',uid,nonce).first();
   if(!sameOrder(row))return reply(409,{code:'conflict'});
   if(inserted)await push();
   return result(row);
 }catch(e){return ledgerError(e,reply)}
}
function ledgerError(e,reply){
 const error=String(e);
 if(/insufficient_balance/.test(error))return reply(409,{code:'insufficient_balance'});
 if(/unknown_recipient|channel_changed|invalid_transition|UNIQUE constraint/.test(error))return reply(409,{code:'conflict'});
 throw e;
}
export async function ownerLedger({b,env,sql,db,now,reply,hash,limited}){
 if(!mode(env))return reply(503,{code:'not_enabled'});
 if(await limited('wallet-owner:'+hash,120,60000))return reply(429);
 const a=b.action;
 if(['ledger-bill-list','ledger-bill-biller','ledger-bill-review'].includes(a))return billAdmin({b,sql,now,reply,hash,limited});
 if(['ledger-manual-list','ledger-manual-create','ledger-manual-review','ledger-manual-message','ledger-manual-balance'].includes(a))return manualAdmin({b,sql,now,reply,hash,limited});
 if(['ledger-bank-rates','ledger-bank-rate-save','ledger-bank-receipts','ledger-bank-review'].includes(a))return adminBank({b,sql,now,reply,hash,limited});
 const auth='EXISTS(SELECT 1 FROM gp_sessions WHERE hash=? AND expires>?)';
 if(['ledger-banners','ledger-banner-save','ledger-banner-delete'].includes(a))return ownerBanners({b,sql,hash,now,reply});
 if(a==='ledger-bank-list'){
   const rows=await sql("SELECT * FROM gp_wallet_international_banks ORDER BY country,bank_name").all();
   return reply(200,{banks:rows.results});
 }
 if(a==='ledger-bank-save'){
   const countries={MY:'MYR',SA:'SAR',AE:'AED',OM:'OMR',QA:'QAR',KW:'KWD'};
   const str=(v,min,max)=>typeof v==='string'&&v.trim().length>=min&&v.trim().length<=max;
   const valid=str(b.id,1,64)&&/^[a-zA-Z0-9_-]+$/.test(b.id)&&countries[b.country]===b.currency&&str(b.bankName,2,100)&&str(b.beneficiary,2,150)&&str(b.accountNumber,4,80)&&/^[A-Za-z0-9 -]+$/.test(b.accountNumber)&&typeof b.swift==='string'&&/^[A-Za-z]{6}[A-Za-z0-9]{2}([A-Za-z0-9]{3})?$/.test(b.swift)&&['iban','branch','instructions','logoUrl'].every(k=>typeof b[k]==='string'&&b[k].length<=(k==='instructions'?500:250))&&(!b.logoUrl||/^https:\/\/[^\s]+$/i.test(b.logoUrl))&&typeof b.enabled==='boolean';
   if(!valid)return reply(400,{code:'invalid_bank_details'});
   const row=await sql(`INSERT INTO gp_wallet_international_banks(id,country,bank_name,beneficiary,account_number,iban,swift,branch,instructions,logo_url,currency,enabled,updated)
    SELECT ?,?,?,?,?,?,?,?,?,?,?,?,? WHERE ${auth}
    ON CONFLICT(id) DO UPDATE SET country=excluded.country,bank_name=excluded.bank_name,beneficiary=excluded.beneficiary,account_number=excluded.account_number,iban=excluded.iban,swift=excluded.swift,branch=excluded.branch,instructions=excluded.instructions,logo_url=excluded.logo_url,currency=excluded.currency,enabled=excluded.enabled,updated=excluded.updated RETURNING id`,b.id,b.country,b.bankName.trim(),b.beneficiary.trim(),b.accountNumber.trim(),b.iban.trim(),b.swift.toUpperCase(),b.branch.trim(),b.instructions.trim(),b.logoUrl.trim(),b.currency,b.enabled?1:0,now,hash,now).first();
   return reply(row?200:401);
 }
 if(a==='ledger-list'){
   const before=Number.isSafeInteger(b.before)?b.before:Number.MAX_SAFE_INTEGER;
   const [orders,providers,audit]=await db.batch([
      sql("SELECT s.*, (SELECT reference FROM gp_wallet_actions WHERE order_id=s.id ORDER BY seq DESC LIMIT 1) AS review_ref FROM gp_wallet_order_state s WHERE seq<? ORDER BY seq DESC LIMIT 50",before),
      sql('SELECT * FROM gp_wallet_channels ORDER BY provider'),
      sql('SELECT * FROM gp_wallet_audit ORDER BY seq DESC LIMIT 50')
   ]);
   return reply(200,{orders:orders.results,providers:providers.results,audit:audit.results});
 }
 if(a==='ledger-channel'){
   if(!channels.includes(b.provider)||!phone(b.destination,b.provider)||typeof b.enabled!=='boolean'||!accountTypes.includes(b.accountType))return reply(400);
   const r=await sql(`INSERT INTO gp_wallet_channels(provider,destination,enabled,changed,account_type) SELECT ?,?,?,?,? WHERE ${auth}
     ON CONFLICT(provider) DO UPDATE SET destination=excluded.destination,enabled=excluded.enabled,changed=excluded.changed,account_type=excluded.account_type RETURNING provider`,
     b.provider,b.destination,b.enabled?1:0,now,b.accountType,hash,now).first();
   return reply(r?200:401);
 }
 if(a!=='ledger-action'||!uuid(b.id)||!['approve','reject','claim','settle','refund'].includes(b.decision)||!ref(b.reference))return reply(400);
 if(!amountOK(b.amount)||b.confirmed!==true)return reply(400);
 const reference=b.reference.trim().toUpperCase();
 try{
   const r=await sql(`INSERT INTO gp_wallet_actions(order_id,action,reference,actor,created)
     SELECT id,?,?,?,? FROM gp_wallet_orders WHERE id=? AND amount=? AND (?<>'approve' OR trx=?) AND ${auth}
     RETURNING seq`,b.decision,reference,'owner',now,b.id,b.amount,b.decision,reference,hash,now).first();
   return reply(r?200:409);
 }catch(e){return ledgerError(e,reply)}
}
