const genRefCode=()=>Array.from(crypto.getRandomValues(new Uint8Array(6)),x=>x.toString(16).padStart(2,'0')).join('').toUpperCase();
import { emailConfigured, normalizeEmail, sendEmail, otpEmail, OTP_TTL_MS } from './wallet-email.js';
import { generateRegistrationOptions,verifyRegistrationResponse,generateAuthenticationOptions,verifyAuthenticationResponse } from '@simplewebauthn/server';
const TERMS='wallet-onboarding-2026-12-17';
const SESSION='__Host-gp-wallet', ENROLL='__Host-gp-enroll', PASSKEY='__Host-gp-passkey';
const life=30*86400;
export const PIN_LOCK_MS=300_000; // 5-minute bKash-style inactivity PIN lock
const textBytes=s=>new TextEncoder().encode(s);
const encode=b=>btoa(String.fromCharCode(...b)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
const decode=s=>Uint8Array.from(atob(s.replaceAll('-','+').replaceAll('_','/')+'='.repeat((4-s.length%4)%4)),c=>c.charCodeAt(0));
const normalize=v=>{
 if(typeof v!=='string')return null;
 const s=v.trim().replace(/[০-৯]/g,d=>String('০১২৩৪৫৬৭৮৯'.indexOf(d)));
 return /^01[3-9][0-9]{8}$/.test(s)?'+88'+s:/^\+8801[3-9][0-9]{8}$/.test(s)?s:null;
};
const ALLOWED_WEBAUTHN_HOSTS=['wallet.globalpay.agency','globalpay.agency','www.globalpay.agency'];
export function resolveWebAuthnRegisterRpId(hostname){
 const h=String(hostname||'').toLowerCase();
 if(h==='globalpay.agency'||h.endsWith('.globalpay.agency'))return 'globalpay.agency';
 return h;
}
export function isCompatibleWebAuthnRp(rp,hostname){
 const r=String(rp||'').toLowerCase(),h=String(hostname||'').toLowerCase();
 return Boolean(r&&h&&(r===h||h.endsWith('.'+r)));
}
export function selectPasskeysForHost(rows,hostname){
 const all=Array.isArray(rows)?rows:[];
 if(!all.length)return {status:'none',rows:[],rpID:resolveWebAuthnRegisterRpId(hostname)};
 const compatible=all.filter(r=>isCompatibleWebAuthnRp(r.rp,hostname));
 if(!compatible.length)return {status:'rp_mismatch',rows:[],registeredRp:String(all[0].rp||''),rpID:resolveWebAuthnRegisterRpId(hostname)};
 const parentRp=resolveWebAuthnRegisterRpId(hostname);
 const parentRows=compatible.filter(r=>String(r.rp||'').toLowerCase()===parentRp);
 if(parentRows.length)return {status:'ok',rows:parentRows,rpID:parentRp};
 const hostLower=String(hostname||'').toLowerCase();
 const hostRows=compatible.filter(r=>String(r.rp||'').toLowerCase()===hostLower);
 if(hostRows.length)return {status:'ok',rows:hostRows,rpID:hostLower};
 return {status:'ok',rows:[compatible[0]],rpID:String(compatible[0].rp)};
}
export const normalizePin=v=>typeof v==='string'?v.trim().replace(/[০-৯]/g,d=>String('০১২৩৪৫৬৭৮৯'.indexOf(d))):'';
export const validPin=v=>typeof v==='string'&&/^[0-9]{6}$/.test(normalizePin(v));
const validLegacyPassword=p=>typeof p==='string'&&p.length>=8&&p.length<=128;
const validCredential=(p,pinOnly)=>pinOnly?validPin(p):(validPin(p)||validLegacyPassword(p));
const validName=n=>typeof n==='string'&&n.trim().length>=2&&n.trim().length<=100&&!/[\x00-\x1f\x7f]/.test(n);
const digits=v=>typeof v==='string'?v.trim().replace(/[০-৯]/g,d=>String('০১২৩৪৫৬৭৮৯'.indexOf(d))):'';
const sixDigit=()=>{const buf=new Uint32Array(1),limit=Math.floor(0x100000000/1000000)*1000000;let n;do{crypto.getRandomValues(buf);n=buf[0]}while(n>=limit);return String(n%1000000).padStart(6,'0')};
const verifyConfigured=e=>/^AC[a-f0-9]{32}$/i.test(e.GP_VERIFY_ACCOUNT_SID||'')&&/^VA[a-f0-9]{32}$/i.test(e.GP_VERIFY_SERVICE_SID||'')&&typeof e.GP_VERIFY_AUTH_TOKEN==='string'&&e.GP_VERIFY_AUTH_TOKEN.length>=20;
function set(cookies,name,value,maxAge){cookies.set(name,value,{secure:true,httpOnly:true,sameSite:name===SESSION?'lax':'strict',path:'/',maxAge:value?maxAge:0})}
async function twilio(env,path,fields){
 const url='https://verify.twilio.com/v2/Services/'+env.GP_VERIFY_SERVICE_SID+'/'+path;
 const r=await fetch(url,{method:'POST',redirect:'manual',headers:{Authorization:'Basic '+btoa(env.GP_VERIFY_ACCOUNT_SID+':'+env.GP_VERIFY_AUTH_TOKEN),'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams(fields),signal:AbortSignal.timeout(12000)});
 if(!r.ok)return null;
 return r.json();
}
async function createSession(c,uid,additional=[]){
 const {db,sql,random,digest,token,now,cookies}=c;const key=random();
 await db.batch([...additional,sql('DELETE FROM gp_wallet_sessions WHERE hash=? OR expires<=?',token,now),sql('INSERT INTO gp_wallet_sessions(hash,uid,expires,pin_unlocked_at) VALUES(?,?,?,?)',await digest(key),uid,now+life*1000,now)]);
 set(cookies,SESSION,key,life);
}
export async function checkCredential(c,uid,rawSecret){
 const row=uid?await c.sql('SELECT id,salt,verifier,pin_is_six_digit FROM gp_wallet_users WHERE id=?',uid).first():null;
 const pinOnly=Boolean(row?.pin_is_six_digit);
 const secret=pinOnly?normalizePin(rawSecret):(validPin(rawSecret)?normalizePin(rawSecret):rawSecret);
 if(!validCredential(secret,pinOnly)){
   await c.verifier('000000','wallet-v1',row?.salt||'wallet-invalid');
   return {ok:false,row:null};
 }
 const actual=await c.verifier(secret,'wallet-v1',row?.salt||'wallet-invalid');
 return {ok:Boolean(row&&c.equal(actual,row.verifier)),row};
}
export async function verifyTransactionPin(c,uid,rawPin,biometricToken){
 if(await c.limited('wallet-tx-pin:'+uid,20,300000))return {status:429,code:'too_many_attempts'};
 if(typeof biometricToken==='string'&&biometricToken.length>=20&&biometricToken.length<=128){
   const hash=await c.digest(biometricToken);
   const consumed=await c.sql("DELETE FROM gp_wallet_passkey_challenges WHERE hash=? AND purpose='tx_verified' AND uid=? AND expires>? RETURNING hash",hash,uid,c.now).first();
   if(consumed)return null;
   return {status:403,code:'biometric_expired'};
 }
 const row=await c.sql('SELECT salt,verifier,pin_is_six_digit FROM gp_wallet_users WHERE id=?',uid).first();
 if(!row)return {status:401,code:'unauthorized'};
 if(!row.pin_is_six_digit)return {status:403,code:'pin_setup_required'};
 const pin=normalizePin(rawPin);
 if(!validPin(pin))return {status:400,code:'pin_required'};
 const actual=await c.verifier(pin,'wallet-v1',row.salt);
 if(!c.equal(actual,row.verifier))return {status:403,code:'wrong_pin'};
 return null;
}
export async function walletAuth(c){
 const {b,env,sql,db,cookies,now,reply,digest,random,limited,token,user,request}=c;
 const a=b.action;
 if(a==='wallet-pin-lock'){
   if(!user)return reply(401);
   await sql('UPDATE gp_wallet_sessions SET pin_unlocked_at=0 WHERE hash=? AND uid=?',token,user.uid).run();
   return reply(200,{locked:true});
 }
 if(a==='wallet-pin-unlock'){
   if(!user)return reply(401);
   if(await limited('wallet-pin-unlock:'+user.uid,10,900000))return reply(429,{code:'too_many_attempts'});
   const check=await checkCredential(c,user.uid,b.pin??b.password);
   if(!check.ok)return reply(403,{code:'wrong_pin'});
   let pinIsSixDigit=Boolean(check.row.pin_is_six_digit);
   if(!pinIsSixDigit && b.newPin!==undefined){
     const nextPin=normalizePin(b.newPin),confirmPin=normalizePin(b.confirmPin);
     if(!validPin(nextPin)||nextPin!==confirmPin)return reply(400,{code:'invalid_pin'});
     const salt=random(),stored=await c.verifier(nextPin,'wallet-v1',salt);
     await db.batch([
       sql('UPDATE gp_wallet_users SET salt=?,verifier=?,pin_is_six_digit=1 WHERE id=?',salt,stored,user.uid),
       sql('UPDATE gp_wallet_sessions SET pin_unlocked_at=0 WHERE uid=? AND hash<>?',user.uid,token),
       sql('UPDATE gp_wallet_sessions SET pin_unlocked_at=? WHERE hash=? AND uid=?',now,token,user.uid),
     ]);
     pinIsSixDigit=true;
   }else{
     await sql('UPDATE gp_wallet_sessions SET pin_unlocked_at=? WHERE hash=? AND uid=?',now,token,user.uid).run();
   }
   return reply(200,{unlocked:true,expiresAt:now+PIN_LOCK_MS,pinIsSixDigit});
 }
 if(a==='wallet-pin-change'){
   if(!user)return reply(401);
   if(await limited('wallet-pin-change:'+user.uid,8,900000))return reply(429,{code:'too_many_attempts'});
   const nextPin=normalizePin(b.newPin),confirmPin=normalizePin(b.confirmPin);
   if(!validPin(nextPin)||nextPin!==confirmPin)return reply(400,{code:'invalid_pin'});
   const check=await checkCredential(c,user.uid,b.currentPin??b.password);
   if(!check.ok)return reply(403,{code:'wrong_pin'});
   const salt=random(),stored=await c.verifier(nextPin,'wallet-v1',salt);
   await db.batch([
     sql('UPDATE gp_wallet_users SET salt=?,verifier=?,pin_is_six_digit=1 WHERE id=?',salt,stored,user.uid),
     sql('UPDATE gp_wallet_sessions SET pin_unlocked_at=0 WHERE uid=? AND hash<>?',user.uid,token),
     sql('UPDATE gp_wallet_sessions SET pin_unlocked_at=? WHERE hash=? AND uid=?',now,token,user.uid),
   ]);
   return reply(200,{ok:true,pinIsSixDigit:true});
 }
 if(a==='wallet-otp-start'){
   const phone=normalize(b.phone),name=validName(b.name)?b.name.trim():null;
   if(!phone||!name||b.accepted!==true||(b.link===true&&!user))return reply(400);
   if(!verifyConfigured(env))return reply(503,{code:'sms_unavailable'});
   if(await limited('otp-phone:'+phone,5,900000)||await limited('otp-global',300,900000))return reply(429);
   const link=b.link===true?user.uid:null;
   const previous=await sql('SELECT uid FROM gp_wallet_profiles WHERE phone=? OR uid=?',phone,link).first();
   if(previous)return reply(409,{code:'account_exists'});
   const secret=random(),hash=await digest(secret);
   await db.batch([sql('DELETE FROM gp_wallet_enrollment WHERE expires<=?',now),sql(`INSERT INTO gp_wallet_enrollment(hash,phone,name,uid,session_hash,expires)
       VALUES(?,?,?,?,?,?) ON CONFLICT(phone) DO UPDATE SET hash=excluded.hash,name=excluded.name,uid=excluded.uid,session_hash=excluded.session_hash,sid='',expires=excluded.expires,verified=0,attempts=0`,hash,phone,name,link,link?token:'',now+600000)]);
   let result;
   try{result=await twilio(env,'Verifications',{To:phone,Channel:'sms'})}catch{}
   if(!result||result.status!=='pending'||result.to!==phone||!/^VE[a-f0-9]{32}$/i.test(result.sid||'')){
     await sql('DELETE FROM gp_wallet_enrollment WHERE hash=?',hash).run();return reply(503,{code:'sms_unavailable'});
   }
   const updated=await sql('UPDATE gp_wallet_enrollment SET sid=? WHERE hash=? RETURNING hash',result.sid,hash).first();
   if(!updated)return reply(409);
   set(cookies,ENROLL,secret,600);
   return reply(200,{expiresIn:600});
 }
 if(a==='wallet-otp-check'){
   if(!verifyConfigured(env))return reply(503,{code:'sms_unavailable'});
   if(typeof b.code!=='string'||!/^\d{4,10}$/.test(b.code))return reply(400);
   const hash=await digest(cookies.get(ENROLL)?.value||'');
   const row=await sql("UPDATE gp_wallet_enrollment SET attempts=attempts+1 WHERE hash=? AND expires>? AND verified=0 AND attempts<5 AND sid<>'' AND (uid IS NULL OR (uid=? AND session_hash=?)) RETURNING *",hash,now,user?.uid||'',token).first();
   if(!row)return reply(401,{code:'otp_expired'});
   let result;
   try{result=await twilio(env,'VerificationCheck',{VerificationSid:row.sid,Code:b.code})}catch{return reply(503,{code:'sms_unavailable'})}
   if(!result||result.status!=='approved'||result.to!==row.phone||result.sid!==row.sid)return reply(401,{code:'otp_invalid'});
   const verified=await sql('UPDATE gp_wallet_enrollment SET verified=1,expires=? WHERE hash=? AND sid=? AND verified=0 AND expires>? RETURNING hash',now+600000,hash,row.sid,now).first();
   return reply(verified?200:409);
 }
 if(a==='wallet-signup'){
   const hash=await digest(cookies.get(ENROLL)?.value||'');
   const pin=normalizePin(b.password),confirm=normalizePin(b.confirm);
   if(!validPin(pin)||pin!==confirm||b.accepted!==true)return reply(400,{code:'invalid_pin'});
   const row=await sql('SELECT * FROM gp_wallet_enrollment WHERE hash=? AND verified=1 AND expires>?',hash,now).first();
   if(!row)return reply(401,{code:'otp_expired'});
   let uid=row.uid,stmts=[];
   if(uid){
     const check=await checkCredential(c,uid,b.password);
     if(user?.uid!==uid||row.session_hash!==token||!check.ok)return reply(401);
   }else{
     uid=crypto.randomUUID();const salt=random(),stored=await c.verifier(pin,'wallet-v1',salt);
     stmts.push(sql('INSERT INTO gp_wallet_users(id,salt,verifier,created,pin_is_six_digit) VALUES(?,?,?,?,1)',uid,salt,stored,now));
   }
   const guard="hash=? AND verified=1 AND expires>? AND (uid IS NULL OR (uid=? AND session_hash=? AND EXISTS(SELECT 1 FROM gp_wallet_sessions WHERE hash=? AND uid=? AND expires>?)))";
   const args=[hash,now,uid,token,token,uid,now];
   stmts.push(sql(`INSERT INTO gp_wallet_profiles(uid,phone,name,phone_verified,terms_version,accepted)
     VALUES(?,(SELECT phone FROM gp_wallet_enrollment WHERE ${guard}),(SELECT name FROM gp_wallet_enrollment WHERE ${guard}),?,?,?)`,uid,...args,...args,now,TERMS,now));
   stmts.push(sql('INSERT OR IGNORE INTO gp_wallet_referrals(uid,code,created) VALUES(?,?,?)',uid,genRefCode(),now));
   const signupRef=typeof b.referral==='string'?b.referral.trim().toUpperCase():'';
   if(/^[A-F0-9]{12}$/.test(signupRef)){
     const refOwner=await sql('SELECT uid FROM gp_wallet_referrals WHERE code=?',signupRef).first();
     if(refOwner&&refOwner.uid!==uid)stmts.push(sql('INSERT OR IGNORE INTO gp_referral_signups(referred_uid,referrer_uid,referral_code,created) VALUES(?,?,?,?)',uid,refOwner.uid,signupRef,now));
   }
   try{await createSession(c,uid,stmts)}catch(e){if(/UNIQUE|verification_required|NOT NULL/.test(String(e)))return reply(409);throw e}
   set(cookies,ENROLL,'',0);if(c.push)await c.push();return reply(200,{id:uid,pinIsSixDigit:true});
 }
 if(a==='wallet-easy-signup'){
   // Direct one-step registration with NO OTP: strictly 6-digit numeric PIN.
   const phone=normalize(b.phone),name=validName(b.name)?b.name.trim():null;
   const pin=normalizePin(b.password),confirm=normalizePin(b.confirm);
   const emailGiven=typeof b.email==='string'?b.email.trim()!=='':b.email!=null&&b.email!=='';
   const email=emailGiven?normalizeEmail(b.email):null;
   if(emailGiven&&!email)return reply(400,{code:'invalid_email'});
   if(!phone||!name||!validPin(pin)||pin!==confirm||b.accepted!==true)return reply(400,{code:'invalid_details'});
   if(user)return reply(409,{code:'already_signed_in'});
   if(await limited('easy-signup-phone:'+phone,5,900000)||await limited('easy-signup-all',500,900000))return reply(429);
   if(await sql('SELECT uid FROM gp_wallet_profiles WHERE phone=?',phone).first())return reply(409,{code:'account_exists'});
   if(email&&await sql('SELECT uid FROM gp_wallet_recovery_emails WHERE email=?',email).first())return reply(409,{code:'email_exists'});
   const referral=typeof b.referral==='string'?b.referral.trim().toUpperCase():'';
   const referrer=/^[A-F0-9]{12}$/.test(referral)?await sql('SELECT uid FROM gp_wallet_referrals WHERE code=?',referral).first():null;
   const uid=crypto.randomUUID(),salt=random(),stored=await c.verifier(pin,'wallet-v1',salt),enroll=await digest(random());
   const stmts=[
     sql('INSERT INTO gp_wallet_users(id,salt,verifier,created,pin_is_six_digit) VALUES(?,?,?,?,1)',uid,salt,stored,now),
     sql("INSERT INTO gp_wallet_enrollment(hash,phone,name,uid,session_hash,expires,verified) VALUES(?,?,?,NULL,'',?,1) ON CONFLICT(phone) DO UPDATE SET hash=excluded.hash,name=excluded.name,uid=NULL,session_hash='',sid='',expires=excluded.expires,verified=1,attempts=0",enroll,phone,name,now+600000),
     sql('INSERT INTO gp_wallet_profiles(uid,phone,name,phone_verified,terms_version,accepted) VALUES(?,?,?,0,?,?)',uid,phone,name,TERMS,now),
   ];
   stmts.push(sql('INSERT OR IGNORE INTO gp_wallet_referrals(uid,code,created) VALUES(?,?,?)',uid,genRefCode(),now));
   if(referrer&&referrer.uid!==uid)stmts.push(sql('INSERT OR IGNORE INTO gp_referral_signups(referred_uid,referrer_uid,referral_code,created) VALUES(?,?,?,?)',uid,referrer.uid,referral,now));
   if(email)stmts.push(sql('INSERT INTO gp_wallet_recovery_emails(uid,email,updated) VALUES(?,?,?)',uid,email,now));
   try{await createSession(c,uid,stmts)}catch(e){if(/UNIQUE|verification_required|NOT NULL/.test(String(e)))return reply(409,{code:'account_exists'});throw e}
   if(c.push)await c.push();return reply(200,{id:uid,recoveryEmail:!!email,pinIsSixDigit:true});
 }
 if(a==='wallet-recovery-email'){
   if(!user)return reply(401);
   const email=normalizeEmail(b.email);
   if(!email)return reply(400,{code:'invalid_email'});
   if(await limited('recovery-email:'+user.uid,5,900000)||!(await checkCredential(c,user.uid,b.password)).ok)return reply(401);
   const taken=await sql('SELECT uid FROM gp_wallet_recovery_emails WHERE email=? AND uid<>?',email,user.uid).first();
   if(taken)return reply(409,{code:'email_exists'});
   try{
     const saved=await sql("INSERT INTO gp_wallet_recovery_emails(uid,email,updated) SELECT ?,?,? WHERE EXISTS(SELECT 1 FROM gp_wallet_sessions WHERE hash=? AND uid=? AND expires>?) ON CONFLICT(uid) DO UPDATE SET email=excluded.email,updated=excluded.updated RETURNING email",user.uid,email,now,token,user.uid,now).first();
     if(!saved)return reply(401);
     await sql('UPDATE gp_wallet_email_otp SET consumed=1 WHERE uid=? AND consumed=0',user.uid).run();
     return reply(200,{recoveryEmail:saved.email});
   }catch(e){if(/UNIQUE/.test(String(e)))return reply(409,{code:'email_exists'});throw e}
 }
 if(a==='wallet-recover-start'){
   const email=normalizeEmail(b.email),phone=b.phone?normalize(b.phone):null;
   if(!email||(b.phone&&!phone))return reply(400,{code:'invalid_email'});
   if(!emailConfigured(env))return reply(503,{code:'email_unavailable'});
   if(await limited('recover-email:'+email,5,900000)||await limited('recover-all',300,900000))return reply(429);
   const generic={sent:true,expiresIn:OTP_TTL_MS/1000};
   const owner=await sql('SELECT r.uid,p.name,p.phone FROM gp_wallet_recovery_emails r LEFT JOIN gp_wallet_profiles p ON p.uid=r.uid WHERE r.email=?',email).first();
   if(!owner||(phone&&owner.phone!==phone))return reply(200,generic);
   const latest=await sql('SELECT created FROM gp_wallet_email_otp WHERE uid=? ORDER BY created DESC LIMIT 1',owner.uid).first();
   if(latest&&latest.created>now-60000)return reply(200,generic);
   const id=crypto.randomUUID(),salt=random(),code=sixDigit(),codeHash=await digest(salt+':'+code);
   await db.batch([
     sql('DELETE FROM gp_wallet_email_otp WHERE expires<=? OR (consumed=1 AND created<?)',now-86400000,now-86400000),
     sql('UPDATE gp_wallet_email_otp SET consumed=1 WHERE uid=? AND consumed=0',owner.uid),
     sql('INSERT INTO gp_wallet_email_otp(id,uid,email,salt,code_hash,created,expires) VALUES(?,?,?,?,?,?,?)',id,owner.uid,email,salt,codeHash,now,now+OTP_TTL_MS)
   ]);
   if(!await sendEmail(env,email,otpEmail(code,owner.name))){
     await sql('DELETE FROM gp_wallet_email_otp WHERE id=?',id).run();return reply(503,{code:'email_unavailable'});
   }
   return reply(200,generic);
 }
 if(a==='wallet-recover-reset'){
   const email=normalizeEmail(b.email),code=digits(b.code);
   const pin=normalizePin(b.password),confirm=normalizePin(b.confirm);
   if(!email||!/^\d{6}$/.test(code))return reply(400,{code:'otp_invalid'});
   if(!validPin(pin)||pin!==confirm)return reply(400,{code:'invalid_pin'});
   if(await limited('recover-reset-email:'+email,12,900000))return reply(429);
   const row=await sql('UPDATE gp_wallet_email_otp SET attempts=attempts+1 WHERE id=(SELECT id FROM gp_wallet_email_otp WHERE email=? AND consumed=0 AND expires>? AND attempts<5 ORDER BY created DESC LIMIT 1) RETURNING *',email,now).first();
   if(!row)return reply(401,{code:'otp_expired'});
   if(!c.equal(await digest(row.salt+':'+code),row.code_hash))return reply(401,{code:'otp_invalid'});
   const current=await sql('SELECT email FROM gp_wallet_recovery_emails WHERE uid=?',row.uid).first();
   if(!current||current.email!==row.email)return reply(401,{code:'otp_expired'});
   const salt=random(),stored=await c.verifier(pin,'wallet-v1',salt);
   const consumed=await sql('UPDATE gp_wallet_email_otp SET consumed=1 WHERE id=? AND consumed=0 AND expires>? RETURNING uid',row.id,Date.now()).first();
   if(!consumed)return reply(401,{code:'otp_expired'});
   await db.batch([
     sql('UPDATE gp_wallet_users SET salt=?,verifier=?,pin_is_six_digit=1 WHERE id=?',salt,stored,row.uid),
     sql('DELETE FROM gp_wallet_sessions WHERE uid=?',row.uid),
     sql('UPDATE gp_wallet_email_otp SET consumed=1 WHERE uid=?',row.uid)
   ]);
   await createSession(c,row.uid);return reply(200,{id:row.uid,pinIsSixDigit:true});
 }
 if(a==='wallet-passkey-revoke'){
   if(!user||await limited('passkey-revoke:'+user.uid,5,900000)||!(await checkCredential(c,user.uid,b.password)).ok)return reply(401);
   await sql('DELETE FROM gp_wallet_passkeys WHERE uid=? AND EXISTS(SELECT 1 FROM gp_wallet_sessions WHERE hash=? AND uid=? AND expires>?)',user.uid,token,user.uid,now).run();
   return reply(200);
 }
 if(a==='wallet-profile'){
   if(!user)return reply(401);
   const [row,rec,pk]=await db.batch([
     sql('SELECT name,phone,phone_verified FROM gp_wallet_profiles WHERE uid=?',user.uid),
     sql('SELECT email FROM gp_wallet_recovery_emails WHERE uid=?',user.uid),
     sql('SELECT rp FROM gp_wallet_passkeys WHERE uid=?',user.uid),
   ]);
   const reqOrigin=request.headers.get('origin')||request.url||'';
   let reqHost='';try{reqHost=new URL(reqOrigin).hostname;}catch{}
   const allPk=pk.results||[];
   const selPk=reqHost?selectPasskeysForHost(allPk,reqHost):{status:allPk.length?'ok':'none',rows:allPk};
   return reply(200,{profile:row.results[0]||null,recoveryEmail:rec.results[0]?.email||null,pinIsSixDigit:Boolean(user.pin_is_six_digit),passkeyCount:selPk.status==='ok'?selPk.rows.length:0,totalPasskeyCount:allPk.length,passkeyRpMismatch:selPk.status==='rp_mismatch'});
 }
 if(a==='wallet-phone-login'){
   const phone=normalize(b.phone);
   if(!phone)return reply(400);
   if(await limited('wallet-auth-phone:'+phone,10,900000)||await limited('wallet-auth-all',400,900000))return reply(429);
   if(typeof b.password!=='string'||!b.password)return reply(400);
   const row=await sql('SELECT uid FROM gp_wallet_profiles WHERE phone=?',phone).first();
   const check=await checkCredential(c,row?.uid,b.password);
   if(!check.ok)return reply(401);
   await createSession(c,row.uid);return reply(200,{id:row.uid,pinIsSixDigit:Boolean(check.row.pin_is_six_digit)});
 }
 // WebAuthn RP scope is the exact approved browser origin, not the proxy backend.
 const origin=request.headers.get('origin');
 if(!origin)return reply(403);
 const rp=new URL(origin);
 if(rp.protocol!=='https:'||!ALLOWED_WEBAUTHN_HOSTS.includes(rp.hostname))return reply(403);
 const registerRpID=resolveWebAuthnRegisterRpId(rp.hostname);
 if(a==='wallet-passkey-register-options'||a==='wallet-passkey-login-options'){
   const register=a==='wallet-passkey-register-options';
   if(await limited('passkey-req:'+(register&&user?user.uid:'global'),30,900000))return reply(429);
   let options;
   if(register){
     if(!user||!(await checkCredential(c,user.uid,b.password)).ok)return reply(401);
     const profile=await sql('SELECT name,phone FROM gp_wallet_profiles WHERE uid=?',user.uid).first();
     if(!profile)return reply(409,{code:'phone_required'});
     const existing=await sql('SELECT id FROM gp_wallet_passkeys WHERE uid=? AND rp=?',user.uid,registerRpID).all();
     if(existing.results.length>=10)return reply(409,{code:'passkey_limit'});
     options=await generateRegistrationOptions({rpName:'Global Pay',rpID:registerRpID,userID:textBytes(user.uid),userName:profile.phone,userDisplayName:profile.name,attestationType:'none',excludeCredentials:existing.results,authenticatorSelection:{authenticatorAttachment:'platform',residentKey:'preferred',userVerification:'required'}});
   }else options=await generateAuthenticationOptions({rpID:registerRpID,userVerification:'required'});
   const secret=random(),hash=await digest(secret);
   await db.batch([sql('DELETE FROM gp_wallet_passkey_challenges WHERE expires<=? OR hash=?',now,await digest(cookies.get(PASSKEY)?.value||'')),sql('INSERT INTO gp_wallet_passkey_challenges VALUES(?,?,?,?,?,?,?)',hash,options.challenge,origin,register?'register':'login',register?user.uid:null,register?token:'',now+180000)]);
   set(cookies,PASSKEY,secret,180);return reply(200,{options});
 }
 if(a==='wallet-passkey-register'||a==='wallet-passkey-login'){
   const register=a==='wallet-passkey-register';
   const hash=await digest(cookies.get(PASSKEY)?.value||'');
   const challenge=await sql('DELETE FROM gp_wallet_passkey_challenges WHERE hash=? AND purpose=? AND origin=? AND expires>? AND (uid IS NULL OR (uid=? AND session_hash=?)) RETURNING *',hash,register?'register':'login',origin,now,user?.uid||'',token).first();
   set(cookies,PASSKEY,'',0);
   if(!challenge||!b.response||typeof b.response.id!=='string')return reply(401,{code:'challenge_expired'});
   try{
     if(register){
       const result=await verifyRegistrationResponse({response:b.response,expectedChallenge:challenge.challenge,expectedOrigin:origin,expectedRPID:registerRpID,requireUserVerification:true});
       if(!result.verified||!result.registrationInfo)return reply(401,{code:'passkey_verify_failed'});
       const credential=result.registrationInfo.credential;
       const inserted=await sql('INSERT INTO gp_wallet_passkeys(id,uid,rp,public_key,counter,created) SELECT ?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM gp_wallet_sessions WHERE hash=? AND uid=? AND expires>?) RETURNING id',credential.id,user.uid,registerRpID,encode(credential.publicKey),credential.counter,now,token,user.uid,now).first();
       return reply(inserted?200:401);
     }
     const row=await sql('SELECT * FROM gp_wallet_passkeys WHERE id=?',b.response.id).first();
     if(!row||!isCompatibleWebAuthnRp(row.rp,rp.hostname)||b.response.response?.userHandle!==encode(textBytes(row.uid)))return reply(401,{code:'passkey_verify_failed'});
     const result=await verifyAuthenticationResponse({response:b.response,expectedChallenge:challenge.challenge,expectedOrigin:origin,expectedRPID:row.rp,credential:{id:row.id,publicKey:decode(row.public_key),counter:row.counter},requireUserVerification:true});
     if(!result.verified)return reply(401,{code:'passkey_verify_failed'});
     const update=await sql('UPDATE gp_wallet_passkeys SET counter=? WHERE id=? AND counter=? RETURNING id',result.authenticationInfo.newCounter,row.id,row.counter).first();
     if(!update)return reply(409);
     await createSession(c,row.uid);return reply(200,{id:row.uid});
   }catch{return reply(401,{code:'passkey_verify_failed'})}
 }
 if(a==='wallet-passkey-unlock-options'||a==='wallet-passkey-tx-options'){
   if(!user)return reply(401);
   if(await limited('passkey-bio-req:'+user.uid,30,900000))return reply(429,{code:'too_many_attempts'});
   const allRows=await sql('SELECT id,rp FROM gp_wallet_passkeys WHERE uid=?',user.uid).all();
   const sel=selectPasskeysForHost(allRows.results,rp.hostname);
   if(sel.status==='none')return reply(404,{code:'no_passkey'});
   if(sel.status==='rp_mismatch')return reply(409,{code:'passkey_rp_mismatch',registeredRp:sel.registeredRp});
   const options=await generateAuthenticationOptions({rpID:sel.rpID,userVerification:'required',allowCredentials:sel.rows.map(r=>({id:r.id}))});
   const purpose=a==='wallet-passkey-unlock-options'?'unlock':'tx';
   const secret=random(),hash=await digest(secret);
   await db.batch([
     sql('DELETE FROM gp_wallet_passkey_challenges WHERE expires<=? OR hash=?',now,await digest(cookies.get(PASSKEY)?.value||'')),
     sql('INSERT INTO gp_wallet_passkey_challenges VALUES(?,?,?,?,?,?,?)',hash,options.challenge,origin,purpose,user.uid,token,now+180000),
   ]);
   set(cookies,PASSKEY,secret,180);return reply(200,{options});
 }
 if(a==='wallet-passkey-unlock'||a==='wallet-passkey-tx-verify'){
   if(!user)return reply(401);
   const purpose=a==='wallet-passkey-unlock'?'unlock':'tx';
   const hash=await digest(cookies.get(PASSKEY)?.value||'');
   const challenge=await sql('DELETE FROM gp_wallet_passkey_challenges WHERE hash=? AND purpose=? AND origin=? AND expires>? AND uid=? AND session_hash=? RETURNING *',hash,purpose,origin,now,user.uid,token).first();
   set(cookies,PASSKEY,'',0);
   if(!challenge||!b.response||typeof b.response.id!=='string')return reply(401,{code:'challenge_expired'});
   try{
     const row=await sql('SELECT * FROM gp_wallet_passkeys WHERE id=? AND uid=?',b.response.id,user.uid).first();
     if(!row||!isCompatibleWebAuthnRp(row.rp,rp.hostname))return reply(401,{code:'passkey_verify_failed'});
     const result=await verifyAuthenticationResponse({response:b.response,expectedChallenge:challenge.challenge,expectedOrigin:origin,expectedRPID:row.rp,credential:{id:row.id,publicKey:decode(row.public_key),counter:row.counter},requireUserVerification:true});
     if(!result.verified)return reply(401,{code:'passkey_verify_failed'});
     const update=await sql('UPDATE gp_wallet_passkeys SET counter=? WHERE id=? AND counter=? RETURNING id',result.authenticationInfo.newCounter,row.id,row.counter).first();
     if(!update)return reply(409);
     if(purpose==='unlock'){
       await sql('UPDATE gp_wallet_sessions SET pin_unlocked_at=? WHERE hash=? AND uid=?',now,token,user.uid).run();
       return reply(200,{unlocked:true,expiresAt:now+PIN_LOCK_MS,pinIsSixDigit:Boolean(user.pin_is_six_digit)});
     }
     const bioSecret=random(),bioHash=await digest(bioSecret);
     await sql("INSERT INTO gp_wallet_passkey_challenges VALUES(?,?,'','tx_verified',?,?,?)",bioHash,bioHash,user.uid,token,now+60000).run();
     return reply(200,{biometricToken:bioSecret,expiresInMs:60000});
   }catch{return reply(401,{code:'passkey_verify_failed'})}
 }
 return reply(400);
}
