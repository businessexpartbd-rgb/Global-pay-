// In-process Workers emulator, disposable D1; no credentials or external requests.
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import {readFile,readdir} from 'node:fs/promises';
const require=createRequire(import.meta.url);
const fromWrangler=createRequire(require.resolve('wrangler/package.json'));
const {Miniflare,convertV4MiniflareOptions}=fromWrangler('miniflare');
const token='local-test-only-'+crypto.randomUUID();
const paths=(await readdir('dist/server',{recursive:true})).filter(p=>p.endsWith('.mjs'));
const modules=await Promise.all(paths.map(async p=>({type:'ESModule',path:'dist/server/'+p,contents:await readFile('dist/server/'+p,'utf8')})));
modules.sort((a,b)=>Number(b.path.endsWith('/entry.mjs'))-Number(a.path.endsWith('/entry.mjs')));
const phones=new Map(),captchaTokens=new Set();
const mockVerify=async req=>{
 const url=new URL(req.url);
 if(url.hostname==='challenges.cloudflare.com'){
   const f=new URLSearchParams(await req.text()),token=f.get('response')||'',parts=token.split('|');
   const success=f.get('secret')==='local-test-secret'&&parts.length===3&&!captchaTokens.has(token)&&parts[0]==='local-test';
   if(success)captchaTokens.add(token);
   return Response.json({success,hostname:parts[2]==='wrong-host'?'example.org':'localhost',action:parts[1]});
 }
 if(url.hostname!=='verify.twilio.com')return new Response('Forbidden',{status:403});
 const form=new URLSearchParams(await req.text());
 if(url.pathname.endsWith('/Verifications')){
   const sid='VE'+crypto.randomUUID().replaceAll('-','');phones.set(sid,form.get('To'));
   return Response.json({sid,to:form.get('To'),status:'pending'});
 }
 const sid=form.get('VerificationSid'),to=phones.get(sid);
 if(!to||form.get('Code')!=='123456')return Response.json({sid,to,status:'pending'});
 phones.delete(sid);return Response.json({sid,to,status:'approved'});
};
const mf=new Miniflare(convertV4MiniflareOptions({
 modules,modulesRoot:'dist/server',
 compatibilityDate:'2026-12-01',compatibilityFlags:['nodejs_compat'],
 cf:false,d1Databases:{DB:'local-test-ledger'},kvNamespaces:{SESSION:'local-test-session'},
 serviceBindings:{ASSETS:()=>new Response('Not found',{status:404})},
 outboundService:mockVerify,
 bindings:{GP_SETUP_TOKEN:token,GP_WALLET_MODE:'manual',GP_TURNSTILE_SITE_KEY:'local-test-key',GP_TURNSTILE_SECRET_KEY:'local-test-secret',GP_VERIFY_ACCOUNT_SID:'AC'+'a'.repeat(32),GP_VERIFY_SERVICE_SID:'VA'+'b'.repeat(32),GP_VERIFY_AUTH_TOKEN:'local-test-only-not-a-real-secret'}
}));
try {
 const db=await mf.getD1Database('DB');
 for(const file of (await readdir('migrations')).sort()){
   const raw=await readFile('migrations/'+file,'utf8');
   await db.batch((raw.includes('-- statement')?raw.split('-- statement').filter(q=>q.trim()):raw.trim().split(/;(?=\s*(?:--[^\n]*\n\s*)*CREATE )/)).map(q=>db.prepare(q)));
 }
 process.env.LOCAL_TEST_TOKEN=token;
 globalThis.__ledgerTestFetch=(url,options)=>mf.dispatchFetch(url,options);
 globalThis.__expireAdminLease=async cookie=>db.prepare('UPDATE gp_admin_calc_lease SET unlock_until=? WHERE session_hash=?').bind(Date.now()-1,createHash('sha256').update(cookie.split('=')[1]).digest('hex')).run();
 globalThis.__setOwnerGate=async gate=>db.prepare('UPDATE gp_owner SET gate=? WHERE id=1').bind(gate).run();
 globalThis.__getOwnerGate=async()=>(await db.prepare('SELECT gate FROM gp_owner WHERE id=1').first()).gate;
 // The one-time owner PIN reset starts out used; ledger-api re-arms it to test it.
 await db.prepare('CREATE TABLE IF NOT EXISTS gp_admin_pin_reset (id INTEGER PRIMARY KEY, done INTEGER NOT NULL)').run();
 await db.prepare('INSERT INTO gp_admin_pin_reset(id,done) VALUES(1,0)').run();
 globalThis.__armPinReset=async()=>db.prepare('DELETE FROM gp_admin_pin_reset').run();
 await import('./ledger-api.mjs');
 const assert=(await import('node:assert/strict')).default;
 for(const lang of ['bn','en']){
   if(process.env.GP_MOBILE_FIXTURE==='1'){
     const admin=await mf.dispatchFetch('http://localhost:8796/app/console?lang='+lang);
     assert.equal(admin.status,200);
     await (await import('node:fs/promises')).writeFile('dist/client/test-admin-'+lang+'.html',await admin.text());
     const home=await mf.dispatchFetch('http://localhost:8796/app/?lang='+lang);
     assert.equal(home.status,200);
     await (await import('node:fs/promises')).writeFile('dist/client/test-home-'+lang+'.html',await home.text());
   }
   const r=await mf.dispatchFetch('http://localhost:8796/app/wallet/?lang='+lang);
   assert.equal(r.status,200);
   assert.match(r.headers.get('cache-control'),/no-store/);
   assert.match(r.headers.get('content-security-policy'),/frame-ancestors 'none'/);
   const html=await r.text();
   if(process.env.GP_MOBILE_FIXTURE==='1')await (await import('node:fs/promises')).writeFile('dist/client/test-wallet-'+lang+'.html',html);
   assert.match(html,/id="wallet-panel"/);
   assert.match(html,/id="order"/);
   assert.match(html,/id="payment-number-label"/);
   assert.match(html,/id="copy-number"/);
   assert.match(html,/id="deposit-number-list"/);
   assert.match(html,/id="qr-dialog"/);
   assert.match(html,/id="transfer-check"/);
   assert.match(r.headers.get('permissions-policy'),/camera=\(self\)/);
   assert.match(html,/id="balance-toggle"/);
   assert.match(html,/id="profile-edit-form"/);
   assert.match(html,/id="banner-section"/);
   assert.match(html,/maxlength="6"/);
   assert.match(html,/id="pin-lock-overlay"/);
   assert.match(html,/id="pin-change-form"/);
   assert.match(html,/id="hist-total-deposits"/);
   assert.match(html,/class="gp-sensitive"/);
   assert.match(html,/rel="preconnect" href="https:\/\/challenges\.cloudflare\.com"/);
   assert.match(html,/data-password-toggle/);
   assert.match(html,/data-captcha-action="wallet-easy-signup"/);
   assert(!html.includes('local-test-secret'));
 }
 console.log('Bilingual wallet route and no-store/CSP headers passed');
}finally{await mf.dispose()}
