import { adminRejectNotices, walletRejectNotices, saveRejectNotice, rejectionOf } from './reject-notices.js';
import { validateTrx } from './trx-validate.js';
import { ensureSmsSchema, smsVerifyAdmin, checkCrossOrderDuplicate, getSmsSettings, receiverMatchesChannels } from './sms-verify.js';
import { notifyWalletUsers } from './wallet-push.js';
import { ORDER_COUNTDOWN_MS, RECHARGE_COUNTDOWN_MS } from './order-countdown.js';
import { homeBannerAdmin, listEnabledHomeBanners } from './home-banners.js';
import { walletTermsAdmin } from './wallet-terms.js';
import {mobilePackCustomer,mobilePackAdmin} from './mobile-packs.js';
import {billCustomer,billAdmin} from './bill-pay.js';
import mfsChannelMigration from '../../migrations/0026_multi_mfs_channels.sql?raw';
import {customerSupport,adminSupport} from './support-tickets.js';
import {manualCustomer,manualAdmin} from './manual-credit.js';
import {walletPushCustomer,offerPushAdmin,ensureWalletPushSchema} from './wallet-offers-push.js';
import {customerBank,adminBank} from "./bank-wallet.js";
import {customerDashboard,ownerBanners,validImage} from "./wallet-dashboard.js";
import {BANK_CURRENCIES,isValidLogoKey,matchBankLogoKey} from "./bank-logos.js";
import { validateTurnstile, protectedAction } from "./wallet-turnstile.js";
import { walletAuth, checkCredential, verifyTransactionPin, PIN_LOCK_MS } from "./wallet-auth.js";
// All monetary state transitions occur in SQLite triggers in the same statement.
// No mutable client-side balances and no external transfer API.
const channels = ['bkash','nagad','rocket','upay'];
const CHANNEL_ORDER_SQL = "CASE provider WHEN 'bkash' THEN 1 WHEN 'nagad' THEN 2 WHEN 'rocket' THEN 3 WHEN 'upay' THEN 4 ELSE 5 END, changed DESC";
let orderCountdownReady = false;
async function ensureOrderCountdownSchema(db){
 if(orderCountdownReady)return;
 try{
  const cols=await db.prepare("PRAGMA table_info(gp_wallet_orders)").all();
  const names=new Set((cols.results||[]).map(c=>c.name));
  if(names.size>0 && !names.has('countdown_ends_at')){
   await db.prepare("ALTER TABLE gp_wallet_orders ADD COLUMN countdown_ends_at INTEGER").run();
   await db.prepare("DROP VIEW IF EXISTS gp_wallet_order_state").run();
   await db.prepare("CREATE VIEW gp_wallet_order_state AS SELECT o.*, CASE WHEN o.kind='internal' THEN 'completed' WHEN a.action='approve' OR a.action='settle' THEN 'completed' WHEN a.action='reject' THEN 'rejected' WHEN a.action='refund' THEN 'refunded' WHEN a.action='claim' THEN 'processing' ELSE 'pending' END AS status FROM gp_wallet_orders o LEFT JOIN gp_wallet_actions a ON a.seq=(SELECT max(seq) FROM gp_wallet_actions WHERE order_id=o.id)").run();
  }
  orderCountdownReady=true;
 }catch{}
}
async function ensureMfsChannelSchema(db){
 const ready=await db.prepare("SELECT version FROM gp_wallet_channel_upgrade WHERE version=1").first().catch(()=>null);
 if(ready)return;
 const statements=mfsChannelMigration.split('-- statement').map(p=>p.trim()).filter(Boolean);
 try{await db.batch(statements.map(part=>db.prepare(part)));}
 catch(error){
  const upgraded=await db.prepare("SELECT version FROM gp_wallet_channel_upgrade WHERE version=1").first().catch(()=>null);
  if(!upgraded)throw error; // Another authorized request may have completed the same atomic upgrade.
 }
}
const PROVIDER_LABELS = { bkash: 'বিকাশ (bKash)', nagad: 'নগদ (Nagad)', rocket: 'রকেট (Rocket)', upay: 'উপায় (Upay)' };
const networks = ['gp','robi','airtel','banglalink','teletalk'];
const uuid = v => typeof v === 'string' && /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(v);
const phone = (v, provider) => typeof v === 'string' && (provider==='rocket' ? /^01[3-9][0-9]{8,9}$/ : /^01[3-9][0-9]{8}$/).test(v);
const mfsNumber = (v, provider) => phone(v, provider) || (provider==='nagad' && typeof v==='string' && /^[0-9]{16}$/.test(v));
const depositDestination = mfsNumber;
const ref = v => typeof v === 'string' && /^[A-Za-z0-9 .:_/-]{4,100}$/.test(v);
const amountOK = n => Number.isSafeInteger(n) && n>=100 && n<=10000000;
const accountTypes=['personal','agent'];
const payoutTypes=['personal','merchant','agent'];
const sessionCookie = '__Host-gp-wallet';
const lifetime = 30 * 86400;
const mode = env => env.GP_WALLET_MODE === 'manual';
export const CASHOUT_FEE_RATE = 0.005; // 0.5% real server-enforced Cash Out fee
export const calcCashoutFee = amount => Math.round(amount * CASHOUT_FEE_RATE);
function maskPhone(p){
 if(!p||typeof p!=='string')return '';
 const clean=p.replace(/^\+88/,'');
 return clean.length>=7?clean.slice(0,3)+'••••'+clean.slice(-3):clean;
}
export async function customerLedger(c) {
 const {b,env,sql,db,cookies,now,reply,digest,random,limited,push,waitUntil=null}=c;
 const a=b.action;
 if (!mode(env)) return reply(503,{code:'not_enabled'});
 // Enforce Cloudflare Turnstile on auth AND every transaction action.
 if(protectedAction(a)){
   const check=await validateTurnstile(env,c.request,a,b.turnstileToken);
   if(check)return reply(check.status,{code:check.code});
 }
 const token=await digest(cookies.get(sessionCookie)?.value||'');
 const user=await sql('SELECT s.uid,s.pin_unlocked_at,u.pin_is_six_digit FROM gp_wallet_sessions s JOIN gp_wallet_users u ON u.id=s.uid WHERE s.hash=? AND s.expires>?',token,now).first();
 const setCookie=(value)=>cookies.set(sessionCookie,value,{secure:true,httpOnly:true,sameSite:'lax',path:'/',maxAge:value?lifetime:0});
 if(a==='wallet-register')return reply(410,{code:'phone_required'});
 // Unauthenticated or PIN-lock-exempt auth/passkey actions
 if(a!=='wallet-login' && (a.startsWith('wallet-otp-') || a.startsWith('wallet-passkey-') || ['wallet-signup','wallet-phone-login','wallet-easy-signup','wallet-recover-start','wallet-recover-reset','wallet-pin-unlock','wallet-pin-lock'].includes(a)))return walletAuth({...c,user,token});
 if(a==='wallet-login'){
   if(!uuid(b.id)||typeof b.password!=='string'||!b.password)return reply(400);
   if(await limited('wallet-auth-id:'+b.id,25,900000))return reply(429);
   const check=await checkCredential(c,b.id,b.password);
   if(!check.ok)return reply(401);
   const key=random(),id=check.row.id;
   await db.batch([sql('DELETE FROM gp_wallet_sessions WHERE hash=? OR expires<=?',token,now),sql('INSERT INTO gp_wallet_sessions(hash,uid,expires,pin_unlocked_at) VALUES(?,?,?,?)',await digest(key),id,now+lifetime*1000,now)]);
   setCookie(key);return reply(200,{id,pinIsSixDigit:Boolean(check.row.pin_is_six_digit)});
 }
 if(!user)return reply(401);
 if(a==='wallet-reject-notices')return walletRejectNotices({db,sql,uid:user.uid,reply});
 const uid=user.uid;
 if(a==='wallet-logout'||a==='wallet-revoke'){
   await (a==='wallet-revoke'?sql('DELETE FROM gp_wallet_sessions WHERE uid=?',uid):sql('DELETE FROM gp_wallet_sessions WHERE hash=?',token)).run();
   setCookie('');return reply(200);
 }
 // Web Push key/subscription/pending checks work even when PIN-locked so minimized/offline
 // devices always receive OS push notifications. Never touches money or extends PIN lease.
 if(['wallet-push-key','wallet-push-subscribe','wallet-push-unsubscribe','wallet-push-pending','wallet-push-delivered'].includes(a)){
   return walletPushCustomer({b,env,db,sql,uid,now,reply,limited});
 }
 // bKash-style 5-minute server-side PIN lock enforcement (keeps session logged in, never logs out)
 if(now - Number(user.pin_unlocked_at||0) > PIN_LOCK_MS){
   const [prof,disp,pk]=await db.batch([
     sql('SELECT name,phone FROM gp_wallet_profiles WHERE uid=?',uid),
     sql('SELECT display_name,avatar FROM gp_wallet_display WHERE uid=?',uid),
     sql('SELECT count(*) AS n FROM gp_wallet_passkeys WHERE uid=?',uid),
   ]);
   const p=prof.results[0]||{},d=disp.results[0]||{};
   return reply(423,{
     code:'pin_locked',
     pinIsSixDigit:Boolean(user.pin_is_six_digit),
     passkeyCount:Number(pk.results[0]?.n||0),
     profile:{
       name:(d.display_name||p.name||'').trim(),
       phoneMasked:maskPhone(p.phone),
       avatar:d.avatar||null,
     }
   });
 }
 // Background notification badge checks never extend the authenticated PIN lease.
 if(['wallet-notice-status','wallet-notice-read'].includes(a)){if(await limited('wallet-notice:'+uid,60,60000))return reply(429);return manualCustomer({b,db,sql,uid,reply,now});}
 if(a==='wallet-home-banners'){return reply(200,{banners:await listEnabledHomeBanners(db)});}
 if(a==='wallet-mobile-packs'){
  await ensureMfsChannelSchema(db);
   await ensureOrderCountdownSchema(db);
  return mobilePackCustomer({b,db,sql,uid,now,reply,limited,env,waitUntil});
 }
 // Sliding 5-minute inactivity window (throttled write every 15s)
 if(now - Number(user.pin_unlocked_at||0) > 15000){
   await sql('UPDATE gp_wallet_sessions SET pin_unlocked_at=? WHERE hash=? AND uid=?',now,token,uid).run().catch(()=>{});
 }
 if(['wallet-profile','wallet-recovery-email','wallet-pin-change'].includes(a))return walletAuth({...c,user,token});
 if(['wallet-customization','wallet-display-save','wallet-banners','wallet-history'].includes(a)){
   if(a==='wallet-display-save'&&await limited('wallet-display:'+uid,30,600000))return reply(429);
   return customerDashboard({...c,uid,token});
 }
 if(a==='wallet-recipient'){
   if(!uuid(b.destination)||b.destination===uid)return reply(400,{code:'invalid_recipient'});
   if(await limited('wallet-recipient:'+uid,30,60000))return reply(429);
   const recipient=await sql('SELECT uid AS id,name,phone_verified FROM gp_wallet_profiles WHERE uid=?',b.destination).first();
   return recipient?reply(200,{recipient:{id:recipient.id,name:recipient.name,phoneVerified:!!recipient.phone_verified}}):reply(404,{code:'unknown_recipient'});
 }
 if(a==='wallet-receipt'){
   if(!uuid(b.id))return reply(400);
   await ensureOrderCountdownSchema(db);
   const row=await sql("SELECT s.id,s.kind,s.provider,s.destination,s.amount,s.fee,s.status,s.created,s.countdown_ends_at,s.destination_type, coalesce(m.flow, CASE WHEN s.kind='external' THEN 'cashout' WHEN s.kind='internal' THEN 'wallet' ELSE '' END) AS flow, coalesce(m.account_type,'') AS payout_type FROM gp_wallet_order_state s LEFT JOIN gp_wallet_payout_meta m ON m.order_id=s.id WHERE s.id=? AND (s.uid=? OR (s.kind='internal' AND s.destination=?))",b.id,uid,uid).first();
   return row?reply(200,{receipt:row}):reply(404);
 }
 if(a==='wallet-loan-eligibility'){
   const row=await sql("SELECT COUNT(*) AS count, COALESCE(SUM(amount),0) AS volume FROM gp_wallet_order_state WHERE uid=? AND status='completed' AND kind IN ('internal','external','recharge')",uid).first();
   const count=Number(row?.count||0),volume=Number(row?.volume||0);
   const eligible=count>=3&&volume>=1000000;
   const limit=eligible?Math.floor(volume/5):0;
   return reply(200,{count,volume,eligible,limit,termMonths:3,ratePercent:20,disbursementEnabled:false});
 }
 const verifyPin=()=>verifyTransactionPin(c,uid,b.pin??b.password,b.biometricToken);
 if(['wallet-bank-rates','wallet-bank-history','wallet-bank-submit'].includes(a))return customerBank({b,sql,uid,now,reply,limited,verifyPin,push});
 if(a==='wallet-international-banks'){
   const rows=await sql("SELECT id,country,bank_name,account_type,beneficiary,account_number,routing_number,iban,swift,branch,instructions,logo_url,logo_key,logo_data,currency FROM gp_wallet_international_banks WHERE enabled=1 AND deleted=0 ORDER BY CASE WHEN country='BD' THEN 0 ELSE 1 END,country,bank_name").all();
   return reply(200,{banks:rows.results,automaticCredit:false});
 }
 if(['wallet-bill-catalog','wallet-bill-submit'].includes(a))return billCustomer({b,sql,uid,now,reply,verifyPin});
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
 if(['wallet-support-list','wallet-support-send','wallet-support-ai-reply','wallet-support-close'].includes(a))return customerSupport({b,env,sql,db,uid,now,reply,limited});
 if(a==='wallet-manual-history')return manualCustomer({b,db,sql,uid,reply,now});
 if(a==='wallet-state'){
   await ensureMfsChannelSchema(db);
   const [balance,reserved,orders,incoming,providers,pk]=await db.batch([
     sql('SELECT coalesce((SELECT balance FROM gp_wallet_balances WHERE account=?),0) AS amount','user:'+uid),
     sql("SELECT coalesce(sum(amount+fee),0) AS amount FROM gp_wallet_order_state WHERE uid=? AND status IN ('pending','processing') AND kind IN ('external','recharge')",uid),
     sql("SELECT s.id,s.kind,s.provider,s.destination,s.amount,s.fee,s.status,s.created,s.countdown_ends_at, coalesce(m.flow, CASE WHEN s.kind='external' THEN 'cashout' WHEN s.kind='internal' THEN 'wallet' ELSE '' END) AS flow, coalesce(m.account_type,'') AS payout_type FROM gp_wallet_order_state s LEFT JOIN gp_wallet_payout_meta m ON m.order_id=s.id WHERE s.uid=? ORDER BY s.seq DESC LIMIT 50",uid),
     sql("SELECT o.id,o.amount,o.created FROM gp_wallet_orders o WHERE kind='internal' AND destination=? ORDER BY seq DESC LIMIT 50",uid),
     sql("SELECT id,provider,destination,account_type,enabled FROM gp_wallet_channel_entries ORDER BY "+CHANNEL_ORDER_SQL),
     sql('SELECT count(*) AS n FROM gp_wallet_passkeys WHERE uid=?',uid),
   ]);
   return reply(200,{
     id:uid,
     balance:balance.results[0].amount,
     reserved:reserved.results[0].amount,
     orders:orders.results,
     incoming:incoming.results,
     providers:providers.results.filter(p=>p.enabled&&['personal','agent'].includes(p.account_type)&&p.destination),
     allChannels:channels.map(code=>{const row=providers.results.find(p=>p.provider===code&&p.enabled&&p.destination)||providers.results.find(p=>p.provider===code);return row?{id:row.id,provider:row.provider,destination:row.destination||'',account_type:row.account_type||'unclassified',enabled:!!row.enabled}:{provider:code,destination:'',account_type:'unclassified',enabled:false};}),
     pinIsSixDigit:Boolean(user.pin_is_six_digit),
     passkeyCount:Number(pk.results[0]?.n||0),
     pinLockMs:PIN_LOCK_MS,
     pinExpiresAt:now+PIN_LOCK_MS,
     cashoutFeeRate:CASHOUT_FEE_RATE,
   });
 }
 if(['wallet-mobile-pack-checkout','wallet-mobile-pack-submit'].includes(a)){
  await ensureMfsChannelSchema(db);
  return mobilePackCustomer({b,db,sql,uid,now,reply,limited,env,waitUntil});
 }
 if(a!=='wallet-order')return reply(400);
 if(b.kind==='deposit')await ensureMfsChannelSchema(db);
 const {kind,provider,destination,amount,nonce}=b;
 const destination_type=kind==='deposit'?b.accountType:'';
 await ensureOrderCountdownSchema(db);
 let sender=typeof b.sender==='string'?b.sender.trim():'';
 const rawTrx=typeof b.trx==='string'?b.trx.trim().toUpperCase():'';
 const plan=b.plan??'';
 if(!amountOK(amount)||!uuid(nonce))return reply(400);
 let trx=rawTrx;
 let fee=0,payoutFlow='',payoutType='';
 let depositSmsId=null;
 if(kind==='deposit'){
   if(await limited('wallet-deposit:'+uid,15,3600000))return reply(429);
   if(!accountTypes.includes(destination_type)||!channels.includes(provider)||!depositDestination(destination,provider)||plan!=='')return reply(400);
   if(sender){
     if(!phone(sender,provider))return reply(400);
   }else{
     const prof=await sql('SELECT phone FROM gp_wallet_profiles WHERE uid=?',uid).first().catch(()=>null);
     sender=(prof&&typeof prof.phone==='string'&&prof.phone.trim())?prof.phone.trim():'self';
   }
   // Transaction ID is MANDATORY: strict format & DB uniqueness (gp_wallet_unique_deposit). No auto-generated tags.
   if(!rawTrx)return reply(400,{code:'trx_required'});
   const trxCheck=validateTrx(rawTrx,provider);
   if(!trxCheck.ok)return reply(400,{code:trxCheck.code,message_bn:trxCheck.message_bn,message_en:trxCheck.message_en});
   const [smsSettings,smsRow,activeCh]=await Promise.all([
     getSmsSettings(db),
     sql('SELECT id,amount,receiver FROM gp_sms_transactions WHERE is_test=0 AND provider=? AND trx=? AND used_order_id IS NULL LIMIT 1',provider,rawTrx).first().catch(()=>null),
     sql("SELECT destination FROM gp_wallet_channel_entries WHERE enabled=1 AND destination<>''").all().catch(()=>({results:[]})),
   ]);
   if(smsRow){
     const dests=(activeCh.results||[]).map(c=>c.destination);
     if(Number(smsRow.amount)!==Number(amount)||!receiverMatchesChannels(smsRow.receiver,dests)){
       return reply(409,{code:'amount_mismatch'});
     }
     depositSmsId=smsRow.id;
   }
   // GB-51: Smart Layer 2 SMS matching — never hard-block a valid TrxID when forwarded SMS is absent;
   // submit cleanly as pending (sms_verified=0) for Admin manual verification.
 }else if(kind==='internal'){
   // Send Money: 0% fee (free), instant verified-balance transfer, zero overdraft.
   fee=0;
   if(provider!=='globalpay'||!uuid(destination)||destination===uid||sender||rawTrx||plan||b.confirmed!==true||typeof b.recipientName!=='string')return reply(400,{code:'confirmation_required'});
   const receiver=await sql('SELECT name FROM gp_wallet_profiles WHERE uid=?',destination).first();
   if(!receiver||receiver.name!==b.recipientName)return reply(409,{code:'recipient_changed'});
 }else if(kind==='external'){
   // Cash Out (0.5% server-enforced fee) and MFS Send Money (0% fee): both debit the verified D1 balance atomically.
   if(!channels.includes(provider)||!mfsNumber(destination,provider)||sender||rawTrx||plan)return reply(400);
   if(b.flow!==undefined&&!['send','cashout'].includes(b.flow))return reply(400);
   payoutFlow=b.flow==='send'?'send':'cashout';
   const wantedType=b.payoutType===undefined||b.payoutType===''?(payoutFlow==='send'?'personal':'merchant'):b.payoutType;
   if(!payoutTypes.includes(wantedType))return reply(400,{code:'invalid_account_type'});
   payoutType=wantedType;
   fee=payoutFlow==='send'?0:calcCashoutFee(amount);
   const balRow=await sql('SELECT coalesce((SELECT balance FROM gp_wallet_balances WHERE account=?),0) AS balance','user:'+uid).first();
   if(Number(balRow?.balance||0)<amount+fee)return reply(409,{code:'insufficient_balance'});
 }else if(kind==='recharge'){
   fee=0;
   if(!networks.includes(provider)||!phone(destination)||!['prepaid','postpaid'].includes(plan)||sender||rawTrx)return reply(400);
 }else return reply(400);
 // Mandatory 6-digit numeric PIN OR verified Biometric/Passkey on EVERY transaction.
 const pinErr=await verifyPin();
 if(pinErr)return reply(pinErr.status,{code:pinErr.code});
 const sameOrder=row=>row&&Object.entries({kind,provider,destination,sender,trx,plan,amount,fee,destination_type}).every(([k,v])=>row[k]===v)&&(kind!=='external'||((row.flow||'cashout')===payoutFlow&&(!row.payout_type||row.payout_type===payoutType)));
 const result=row=>reply(200,{id:row.id,status:row.status,sms_verified:Boolean(depositSmsId),countdown_ends_at:row.countdown_ends_at||null,fee:row.fee||0,totalDebit:(row.amount||0)+(row.fee||0),receipt:{id:row.id,kind:row.kind,provider:row.provider,destination:row.destination,amount:row.amount,fee:row.fee||0,status:row.status,created:row.created,countdown_ends_at:row.countdown_ends_at||null,destination_type:row.destination_type,flow:row.flow||(row.kind==='external'?payoutFlow:''),payout_type:row.payout_type||(row.kind==='external'?payoutType:'')}});
 const payoutSelect="SELECT s.*, coalesce(m.flow,'') AS flow, coalesce(m.account_type,'') AS payout_type FROM gp_wallet_order_state s LEFT JOIN gp_wallet_payout_meta m ON m.order_id=s.id";
 const previous=await sql(payoutSelect+' WHERE s.uid=? AND s.nonce=?',uid,nonce).first();
 if(previous)return sameOrder(previous)?result(previous):reply(409,{code:'conflict'});
 if(kind==='deposit'&&await checkCrossOrderDuplicate({sql,trx}))return reply(409,{code:'payment_used'});
 const id=crypto.randomUUID();
 try {
   const countdownEndsAt=kind==='recharge'?now+RECHARGE_COUNTDOWN_MS:['deposit','external'].includes(kind)?now+ORDER_COUNTDOWN_MS:null;
   const inserted=await sql(`INSERT INTO gp_wallet_orders(id,uid,nonce,created,kind,provider,destination,sender,trx,plan,amount,fee,destination_type,countdown_ends_at)
    SELECT ?,?,?,?,?,?,?,?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM gp_wallet_sessions WHERE hash=? AND uid=? AND expires>?)
    ON CONFLICT(uid,nonce) DO NOTHING RETURNING id`,id,uid,nonce,now,kind,provider,destination,sender,trx,plan,amount,fee,destination_type,countdownEndsAt,token,uid,now).first();
   if(inserted&&kind==='deposit'&&depositSmsId){
    await sql("UPDATE gp_sms_transactions SET used_order_type='deposit',used_order_id=?,used_at=? WHERE id=? AND used_order_id IS NULL",id,now,depositSmsId).run().catch(()=>{});
   }
   if(inserted&&kind==='external'){
    await sql('INSERT OR IGNORE INTO gp_wallet_payout_meta(order_id,flow,account_type,created) VALUES(?,?,?,?)',id,payoutFlow,payoutType,now).run();
   }
   // The D1 insert reserves an outgoing payment. No provider payment has
   // occurred here, so never create a claim or settlement automatically.
   const row=await sql(payoutSelect+' WHERE s.uid=? AND s.nonce=?',uid,nonce).first();
   if(!sameOrder(row))return reply(409,{code:'conflict'});
   if(inserted)await push();
   return result(row);
 }catch(e){return ledgerError(e,reply)}
}
function ledgerError(e,reply){
 const error=String(e);
 if(/insufficient_balance/.test(error))return reply(409,{code:'insufficient_balance'});
 if(/unknown_recipient|channel_changed|invalid_transition|mobile_pack_payment_used|UNIQUE constraint/.test(error))return reply(409,{code:'conflict'});
 throw e;
}
export async function ownerLedger({b,env,sql,db,now,reply,hash,limited,adminId,waitUntil=null}){
 if(!mode(env))return reply(503,{code:'not_enabled'});
 if(await limited('wallet-owner:'+hash,120,60000))return reply(429);
 const a=b.action;
 if(a==='ledger-reject-notices'||a==='ledger-reject-notice-save')return adminRejectNotices({b,db,sql,now,reply});
 const rej=rejectionOf(b);
 if(rej){
  const res=await ownerLedger({b:{...b,action:a,_gpNoRejectHook:true},env,sql,db,now,reply,hash,limited,adminId,waitUntil});
  if(res&&res.status===200&&typeof rej.reason==='string'&&rej.reason.trim())await saveRejectNotice(db,sql,now,rej).catch(()=>{});
  return res;
 }
 if(['ledger-mobile-packs','ledger-mobile-pack-publish','ledger-mobile-pack-review','ledger-mobile-pack-save','ledger-mobile-pack-delete'].includes(a)){
  await ensureMfsChannelSchema(db);
  return mobilePackAdmin({b,db,sql,now,reply,hash,adminId,env,waitUntil});
 }
 if(['ledger-support-list','ledger-support-thread','ledger-support-reply','ledger-support-handoff'].includes(a))return adminSupport({b,sql,db,now,reply,hash,limited});
 if(['ledger-bill-list','ledger-bill-biller','ledger-bill-review'].includes(a))return billAdmin({b,sql,now,reply,hash,limited});
 if(['ledger-offer-push-send','ledger-offer-push-list','ledger-offer-push-delete'].includes(a))return offerPushAdmin({b,env,db,sql,now,reply,hash,limited,waitUntil});
 if(['ledger-sms-status','ledger-sms-toggle','ledger-sms-secret-rotate','ledger-sms-test','ledger-sms-clear-tests'].includes(a))return smsVerifyAdmin({b,db,sql,now,reply,hash});
 if(['ledger-manual-list','ledger-manual-create','ledger-manual-review','ledger-manual-message','ledger-manual-balance','ledger-manual-users','ledger-user-history'].includes(a))return manualAdmin({b,sql,db,now,reply,hash,limited});
 if(['ledger-bank-rates','ledger-bank-rate-save','ledger-bank-receipts','ledger-bank-review'].includes(a))return adminBank({b,sql,now,reply,hash,limited});
 const auth='EXISTS(SELECT 1 FROM gp_sessions WHERE hash=? AND expires>?)';
 if(['ledger-queue','ledger-list','ledger-history','ledger-channel','ledger-channel-delete','ledger-channel-toggle'].includes(a)){
  await ensureMfsChannelSchema(db);await ensureOrderCountdownSchema(db);await ensureSmsSchema(db).catch(()=>{});
 }
 if(['ledger-banner-list','ledger-banner-toggle','ledger-banner-reorder'].includes(a))return homeBannerAdmin({b,db,sql,now,reply,hash});
 if(['ledger-banner-save','ledger-banner-delete'].includes(a)&&b.slot===undefined)return homeBannerAdmin({b,db,sql,now,reply,hash});
 if(['ledger-terms-get','ledger-terms-save'].includes(a))return walletTermsAdmin({b,db,sql,now,reply,hash,adminId});
 if(['ledger-banners','ledger-banner-save','ledger-banner-delete'].includes(a))return ownerBanners({b,sql,hash,now,reply});
 if(a==='ledger-bank-list'){
   const rows=await sql("SELECT * FROM gp_wallet_international_banks WHERE deleted=0 ORDER BY CASE WHEN country='BD' THEN 0 ELSE 1 END,country,bank_name").all();
   return reply(200,{banks:rows.results});
 }
 if(a==='ledger-bank-delete'){
   if(typeof b.id!=='string'||!/^[a-zA-Z0-9_-]{1,64}$/.test(b.id.trim()))return reply(400);
   const id=b.id.trim();
   const isAuthed=await sql(`SELECT 1 AS ok WHERE ${auth}`,hash,now).first();
   if(!isAuthed)return reply(401);
   const refCount=await sql('SELECT count(*) AS n FROM gp_bank_receipts WHERE bank_id=?',id).first();
   if(Number(refCount?.n||0)>0){
     const r=await sql('UPDATE gp_wallet_international_banks SET enabled=0,deleted=1,updated=? WHERE id=? RETURNING id',now,id).first();
     return reply(r?200:404,{ok:true,softDeleted:true});
   }
   const r=await sql('DELETE FROM gp_wallet_international_banks WHERE id=? RETURNING id',id).first();
   return reply(r?200:404,{ok:true,softDeleted:false});
 }
 if(a==='ledger-bank-save'){
   const str=(v,min,max)=>typeof v==='string'&&v.trim().length>=min&&v.trim().length<=max;
   const accountType=b.accountType===undefined||b.accountType===''?'savings':b.accountType;
   const routingNumber=typeof b.routingNumber==='string'?b.routingNumber.trim():'';
   const iban=typeof b.iban==='string'?b.iban.trim():'';
   const swift=typeof b.swift==='string'?b.swift.trim().toUpperCase():'';
   const branch=typeof b.branch==='string'?b.branch.trim():'';
   const instructions=typeof b.instructions==='string'?b.instructions.trim():'';
   const logoUrl=typeof b.logoUrl==='string'?b.logoUrl.trim():'';
   const rawLogoKey=typeof b.logoKey==='string'?b.logoKey.trim():'';
   const logoData=typeof b.logoData==='string'?b.logoData.trim():'';
   const swiftOK=swift===''||/^[A-Z]{6}[A-Z0-9]{2}([A-Z0-9]{3})?$/.test(swift);
   const routingOK=routingNumber.length<=40&&/^[A-Za-z0-9 -]*$/.test(routingNumber);
   const logoKeyOK=rawLogoKey===''||isValidLogoKey(rawLogoKey);
   const logoDataOK=logoData===''||validImage(logoData,150000,512,512,true);
   const resolvedLogoKey=rawLogoKey||matchBankLogoKey(b.bankName);
   const rawId=typeof b.id==='string'?b.id.trim():'';
   const bankId=rawId||(String(b.country||'bd').toLowerCase()+'-'+resolvedLogoKey+'-'+crypto.randomUUID().slice(0,6));
   const valid=/^[a-zA-Z0-9_-]{1,64}$/.test(bankId)&&BANK_CURRENCIES[b.country]===b.currency&&['savings','current'].includes(accountType)&&str(b.bankName,2,100)&&str(b.beneficiary,2,150)&&str(b.accountNumber,4,80)&&/^[A-Za-z0-9 -]+$/.test(b.accountNumber.trim())&&routingOK&&swiftOK&&iban.length<=250&&branch.length<=250&&instructions.length<=1000&&logoUrl.length<=250&&(!logoUrl||/^https:\/\/[^\s]+$/i.test(logoUrl))&&logoKeyOK&&logoDataOK&&typeof b.enabled==='boolean';
   if(!valid)return reply(400,{code:'invalid_bank_details'});
   const row=await sql(`INSERT INTO gp_wallet_international_banks(id,country,bank_name,account_type,beneficiary,account_number,routing_number,iban,swift,branch,instructions,logo_url,logo_key,logo_data,currency,enabled,deleted,updated)
    SELECT ?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,0,? WHERE ${auth}
    ON CONFLICT(id) DO UPDATE SET country=excluded.country,bank_name=excluded.bank_name,account_type=excluded.account_type,beneficiary=excluded.beneficiary,account_number=excluded.account_number,routing_number=excluded.routing_number,iban=excluded.iban,swift=excluded.swift,branch=excluded.branch,instructions=excluded.instructions,logo_url=excluded.logo_url,logo_key=excluded.logo_key,logo_data=excluded.logo_data,currency=excluded.currency,enabled=excluded.enabled,deleted=0,updated=excluded.updated RETURNING id`,
    bankId,b.country,b.bankName.trim(),accountType,b.beneficiary.trim(),b.accountNumber.trim(),routingNumber,iban,swift,branch,instructions,logoUrl,resolvedLogoKey,logoData,b.currency,b.enabled?1:0,now,hash,now).first();
   return reply(row?200:401,{id:row?.id||bankId});
 }
 // Paginated history from D1, including bank receipts. The cursor is stable
 // even when multiple transactions have the same timestamp.
 if(a==='ledger-history'){
   const q=typeof b.search==='string'?b.search.trim().slice(0,100):'';
   const provider=typeof b.provider==='string'?b.provider:'';
   const status=typeof b.status==='string'?b.status:'';
   if(!['',...channels,'bank'].includes(provider)||!['','pending','processing','completed','rejected','refunded'].includes(status))return reply(400);
   const cursor=b.cursor;
   if(cursor!=null&&(!Number.isSafeInteger(cursor.created)||typeof cursor.id!=='string'||cursor.id.length>100))return reply(400);
   const created=cursor?.created??Number.MAX_SAFE_INTEGER,id=cursor?.id??'~';
   const [orders,receipts]=await db.batch([
    sql(`SELECT s.*,coalesce(pm.flow,'') AS flow,coalesce(pm.account_type,'') AS payout_type,p.name AS user_name,p.phone AS user_phone,EXISTS(SELECT 1 FROM gp_sms_transactions st WHERE st.used_order_id=s.id AND st.is_test=0) AS sms_verified, coalesce((SELECT st.sender FROM gp_sms_transactions st WHERE st.is_test=0 AND st.sender<>'' AND (st.used_order_id=s.id OR (st.trx=s.trx AND st.provider=s.provider)) ORDER BY CASE WHEN st.used_order_id=s.id THEN 0 ELSE 1 END LIMIT 1),'') AS sms_sender_number, coalesce((SELECT sc.code FROM gp_wallet_support_codes sc WHERE sc.uid=s.uid),'') AS support_code
      FROM gp_wallet_order_state s LEFT JOIN gp_wallet_payout_meta pm ON pm.order_id=s.id LEFT JOIN gp_wallet_profiles p ON p.uid=s.uid
      WHERE (s.created<? OR (s.created=? AND s.id<?))
      AND (?='' OR s.provider=?) AND (?='' OR s.status=?)
      AND (?='' OR instr(lower(coalesce(s.id,'')||' '||coalesce(s.sender,'')||' '||coalesce(s.destination,'')||' '||coalesce(s.trx,'')||' '||coalesce(p.name,'')||' '||coalesce(p.phone,'')),lower(?))>0)
      ORDER BY s.created DESC,s.id DESC LIMIT 51`,created,created,id,provider,provider,status,status,q,q),
    sql(`SELECT r.id,r.uid,r.bank_id,r.country,r.currency,r.amount_minor,r.bdt_paisa,r.transfer_ref,r.status,r.created,k.bank_name,p.name AS user_name,p.phone AS user_phone,'bank_deposit' AS kind
      FROM gp_bank_receipts r JOIN gp_wallet_international_banks k ON k.id=r.bank_id LEFT JOIN gp_wallet_profiles p ON p.uid=r.uid
      WHERE (r.created<? OR (r.created=? AND r.id<?)) AND (?='' OR ?='bank')
      AND (?='' OR CASE WHEN r.status IN ('approved','settled') THEN 'completed' ELSE r.status END=?)
      AND (?='' OR instr(lower(r.id||' '||coalesce(r.transfer_ref,'')||' '||coalesce(k.bank_name,'')||' '||coalesce(p.name,'')||' '||coalesce(p.phone,'')),lower(?))>0)
      ORDER BY r.created DESC,r.id DESC LIMIT 51`,created,created,id,provider,provider,status,status,q,q)
   ]);
   const rows=[...orders.results,...receipts.results].sort((a,b)=>b.created-a.created||(a.id<b.id?1:a.id>b.id?-1:0));
   const page=rows.slice(0,50),last=page.at(-1);
   return reply(200,{rows:page,next:rows.length>50?{created:last.created,id:last.id}:null});
 }
 if(a==='ledger-queue'){
   if(!await sql('SELECT 1 AS ok WHERE '+auth,hash,now).first())return reply(401);
   const [pending,all,channels,banks]=await db.batch([
     sql("SELECT s.*, coalesce(pm.flow,'') AS flow, coalesce(pm.account_type,'') AS payout_type, p.name AS user_name, p.phone AS user_phone, EXISTS(SELECT 1 FROM gp_sms_transactions st WHERE st.used_order_id=s.id AND st.is_test=0) AS sms_verified, coalesce((SELECT st.sender FROM gp_sms_transactions st WHERE st.is_test=0 AND st.sender<>'' AND (st.used_order_id=s.id OR (st.trx=s.trx AND st.provider=s.provider)) ORDER BY CASE WHEN st.used_order_id=s.id THEN 0 ELSE 1 END LIMIT 1),'') AS sms_sender_number, coalesce((SELECT sc.code FROM gp_wallet_support_codes sc WHERE sc.uid=s.uid),'') AS support_code FROM gp_wallet_order_state s LEFT JOIN gp_wallet_payout_meta pm ON pm.order_id=s.id LEFT JOIN gp_wallet_profiles p ON p.uid=s.uid WHERE s.status IN ('pending','processing') AND s.kind IN ('deposit','external','recharge') ORDER BY s.created DESC LIMIT 500"),
     sql("SELECT s.*, coalesce(pm.flow,'') AS flow, coalesce(pm.account_type,'') AS payout_type, p.name AS user_name, p.phone AS user_phone, EXISTS(SELECT 1 FROM gp_sms_transactions st WHERE st.used_order_id=s.id AND st.is_test=0) AS sms_verified, coalesce((SELECT st.sender FROM gp_sms_transactions st WHERE st.is_test=0 AND st.sender<>'' AND (st.used_order_id=s.id OR (st.trx=s.trx AND st.provider=s.provider)) ORDER BY CASE WHEN st.used_order_id=s.id THEN 0 ELSE 1 END LIMIT 1),'') AS sms_sender_number, coalesce((SELECT sc.code FROM gp_wallet_support_codes sc WHERE sc.uid=s.uid),'') AS support_code FROM gp_wallet_order_state s LEFT JOIN gp_wallet_payout_meta pm ON pm.order_id=s.id LEFT JOIN gp_wallet_profiles p ON p.uid=s.uid ORDER BY s.created DESC LIMIT 300"),
     sql('SELECT * FROM gp_wallet_channel_entries ORDER BY '+CHANNEL_ORDER_SQL),
     sql('SELECT * FROM gp_wallet_international_banks WHERE deleted=0 ORDER BY country,bank_name')
   ]);
   const receipts=await sql("SELECT r.id,r.uid,r.bank_id,r.country,r.currency,r.amount_minor,r.bdt_paisa,r.transfer_ref,r.status,r.created,k.bank_name,p.name AS user_name,p.phone AS user_phone FROM gp_bank_receipts r JOIN gp_wallet_international_banks k ON k.id=r.bank_id LEFT JOIN gp_wallet_profiles p ON p.uid=r.uid ORDER BY r.created DESC LIMIT 300").all();
   return reply(200,{pending:pending.results,all:all.results,channels:channels.results,banks:banks.results,bankReceipts:receipts.results});
 }
 if(a==='ledger-list'){
   const before=Number.isSafeInteger(b.before)?b.before:Number.MAX_SAFE_INTEGER;
   const [orders,providers,audit,orderTotals,bankTotals,balTotals]=await db.batch([
      sql("SELECT s.*, coalesce(pm.flow,'') AS flow, coalesce(pm.account_type,'') AS payout_type, p.name AS user_name, p.phone AS user_phone, EXISTS(SELECT 1 FROM gp_sms_transactions st WHERE st.used_order_id=s.id AND st.is_test=0) AS sms_verified, coalesce((SELECT st.sender FROM gp_sms_transactions st WHERE st.is_test=0 AND st.sender<>'' AND (st.used_order_id=s.id OR (st.trx=s.trx AND st.provider=s.provider)) ORDER BY CASE WHEN st.used_order_id=s.id THEN 0 ELSE 1 END LIMIT 1),'') AS sms_sender_number, coalesce((SELECT sc.code FROM gp_wallet_support_codes sc WHERE sc.uid=s.uid),'') AS support_code, (SELECT reference FROM gp_wallet_actions WHERE order_id=s.id ORDER BY seq DESC LIMIT 1) AS review_ref FROM gp_wallet_order_state s LEFT JOIN gp_wallet_payout_meta pm ON pm.order_id=s.id LEFT JOIN gp_wallet_profiles p ON p.uid=s.uid WHERE s.seq<? ORDER BY s.seq DESC LIMIT 50",before),
      sql('SELECT * FROM gp_wallet_channel_entries ORDER BY '+CHANNEL_ORDER_SQL),
      sql('SELECT * FROM gp_wallet_audit ORDER BY seq DESC LIMIT 50'),
      sql(`SELECT
        coalesce(sum(CASE WHEN kind='deposit' AND status='completed' THEN amount ELSE 0 END),0) AS deposits,
        coalesce(sum(CASE WHEN kind='deposit' AND status='pending' THEN 1 ELSE 0 END),0) AS pending_deposits,
        coalesce(sum(CASE WHEN kind IN ('external','recharge') AND status='completed' THEN amount ELSE 0 END),0) AS withdrawals,
        coalesce(sum(CASE WHEN kind='external' AND status='completed' THEN fee ELSE 0 END),0) AS total_fees,
        coalesce(sum(CASE WHEN kind='internal' AND status='completed' THEN amount ELSE 0 END),0) AS internal_volume
        FROM gp_wallet_order_state`),
      sql(`SELECT
        coalesce(sum(CASE WHEN status IN ('approved','settled') THEN bdt_paisa ELSE 0 END),0) AS bank_deposits,
        coalesce(sum(CASE WHEN status='pending' THEN 1 ELSE 0 END),0) AS pending_banks
        FROM gp_bank_receipts`),
      sql("SELECT coalesce(sum(balance),0) AS user_balances FROM gp_wallet_balances WHERE account LIKE 'user:%'"),
   ]);
   const ot=orderTotals.results[0]||{},bt=bankTotals.results[0]||{},bl=balTotals.results[0]||{};
   return reply(200,{
     orders:orders.results,
     providers:providers.results,
     audit:audit.results,
     summary:{
       totalDeposits:Number(ot.deposits||0)+Number(bt.bank_deposits||0),
       totalWithdrawals:Number(ot.withdrawals||0),
       totalFees:Number(ot.total_fees||0),
       internalVolume:Number(ot.internal_volume||0),
       totalUserBalances:Number(bl.user_balances||0),
       pendingDeposits:Number(ot.pending_deposits||0),
       pendingBankReceipts:Number(bt.pending_banks||0),
     }
   });
 }
 if(a==='ledger-channel'){
   const id=b.id===undefined||b.id===''?null:b.id;
   if(id!==null&&!uuid(id)&&!/^legacy-(bkash|nagad|rocket|upay)$/.test(id))return reply(400,{code:'invalid_id'});
   if(!channels.includes(b.provider)||typeof b.enabled!=='boolean'||!accountTypes.includes(b.accountType)
       ||!(depositDestination(b.destination,b.provider)||(!b.enabled&&b.destination==='')))return reply(400,{code:'invalid_channel'});
   if(!await sql('SELECT 1 AS ok WHERE '+auth,hash,now).first())return reply(401);
   try{
    const row=id
     ?await sql('UPDATE gp_wallet_channel_entries SET provider=?,destination=?,enabled=?,account_type=?,changed=? WHERE id=? RETURNING id',
       b.provider,b.destination,b.enabled?1:0,b.accountType,now,id).first()
     :await sql('INSERT INTO gp_wallet_channel_entries(id,provider,destination,enabled,changed,account_type) VALUES(?,?,?,?,?,?) RETURNING id',
       crypto.randomUUID(),b.provider,b.destination,b.enabled?1:0,now,b.accountType).first();
    if(!row)return reply(404,{ok:false});
    const saved=await sql('SELECT id,provider,destination,account_type,enabled FROM gp_wallet_channel_entries WHERE id=?',row.id).first();
    if(!saved||saved.provider!==b.provider||saved.destination!==b.destination||saved.account_type!==b.accountType||!!saved.enabled!==b.enabled)return reply(409,{code:'channel_readback_mismatch'});
    return reply(200,{ok:true,id:saved.id});
   }catch(e){if(/UNIQUE constraint/.test(String(e)))return reply(409,{code:'channel_exists'});throw e;}
 }
 if(a==='ledger-channel-toggle'){
   if(typeof b.enabled!=='boolean'||typeof b.id!=='string')return reply(400);
   const row=await sql('UPDATE gp_wallet_channel_entries SET enabled=?,changed=? WHERE id=? AND destination<>\'\' AND account_type IN (\'personal\',\'agent\') AND '+auth+' RETURNING id,enabled',
     b.enabled?1:0,now,b.id,hash,now).first();
   return reply(row?200:404,{ok:!!row,id:row?.id||null,enabled:!!row?.enabled});
 }
 if(a==='ledger-channel-delete'){
   if(!await sql('SELECT 1 AS ok WHERE '+auth,hash,now).first())return reply(401);
   let id=b.id;
   if(!id){
    if(!channels.includes(b.provider))return reply(400);
    const matches=await sql('SELECT id FROM gp_wallet_channel_entries WHERE provider=? LIMIT 2',b.provider).all();
    if(matches.results.length!==1)return reply(409,{code:'ambiguous_channel'});
    id=matches.results[0].id;
   }
   if(typeof id!=='string')return reply(400);
   const row=await sql('DELETE FROM gp_wallet_channel_entries WHERE id=? RETURNING id',id).first();
   return reply(row?200:404,{ok:!!row});
 }
 if(a!=='ledger-action'||!uuid(b.id)||!['approve','reject','claim','settle','refund'].includes(b.decision))return reply(400);
 if(b.confirmed!==true)return reply(400);
 // 1-tap review: reference/amount may be omitted; the stored order values are used (works for older auto-ref DEP... orders too).
 const givenRef=typeof b.reference==='string'?b.reference.trim().toUpperCase():'';
 if(givenRef&&!ref(givenRef))return reply(400);
 const isDirectSettle=b.decision==='settle'&&b.direct===true;
 if(b.decision==='settle'&&!isDirectSettle&&(!givenRef||/^(AUTO-|ORD-)/.test(givenRef)||!amountOK(b.amount)))return reply(400,{code:'verified_provider_reference_required'});
 if(b.amount!==undefined&&!amountOK(b.amount))return reply(400);
 const target=await sql("SELECT o.id,o.uid,o.trx,o.kind,o.provider,o.amount,o.destination,coalesce(pm.flow,'') AS flow FROM gp_wallet_orders o LEFT JOIN gp_wallet_payout_meta pm ON pm.order_id=o.id WHERE o.id=?").bind(b.id).first();
 if(!target)return reply(404);
 const effAmount=b.amount!==undefined?b.amount:target.amount;
 if(b.amount!==undefined&&b.amount!==target.amount)return reply(409,{code:'amount_mismatch'});
 let reference=givenRef;
 if(isDirectSettle&&!reference){
   reference='ADMIN-'+target.id.replace(/-/g,'').slice(0,10).toUpperCase();
 }else if(b.decision==='approve'||!reference){
   // Approve always records the order's own Transaction ID, so the admin never retypes it.
   const own=String(target.trx||'').trim().toUpperCase();
   reference=ref(own)?own:'ORD-'+target.id.replace(/-/g,'').slice(0,12).toUpperCase();
 }
 try{
   if(isDirectSettle&&['external','recharge'].includes(target.kind)){
     const existingAct=await sql("SELECT action FROM gp_wallet_actions WHERE order_id=? ORDER BY seq DESC LIMIT 1",b.id).first();
     if(!existingAct){
       const claimRef='CLAIM-'+target.id.replace(/-/g,'').slice(0,10).toUpperCase();
       await sql(`INSERT INTO gp_wallet_actions(order_id,action,reference,actor,created)
         SELECT id,'claim',?,?,? FROM gp_wallet_orders WHERE id=? AND amount=? AND ${auth}
         RETURNING seq`,claimRef,'owner',now,b.id,effAmount,hash,now).first();
     }
     const sRow=await sql(`INSERT INTO gp_wallet_actions(order_id,action,reference,actor,created)
       SELECT id,'settle',?,?,? FROM gp_wallet_orders WHERE id=? AND amount=? AND ${auth}
       RETURNING seq`,reference,'owner',now+1,b.id,effAmount,hash,now).first();
     const ok=!!sRow;
     if(ok){
       const taka=(Number(target.amount||0)/100).toFixed(2);
       const dest=target.destination||'';
       const label=target.kind==='recharge'?'মোবাইল রিচার্জ':target.flow==='send'?'সেন্ড মানি':'ক্যাশ আউট';
       const nMsg='অভিনন্দন! আপনার ৳'+taka+' '+label+(dest?' (নম্বর: '+dest+')':'')+' সফলভাবে সম্পন্ন হয়েছে।';
       await sql('INSERT INTO gp_wallet_messages(id,uid,message,created) VALUES(?,?,?,?)',crypto.randomUUID(),target.uid,nMsg,now).run().catch(()=>{});
       const pushJob=(async()=>{await ensureWalletPushSchema(db);await sql("INSERT INTO gp_wallet_notifications(id,uid,section,title,summary,details,category,cta_label,cta_url,created,delivered,read_at) VALUES(?,?,?,?,?,?,?,?,?,?,0,0)",crypto.randomUUID(),target.uid,'general','অভিনন্দন! '+label+' সম্পন্ন',nMsg,nMsg,'অভিনন্দন','','',now).run();if(env)await notifyWalletUsers(env,db,[target.uid],now);})().catch(()=>{});
       if(typeof waitUntil==='function')waitUntil(pushJob);
     }
     return reply(ok?200:409);
   }
   const r=await sql(`INSERT INTO gp_wallet_actions(order_id,action,reference,actor,created)
     SELECT id,?,?,?,? FROM gp_wallet_orders WHERE id=? AND amount=? AND (?<>'approve' OR trx=?) AND ${auth}
     RETURNING seq`,b.decision,reference,'owner',now,b.id,effAmount,b.decision,reference,hash,now).first();
   if(r && ((target.kind==='deposit' && (b.decision==='approve'||b.decision==='reject')) || (['external','recharge'].includes(target.kind) && b.decision==='settle'))){
     const taka=(Number(target.amount||0)/100).toFixed(2);
     const prov=PROVIDER_LABELS[target.provider]||target.provider;
     const dest=target.destination||'';
     const isApproved=b.decision==='approve'||b.decision==='settle';
     const label=target.kind==='deposit'?'অ্যাড মানি':target.kind==='recharge'?'মোবাইল রিচার্জ':target.flow==='send'?'সেন্ড মানি':'ক্যাশ আউট';
     const nMsg=target.kind==='deposit'
       ?(b.decision==='approve'
         ?'অভিনন্দন! আপনার ৳'+taka+' অ্যাড মানি ('+prov+') অনুমোদিত হয়ে ওয়ালেটে যুক্ত হয়েছে। (TrxID: '+reference+')'
         :'আপনার '+prov+' অ্যাড মানি অনুরোধ (৳'+taka+') বাতিল করা হয়েছে। প্রয়োজনে সাপোর্ট টিকিটে যোগাযোগ করুন।')
       :'অভিনন্দন! আপনার ৳'+taka+' '+label+(dest?' (নম্বর: '+dest+')':'')+' সফলভাবে সম্পন্ন হয়েছে।';
     await sql('INSERT INTO gp_wallet_messages(id,uid,message,created) VALUES(?,?,?,?)',crypto.randomUUID(),target.uid,nMsg,now).run().catch(()=>{});
     if(isApproved){
       const pushJob=(async()=>{await ensureWalletPushSchema(db);await sql("INSERT INTO gp_wallet_notifications(id,uid,section,title,summary,details,category,cta_label,cta_url,created,delivered,read_at) VALUES(?,?,?,?,?,?,?,?,?,?,0,0)",crypto.randomUUID(),target.uid,'general','অভিনন্দন! '+label+' সম্পন্ন',nMsg,nMsg,'অভিনন্দন','','',now).run();if(env)await notifyWalletUsers(env,db,[target.uid],now);})().catch(()=>{});
       if(typeof waitUntil==='function')waitUntil(pushJob);
     }
   }
   return reply(r?200:409);
 }catch(e){return ledgerError(e,reply)}
}
