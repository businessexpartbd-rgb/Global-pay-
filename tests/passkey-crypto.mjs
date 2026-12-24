// Synthetic cryptographic authenticator (not a real biometric or SMS).
import assert from 'node:assert/strict';
import { createHash,generateKeyPairSync,randomBytes,sign } from 'node:crypto';
import { encodeCBOR } from '@levischuck/tiny-cbor';
const enc=x=>Buffer.from(x).toString('base64url');
const digest=x=>createHash('sha256').update(x).digest();
export async function passkeyTest({fetcher,account,password}){
 const origin='https://wallet.globalpay.agency';
 async function call(action,data={},cookie='',expected=200){
  const r=await fetcher(origin+'/app/control',{method:'POST',headers:{Origin:origin,Cookie:cookie,'X-GP':'1','Content-Type':'application/json'},body:JSON.stringify({action,...data})});
  const body=await r.json();assert.equal(r.status,expected,action+': '+JSON.stringify(body));return {...body,cookie:(r.headers.getSetCookie?.()||[r.headers.get('set-cookie')]).filter(Boolean).map(v=>v.split(';')[0]).find(v=>v.startsWith('__Host-gp-wallet='))||(r.headers.get('set-cookie')||'').split(';')[0]};
 }
 const registration=await call('wallet-passkey-register-options',{password},account.cookie);
 const {publicKey,privateKey}=generateKeyPairSync('ec',{namedCurve:'prime256v1'});
 const jwk=publicKey.export({format:'jwk'}),id=randomBytes(32),id64=enc(id);
 const cose=encodeCBOR(new Map([[1,2],[3,-7],[-1,1],[-2,Buffer.from(jwk.x,'base64url')],[-3,Buffer.from(jwk.y,'base64url')]]));
 assert.equal(registration.options.rp.id,'globalpay.agency');
 const rpHash=digest(registration.options.rp.id);
 const authData=Buffer.concat([rpHash,Buffer.from([0x45]),Buffer.alloc(4),Buffer.alloc(16),Buffer.from([0,id.length]),id,Buffer.from(cose)]);
 const client=Buffer.from(JSON.stringify({type:'webauthn.create',challenge:registration.options.challenge,origin,crossOrigin:false}));
 const attestation=encodeCBOR(new Map([['fmt','none'],['attStmt',new Map()],['authData',authData]]));
 const response={id:id64,rawId:id64,type:'public-key',clientExtensionResults:{},response:{clientDataJSON:enc(client),attestationObject:enc(attestation),transports:['internal']}};
 await call('wallet-passkey-register',{response},account.cookie+'; '+registration.cookie);
 await call('wallet-passkey-register',{response},account.cookie+'; '+registration.cookie,401);
 const assertion=await call('wallet-passkey-login-options');
 const data=Buffer.concat([rpHash,Buffer.from([5]),Buffer.from([0,0,0,1])]);
 const json=Buffer.from(JSON.stringify({type:'webauthn.get',challenge:assertion.options.challenge,origin,crossOrigin:false}));
 const sig=sign('sha256',Buffer.concat([data,digest(json)]),privateKey);
 const auth={id:id64,rawId:id64,type:'public-key',clientExtensionResults:{},response:{clientDataJSON:enc(json),authenticatorData:enc(data),signature:enc(sig),userHandle:enc(account.id)}};
 const logged=await call('wallet-passkey-login',{response:auth},assertion.cookie);
 assert.equal(logged.id,account.id);
 await call('wallet-passkey-login',{response:auth},assertion.cookie,401);
 await call('wallet-passkey-revoke',{password},logged.cookie);
 const next=await call('wallet-passkey-login-options');
 await call('wallet-passkey-login',{response:auth},next.cookie,401);
 console.log('WebAuthn cryptographic registration, assertion, replay rejection and revocation passed');
}
