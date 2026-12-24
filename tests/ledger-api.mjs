// Against a disposable D1 database on local Wrangler only. Never use production.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
assert(globalThis.__ledgerTestFetch,"Run tests/ledger-worker.mjs; never send real SMS in tests");
const base='http://localhost:8796';
const secret=process.env.LOCAL_TEST_TOKEN;
assert(secret && secret.length>=32);
async function call(action,data={},cookie='',status=200,origin=base,ip){
 if(['wallet-login','wallet-phone-login','wallet-easy-signup','wallet-signup','wallet-recover-reset','wallet-order','wallet-bill-submit','wallet-bank-submit'].includes(action)&&!Object.hasOwn(data,'turnstileToken'))data={...data,turnstileToken:'local-test|'+action+'|'+randomUUID()};
 if(action==='setup'&&!Object.hasOwn(data,'phone'))data={...data,phone:'01700000099'};
 if(action==='setup'&&!Object.hasOwn(data,'token'))data={...data,token:secret};
 if(action==='setup'&&!Object.hasOwn(data,'turnstileToken'))data={...data,turnstileToken:'local-test|admin-setup|'+randomUUID()};
 if(action==='calc-unlock'&&data.fromModal&&!Object.hasOwn(data,'turnstileToken'))data={...data,turnstileToken:'local-test|admin-login|'+randomUUID()};
 const r=await (globalThis.__ledgerTestFetch||fetch)(base+'/app/control',{method:'POST',headers:{Origin:origin,Cookie:cookie,'Content-Type':'application/json','X-GP':'1',...(ip?{'cf-connecting-ip':ip}:{})},body:JSON.stringify({action,...data})});
 const body=await r.json();
 if(status!==null)assert.equal(r.status,status,action+': '+JSON.stringify(body));
 const raw=r.headers.get('set-cookie');
 if(raw)for(const flag of [/HttpOnly/i,/Secure/i,/SameSite=(Strict|Lax)/i,/Path=\//])assert.match(raw,flag);
 return {...body,codeStatus:r.status,cookie:raw?.split(';')[0]};
}
const password="123456";
await call('setup',{token:'wrong'},'',403);
const ownerCreated=await call('setup',{email:'owner@example.test',confirmEmail:'owner@example.test',code:secret,confirmCode:secret,calculatorPin:'573921',confirmCalculatorPin:'573921'});
const owner=ownerCreated.cookie;
assert(ownerCreated.unlockUntil>Date.now()+105*1000);
assert(ownerCreated.unlockUntil<=Date.now()+120000);
assert.equal((await call('calc-unlock',{code:'12345'},owner)).state,'none','Valid owner session must never reopen the email/password modal');
assert.equal((await call('calc-unlock',{code:'12345'},'')).state,'passcode','Signed-out visitors still reach secure sign-in');
assert.equal((await call('calc-unlock',{code:'00000'},owner)).state,'none','Wrong PIN cannot revoke or replace the valid session');
assert.equal((await call('admin-session',{},owner)).authenticated,true);
const leaseStart=await call('admin-session',{},owner);
assert.equal(leaseStart.unlockUntil,ownerCreated.unlockUntil,'Refresh must not renew the two-minute window');
// Calculator PIN changes must affect both the signed-in cover and the
// signed-out calculator -> email/password modal. Never unlock without a session.
const renewed=await call('calc-keepalive',{unlockUntil:leaseStart.unlockUntil},owner);
assert(renewed.unlockUntil>=leaseStart.unlockUntil);
const leaseAfterPin=await call('calc-unlock',{code:'573921'},owner);
assert.equal(leaseAfterPin.state,'unlocked');
assert(leaseAfterPin.unlockUntil>Date.now()+105*1000);
assert.equal((await call('admin-session',{},owner)).unlockUntil,leaseAfterPin.unlockUntil);
await globalThis.__expireAdminLease(owner);
assert.equal((await call('admin-session',{},owner)).unlockUntil,0);
await call('ledger-list',{},owner,423);
await call('calc-keepalive',{unlockUntil:renewed.unlockUntil},owner,423);
assert.equal((await call('calc-unlock',{code:'573921'},owner)).state,'unlocked');
assert.equal((await call('calc-unlock',{code:'573921'},'')).state,'passcode');
await call('owner-change-calculator-code',{currentCode:'00000',newCode:'906173',confirmCode:'906173'},owner,401);
await call('owner-change-calculator-code',{currentCode:'573921',newCode:'906174',confirmCode:'906173'},owner,400);
await call('owner-change-calculator-code',{currentCode:'573921',newCode:'90617',confirmCode:'90617'},owner,400);
assert.equal((await call('owner-change-calculator-code',{currentCode:'573921',newCode:'906173',confirmCode:'906173'},owner)).ok,true);
assert.equal((await call('calc-unlock',{code:'573921'},owner)).state,'none');
assert.equal((await call('calc-unlock',{code:'573921'},'')).state,'none');
assert.equal((await call('calc-unlock',{code:'12345'},owner)).state,'none');
assert.equal((await call('calc-unlock',{code:'906173'},owner)).state,'unlocked');
assert.equal((await call('calc-unlock',{code:'906173'},'')).state,'passcode');
assert.equal((await call('calc-unlock',{code:'906170'},owner)).state,'none');
const ownerLoginAfterPinChange=await call('calc-unlock',{email:'owner@example.test',code:secret,fromModal:true},'');
assert.equal(ownerLoginAfterPinChange.state,'unlocked');
assert.equal((await call('owner-change-calculator-code',{currentCode:'906173',newCode:'817264',confirmCode:'817264'},owner)).ok,true);
assert.equal((await call('calc-unlock',{code:'906173'},owner)).state,'none');
assert.equal((await call('calc-unlock',{code:'817264'},owner)).state,'unlocked');
const beforeManualLock=(await call('admin-session',{},owner)).unlockUntil;
assert(beforeManualLock>Date.now());
assert.equal((await call('calc-lock',{},owner)).ok,true);
assert.equal((await call('admin-session',{},owner)).unlockUntil,0,'Manual lock must revoke the session lease');
await call('ledger-list',{},owner,423);
await call('feed',{},owner,423);
assert.equal((await call('calc-unlock',{code:'817264'},owner)).state,'unlocked');
assert.equal((await call('admin-session',{},owner)).unlockUntil>0,true);
const refreshDeadline=(await call('admin-session',{},owner)).unlockUntil, reloadNonce=randomUUID();
await call('calc-lock',{reloadNonce,unlockUntil:refreshDeadline},owner);
assert.equal((await call('admin-session',{},owner)).unlockUntil,0);
await call('calc-reload',{reloadNonce,unlockUntil:refreshDeadline},'',401);
await call('calc-reload',{reloadNonce:randomUUID(),unlockUntil:refreshDeadline},owner,423);
const restored=await call('calc-reload',{reloadNonce,unlockUntil:refreshDeadline},owner);
assert(restored.unlockUntil>Date.now());
await call('calc-reload',{reloadNonce,unlockUntil:refreshDeadline},owner,423);
const cancelNonce=randomUUID();
await call('calc-lock',{reloadNonce:cancelNonce,unlockUntil:restored.unlockUntil},owner);
await call('calc-lock',{},owner);
await call('calc-reload',{reloadNonce:cancelNonce,unlockUntil:restored.unlockUntil},owner,423);
await call('calc-unlock',{code:'817264'},owner);

console.log('Calculator PIN changes, primary login entry, refresh lease and manual lock passed');
await call('wallet-register',{password},'',410);
const details={phone:'01700000019',name:'Easy Account',password,confirm:password,accepted:true};
await call('wallet-easy-signup',{...details,turnstileToken:''},'',400);
await call('wallet-easy-signup',{...details,turnstileToken:'invalid'},'',400);
await call('wallet-easy-signup',{...details,turnstileToken:'local-test|wallet-easy-signup|wrong-host'},'',400);
await call('wallet-easy-signup',{...details,turnstileToken:'local-test|wallet-phone-login|'+randomUUID()},'',400);
await call('wallet-easy-signup',{...details,password:'12345',confirm:'12345'},'',400);
await call('wallet-easy-signup',{...details,password:'1234567',confirm:'1234567'},'',400);
await call('wallet-easy-signup',{...details,password:'12ab56',confirm:'12ab56'},'',400);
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
await call('ledger-manual-users',{},'',401);
await call('ledger-manual-users',{},aa,401);
await call('ledger-manual-users',{query:'%'},owner,400);
const directory=await call('ledger-manual-users',{},owner);
assert(directory.users.some(row=>row.uid===a.id));
assert(directory.users.some(row=>row.uid===b.id));
assert(directory.users.every(row=>Object.keys(row).sort().join(',')==='created,email,name,phone,referral,support_code,uid'));
const exact=await call('ledger-manual-users',{query:a.id},owner);
assert.deepEqual(exact.users.map(row=>row.uid),[a.id]);
assert.equal(exact.next,null);
assert.equal(exact.users[0].phone,'••••0011');
assert.equal(exact.users[0].name,'Test One');
assert.match(exact.users[0].support_code,/^[0-9]{8}$/);
assert.notEqual(directory.users.find(x=>x.uid===a.id).support_code,directory.users.find(x=>x.uid===b.id).support_code);
const bySupport=await call('ledger-manual-users',{query:exact.users[0].support_code},owner);
assert(bySupport.users.some(x=>x.uid===a.id&&x.support_code===exact.users[0].support_code));
const supportCode=exact.users[0].support_code;
await call('ledger-manual-balance',{uid:supportCode},aa,401);
const byCodeBalance=await call('ledger-manual-balance',{uid:supportCode},owner);
assert.equal(byCodeBalance.uid,a.id);
assert.equal(byCodeBalance.balance,(await call('wallet-state',{},aa)).balance);
assert.equal((await call('ledger-manual-balance',{uid:a.id},owner)).uid,a.id);
await call('ledger-manual-balance',{uid:'00000000'},owner,404);

await call('ledger-user-history',{uid:a.id},aa,401);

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
assert((await call('ledger-user-history',{uid:a.id},owner)).names.some(x=>x.old_name==='Test One'&&x.new_name==='Display One'));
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
const deposit={accountType:'personal',kind:'deposit',provider:'bkash',destination:'01700000001',sender:'01700000002',trx:'BK7L9C4M2P',amount:10000,nonce:randomUUID(),pin:password};
assert.equal((await call('wallet-state',{},aa)).providers[0].account_type,'personal');
// Test a separate simulated client address so the original rate-limit coverage is unchanged.
const channelCall=(action,data,cookie,status=200)=>call(action,data,cookie,status,base,'192.0.2.25');
// The wallet exposes only owner-enabled provider channels, with the actual configured numbers.
const firstNagad=await channelCall('ledger-channel',{provider:'nagad',destination:'01800000001',enabled:true,accountType:'agent'},owner);
await channelCall('ledger-channel',{provider:'rocket',destination:'019000000012',enabled:true,accountType:'personal'},owner);
const configured=(await channelCall('wallet-state',{},aa)).providers;
assert.deepEqual(configured.map(({provider,destination,account_type})=>[provider,destination,account_type]),[
 ['bkash','01700000001','personal'],['nagad','01800000001','agent'],['rocket','019000000012','personal']
]);
await channelCall('ledger-channel',{id:firstNagad.id,provider:'nagad',destination:'01800000001',enabled:false,accountType:'agent'},owner);
assert(!(await channelCall('wallet-state',{},aa)).providers.some(x=>x.provider==='nagad'));
await channelCall('ledger-channel',{provider:'nagad',destination:'01800000001',enabled:true,accountType:'agent'},aa,401);

await call('wallet-order',{...deposit,accountType:'agent'},aa,409);
await call('wallet-order',{...deposit,pin:''},aa,400);
await call('wallet-order',{...deposit,pin:'999999'},aa,403);
const d=await call('wallet-order',deposit,aa);
// 100% Auto-complete deposit WITHOUT Admin approval + atomic balance credit
// ANTI-FAKE: Deposit stays pending (ZERO fake balance until Admin approves!)
assert.equal(d.status,'pending');
// Manual data pack checkout uses the published server price and configured payment number.
const packInput={pack:'unlimited-90',network:'teletalk',phone:'01512345678'};
const packChannel=(await call('wallet-state',{},aa)).providers.find(x=>x.provider==='bkash');
await call('wallet-mobile-pack-checkout',packInput,aa,409);
await call('ledger-mobile-pack-publish',{pack:packInput.pack,channel:packChannel.id},aa,401);
await call('ledger-mobile-pack-publish',{pack:packInput.pack,channel:packChannel.id},owner);
const [firstPackQuote,secondPackQuote]=await Promise.all([
 call('wallet-mobile-pack-checkout',{...packInput,amount:1},aa),
 call('wallet-mobile-pack-checkout',packInput,aa)
]);
const packQuote=firstPackQuote.order;
assert.equal(secondPackQuote.order.id,packQuote.id);
assert.equal(packQuote.amount,140800);
assert.equal(packQuote.destination,deposit.destination);
assert.equal((await call('wallet-mobile-pack-checkout',packInput,aa)).order.id,packQuote.id);
await call('wallet-mobile-pack-submit',{id:packQuote.id,trx:deposit.trx},aa,409);
await call('wallet-mobile-pack-submit',{id:packQuote.id,trx:'PK8N3Y6Q1R'},bb,409);
const packPayment={id:packQuote.id,trx:'PK8N3Y6Q1R'};
assert.equal((await call('wallet-mobile-pack-submit',packPayment,aa)).order.status,'pending');
assert.equal((await call('wallet-mobile-pack-submit',packPayment,aa)).order.status,'pending');
await call('wallet-order',{...deposit,trx:packPayment.trx,nonce:randomUUID()},aa,409);
await call('ledger-mobile-pack-review',{id:packQuote.id,decision:'complete',reference:'SIM-VALID-01'},owner,409);
await call('ledger-mobile-pack-review',{id:packQuote.id,decision:'claim'},owner);
await call('ledger-mobile-pack-review',{id:packQuote.id,decision:'claim'},owner,409);
await call('ledger-mobile-pack-review',{id:packQuote.id,decision:'complete',reference:'SIM-VALID-01'},owner);
assert.equal((await call('wallet-mobile-packs',{},aa)).orders[0].status,'completed');
assert.equal((await call('wallet-mobile-packs',{},bb)).orders.length,0);
await call('ledger-mobile-pack-publish',{pack:packInput.pack,channel:''},owner);
assert.deepEqual((await call('wallet-mobile-packs',{},aa)).available,[]);

assert.equal((await call('wallet-state',{},aa)).balance,0);
// Turnstile is enforced on transactions (missing token rejected with 400)
await call('wallet-order',{...deposit,nonce:randomUUID(),turnstileToken:''},aa,400);
// Idempotent replay with same nonce returns same pending order
const dReplay=await call('wallet-order',deposit,aa);
assert.equal(dReplay.id,d.id);
assert.equal((await call('wallet-state',{},aa)).balance,0);
// Transaction ID is MANDATORY on deposits: blank TrxID is rejected, nothing is created or credited.
await call('wallet-order',{...deposit,trx:'',nonce:randomUUID()},bb,400);
await call('wallet-order',{...deposit,trx:'ab',nonce:randomUUID()},bb,400);
assert.equal((await call('wallet-state',{},bb)).balance,0);
// Duplicate trx with new nonce is rejected
await call('wallet-order',{...deposit,nonce:randomUUID()},bb,409);
// Admin verifies & approves real deposit -> NOW balance credits 10000!
await call('ledger-action',{id:d.id,decision:'approve',reference:'BK7L9C4M2P',amount:10000,confirmed:true},owner,200);
assert.equal((await call('wallet-state',{},aa)).balance,10000);
// 1-tap approval of a ৳10.00 deposit (1000 paisa) credits exactly ৳10.00 — never ৳1,000.
const dTen=await call('wallet-order',{...deposit,trx:'BK5T9W2K8J',amount:1000,nonce:randomUUID()},aa);
assert.equal(dTen.status,'pending');assert.equal((await call('wallet-state',{},aa)).balance,10000);
await call('ledger-action',{id:dTen.id,decision:'approve',amount:1000,confirmed:true},owner,200);
assert.equal((await call('wallet-state',{},aa)).balance,11000);
assert((await call('ledger-queue',{},owner)).all.some(x=>x.id===dTen.id&&x.status==='completed'&&x.amount===1000));
assert((await call('ledger-history',{search:dTen.id,status:'completed'},owner)).rows.some(x=>x.id===dTen.id));
assert.equal((await call('ledger-history',{search:dTen.id,status:'rejected'},owner)).rows.length,0);
// Already approved order cannot be re-approved
await call('ledger-action',{id:d.id,decision:'approve',reference:'BK7L9C4M2P',amount:10000,confirmed:true},owner,409);
assert((await call('ledger-list',{},owner)).orders.some(x=>x.id===d.id&&x.status==='completed'));
const recipient=(await call('wallet-recipient',{destination:b.id},aa)).recipient;
assert.equal(recipient.name,'Test Two');assert.equal(recipient.phoneVerified,true);
await call('wallet-recipient',{destination:a.id},aa,400);
await call('wallet-recipient',{destination:b.id},'',401);
const transfer={kind:'internal',provider:'globalpay',destination:b.id,amount:3000,recipientName:recipient.name,confirmed:true,password};
await call('wallet-order',{...transfer,nonce:randomUUID(),confirmed:false},aa,400);
await call('wallet-order',{...transfer,nonce:randomUUID(),password:'999999'},aa,403);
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
assert.equal((await call('wallet-state',{},aa)).balance,2000);
assert.equal((await call('wallet-state',{},bb)).balance,9000);
const history=await call('wallet-history',{},bb);
assert.equal(history.total,3);assert.equal(history.completed,3);assert.equal(history.rows.filter(row=>row.kind==='incoming').length,3);
assert.equal((await call('wallet-history',{before:history.rows[0].seq},bb)).rows.length,2);
assert(!(await call('wallet-history',{},aa)).rows.some(row=>row.kind==='incoming'));

await call('wallet-order',{kind:'external',provider:'nagad',destination:'01700000004',amount:5000,nonce:randomUUID()},bb,400);
// Cash Out 0.5% fee: 5000 paisa + 25 paisa (0.5% fee) = 5025 total debit from 9000 -> balance 3975
const payout=await call('wallet-order',{kind:'external',provider:'nagad',destination:'01700000004',amount:5000,nonce:randomUUID(),pin:password},bb);
assert.equal(payout.status,'pending');
assert.equal(payout.fee,25);
assert.equal(payout.totalDebit,5025);
assert.equal((await call('wallet-state',{},bb)).reserved,5025);
await call('ledger-action',{id:payout.id,decision:'settle',amount:5000,confirmed:true},owner,400);
await call('ledger-action',{id:payout.id,decision:'claim',amount:5000,reference:'LOCAL-CLAIM',confirmed:true},owner);
await call('ledger-action',{id:payout.id,decision:'settle',amount:5000,reference:'LOCAL-SETTLE',confirmed:true},owner);
assert.equal((await call('wallet-state',{},bb)).reserved,0);
assert.equal((await call('wallet-state',{},bb)).balance,3975);
// Cash Out overdraft rejection when balance < amount + 0.5% fee (3975 < 3960 + 20 = 3980)
await call('wallet-order',{kind:'external',provider:'nagad',destination:'01700000004',amount:3960,nonce:randomUUID(),pin:password},bb,409);
await call('wallet-order',{kind:'recharge',provider:'gp',destination:'01700000004',plan:'prepaid',amount:1000,nonce:randomUUID(),pin:'000000'},bb,403);
const recharge=await call('wallet-order',{kind:'recharge',provider:'gp',destination:'01700000004',plan:'prepaid',amount:1000,nonce:randomUUID(),pin:password},bb);
assert.equal(recharge.status,'pending');
await call('ledger-action',{id:recharge.id,decision:'claim',amount:1000,reference:'LOCAL-RC-CLAIM',confirmed:true},owner);
await call('ledger-action',{id:recharge.id,decision:'settle',amount:1000,reference:'LOCAL-RC-SETTLE',confirmed:true},owner);
assert.equal((await call('wallet-state',{},bb)).balance,2975);
// Per-country international exchange rates: admin save (validated, owner-only) and customer read.
assert.equal((await call('wallet-bank-rates',{},bb,200,base,'203.0.113.77')).rates.some(r=>r.country==='BD'&&r.rate_paisa===100),true);
await call('ledger-bank-rate-save',{country:'MY',currency:'MYR',ratePaisa:3050},bb,401);
await call('ledger-bank-rate-save',{country:'MY',currency:'MYR',ratePaisa:3050},'',401);
await call('ledger-bank-rate-save',{country:'MY',currency:'MYR',ratePaisa:3050},owner,403,'https://evil.example');
for(const bad of [{country:'MY',currency:'SAR',ratePaisa:3050},{country:'XX',currency:'MYR',ratePaisa:3050},{country:'MY',currency:'MYR',ratePaisa:0},{country:'MY',currency:'MYR',ratePaisa:-5},{country:'MY',currency:'MYR',ratePaisa:30.5},{country:'MY',currency:'MYR',ratePaisa:10000001},{country:'MY',currency:'MYR',ratePaisa:'3050'}])await call('ledger-bank-rate-save',bad,owner,400);
for(const [country,currency,ratePaisa] of [['MY','MYR',3050],['SA','SAR',3200],['AE','AED',3315],['OM','OMR',31650],['QA','QAR',3340],['KW','KWD',39525]])await call('ledger-bank-rate-save',{country,currency,ratePaisa},owner);
await call('ledger-bank-rate-save',{country:'MY',currency:'MYR',ratePaisa:3075},owner);
const adminRates=(await call('ledger-bank-rates',{},owner)).rates,customerRates=(await call('wallet-bank-rates',{},bb,200,base,'203.0.113.77')).rates;
assert.equal(adminRates.length,7);assert.deepEqual(customerRates.map(r=>[r.country,r.currency,r.rate_paisa]).sort(),adminRates.map(r=>[r.country,r.currency,r.rate_paisa]).sort());
assert.deepEqual(customerRates.map(r=>[r.country,r.rate_paisa]).sort(),[['AE',3315],['BD',100],['KW',39525],['MY',3075],['OM',31650],['QA',3340],['SA',3200]]);
await call('ledger-bank-rates',{},bb,401);
console.log('Per-country international exchange rate save/read, validation and authorization passed');

// Unified D1 transaction history totals (deposits, withdrawals, balance)
const histA=await call('wallet-history',{},aa);
assert.equal(histA.summary.totalDeposits,11000);
assert.equal(histA.summary.balance,2000);
const histB=await call('wallet-history',{},bb);
assert.equal(histB.summary.totalWithdrawals,6000);
assert.equal(histB.summary.totalFees,25);
assert.equal(histB.summary.balance,2975);

// Bangladesh + International bank save (Savings/Current, Routing, optional SWIFT, Auto Logo & Custom Logo upload)
await call('ledger-bank-save',{id:'bd-islami',country:'BD',currency:'BDT',bankName:'Islami Bank Bangladesh',accountType:'savings',beneficiary:'Global Pay BD',accountNumber:'01700000000',routingNumber:'125270123',iban:'',swift:'',branch:'Motijheel',instructions:'Send any amount from 1 BDT',logoUrl:'',logoKey:'',logoData:raster,enabled:true},owner);
await call('ledger-bank-save',{id:'sa-alrajhi',country:'SA',currency:'SAR',bankName:'Al Rajhi Bank',accountType:'current',beneficiary:'Global Pay Ltd',accountNumber:'01700000000',routingNumber:'800123',iban:'SA0380000000608010167519',swift:'RJHISARI',branch:'Riyadh',instructions:'Send exact amount',logoUrl:'',enabled:true},owner);
const pubBanks=await call('wallet-international-banks',{},bb);
assert.equal(pubBanks.automaticCredit,false);
const bdBank=pubBanks.banks.find(x=>x.id==='bd-islami');
assert.equal(bdBank.account_type,'savings');
assert.equal(bdBank.routing_number,'125270123');
assert.equal(bdBank.logo_key,'islami-bank');
assert.equal(bdBank.logo_data,raster);
const saBank=pubBanks.banks.find(x=>x.id==='sa-alrajhi');
assert.equal(saBank.account_type,'current');
assert.equal(saBank.logo_key,'al-rajhi');

// ANTI-FAKE: Limit-free BD bank transfer with OPTIONAL transferRef stays 'pending' (ZERO fake balance!)
const bdTxId=randomUUID();
const bdSub=await call('wallet-bank-submit',{id:bdTxId,bankId:'bd-islami',amountMinor:100,transferRef:'',pin:password},bb);
assert.equal(bdSub.status,'pending');
assert.equal(bdSub.bdtPaisa,100);
assert.equal((await call('wallet-state',{},bb)).balance,2975);
// Admin approves real BD bank transfer -> NOW balance credits +100 -> 2850!
await call('ledger-bank-review',{id:bdTxId,decision:'approve',reference:'BANK-OK-01'},owner);
assert.equal((await call('wallet-state',{},bb)).balance,3075);

// International SA bank submit requiring 6-digit PIN + Turnstile -> stays pending until Admin approves
const bankId=randomUUID();
await call('wallet-bank-submit',{id:bankId,bankId:'sa-alrajhi',amountMinor:10000,transferRef:'SARREF001',pin:password,turnstileToken:''},bb,400); // missing Turnstile
await call('wallet-bank-submit',{id:bankId,bankId:'sa-alrajhi',amountMinor:10000,transferRef:'SARREF001'},bb,400); // missing PIN
await call('wallet-bank-submit',{id:bankId,bankId:'sa-alrajhi',amountMinor:10000,transferRef:'SARREF001',pin:'999999'},bb,403); // wrong PIN
const bankSub=await call('wallet-bank-submit',{id:bankId,bankId:'sa-alrajhi',amountMinor:10000,transferRef:'SARREF001',pin:password},bb);
assert.equal(bankSub.status,'pending');
assert.equal((await call('wallet-state',{},bb)).balance,3075);
await call('ledger-bank-review',{id:bankId,decision:'approve',reference:'SA-OK-001'},owner);
assert.equal((await call('wallet-state',{},bb)).balance,323075);
const histBAfterBank=await call('wallet-history',{},bb);
assert(histBAfterBank.rows.some(r=>r.kind==='bank_deposit'&&r.reference==='SARREF001'),'bank receipt appears in unified wallet history');

// Delete & re-add MFS channel + Delete bank (both soft-delete when referenced & hard-delete when unreferenced) + auto-generated bank ID
await call('ledger-channel-delete',{provider:'bkash'},owner);
assert(!(await call('ledger-list',{},owner)).providers.some(p=>p.provider==='bkash'));
await call('ledger-channel',{provider:'bkash',destination:'01711111111',enabled:true,accountType:'personal'},owner);
assert((await call('ledger-list',{},owner)).providers.some(p=>p.provider==='bkash'&&p.destination==='01711111111'));
const autoBank=await call('ledger-bank-save',{id:'',country:'BD',currency:'BDT',bankName:'BRAC Bank',accountType:'savings',beneficiary:'Global Pay',accountNumber:'150120220001',routingNumber:'060260123',iban:'',swift:'',branch:'Gulshan',instructions:'',logoUrl:'',logoKey:'brac-bank',logoData:'',enabled:true},owner);
assert(autoBank.id && autoBank.id.startsWith('bd-brac-bank-'));
await call('ledger-bank-delete',{id:autoBank.id},owner); // hard delete (no receipts)
await call('ledger-bank-delete',{id:'bd-islami'},owner); // soft delete (has receipts, ZERO FK error!)
assert(!(await call('wallet-international-banks',{},bb)).banks.some(x=>x.id==='bd-islami'||x.id===autoBank.id));

// Bill Pay debits real verified balance
await call('ledger-bill-biller',{id:'desco-test',category:'electricity',name:'DESCO Test',logoUrl:'',paymentNumber:'01711000000',enabled:true},owner);
const billRes=await call('wallet-bill-submit',{billerId:'desco-test',account:'BILL12345',amount:500,nonce:randomUUID(),pin:password},bb);
assert.equal(billRes.status,'pending');
await call('ledger-bill-review',{id:billRes.id,status:'processing'},owner);
await call('ledger-bill-review',{id:billRes.id,status:'completed',reference:'LOCAL-BILL-TEST'},owner);
assert.equal((await call('wallet-state',{},bb)).balance,322575);

// bKash-style 5-minute PIN Lock (423 pin_locked without logging out -> unlock with 6-digit PIN, ZERO Turnstile)
await call('wallet-pin-lock',{},aa);
const lockedRes=await call('wallet-state',{},aa,423);
assert.equal(lockedRes.code,'pin_locked');
assert.equal(lockedRes.pinIsSixDigit,true);
await call('wallet-pin-unlock',{pin:'000000'},aa,403);
const unlocked=await call('wallet-pin-unlock',{pin:password},aa);
assert.equal(unlocked.unlocked,true);
assert.equal((await call('wallet-state',{},aa)).balance,2000);

// Change PIN in Profile (verify current PIN -> set new 6-digit numeric PIN -> old PIN rejected, new PIN works)
await call('wallet-pin-change',{currentPin:'000000',newPin:'654321',confirmPin:'654321'},aa,403);
await call('wallet-pin-change',{currentPin:password,newPin:'1234567',confirmPin:'1234567'},aa,400);
await call('wallet-pin-change',{currentPin:password,newPin:'৬৫৪৩২১',confirmPin:'654321'},aa); // Bangla digits normalized
await call('wallet-pin-lock',{},aa);
await call('wallet-pin-unlock',{pin:password},aa,403);
await call('wallet-pin-unlock',{pin:'654321'},aa);

// Admin Turnstile enforcement on admin-setup / admin-login & 5-admin equal priority
await call('setup',{email:'admin2@example.test',confirmEmail:'admin2@example.test',code:'AdminPass2!',confirmCode:'AdminPass2!',calculatorPin:'614927',confirmCalculatorPin:'614927',turnstileToken:''},'',400);
// New admins must select personal six-digit PINs.
await call('team-invite',{email:'admin2@example.test'},aa,401);
const invitation=await call('team-invite',{email:'admin2@example.test'},owner);
assert(invitation.token.length>=32);
await call('setup',{email:'other@example.test',confirmEmail:'other@example.test',code:'AdminPass2!',confirmCode:'AdminPass2!',calculatorPin:'614927',confirmCalculatorPin:'614927',token:invitation.token},'',403);
const admin2=await call('setup',{email:'admin2@example.test',confirmEmail:'admin2@example.test',code:'AdminPass2!',confirmCode:'AdminPass2!',calculatorPin:'614927',confirmCalculatorPin:'614927',token:invitation.token},'');
await call('setup',{email:'admin2@example.test',confirmEmail:'admin2@example.test',code:'AdminPass2!',confirmCode:'AdminPass2!',calculatorPin:'614927',confirmCalculatorPin:'614927',token:invitation.token},'',403);

assert.equal(admin2.ok,true);
await call('calc-unlock',{email:'admin2@example.test',code:'AdminPass2!',fromModal:true,turnstileToken:''},'',400);
const admin2Login=await call('calc-unlock',{email:'admin2@example.test',code:'AdminPass2!',fromModal:true},'');
assert.equal(admin2Login.state,'unlocked');
// Five administrators keep independent gates. A changed team PIN must never
// overwrite the primary owner's currently saved calculator PIN.
assert.equal((await call('calc-unlock',{code:'614927'},admin2Login.cookie)).state,'unlocked');
assert.equal((await call('calc-unlock',{code:'573921'},admin2Login.cookie)).state,'none');
assert.equal((await call('owner-change-calculator-code',{currentCode:'614927',newCode:'631845',confirmCode:'631845'},admin2Login.cookie)).ok,true);
assert.equal((await call('calc-unlock',{code:'631845'},admin2Login.cookie)).state,'unlocked');
assert.equal((await call('calc-unlock',{code:'631845'},'')).state,'passcode');
assert.equal((await call('calc-unlock',{code:'614927'},admin2Login.cookie)).state,'none');
// A legacy primary account (no PIN stored) unlocks with 12345 only from its own session.
if(globalThis.__setOwnerGate){
 const savedGate=await globalThis.__getOwnerGate();
 await globalThis.__setOwnerGate('');
 assert.equal((await call('calc-unlock',{code:'12345'},owner)).state,'unlocked');
 assert.equal((await call('calc-unlock',{code:'12345'},admin2Login.cookie)).state,'none');
 assert.equal((await call('calc-unlock',{code:'12345'},'')).state,'passcode');
 await globalThis.__setOwnerGate(savedGate);
 assert.equal((await call('calc-unlock',{code:'12345'},owner)).state,'none');
 // The one-time reset ignores team and signed-out requests, then works once.
 await globalThis.__armPinReset();
 assert.equal((await call('calc-unlock',{code:'12345'},admin2Login.cookie)).state,'none');
 assert.equal((await call('calc-unlock',{code:'12345'},'')).state,'passcode');
 assert.equal(await globalThis.__getOwnerGate(),savedGate);
 assert.equal((await call('calc-unlock',{code:'12345'},owner)).state,'unlocked');
 await globalThis.__setOwnerGate(savedGate);
 assert.equal((await call('calc-unlock',{code:'12345'},owner)).state,'none');
}
assert.equal((await call('calc-unlock',{code:'12345'},admin2Login.cookie)).state,'none','Admin 2 stays logged in on wrong/initial code');
assert.equal((await call('admin-session',{},admin2Login.cookie)).authenticated,true);
assert((await call('admin-session',{},owner)).unlockUntil>0,'Owner lease unaffected by another administrator');
assert.equal((await call('calc-lock',{},admin2Login.cookie)).ok,true);
assert.equal((await call('admin-session',{},admin2Login.cookie)).unlockUntil,0);
assert((await call('admin-session',{},owner)).unlockUntil>0,'Team lock may not lock owner');
assert.equal((await call('calc-unlock',{code:'817264'},owner)).state,'unlocked');
// Default 12345 is an initial account-specific PIN; a custom changed PIN never shares access.
await call('team-list',{},admin2Login.cookie,423);
await call('calc-unlock',{code:'631845'},admin2Login.cookie);
const team=await call('team-list',{},admin2Login.cookie);
assert.equal(team.capacity,5);
assert.equal(team.primary,"owner@example.test");
assert.equal(team.canInvite,false);
await call("team-invite",{email:"other@example.test"},admin2Login.cookie,403);
assert((await call("ledger-manual-users",{},admin2Login.cookie)).users.some(row=>row.uid===a.id));
assert.equal(team.members.length,1);
// Fill all five permitted administrator seats. Each has a separate private PIN.
for(const [index,pin] of [[3,'872416'],[4,'745918'],[5,'296481']]){
 const email='admin'+index+'@example.test',code='AdminPass'+index+'!';
 const data={email,confirmEmail:email,code,confirmCode:code,calculatorPin:pin,confirmCalculatorPin:pin};
 if(index===3)await call('setup',{email,confirmEmail:email,code,confirmCode:code},'',400);
 const signed=await call('setup',data,'');
 assert.equal(signed.ok,true);

 assert.equal((await call('calc-unlock',{code:pin},signed.cookie)).state,'unlocked');
 assert.equal((await call('calc-unlock',{code:pin},'')).state,'passcode');
 assert.equal((await call('calc-unlock',{code:'12345'},signed.cookie)).state,'none','A changed personal PIN must never reopen sign-in');
 assert.equal((await call('admin-session',{},signed.cookie)).authenticated,true);
}
const fullTeam=await call('team-list',{},owner);
assert.equal(fullTeam.members.length,4);
assert.equal(fullTeam.capacity,5);
await call('setup',{email:'admin6@example.test',confirmEmail:'admin6@example.test',code:'AdminPass6!',confirmCode:'AdminPass6!',calculatorPin:'469581',confirmCalculatorPin:'469581'},'',409);
// Existing private PIN stays intact. The default 12345 is available ONLY as
// an initial code and sign-in entry shortcut; it never bypasses changed PINs.
assert.equal((await call('calc-unlock',{code:'12345'},owner)).state,'none');
assert.equal((await call('calc-unlock',{code:'817264'},owner)).state,'unlocked');

// Zero IP lock: many requests from one shared Wi-Fi IP never return 429
for(let i=0;i<12;i++){
  await call('wallet-state',{},aa,200,base,'198.51.100.42');
}
console.log('6-digit PIN, 5-min PIN lock, Change PIN, unified D1 history, Admin Turnstile, 5-admin & zero IP lock tests passed');

// === Send Money (MFS bKash/Nagad/Rocket/Upay) & Cash Out (Merchant/Agent/Personal) ===
{
 const pinA=password;
 const cUser=await signup('01700000013','Test Three'),cc=cUser.cookie;
 // Fund via Admin Panel manual credit (balance given from Admin panel)
 const manualNonce=randomUUID();
 const beforeCredit=(await call('wallet-state',{},cc)).balance;
 const mc=await call('ledger-manual-create',{uid:cUser.id,amount:100000,note:'Fixture gift credit',nonce:manualNonce},owner);
 assert.equal((await call('ledger-manual-create',{uid:cUser.id,amount:100000,note:'Fixture gift credit',nonce:manualNonce},owner)).id,mc.id);
 await call('ledger-manual-create',{uid:cUser.id,amount:100001,note:'Fixture gift credit',nonce:manualNonce},owner,409);
 assert((await call('ledger-user-history',{uid:cUser.id,status:'pending'},owner)).rows.some(r=>r.id===mc.id));
 assert.equal((await call('wallet-state',{},cc)).balance,beforeCredit,'pending credit must not change balance');
 await call('ledger-manual-review',{id:mc.id,decision:'approved'},owner);
 assert.equal((await call('wallet-state',{},cc)).balance,beforeCredit+100000,'BDT 1,000 must add exactly 100,000 poisha once');
 assert.equal((await call('ledger-manual-balance',{uid:cUser.id},owner)).balance,beforeCredit+100000);
 await call('ledger-manual-review',{id:mc.id,decision:'approved'},owner,409);
 assert.equal((await call('wallet-state',{},cc)).balance,beforeCredit+100000);
 const creditMessages=await call('wallet-manual-history',{},cc);
 assert(creditMessages.messages.some(m=>m.credit_id===mc.id&&m.message.includes('1000.00')&&m.message.includes('উপহার ক্রেডিট পেয়েছেন')));
 assert.equal((await call('wallet-notice-status',{},cc)).unread,true);
 await call('wallet-notice-status',{},'',401);
 await call('wallet-pin-lock',{},cc);
 await call('wallet-notice-status',{},cc,423);
 await call('wallet-manual-history',{},cc,423);
 await call('wallet-pin-unlock',{pin:password},cc);
 const ids=creditMessages.messages.map(m=>m.id);
 await call('wallet-notice-read',{ids},aa);
 assert.equal((await call('wallet-notice-status',{},cc)).unread,true,'other account cannot mark this account read');
 assert.equal((await call('wallet-notice-read',{ids},cc)).unread,false);
 assert.equal((await call('wallet-notice-status',{},cc)).unread,false);

 assert((await call('ledger-manual-list',{uid:cUser.id},owner)).credits.every(c=>c.uid===cUser.id));

 const balOf=async c=>(await call('wallet-state',{},c)).balance;
 const startA=await balOf(cc);
 assert(startA>=2000,'need funded wallet for payout tests, got '+startA);
 const combos=[['bkash','personal'],['nagad','merchant'],['rocket','agent'],['upay','personal']];
 let expect=startA;
 for(const [provider,payoutType] of combos){
  const r=await call('wallet-order',{kind:'external',flow:'send',payoutType,provider,destination:provider==='rocket'?'017000000045':'01700000004',amount:200,nonce:randomUUID(),pin:pinA},cc);
  assert.equal(r.status,'pending');assert.equal(r.fee,0);assert.equal(r.totalDebit,200);
  assert.equal(r.receipt.flow,'send');assert.equal(r.receipt.payout_type,payoutType);
  expect-=200;assert.equal(await balOf(cc),expect);
  const rc=await call('wallet-receipt',{id:r.id},cc);assert.equal(rc.receipt.flow,'send');assert.equal(rc.receipt.payout_type,payoutType);
 }
 for(const [provider,payoutType] of [['bkash','merchant'],['nagad','agent'],['upay','personal'],['rocket','merchant']]){
  const r=await call('wallet-order',{kind:'external',flow:'cashout',payoutType,provider,destination:'01800000005',amount:1000,nonce:randomUUID(),pin:pinA},cc);
  assert.equal(r.status,'pending');assert.equal(r.fee,5);assert.equal(r.totalDebit,1005);
  assert.equal(r.receipt.flow,'cashout');assert.equal(r.receipt.payout_type,payoutType);
  expect-=1005;assert.equal(await balOf(cc),expect);
 }
 const legacy=await call('wallet-order',{kind:'external',provider:'bkash',destination:'01800000005',amount:100,nonce:randomUUID(),pin:pinA},cc);
 assert.equal(legacy.fee,1);assert.equal(legacy.receipt.flow,'cashout');assert.equal(legacy.receipt.payout_type,'merchant');expect-=101;
 assert.equal(await balOf(cc),expect);
 await call('wallet-order',{kind:'external',flow:'send',payoutType:'personal',provider:'bkash',destination:'01700000004',amount:100,nonce:randomUUID(),pin:'111111'},cc,403);
 await call('wallet-order',{kind:'external',flow:'cashout',payoutType:'merchant',provider:'bkash',destination:'01700000004',amount:100,nonce:randomUUID()},cc,400);
 await call('wallet-order',{kind:'external',flow:'send',payoutType:'vip',provider:'bkash',destination:'01700000004',amount:100,nonce:randomUUID(),pin:pinA},cc,400);
 await call('wallet-order',{kind:'external',flow:'other',provider:'bkash',destination:'01700000004',amount:100,nonce:randomUUID(),pin:pinA},cc,400);
 await call('wallet-order',{kind:'external',flow:'send',provider:'paypal',destination:'01700000004',amount:100,nonce:randomUUID(),pin:pinA},cc,400);
 await call('wallet-order',{kind:'external',flow:'send',provider:'bkash',destination:'12345',amount:100,nonce:randomUUID(),pin:pinA},cc,400);
 assert.equal(await balOf(cc),expect);
 const overAmount=Math.min(10000000,Math.floor(expect/100)*100+100);
 const over=await call('wallet-order',{kind:'external',flow:'send',provider:'nagad',destination:'01700000004',amount:overAmount,nonce:randomUUID(),pin:pinA},cc,409);
 assert.equal(over.code,'insufficient_balance');
 // Cash Out: amount itself fits, but amount + 0.5% fee exceeds balance
 const fit=Math.floor(expect/100)*100;
 if(fit>=100&&fit<=expect&&fit+Math.round(fit*5/1000)>expect){
  const oc=await call('wallet-order',{kind:'external',flow:'cashout',provider:'nagad',destination:'01700000004',amount:fit,nonce:randomUUID(),pin:pinA},cc,409);
  assert.equal(oc.code,'insufficient_balance');
 }
 assert.equal(await balOf(cc),expect);
 const hist=await call('wallet-history',{},cc);
 assert(hist.rows.some(x=>x.kind==='external'&&x.flow==='send'&&x.payout_type==='agent'),'history missing MFS send');
 assert(hist.rows.some(x=>x.kind==='external'&&x.flow==='cashout'&&x.payout_type==='merchant'),'history missing cash out');
 const st=await call('wallet-state',{},cc);
 assert(st.orders.some(x=>x.flow==='send'&&x.provider==='upay'));
 const adminList=await call('ledger-list',{},owner);
 assert(adminList.orders.some(x=>x.flow==='send'&&x.provider==='upay'&&x.status==='pending'),'admin list missing MFS send');
 assert(adminList.orders.some(x=>x.flow==='cashout'&&x.payout_type==='agent'),'admin list missing cash out type');
 console.log('Send Money (MFS) & Cash Out payout tests passed');
}
// Nagad virtual number is available only in Add Money, keeps its 16 digits and is admin-configurable.
const nagadVirtualFixture='9856000000000000'; // synthetic test identifier, not a customer number
await call('ledger-channel',{provider:'nagad',destination:nagadVirtualFixture,enabled:true,accountType:'personal'},owner);
assert((await call('wallet-state',{},aa)).providers.some(p=>p.provider==='nagad'&&p.destination===nagadVirtualFixture));
const additionalNagad=await call('ledger-channel',{provider:'nagad',destination:'01700000014',enabled:true,accountType:'agent'},owner);
assert.equal((await call('wallet-state',{},aa)).providers.filter(p=>p.provider==='nagad').length,2);
assert((await call('wallet-state',{},aa)).providers.some(p=>p.provider==='nagad'&&p.destination==='01700000014'&&p.account_type==='agent'));
assert.equal((await call('ledger-channel-toggle',{id:additionalNagad.id,enabled:false},owner)).enabled,false);
assert(!(await call('wallet-state',{},aa)).providers.some(p=>p.destination==='01700000014'));
assert((await call('wallet-state',{},aa)).providers.some(p=>p.destination===nagadVirtualFixture));
assert.equal((await call('ledger-channel-toggle',{id:additionalNagad.id,enabled:true},owner)).enabled,true);
await call('ledger-channel',{provider:'nagad',destination:'01700000014',enabled:true,accountType:'agent'},owner,409);
await call('ledger-channel-delete',{id:additionalNagad.id},owner);
assert(!(await call('wallet-state',{},aa)).providers.some(p=>p.destination==='01700000014'));
await call('ledger-channel',{provider:'nagad',destination:'985600000000000',enabled:true,accountType:'personal'},owner,400);
await call('ledger-channel',{provider:'bkash',destination:nagadVirtualFixture,enabled:true,accountType:'personal'},owner,400);
const virtualDeposit=await call('wallet-order',{...deposit,provider:'nagad',destination:nagadVirtualFixture,trx:'NG7V4C8M',nonce:randomUUID(),pin:'654321'},aa);
assert.equal(virtualDeposit.status,'pending');
const virtualSend=await call('wallet-order',{kind:'external',flow:'send',payoutType:'personal',provider:'nagad',destination:nagadVirtualFixture,amount:100,nonce:randomUUID(),pin:'654321'},aa);
assert.equal(virtualSend.status,'pending');
assert(Number(virtualSend.countdown_ends_at)>Date.now(),'external order includes 5-min countdown_ends_at');
await call('wallet-order',{kind:'external',flow:'send',payoutType:'personal',provider:'bkash',destination:nagadVirtualFixture,amount:100,nonce:randomUUID(),pin:'654321'},aa,400);
console.log('Nagad virtual-number admin -> Wallet -> pending deposit and payout validation passed');
// All four channels retain independent IDs, string destinations and wallet visibility.
for(const [i,provider] of ['bkash','nagad','rocket','upay'].entries()){
 const num='0198800000'+i,next='0198900000'+i;
 const saved=await call('ledger-channel',{provider,destination:num,enabled:true,accountType:'personal'},owner);
 assert((await call('wallet-state',{},aa)).providers.some(p=>p.id===saved.id&&p.destination===num));
 await call('ledger-channel',{id:saved.id,provider,destination:next,enabled:true,accountType:'agent'},owner);
 assert((await call('wallet-state',{},aa)).providers.some(p=>p.id===saved.id&&p.destination===next&&p.account_type==='agent'));
 await call('ledger-channel-toggle',{id:saved.id,enabled:false},owner);
 assert(!(await call('wallet-state',{},aa)).providers.some(p=>p.id===saved.id));
 await call('ledger-channel-toggle',{id:saved.id,enabled:true},owner);
 await call('ledger-channel-delete',{id:saved.id},owner);
 assert(!(await call('ledger-list',{},owner)).providers.some(p=>p.id===saved.id));
}
const leadingZero='0987654321098765';
const leading=await call('ledger-channel',{provider:'nagad',destination:leadingZero,enabled:true,accountType:'personal'},owner);
assert((await call('wallet-state',{},aa)).providers.some(p=>p.id===leading.id&&p.destination===leadingZero));
await call('ledger-channel-delete',{id:leading.id},owner);

// Per-ticket support: five-second introduction once, admin takeover/renewal, Gemini handoff, new chat reset.
const firstSupport=await call('wallet-support-send',{message:'Can you help with my deposit?'},aa);
assert.equal(firstSupport.countdownSeconds,5);
const ticketId=firstSupport.ticket.id;
assert.equal((await call('wallet-support-send',{ticketId,message:'I have the reference'},aa)).countdownSeconds,0);
const supportAdmin=await call('ledger-support-handoff',{ticketId,mode:'admin'},owner);
assert.equal(supportAdmin.ok,true);
const duringAdmin=await call('wallet-support-ai-reply',{ticketId},aa);
assert.equal(duringAdmin.skipped,true);
assert.equal(duringAdmin.reason,'admin_active');
await call('ledger-support-reply',{ticketId,message:'Checking your request now.'},owner);
assert.equal((await call('ledger-support-handoff',{ticketId,mode:'heartbeat'},owner)).ok,true);
assert.equal((await call('wallet-support-send',{ticketId,message:'Thanks!'},aa)).countdownSeconds,0);
assert.equal((await call('wallet-support-ai-reply',{ticketId},aa)).reason,'admin_active');
await call('ledger-support-handoff',{ticketId,mode:'ai'},owner);
const geminiReturn=await call('wallet-support-ai-reply',{ticketId},aa);
assert.equal(geminiReturn.skipped,false);
assert.equal(geminiReturn.messages.at(-1).sender,'ai');
const replyReplay=await call('wallet-support-ai-reply',{ticketId},aa);
assert.equal(replyReplay.skipped,true);
await call('ledger-support-handoff',{ticketId,mode:'close'},owner);
const nextChat=await call('wallet-support-send',{ticketId,message:'New separate request'},aa);
assert.notEqual(nextChat.ticket.id,ticketId);
assert.equal(nextChat.countdownSeconds,5);
assert.equal((await call('wallet-support-close',{ticketId:nextChat.ticket.id},aa)).ok,true);
const reopened=await call('wallet-support-send',{ticketId:nextChat.ticket.id,message:'Another new chat'},aa);
assert.notEqual(reopened.ticket.id,nextChat.ticket.id);
assert.equal(reopened.countdownSeconds,5);
await call('wallet-support-close',{ticketId:reopened.ticket.id},bb,404);
const initialGreeting=await call('wallet-support-ai-reply',{ticketId:reopened.ticket.id},aa);
assert.equal(initialGreeting.skipped,false);
assert.match(initialGreeting.reply,/^Assalamu Alaikum\. Hello Sir, /);
const greetingSent=await call('wallet-support-send',{ticketId:reopened.ticket.id,message:'Please provide more details'},aa);
assert.equal(greetingSent.countdownSeconds,0);
const nextGreeting=await call('wallet-support-ai-reply',{ticketId:reopened.ticket.id},aa);
assert.equal(nextGreeting.skipped,false);
assert.match(nextGreeting.reply,/^Sir, /);
assert.doesNotMatch(nextGreeting.reply,/Assalamu Alaikum/i);
await call('wallet-support-close',{ticketId:reopened.ticket.id},aa);
const freshSupport=await call('wallet-support-list',{},aa);
assert.equal(freshSupport.activeTicket,null);
const {applyGreetingRule}=await import('../src/lib/support-chat.js');
assert.equal(applyGreetingRule('Your request is noted.',true,'Hello'),'Assalamu Alaikum. Hello Sir, Your request is noted.');
assert.equal(applyGreetingRule('Assalamu Alaikum! Hello Sir, Happy to help.',true,'Hello'),'Assalamu Alaikum. Hello Sir, Happy to help.');
assert.equal(applyGreetingRule('Hello Sir, Please check your payment number.',false,'Hello'),'Sir, Please check your payment number.');
assert.equal(applyGreetingRule('আপনার ডিপোজিট যাচাই করা হচ্ছে।',true,'আমার ডিপোজিট'),'আসসালামু আলাইকুম। হ্যালো স্যার, আপনার ডিপোজিট যাচাই করা হচ্ছে।');
assert.equal(applyGreetingRule('আসসালামু আলাইকুম। হ্যালো স্যার, আবার লিখুন।',false,'আমার ডিপোজিট'),'স্যার, আবার লিখুন।');
assert.equal(applyGreetingRule('অনুরোধ গ্রহণ করেছি।',false,'আমার ডিপোজিট'),'স্যার, অনুরোধ গ্রহণ করেছি।');
console.log('Support ticket first-countdown, admin takeover, exclusive Gemini and resume tests passed');

await call('wallet-revoke',{},bb);await call('wallet-state',{},bb,401);
// Only explicit logout ends this device's Admin #2 login. Owner is unaffected.
assert.equal((await call('logout',{},admin2Login.cookie)).codeStatus,200);
await call('admin-session',{},admin2Login.cookie,401);
assert.equal((await call('admin-session',{},owner)).authenticated,true,'Logout of one admin must not revoke another');
assert.equal((await call('calc-unlock',{code:'817264'},owner)).state,'unlocked');
await call('revoke',{},owner);await call('ledger-list',{},owner,401);
console.log('Local Worker API authorization, origin, concurrent approvals/transfers, reserves/refunds, manual settlement and revocation passed');
