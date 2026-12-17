// In-process Workers emulator, disposable D1; no credentials or external requests.
import {createRequire} from 'node:module';
import {readFile,readdir} from 'node:fs/promises';
const require=createRequire(import.meta.url);
const fromWrangler=createRequire(require.resolve('wrangler/package.json'));
const {Miniflare,convertV4MiniflareOptions}=fromWrangler('miniflare');
const token='local-test-only-'+crypto.randomUUID();
const paths=(await readdir('dist/server',{recursive:true})).filter(p=>p.endsWith('.mjs'));
const modules=await Promise.all(paths.map(async p=>({type:'ESModule',path:'dist/server/'+p,contents:await readFile('dist/server/'+p,'utf8')})));
modules.sort((a,b)=>Number(b.path.endsWith('/entry.mjs'))-Number(a.path.endsWith('/entry.mjs')));
const mf=new Miniflare(convertV4MiniflareOptions({
 modules,modulesRoot:'dist/server',
 compatibilityDate:'2026-12-01',compatibilityFlags:['nodejs_compat'],
 cf:false,d1Databases:{DB:'local-test-ledger'},kvNamespaces:{SESSION:'local-test-session'},
 serviceBindings:{ASSETS:()=>new Response('Not found',{status:404})},
 bindings:{GP_SETUP_TOKEN:token,GP_WALLET_MODE:'manual'}
}));
try {
 const db=await mf.getD1Database('DB');
 for(const file of (await readdir('migrations')).sort()){
   const raw=await readFile('migrations/'+file,'utf8');
   await db.batch(raw.trim().split(/;(?=\s*(?:--[^\n]*\n\s*)*CREATE )/).map(q=>db.prepare(q)));
 }
 process.env.LOCAL_TEST_TOKEN=token;
 globalThis.__ledgerTestFetch=(url,options)=>mf.dispatchFetch(url,options);
 await import('./ledger-api.mjs');
 const assert=(await import('node:assert/strict')).default;
 for(const lang of ['bn','en']){
   const r=await mf.dispatchFetch('http://localhost:8796/app/wallet/?lang='+lang);
   assert.equal(r.status,200);
   assert.match(r.headers.get('cache-control'),/no-store/);
   assert.match(r.headers.get('content-security-policy'),/frame-ancestors 'none'/);
   const html=await r.text();
   assert.match(html,/id="wallet-panel"/);
   assert.match(html,/id="order"/);
 }
 console.log('Bilingual wallet route and no-store/CSP headers passed');
}finally{await mf.dispose()}
