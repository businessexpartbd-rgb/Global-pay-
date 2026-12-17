import { startRegistration,startAuthentication,browserSupportsWebAuthn } from "@simplewebauthn/browser";
import { icons } from "./brands.js";
const en=document.documentElement.lang==='en';
const t=(bn,eng)=>en?eng:bn;
const $=id=>document.getElementById(id);
const msg=s=>$('wallet-message').textContent=s;
const money=n=>'৳ '+(n/100).toLocaleString(en?'en-BD':'bn-BD',{minimumFractionDigits:2,maximumFractionDigits:2});
let state,kind,nonce,signature,busy=false,revision=0;
let initialMode=new URLSearchParams(location.search).get("mode");
const labels={deposit:t('অ্যাড মানি','Add money'),internal:t('ওয়ালেট ট্রান্সফার','Wallet transfer'),external:t('সেন্ড মানি','Send money'),recharge:t('রিচার্জ','Recharge'),incoming:t('টাকা পেয়েছেন','Received')};
const statuses={pending:t('যাচাইয়ের অপেক্ষায়','Pending verification'),processing:t('প্রক্রিয়াধীন','Processing'),completed:t('সম্পন্ন','Completed'),rejected:t('বাতিল','Rejected'),refunded:t('ফেরত দেওয়া হয়েছে','Refunded')};
const names={bkash:'bKash',nagad:'Nagad',rocket:'Rocket',globalpay:'Global Pay',gp:'Grameenphone',robi:'Robi',airtel:'Airtel',banglalink:'Banglalink',teletalk:'Teletalk'};
const logos={bkash:'/images/bkash.svg',nagad:'/images/nagad.png',rocket:'/images/rocket.svg'};
async function api(action,body={}){
 const r=await fetch('/app/control',{method:'POST',headers:{'Content-Type':'application/json','X-GP':'1'},body:JSON.stringify({...body,action})});
 const data=await r.json();if(!r.ok)throw {status:r.status,code:data.code};return data;
}
function fail(e){msg(e.code==='not_enabled'?t('ওয়ালেট এখনো চালু হয়নি।','Wallet is not enabled yet.'):e.code==='insufficient_balance'?t('পর্যাপ্ত ব্যালেন্স নেই।','Insufficient balance.'):e.status===409?t('অনুরোধটি দ্বন্দ্বপূর্ণ। হিসাব যাচাই করুন।','Request conflict. Check your history.'):e.status===429?t('কিছুক্ষণ পর আবার চেষ্টা করুন।','Try again later.'):e.status===401?t('লগইন প্রয়োজন বা তথ্য ভুল।','Sign in required or incorrect credentials.'):t('কাজটি হয়নি। সংযোগ ও তথ্য যাচাই করুন।','Unable to continue. Check details and connection.'))}
function hide(){state=null;linking=false;$('auth').hidden=false;$('wallet-panel').hidden=true;$('order').hidden=true;$('wallet-history').replaceChildren();$('wallet-id').value='';nonce=signature=undefined}
function entry(row){
 const el=document.createElement('article'),title=document.createElement('strong'),detail=document.createElement('div');
 title.textContent=(labels[row.kind]||row.kind)+' · '+money(row.amount);
 detail.textContent=(statuses[row.status]||row.status)+' · '+new Date(row.created).toLocaleString(en?'en-GB':'bn-BD');
 el.append(title,detail);return el;
}
async function refresh(){
 const rev=++revision;
 try{
 const data=await api('wallet-state');if(rev!==revision)return;
 state=data;$('auth').hidden=true;$('wallet-panel').hidden=false;void loadProfile();
 $('wallet-id').value=data.id;$('available').textContent=money(data.balance);$('reserved').textContent=money(data.reserved);
 $('wallet-history').replaceChildren(...[...data.orders,...data.incoming.map(r=>({...r,kind:'incoming',status:'completed'}))].sort((a,b)=>b.created-a.created).map(entry));
 if(initialMode){const selected=[...document.querySelectorAll('[data-mode]')].find(b=>b.dataset.mode===initialMode);initialMode=null;setTimeout(()=>selected?.click(),0);}
 if(!$('wallet-history').children.length)$('wallet-history').textContent=t('এখনো লেনদেন নেই।','No transactions yet.');
 }catch(e){if(rev!==revision)return;if(e.status===401)hide();else {hide();if(e.code==='not_enabled')$('auth').hidden=true;fail(e)}}
}
function copy(value){navigator.clipboard.writeText(value).then(()=>msg(t('কপি হয়েছে','Copied'))).catch(()=>msg(t('ম্যানুয়ালি কপি করুন','Copy manually')))}
$('copy-id').onclick=()=>copy($('wallet-id').value);
$('copy-number').onclick=()=>copy($('payment-number').value);
$('refresh-wallet').onclick=refresh;
let linking=false;
const supportsPasskey=browserSupportsWebAuthn();
$('passkey-login').hidden=!supportsPasskey;
function resetEnrollment(){
 for(const id of ['enrollment','otp-form','finish-form'])$(id).reset();
 $('enrollment').hidden=false;$('otp-form').hidden=true;$('finish-form').hidden=true;
}
function authTab(signup){
 $('sign-up-tab').setAttribute('aria-pressed',String(signup));$('sign-in-tab').setAttribute('aria-pressed',String(!signup));
 $('signup').hidden=!signup;$('login').hidden=signup;$('passkey-login').hidden=signup||!supportsPasskey;$('legacy-login').hidden=signup;resetEnrollment();
}
$('sign-in-tab').onclick=()=>{linking=false;authTab(false);if(state){$('auth').hidden=true;$('wallet-panel').hidden=false}};
$('sign-up-tab').onclick=()=>{linking=false;authTab(true)};
async function submitForm(e,handler){
 e.preventDefault();if(busy)return;busy=true;const form=e.currentTarget;
 for(const b of form.querySelectorAll('button'))b.disabled=true;
 try{await handler(Object.fromEntries(new FormData(form)),form)}catch(e){
  if(e.code==='sms_unavailable')msg(t('SMS যাচাই এখনো কনফিগার করা হয়নি বা SMS পাঠানো যায়নি।','SMS verification is unavailable or not configured.'));
  else if(e.code==='otp_invalid'||e.code==='otp_expired')msg(t('OTP ভুল বা মেয়াদ শেষ। আবার চেষ্টা করুন।','Incorrect or expired OTP. Try again.'));
  else if(e.code==='account_exists')msg(t('নম্বরটি ইতোমধ্যে নিবন্ধিত। সাইন ইন করুন।','Number already registered. Sign in.'));
  else fail(e);
 }finally{busy=false;for(const b of form.querySelectorAll('button'))b.disabled=false}
}
$('login').onsubmit=e=>submitForm(e,async(body,form)=>{await api('wallet-phone-login',body);form.reset();msg('');await refresh()});
$('legacy-form').onsubmit=e=>submitForm(e,async(body,form)=>{await api('wallet-login',body);form.reset();msg('');await refresh()});
$('enrollment').onsubmit=e=>submitForm(e,async(body)=>{
 await api('wallet-otp-start',{name:body.name,phone:body.phone,accepted:body.accepted==='on',link:linking});
 $('enrollment').hidden=true;$('otp-form').hidden=false;msg(t('OTP অনুরোধ সফল। মোবাইলে আসা কোডটি লিখুন।','OTP requested. Enter the code delivered to your phone.'));
 $('otp-form').elements.code.focus();
});
$('otp-back').onclick=()=>{resetEnrollment();msg('')};
$('otp-form').onsubmit=e=>submitForm(e,async(body)=>{
 await api('wallet-otp-check',body);$('otp-form').reset();$('otp-form').hidden=true;$('finish-form').hidden=false;
 $('finish-form').elements.password.autocomplete=linking?'current-password':'new-password';
 msg(t('মোবাইল নম্বর যাচাই হয়েছে।','Mobile number verified.'));
});
$('finish-form').onsubmit=e=>submitForm(e,async(body,form)=>{
 if(body.password!==body.confirm){msg(t('দুটি পাসওয়ার্ড মিলছে না।','Passwords do not match.'));return}
 await api('wallet-signup',{...body,accepted:true});form.reset();linking=false;authTab(false);msg(t('অ্যাকাউন্ট প্রস্তুত। ওয়ালেট আইডি নিরাপদে রাখুন।','Account ready. Save your wallet ID.'));await refresh();
});
$('link-phone').onclick=()=>{if(!state||busy)return;linking=true;authTab(true);$('auth').hidden=false;$('wallet-panel').hidden=true;msg(t('নম্বর যাচাই শেষে বিদ্যমান পাসওয়ার্ডটি দিন।','After verifying your number, enter your existing password.'));};
$('passkey-login').onclick=async()=>{
 if(busy||!supportsPasskey)return;busy=true;$('passkey-login').disabled=true;
 try{const {options}=await api('wallet-passkey-login-options');const response=await startAuthentication({optionsJSON:options});await api('wallet-passkey-login',{response});msg('');await refresh()}catch{msg(t('Passkey পাওয়া যায়নি। পাসওয়ার্ড দিয়ে সাইন ইন করুন।','Passkey unavailable. Sign in with your password.'))}finally{busy=false;$('passkey-login').disabled=false}
};
$('passkey-form').onsubmit=e=>submitForm(e,async(body,form)=>{
 if(e.submitter?.value==='revoke'){if(!confirm(t('সব Passkey বাতিল করবেন?','Remove all passkeys?')))return;await api('wallet-passkey-revoke',{password:body.password});form.reset();msg(t('Passkey বাতিল হয়েছে।','Passkeys removed.'));return} const {options}=await api('wallet-passkey-register-options',body);form.reset();
 const response=await startRegistration({optionsJSON:options});await api('wallet-passkey-register',{response});msg(t('Passkey যুক্ত হয়েছে।','Passkey added.'));
});
async function loadProfile(){
 try{const {profile}=await api('wallet-profile');if(!state)return;
 $('profile-state').textContent=profile?t('মোবাইল যাচাইকৃত: ','Mobile verified: ')+profile.phone:t('এখনো মোবাইল নম্বর যাচাই হয়নি।','Mobile number not yet verified.');
 $('link-phone').hidden=!!profile;$('passkey-form').hidden=!profile||!supportsPasskey;
 }catch{$('profile-state').textContent=t('অ্যাকাউন্ট যাচাই এখনো প্রস্তুত নয়।','Account verification is not available yet.');$('passkey-form').hidden=true}
}
function providerChange(){
 const p=$('provider').value,logo=$('provider-logo');logo.replaceChildren();
 if(logos[p]||icons[p]){const img=document.createElement('img');img.src=logos[p]||icons[p];img.alt=names[p];img.loading='lazy';img.referrerPolicy='no-referrer';img.onerror=()=>img.remove();logo.append(img);}
 if(kind==='deposit')$('payment-number').value=state?.providers.find(x=>x.provider===p)?.destination||'';
}
$('provider').onchange=providerChange;
for(const button of document.querySelectorAll('[data-mode]'))button.onclick=()=>{
 if(!state||busy)return;
 kind=button.dataset.mode;
 for(const b of document.querySelectorAll('[data-mode]'))b.setAttribute('aria-pressed',String(b===button));
 const form=$('order');form.reset();nonce=signature=undefined;$('order-title').textContent=labels[kind];
 const providers=kind==='deposit'?state.providers.map(x=>x.provider):kind==='internal'?['globalpay']:kind==='external'?['bkash','nagad','rocket']:['gp','robi','airtel','banglalink','teletalk'];
 $('provider').replaceChildren(...providers.map(p=>new Option(names[p],p)));
 $('provider-box').hidden=kind==='internal';$('deposit-box').hidden=kind!=='deposit';$('destination-box').hidden=kind==='deposit';$('plan-box').hidden=kind!=='recharge';
 form.elements.sender.required=form.elements.trx.required=kind==='deposit';form.elements.destination.required=kind!=='deposit';
 $('destination-label').textContent=kind==='internal'?t('প্রাপকের ওয়ালেট আইডি','Recipient wallet ID'):t('প্রাপকের নম্বর','Recipient number');
 $('order-hint').textContent=kind==='internal'?t('আইডি নিশ্চিত করুন। ট্রান্সফার সঙ্গে সঙ্গে সম্পন্ন হবে।','Verify the wallet ID. Internal transfers complete immediately.'):kind==='deposit'?t('অ্যাডমিন প্রকৃত পেমেন্ট যাচাই করবেন।','Admin verifies the actual payment.'):t('টাকা সংরক্ষিত থাকবে; প্রকৃত সেটেলমেন্ট যাচাইয়ের পরে সম্পন্ন হবে।','Funds are reserved until actual settlement is verified.');
 providerChange();form.hidden=false;form.querySelector('[type=submit]').disabled=!providers.length;if(!providers.length)msg(t('কোনো পেমেন্ট নম্বর চালু নেই।','No payment number is enabled.'));
};
$('order').onsubmit=async e=>{
 e.preventDefault();if(busy||!state)return;
 const form=e.currentTarget,f=form.elements,value=f.amount.value;
 if(!/^\d+(\.\d{1,2})?$/.test(value))return fail({status:400});
 const [whole,fraction='']=value.split('.');
 const body={kind,provider:$('provider').value,destination:kind==='deposit'?$('payment-number').value:f.destination.value.trim(),sender:kind==='deposit'?f.sender.value.trim():'',trx:kind==='deposit'?f.trx.value.trim():'',plan:kind==='recharge'?f.plan.value:'',amount:Number(whole)*100+Number(fraction.padEnd(2,'0'))};
 if(JSON.stringify(body)!==signature){nonce=crypto.randomUUID();signature=JSON.stringify(body)}
 if(!confirm(labels[kind]+' · '+money(body.amount)+'\n'+body.destination))return;
 busy=true;const button=form.querySelector('[type=submit]');button.disabled=true;
 try{const r=await api('wallet-order',{...body,nonce});msg(statuses[r.status]);form.hidden=true;nonce=signature=undefined;await refresh()}catch(e){fail(e)}finally{busy=false;button.disabled=false}
};
for(const action of ['logout','revoke'])$('wallet-'+action).onclick=async()=>{try{await api('wallet-'+action);revision++;hide();msg('')}catch(e){fail(e)}};
window.addEventListener('pageshow',e=>{if(e.persisted){hide();refresh()}});
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&state&&!linking&&!busy)refresh()});
setInterval(()=>{if(state&&!linking&&!document.hidden&&!busy)refresh()},20000);
refresh();
