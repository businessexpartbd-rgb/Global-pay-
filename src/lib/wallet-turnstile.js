// Tokens are short-lived and single use. Never trust a client-side checkbox.
// Turnstile is enforced on Wallet auth, Admin Panel auth, AND every wallet transaction.
const actions=new Set([
  'wallet-phone-login','wallet-login','wallet-easy-signup','wallet-signup','wallet-recover-reset',
  'admin-setup','admin-login',
  'wallet-order','wallet-bill-submit','wallet-bank-submit'
]);
export const protectedAction=action=>actions.has(action);
export async function validateTurnstile(env,request,action,token){
 if(!env.GP_TURNSTILE_SITE_KEY||!env.GP_TURNSTILE_SECRET_KEY)return {status:503,code:'captcha_unavailable'};
 if(typeof token!=='string'||!token||token.length>2048)return {status:400,code:'captcha_required'};
 let hostname;
 try{hostname=new URL(request.headers.get('origin')).hostname}catch{return {status:403,code:'captcha_invalid'}}
 try{
   const body=new URLSearchParams({secret:env.GP_TURNSTILE_SECRET_KEY,response:token});
   const r=await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify',{method:'POST',body,signal:AbortSignal.timeout(10000)});
   if(!r.ok)return {status:503,code:'captcha_unavailable'};
   const data=await r.json();
   if(!data.success||data.hostname!==hostname||data.action!==action)return {status:400,code:'captcha_invalid'};
   return null;
 }catch{return {status:503,code:'captcha_unavailable'}}
}
