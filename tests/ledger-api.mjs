// Against a disposable D1 database on local Wrangler only. Never use production.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
assert(globalThis.__ledgerTestFetch,"Run tests/ledger-worker.mjs; never send real SMS in tests");
const base='http://localhost:8796';
const secret=process.env.LOCAL_TEST_TOKEN;
assert(secret && secret.length>=32);
async function call(action,data={},cookie='',status=200,origin=base,ip){
 if(['wallet-login','wallet-phone-login','wallet-easy-signup','wallet-signup','wallet-recover-reset'].includes(action)&&!Object.hasOwn(data,'turnstileToken'))data={...data,turnstileToken:'local-test|'+action+'|'+randomUUID()};
 const r=await (globalThis.__ledgerTestFetch||fetch)(base+'/app/control',{method:'POST',headers:{Origin:origin,Cookie:cookie,'Content-Type':'application/json','X-GP':'1',...(ip?{'cf-connecting-ip':ip}:{})},body:JSON.stringify({action,...data})});
 const body=await r.json();
 if(status!==null)assert.equal(r.status,status,action+': '+JSON.stringify(body));
 const raw=r.headers.get('set-cookie');
 if(raw)for(const flag of [/HttpOnly/i,/Secure/i,/SameSite=(Strict|Lax)/i,/Path=\//])assert.match(raw,flag);
 return {...body,codeStatus:r.status,cookie:raw?.split(';')[0]};
}
const password="12345678";
const owner=(await call('setup',{email:'owner@example.test',confirmEmail:'owner@example.test',code:secret,confirmCode:secret})).cookie;
await call('wallet-register',{password},'',410);
const details={phone:'01700000019',name:'Easy Account',password,confirm:password,accepted:true};
await call('wallet-easy-signup',{...details,turnstileToken:''},'',400);
await call('wallet-easy-signup',{...details,turnstileToken:'invalid'},'',400);
await call('wallet-easy-signup',{...details,turnstileToken:'local-test|wallet-easy-signup|wrong-host'},'',400);
await call('wallet-easy-signup',{...details,turnstileToken:'local-test|wallet-phone-login|'+randomUUID()},'',400);
await call('wallet-easy-signup',{...details,password:'1234567',confirm:'1234567'},'',400);
const challenge='local-test|wallet-easy-signup|'+randomUUID();
const easy=await call('wallet-easy-signup',{...details,turnstileToken:challenge});
await call('wallet-easy-signup',{...details,phone:'01700000018',turnstileToken:challenge},'',400);
await call('wallet-phone-login',{phone:details.phone,password},'');
await call('wallet-signup',{password,confirm:password,accepted:true},'',401);
async function signup(phone,name){
 const start=await call('wallet-otp-start',{phone,name,accepted:true},'');
 await call('wallet-otp-check',{code:'000000'},start.cookie,401);
 await call('wallet-signup',{password,confirm:password,accepted:true},start.cookie,401);
 await call('wallet-otp-check',{code:'123456'},start.cookie);
 await call('wallet-signup',{password,confirm:'mismatch',accepted:true},start.cookie,400);
 const result=await call('wallet-signup',{password,confirm:password,accepted:true},start.cookie);
 await call('wallet-signup',{password,confirm:password,accepted:true},start.cookie,401);
 assert.equal((await call('wallet-profile',{},result.cookie)).profile.name,name);
 return result;
}
const a=await signup('01700000011','Test One'),b=await signup('01700000012','Test Two');
await call('wallet-otp-start',{phone:'01700000011',name:'Other',accepted:true},'',409);
await call('wallet-phone-login',{phone:'01700000011',password:'incorrect-password'},'',401);
const byPhone=await call('wallet-phone-login',{phone:'01700000011',password},'');
assert.equal(byPhone.id,a.id);
if(globalThis.__ledgerTestFetch){const {passkeyTest}=await import('./passkey-crypto.mjs');await passkeyTest({fetcher:globalThis.__ledgerTestFetch,account:a,password})}
await call('wallet-passkey-login-options',{},'',403); // HTTP origin cannot create a passkey

const aa=a.cookie,bb=b.cookie;
const homeURL=base+'/app/?lang=en';
const home=await (globalThis.__ledgerTestFetch||fetch)(homeURL,{headers:{Cookie:aa},redirect:'manual'});
// Since 386f93e signed-in customers keep the primary app home (no redirect to /app/wallet/).
assert.equal(home.status,200);assert.match(home.headers.get('cache-control'),/no-store/);
const guestHome=await (globalThis.__ledgerTestFetch||fetch)(homeURL,{redirect:'manual'});
assert.equal(guestHome.status,200);

const raster='data:image/webp;base64,UklGRiQAAABXRUJQVlA4IBgAAAAwAQCdASoEAAQAAUAmJaQAA3AA/vz0AAA=';
await call('wallet-display-save',{name:'Display One',avatar:raster},'',401);
await call('wallet-display-save',{name:'Display One',avatar:'data:image/svg+xml;base64,AAAA'},aa,400);
await call('wallet-display-save',{name:'Display One',avatar:raster,uid:b.id},aa);
assert.deepEqual((await call('wallet-customization',{},aa)).display,{display_name:'Display One',avatar:raster});
assert.equal((await call('wallet-customization',{},bb)).display,null);
// Since 9b141b8 a display-name save also updates gp_wallet_profiles.name so SSR and profile reads match.
assert.equal((await call('wallet-profile',{},aa)).profile.name,'Display One');
await call('wallet-display-save',{name:'New Display'},aa);
assert.equal((await call('wallet-customization',{},aa)).display.avatar,raster);
await call('wallet-display-save',{name:'New Display',avatar:null},aa);
assert.equal((await call('wallet-customization',{},aa)).display.avatar,null);
await call('ledger-banner-save',{slot:1,title:'Offer',image:raster},aa,401);
await call('ledger-banner-save',{slot:11,title:'Offer',image:raster},owner,400);
await call('ledger-banner-save',{slot:10,title:'Offer',image:raster},owner);
assert.equal((await call('wallet-banners',{},bb)).banners[0].image,raster);
const publicPage=await globalThis.__ledgerTestFetch(base+'/app/');
assert.equal(publicPage.status,200);
const html=await publicPage.text(),path=html.match(/\/app\/banner\/10\?v=\d+/)?.[0];
assert(path,'published banner appears on public app');
const image=await globalThis.__ledgerTestFetch(base+path);assert.equal(image.status,200);assert.equal(image.headers.get('content-type'),'image/webp');
assert.deepEqual(Buffer.from(await image.arrayBuffer()),Buffer.from(raster.split(',')[1],'base64'));
await call('ledger-banner-delete',{slot:10},owner);
assert.equal((await call('wallet-banners',{},aa)).banners.length,0);

await call('ledger-list',{},aa,401);await call('wallet-state',{},owner,401);
await call('wallet-state',{},aa,403,'https://example.org');
await call('ledger-channel',{provider:'bkash',destination:'01700000001',enabled:true,accountType:'personal'},owner);
const deposit={accountType:'personal',kind:'deposit',provider:'bkash',destination:'01700000001',sender:'01700000002',trx:'LOCAL1234',amount:10000,nonce:randomUUID()};
assert.equal((await call('wallet-state',{},aa)).providers[0].account_type,'personal');
// Test a separate simulated client address so the original rate-limit coverage is unchanged.
const channelCall=(action,data,cookie,status=200)=>call(action,data,cookie,status,base,'192.0.2.25');
// The wallet exposes only owner-enabled provider channels, with the actual configured numbers.
await channelCall('ledger-channel',{provider:'nagad',destination:'01800000001',enabled:true,accountType:'agent'},owner);
await channelCall('ledger-channel',{provider:'rocket',destination:'019000000012',enabled:true,accountType:'personal'},owner);
const configured=(await channelCall('wallet-state',{},aa)).providers;
assert.deepEqual(configured.map(({provider,destination,account_type})=>[provider,destination,account_type]),[
 ['bkash','01700000001','personal'],['nagad','01800000001','agent'],['rocket','019000000012','personal']
]);
await channelCall('ledger-channel',{provider:'nagad',destination:'01800000001',enabled:false,accountType:'agent'},owner);
assert(!(await channelCall('wallet-state',{},aa)).providers.some(x=>x.provider==='nagad'));
await channelCall('ledger-channel',{provider:'nagad',destination:'01800000001',enabled:true,accountType:'agent'},aa,401);

await call('wallet-order',{...deposit,accountType:'agent'},aa,409);
const d=await call('wallet-order',deposit,aa);
assert.equal((await call('wallet-state',{},aa)).balance,0);
await call('wallet-order',deposit,aa);
await call('wallet-order',{...deposit,nonce:randomUUID()},bb,409);
await call('ledger-action',{id:d.id,decision:'approve',reference:'LOCAL1234',amount:9999,confirmed:true},owner,409);
await call('ledger-action',{id:d.id,decision:'approve',reference:'WRONG123',amount:10000,confirmed:true},owner,409);
await call('ledger-action',{id:d.id,decision:'approve',reference:'LOCAL1234',amount:10000,confirmed:true},aa,401);
const approvals=await Promise.all(Array.from({length:4},()=>call('ledger-action',{id:d.id,decision:'approve',reference:'LOCAL1234',amount:10000,confirmed:true},owner,null)));
assert.equal(approvals.filter(x=>x.codeStatus===200).length,1);
assert.equal((await call('wallet-state',{},aa)).balance,10000);
const recipient=(await call('wallet-recipient',{destination:b.id},aa)).recipient;
assert.equal(recipient.name,'Test Two');assert.equal(recipient.phoneVerified,true);
await call('wallet-recipient',{destination:a.id},aa,400);
await call('wallet-recipient',{destination:b.id},'',401);
const transfer={kind:'internal',provider:'globalpay',destination:b.id,amount:3000,recipientName:recipient.name,confirmed:true,password};
await call('wallet-order',{...transfer,nonce:randomUUID(),confirmed:false},aa,400);
await call('wallet-order',{...transfer,nonce:randomUUID(),password:'wrong-password'},aa,403);
await call('wallet-order',{...transfer,nonce:randomUUID(),recipientName:'Wrong'},aa,409);
const nonces=Array.from({length:8},()=>randomUUID());
const transfers=await Promise.all(nonces.map(nonce=>call('wallet-order',{...transfer,nonce},aa,null)));
assert.equal(transfers.filter(x=>x.codeStatus===200).length,3);
const index=transfers.findIndex(x=>x.codeStatus===200),receipt=transfers[index].receipt;
assert.equal(receipt.status,'completed');assert.equal(receipt.amount,3000);
assert.equal((await call('wallet-order',{...transfer,nonce:nonces[index]},aa)).id,receipt.id);
await call('wallet-order',{...transfer,nonce:nonces[index],amount:100},aa,409);
assert.equal((await call('wallet-receipt',{id:receipt.id},bb)).receipt.id,receipt.id);
await call('wallet-receipt',{id:receipt.id},easy.cookie,404);
assert((await call('ledger-list',{},owner)).orders.some(x=>x.id===receipt.id));
assert.equal((await call('wallet-state',{},aa)).balance,1000);
assert.equal((await call('wallet-state',{},bb)).balance,9000);
const history=await call('wallet-history',{},bb);
assert.equal(history.total,3);assert.equal(history.completed,3);assert(history.rows.every(row=>row.kind==='incoming'));
assert.equal((await call('wallet-history',{before:history.rows[0].seq},bb)).rows.length,2);
assert(!(await call('wallet-history',{},aa)).rows.some(row=>row.kind==='incoming'));

const payout=await call('wallet-order',{kind:'external',provider:'nagad',destination:'01700000004',amount:5000,nonce:randomUUID()},bb);
assert.equal((await call('wallet-state',{},bb)).reserved,5000);
const decision=(decision,reference)=>call('ledger-action',{id:payout.id,decision,reference,amount:5000,confirmed:true},owner);
await call('ledger-action',{id:payout.id,decision:'settle',reference:'TEST001',amount:5000,confirmed:true},owner,409);
await decision('claim','MANUAL CLAIM');await decision('refund','NO PAYOUT');
assert.equal((await call('wallet-state',{},bb)).balance,9000);
assert.equal((await call('wallet-state',{},bb)).reserved,0);
const recharge=await call('wallet-order',{kind:'recharge',provider:'gp',destination:'01700000004',plan:'prepaid',amount:1000,nonce:randomUUID()},bb);
await call('ledger-action',{id:recharge.id,decision:'claim',reference:'MANUAL CLAIM',amount:1000,confirmed:true},owner);
await call('ledger-action',{id:recharge.id,decision:'settle',reference:'LOCAL RECHARGE 001',amount:1000,confirmed:true},owner);
assert.equal((await call('wallet-state',{},bb)).balance,8000);
// Per-country international exchange rates: admin save (validated, owner-only) and customer read.
assert.deepEqual((await call('wallet-bank-rates',{},bb,200,base,'203.0.113.77')).rates,[]);
await call('ledger-bank-rate-save',{country:'MY',currency:'MYR',ratePaisa:3050},bb,401);
await call('ledger-bank-rate-save',{country:'MY',currency:'MYR',ratePaisa:3050},'',401);
await call('ledger-bank-rate-save',{country:'MY',currency:'MYR',ratePaisa:3050},owner,403,'https://evil.example');
for(const bad of [{country:'MY',currency:'SAR',ratePaisa:3050},{country:'XX',currency:'MYR',ratePaisa:3050},{country:'MY',currency:'MYR',ratePaisa:0},{country:'MY',currency:'MYR',ratePaisa:-5},{country:'MY',currency:'MYR',ratePaisa:30.5},{country:'MY',currency:'MYR',ratePaisa:10000001},{country:'MY',currency:'MYR',ratePaisa:'3050'}])await call('ledger-bank-rate-save',bad,owner,400);
for(const [country,currency,ratePaisa] of [['MY','MYR',3050],['SA','SAR',3200],['AE','AED',3315],['OM','OMR',31650],['QA','QAR',3340],['KW','KWD',39525]])await call('ledger-bank-rate-save',{country,currency,ratePaisa},owner);
await call('ledger-bank-rate-save',{country:'MY',currency:'MYR',ratePaisa:3075},owner);
const adminRates=(await call('ledger-bank-rates',{},owner)).rates,customerRates=(await call('wallet-bank-rates',{},bb,200,base,'203.0.113.77')).rates;
assert.equal(adminRates.length,6);assert.deepEqual(customerRates.map(r=>[r.country,r.currency,r.rate_paisa]).sort(),adminRates.map(r=>[r.country,r.currency,r.rate_paisa]).sort());
assert.deepEqual(customerRates.map(r=>[r.country,r.rate_paisa]).sort(),[['AE',3315],['KW',39525],['MY',3075],['OM',31650],['QA',3340],['SA',3200]]);
await call('ledger-bank-rates',{},bb,401);
console.log('Per-country international exchange rate save/read, validation and authorization passed');
await call('wallet-revoke',{},bb);await call('wallet-state',{},bb,401);
await call('revoke',{},owner);await call('ledger-list',{},owner,401);
console.log('Local Worker API authorization, origin, concurrent approvals/transfers, reserves/refunds, manual settlement and revocation passed');
