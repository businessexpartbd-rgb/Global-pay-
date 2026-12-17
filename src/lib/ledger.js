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
 const setCookie=(value)=>cookies.set(sessionCookie,value,{secure:true,httpOnly:true,sameSite:'strict',path:'/',maxAge:value?lifetime:0});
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
   if(a==='wallet-display-save'&&await limited('wallet-display:'+uid,10,600000))return reply(429);
   return customerDashboard({...c,uid,token});
 }
 if(a==='wallet-logout'||a==='wallet-revoke'){
   await (a==='wallet-revoke'?sql('DELETE FROM gp_wallet_sessions WHERE uid=?',uid):sql('DELETE FROM gp_wallet_sessions WHERE hash=?',token)).run();
   setCookie('');return reply(200);
 }
 if(a==='wallet-state'){
   const [balance,reserved,orders,incoming,providers]=await db.batch([
     sql('SELECT coalesce((SELECT balance FROM gp_wallet_balances WHERE account=?),0) AS amount','user:'+uid),
     sql("SELECT coalesce(sum(amount),0) AS amount FROM gp_wallet_order_state WHERE uid=? AND status IN ('pending','processing') AND kind IN ('external','recharge')",uid),
     sql('SELECT id,kind,provider,destination,amount,status,created FROM gp_wallet_order_state WHERE uid=? ORDER BY seq DESC LIMIT 50',uid),
     sql("SELECT o.id,o.amount,o.created FROM gp_wallet_orders o WHERE kind='internal' AND destination=? ORDER BY seq DESC LIMIT 50",uid),
     sql('SELECT provider,destination FROM gp_wallet_channels WHERE enabled=1 ORDER BY provider')
   ]);
   return reply(200,{id:uid,balance:balance.results[0].amount,reserved:reserved.results[0].amount,orders:orders.results,incoming:incoming.results,providers:providers.results});
 }
 if(a!=='wallet-order')return reply(400);
 const {kind,provider,destination,amount,nonce}=b;
 const sender=b.sender??'',trx=typeof b.trx==='string'?b.trx.trim().toUpperCase():'',plan=b.plan??'';
 if(!amountOK(amount)||!uuid(nonce))return reply(400);
 if(kind==='deposit'){
   if(!channels.includes(provider)||!phone(destination,provider)||!phone(sender,provider)||!/^[A-Z0-9]{5,40}$/.test(trx)||plan!=='')return reply(400);
 }else if(kind==='internal'){
   if(provider!=='globalpay'||!uuid(destination)||destination===uid||sender||trx||plan)return reply(400);
 }else if(kind==='external'){
   if(!channels.includes(provider)||!phone(destination,provider)||sender||trx||plan)return reply(400);
 }else if(kind==='recharge'){
   if(!networks.includes(provider)||!phone(destination)||!['prepaid','postpaid'].includes(plan)||sender||trx)return reply(400);
 }else return reply(400);
 const id=crypto.randomUUID();
 try {
   const inserted=await sql(`INSERT INTO gp_wallet_orders(id,uid,nonce,created,kind,provider,destination,sender,trx,plan,amount)
    SELECT ?,?,?,?,?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM gp_wallet_sessions WHERE hash=? AND uid=? AND expires>?)
    ON CONFLICT(uid,nonce) DO NOTHING RETURNING id`,id,uid,nonce,now,kind,provider,destination,sender,trx,plan,amount,token,uid,now).first();
   const row=await sql('SELECT * FROM gp_wallet_order_state WHERE uid=? AND nonce=?',uid,nonce).first();
   if(!row||Object.entries({kind,provider,destination,sender,trx,plan,amount}).some(([k,v])=>row[k]!==v))return reply(409,{code:'conflict'});
   if(inserted&&kind!=='internal')await push();
   return reply(200,{id:row.id,status:row.status});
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
 const auth='EXISTS(SELECT 1 FROM gp_sessions WHERE hash=? AND expires>?)';
 if(['ledger-banners','ledger-banner-save','ledger-banner-delete'].includes(a))return ownerBanners({b,sql,hash,now,reply});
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
   if(!channels.includes(b.provider)||!phone(b.destination,b.provider)||typeof b.enabled!=='boolean')return reply(400);
   const r=await sql(`INSERT INTO gp_wallet_channels(provider,destination,enabled,changed) SELECT ?,?,?,? WHERE ${auth}
     ON CONFLICT(provider) DO UPDATE SET destination=excluded.destination,enabled=excluded.enabled,changed=excluded.changed RETURNING provider`,
     b.provider,b.destination,b.enabled?1:0,now,hash,now).first();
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
