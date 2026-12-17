import { generateRegistrationOptions,verifyRegistrationResponse,generateAuthenticationOptions,verifyAuthenticationResponse } from '@simplewebauthn/server';
const TERMS='wallet-onboarding-2026-12-17';
const SESSION='__Host-gp-wallet', ENROLL='__Host-gp-enroll', PASSKEY='__Host-gp-passkey';
const life=30*86400;
const textBytes=s=>new TextEncoder().encode(s);
const encode=b=>btoa(String.fromCharCode(...b)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
const decode=s=>Uint8Array.from(atob(s.replaceAll('-','+').replaceAll('_','/')+'='.repeat((4-s.length%4)%4)),c=>c.charCodeAt(0));
const normalize=v=>{
 if(typeof v!=='string')return null;
 const s=v.trim().replace(/[০-৯]/g,d=>String('০১২৩৪৫৬৭৮৯'.indexOf(d)));
 return /^01[3-9][0-9]{8}$/.test(s)?'+88'+s:/^\+8801[3-9][0-9]{8}$/.test(s)?s:null;
};
const validPassword=p=>typeof p==='string'&&p.length>=12&&p.length<=128;
const validName=n=>typeof n==='string'&&n.trim().length>=2&&n.trim().length<=100&&!/[\x00-\x1f\x7f]/.test(n);
const verifyConfigured=e=>/^AC[a-f0-9]{32}$/i.test(e.GP_VERIFY_ACCOUNT_SID||'')&&/^VA[a-f0-9]{32}$/i.test(e.GP_VERIFY_SERVICE_SID||'')&&typeof e.GP_VERIFY_AUTH_TOKEN==='string'&&e.GP_VERIFY_AUTH_TOKEN.length>=20;
function set(cookies,name,value,maxAge){cookies.set(name,value,{secure:true,httpOnly:true,sameSite:'strict',path:'/',maxAge:value?maxAge:0})}
async function twilio(env,path,fields){
 const url='https://verify.twilio.com/v2/Services/'+env.GP_VERIFY_SERVICE_SID+'/'+path;
 const r=await fetch(url,{method:'POST',redirect:'manual',headers:{Authorization:'Basic '+btoa(env.GP_VERIFY_ACCOUNT_SID+':'+env.GP_VERIFY_AUTH_TOKEN),'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams(fields),signal:AbortSignal.timeout(12000)});
 if(!r.ok)return null;
 return r.json();
}
async function createSession(c,uid,additional=[]){
 const {db,sql,random,digest,token,now,cookies}=c;const key=random();
 await db.batch([...additional,sql('DELETE FROM gp_wallet_sessions WHERE hash=? OR expires<=?',token,now),sql('INSERT INTO gp_wallet_sessions VALUES(?,?,?)',await digest(key),uid,now+life*1000)]);
 set(cookies,SESSION,key,life);
}
async function checkPassword(c,uid,password){
 if(!validPassword(password))return false;
 const row=uid?await c.sql('SELECT * FROM gp_wallet_users WHERE id=?',uid).first():null;
 const actual=await c.verifier(password,'wallet-v1',row?.salt||'wallet-invalid');
 return Boolean(row&&c.equal(actual,row.verifier));
}
export async function walletAuth(c){
 const {b,env,sql,db,cookies,now,reply,digest,random,limited,ip,token,user,request}=c;
 const a=b.action;
 if(a==='wallet-otp-start'){
   const phone=normalize(b.phone),name=validName(b.name)?b.name.trim():null;
   if(!phone||!name||b.accepted!==true||(b.link===true&&!user))return reply(400);
   if(!verifyConfigured(env))return reply(503,{code:'sms_unavailable'});
   if(await limited('otp-ip:'+ip,4,900000)||await limited('otp-phone:'+phone,3,900000)||await limited('otp-global',100,900000))return reply(429);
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
   if(!validPassword(b.password)||b.password!==b.confirm||b.accepted!==true)return reply(400);
   const row=await sql('SELECT * FROM gp_wallet_enrollment WHERE hash=? AND verified=1 AND expires>?',hash,now).first();
   if(!row)return reply(401,{code:'otp_expired'});
   let uid=row.uid,stmts=[];
   if(uid){
     if(user?.uid!==uid||row.session_hash!==token||!await checkPassword(c,uid,b.password))return reply(401);
   }else{
     uid=crypto.randomUUID();const salt=random(),stored=await c.verifier(b.password,'wallet-v1',salt);
     stmts.push(sql('INSERT INTO gp_wallet_users VALUES(?,?,?,?)',uid,salt,stored,now));
   }
   // A verification token cannot be replaced or replayed between read and commit.
   const guard="hash=? AND verified=1 AND expires>? AND (uid IS NULL OR (uid=? AND session_hash=? AND EXISTS(SELECT 1 FROM gp_wallet_sessions WHERE hash=? AND uid=? AND expires>?)))";
   const args=[hash,now,uid,token,token,uid,now];
   stmts.push(sql(`INSERT INTO gp_wallet_profiles(uid,phone,name,phone_verified,terms_version,accepted)
     VALUES(?,(SELECT phone FROM gp_wallet_enrollment WHERE ${guard}),(SELECT name FROM gp_wallet_enrollment WHERE ${guard}),?,?,?)`,uid,...args,...args,now,TERMS,now));
   try{await createSession(c,uid,stmts)}catch(e){if(/UNIQUE|verification_required|NOT NULL/.test(String(e)))return reply(409);throw e}
   set(cookies,ENROLL,'',0);return reply(200,{id:uid});
 }
 if(a==='wallet-passkey-revoke'){
   if(!user||await limited('passkey-revoke:'+ip,5,900000)||!await checkPassword(c,user.uid,b.password))return reply(401);
   await sql('DELETE FROM gp_wallet_passkeys WHERE uid=? AND EXISTS(SELECT 1 FROM gp_wallet_sessions WHERE hash=? AND uid=? AND expires>?)',user.uid,token,user.uid,now).run();
   return reply(200);
 }
 if(a==='wallet-profile'){
   if(!user)return reply(401);
   const row=await sql('SELECT name,phone,phone_verified FROM gp_wallet_profiles WHERE uid=?',user.uid).first();
   return reply(200,{profile:row||null});
 }
 if(a==='wallet-phone-login'){
   if(await limited('wallet-auth:'+ip,5,900000)||await limited('wallet-auth-all',100,900000))return reply(429);
   const phone=normalize(b.phone);
   if(!phone||!validPassword(b.password))return reply(400);
   const row=await sql('SELECT uid FROM gp_wallet_profiles WHERE phone=?',phone).first();
   if(!await checkPassword(c,row?.uid,b.password))return reply(401);
   await createSession(c,row.uid);return reply(200,{id:row.uid});
 }
 // WebAuthn RP scope is the exact approved browser origin, not the proxy backend.
 const origin=request.headers.get('origin');
 if(!origin)return reply(403);
 const rp=new URL(origin);
 if(rp.protocol!=='https:'||!['wallet.globalpay.agency','globalpay.agency','www.globalpay.agency'].includes(rp.hostname))return reply(403);
 const rpID=rp.hostname;
 if(a==='wallet-passkey-register-options'||a==='wallet-passkey-login-options'){
   if(await limited('passkey-ip:'+ip,10,900000))return reply(429);
   const register=a==='wallet-passkey-register-options';
   let options;
   if(register){
     if(!user||!await checkPassword(c,user.uid,b.password))return reply(401);
     const profile=await sql('SELECT name,phone FROM gp_wallet_profiles WHERE uid=?',user.uid).first();
     if(!profile)return reply(409,{code:'phone_required'});
     const existing=await sql('SELECT id FROM gp_wallet_passkeys WHERE uid=? AND rp=?',user.uid,rpID).all();
     if(existing.results.length>=10)return reply(409,{code:'passkey_limit'});
     options=await generateRegistrationOptions({rpName:'Global Pay',rpID,userID:textBytes(user.uid),userName:profile.phone,userDisplayName:profile.name,attestationType:'none',excludeCredentials:existing.results,authenticatorSelection:{residentKey:'required',userVerification:'required'}});
   }else options=await generateAuthenticationOptions({rpID,userVerification:'required'});
   const secret=random(),hash=await digest(secret);
   await db.batch([sql('DELETE FROM gp_wallet_passkey_challenges WHERE expires<=? OR hash=?',now,await digest(cookies.get(PASSKEY)?.value||'')),sql('INSERT INTO gp_wallet_passkey_challenges VALUES(?,?,?,?,?,?,?)',hash,options.challenge,origin,register?'register':'login',register?user.uid:null,register?token:'',now+180000)]);
   set(cookies,PASSKEY,secret,180);return reply(200,{options});
 }
 if(a==='wallet-passkey-register'||a==='wallet-passkey-login'){
   const register=a==='wallet-passkey-register';
   const hash=await digest(cookies.get(PASSKEY)?.value||'');
   const challenge=await sql('DELETE FROM gp_wallet_passkey_challenges WHERE hash=? AND purpose=? AND origin=? AND expires>? AND (uid IS NULL OR (uid=? AND session_hash=?)) RETURNING *',hash,register?'register':'login',origin,now,user?.uid||'',token).first();
   set(cookies,PASSKEY,'',0);
   if(!challenge||!b.response||typeof b.response.id!=='string')return reply(401);
   try{
     if(register){
       const result=await verifyRegistrationResponse({response:b.response,expectedChallenge:challenge.challenge,expectedOrigin:origin,expectedRPID:rpID,requireUserVerification:true});
       if(!result.verified||!result.registrationInfo)return reply(401);
       const credential=result.registrationInfo.credential;
       const inserted=await sql('INSERT INTO gp_wallet_passkeys(id,uid,rp,public_key,counter,created) SELECT ?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM gp_wallet_sessions WHERE hash=? AND uid=? AND expires>?) RETURNING id',credential.id,user.uid,rpID,encode(credential.publicKey),credential.counter,now,token,user.uid,now).first();
       return reply(inserted?200:401);
     }
     const row=await sql('SELECT * FROM gp_wallet_passkeys WHERE id=? AND rp=?',b.response.id,rpID).first();
     if(!row||b.response.response?.userHandle!==encode(textBytes(row.uid)))return reply(401);
     const result=await verifyAuthenticationResponse({response:b.response,expectedChallenge:challenge.challenge,expectedOrigin:origin,expectedRPID:rpID,credential:{id:row.id,publicKey:decode(row.public_key),counter:row.counter},requireUserVerification:true});
     if(!result.verified)return reply(401);
     const update=await sql('UPDATE gp_wallet_passkeys SET counter=? WHERE id=? AND counter=? RETURNING id',result.authenticationInfo.newCounter,row.id,row.counter).first();
     if(!update)return reply(409);
     await createSession(c,row.uid);return reply(200,{id:row.uid});
   }catch{return reply(401)}
 }
 return reply(400);
}
