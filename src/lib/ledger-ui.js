import {wireWalletRejectNotices} from './reject-notice-wallet.js';
import {wireTrxInput,checkTrxInput,clearTrxSignal,showTrxInvalid,duplicateTrxMessage} from './trx-signal.js';
import { countdownRemainingMs, formatCountdownClock } from './order-countdown.js';
import { formatBalancePill } from './balance-display.js';
import {wireLockKeypad} from "./lock-keypad.js";
import { saveWalletTabState, loadWalletTabState, clearWalletTabState } from "./tab-state.js";
import {wireMobilePackUI} from './mobile-pack-ui.js';
import {wireAutoRechargeUI} from './auto-recharge-ui.js';
import {wireProfileDrawer} from "./wallet-profile-drawer.js";
import {collectTxAuth,detectBiometricSupport,isBioSupported,onBioDetected,withBiometricPrompt,isBiometricPromptActive} from "./tx-pin-modal.js";
import {wireWalletLockLifecycle,markTabUnlocked,clearTabUnlocked} from "./wallet-lock-lifecycle.js";
import {walletNotices} from "./wallet-notices.js";
import {qrRecipient,isBanglaQR,drawWalletQR,createWalletScanner} from "./wallet-qr.js";
import { startRegistration,startAuthentication,browserSupportsWebAuthn } from "@simplewebauthn/browser";
import { walletImage } from "./wallet-image.js";
import { icons } from "./brands.js";
import { BANK_COUNTRIES, resolveBankLogoSrc } from "./bank-logos.js";
import { initPrivacyShield } from "./privacy-shield.js";
import { formatBiometricError, isSilentAutoPromptError } from "./biometric-errors.js";
import { wirePinViewport, syncPinViewport } from "./pin-viewport.js";
const en=document.documentElement.lang==='en';
const t=(bn,eng)=>en?eng:bn;
const $=id=>document.getElementById(id);
const msg=s=>{$('wallet-message').textContent=s;if($('wallet-settings-dialog')?.open)$('wallet-settings-status').textContent=s};
// Password visibility is independent for each field; copying requires an explicit tap.
for(const field of document.querySelectorAll('[data-password-field]')){
 const input=field.querySelector('input'),toggle=field.querySelector('[data-password-toggle]'),copyButton=field.querySelector('[data-password-copy]');
 const reveal=show=>{
   input.type=show?'text':'password';toggle.setAttribute('aria-pressed',String(show));
   const label=show?t('পাসওয়ার্ড লুকান','Hide password'):t('পাসওয়ার্ড দেখুন','Show password');
   toggle.setAttribute('aria-label',label);toggle.title=label;
   field.querySelector('[data-eye-slash]').toggleAttribute('hidden',!show);
   copyButton.hidden=!show;
 };
 toggle.addEventListener('click',()=>reveal(input.type==='password'));
 copyButton.addEventListener('click',async()=>{
   if(input.type!=='text'||!input.value)return;
   try{await navigator.clipboard.writeText(input.value);msg(t('পাসওয়ার্ড কপি হয়েছে।','Password copied.'))}
   catch{input.focus();input.select();msg(t('নির্বাচিত পাসওয়ার্ডটি কপি করুন।','Copy the selected password.'))}
 });
 input.form.addEventListener('reset',()=>reveal(false));
}
const normalizePinInput=v=>String(v||'').replace(/[০-৯]/g,d=>String('০১২৩৪৫৬৭৮৯'.indexOf(d))).replace(/[^0-9]/g,'').slice(0,6);
for(const pinEl of document.querySelectorAll('[data-pin-input]')){
 pinEl.addEventListener('input',()=>{const clean=normalizePinInput(pinEl.value);if(pinEl.value!==clean)pinEl.value=clean});
}
const captchaStates=new Map();
const sitekey=document.body.dataset.turnstileSitekey;
let captchaScript;
function loadCaptcha(){
 if(window.turnstile)return Promise.resolve(window.turnstile);
 if(!captchaScript)captchaScript=new Promise((resolve,reject)=>{
   const deadline=Date.now()+12000;
   const poll=()=>{
     if(window.turnstile){resolve(window.turnstile);return}
     if(Date.now()>deadline){reject(new Error('Turnstile loading timeout'));return}
     setTimeout(poll,40);
   };
   let script=document.querySelector('script[src*="challenges.cloudflare.com/turnstile"]');
   if(!script){
     script=document.createElement('script');script.src='https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';script.async=true;script.defer=true;
     script.onerror=()=>reject(new Error('Turnstile unavailable'));
     document.head.append(script);
   }
   script.addEventListener('load',()=>{if(window.turnstile)resolve(window.turnstile)},{once:true});
   poll();
 });
 return captchaScript;
}
function captchaStatus(st,token,message){
 st.token=token;st.status.textContent=message;st.submit.disabled=busy||!token;
}
function resetCaptcha(st){
 st.consumed=false;
 captchaStatus(st,'',t('যাচাই প্রস্তুত হচ্ছে…','Preparing verification…'));
 if(st.api&&st.widget!==undefined){try{st.api.reset(st.widget)}catch{}}
}
function mountCaptcha(form){
 const st=captchaStates.get(form);
 if(!st||st.mounted)return;
 if(form.hidden||form.closest('[hidden]'))return;
 if(!sitekey){captchaStatus(st,'',t('মানব যাচাই এখনও চালু হয়নি।','Human verification is not configured.'));return}
 st.mounted=true;st.consumed=false;
 captchaStatus(st,'',t('যাচাই প্রস্তুত হচ্ছে…','Preparing verification…'));
 loadCaptcha().then(api=>{
   st.api=api;
   st.widget=api.render(st.box.querySelector('.captcha-widget'),{
     sitekey,action:st.box.dataset.captchaAction,size:(st.box.querySelector('.captcha-widget')?.clientWidth||st.box.clientWidth)<300?'compact':'flexible',theme:'light',appearance:'always',execution:'render','refresh-expired':'manual',language:en?'en':'auto','response-field':false,
     callback:token=>{st.consumed=false;captchaStatus(st,token,t('মানব যাচাই সম্পন্ন।','Human verification complete.'));},
     'expired-callback':()=>{if(!st.token)return;captchaStatus(st,'',t('যাচাইয়ের মেয়াদ শেষ — আবার ক্লিক করুন।','Verification expired — please verify again.'));},
     'error-callback':()=>captchaStatus(st,'',t('যাচাই ব্যর্থ হয়েছে। আবার চেষ্টা করুন।','Verification failed. Try again.')),
     'timeout-callback':()=>{if(!st.token)return;captchaStatus(st,'',t('যাচাই সময় শেষ — আবার চেষ্টা করুন।','Verification timed out — please try again.'));}
   });
 }).catch(()=>{st.mounted=false;captchaStatus(st,'',t('যাচাই লোড হয়নি। পেজটি আবার খুলুন।','Verification could not load. Reload the page.'))});
}
function warmAuthCaptchas(){
 // Load the Turnstile script early; render only the visible auth form so the widget gets its real width.
 if(sitekey)void loadCaptcha().catch(()=>{});
}
for(const box of document.querySelectorAll('[data-captcha-action]')){
 const form=box.closest('form'),st={box,status:box.querySelector('.captcha-status'),submit:form.querySelector('.auth-primary'),token:'',mounted:false};
 captchaStates.set(form,st);
}
if(sitekey)void loadCaptcha().catch(()=>{});
if(document.body.classList.contains('wallet-signed-out'))mountVisibleCaptchas();
const amountText=n=>(n/100).toLocaleString(en?'en-BD':'bn-BD',{minimumFractionDigits:2,maximumFractionDigits:2});
const money=n=>'৳ '+amountText(n);
let state,kind,nonce,signature,busy=false,revision=0,rechargeDirect=false,sendDirect=false;
let initialMode=new URLSearchParams(location.search).get("mode");
let initialProfileSection=new URLSearchParams(location.search).get("section");
const unifiedHomeUrl=()=>(location.hostname==='wallet.globalpay.agency'?'/':'/app/')+(document.documentElement.lang==='en'?'?lang=en':'');
const wantsUnifiedHome=!initialMode||initialMode==='home';
const goUnifiedHome=()=>location.replace(unifiedHomeUrl());
// A deep-linked action is one-time; refresh must return to the wallet home.
if(initialMode){const url=new URL(location.href);url.searchParams.delete('mode');history.replaceState(history.state,'',url.pathname+url.search+url.hash)}
const labels={deposit:t('অ্যাড মানি','Add money'),bank_deposit:t('আন্তর্জাতিক ডিপোজিট','International deposit'),manual_credit:t('অ্যাডমিন ক্রেডিট','Admin credit'),internal:t('ওয়ালেট ট্রান্সফার','Wallet transfer'),external:t('ক্যাশ আউট','Cash Out'),mfssend:t('টাকা পাঠান','Send Money'),recharge:t('মোবাইল রিচার্জ','Mobile recharge'),bill:t('বিল পে','Bill Pay'),incoming:t('টাকা পেয়েছেন','Received')};
const payoutLabel=row=>row&&row.kind==='external'?(row.flow==='send'?t('টাকা পাঠান','Send Money'):t('ক্যাশ আউট','Cash Out')):(labels[row?.kind]||row?.kind);
const payoutTypeText=v=>v==='merchant'?t('মার্চেন্ট','Merchant'):v==='agent'?t('এজেন্ট','Agent'):v==='personal'?t('পার্সোনাল','Personal'):'';
const statuses={pending:t('যাচাইয়ের অপেক্ষায়','Pending verification'),processing:t('প্রক্রিয়াধীন','Processing'),completed:t('সম্পন্ন','Completed'),rejected:t('বাতিল','Rejected'),refunded:t('ফেরত দেওয়া হয়েছে','Refunded')};
const names={bkash:'bKash',nagad:'Nagad',rocket:'Rocket',upay:'Upay',globalpay:'Global Pay',gp:'Grameenphone',robi:'Robi',airtel:'Airtel',banglalink:'Banglalink',teletalk:'Teletalk'};
const logos={bkash:'/images/bkash.svg',nagad:'/images/nagad.png',rocket:'/images/rocket.svg',upay:'/images/upay.svg'};
const PIN_LOCK_MS=300000;
let pinLocked=false,lastActivityAt=Date.now(),pinLockTimer=null,autoBioAttempted=false,bioUnlockBusy=false;
wirePinViewport();
function focusPinLockInput(){
 setTimeout(()=>{
  if(!pinLocked)return;
  const inp=$('pin-unlock-input');
  if(!inp)return;
  try{inp.focus({preventScroll:true});}catch{try{inp.focus();}catch{}}
 },35);
}
async function runPinLockBiometric({silentOnGestureBlock=false}={}){
 if(bioUnlockBusy||!pinLocked)return;
 const err=$('pin-lock-error'),btn=$('pin-lock-biometric-btn');
 bioUnlockBusy=true;
 if(!silentOnGestureBlock&&err)err.textContent='';
 if(btn)btn.disabled=true;
 try{
  const {options}=await api('wallet-passkey-unlock-options');
  const response=await withBiometricPrompt(()=>startAuthentication({optionsJSON:options}));
  await api('wallet-passkey-unlock',{response});
  hidePinLock();lastActivityAt=Date.now();if(state)void refresh();else await refresh();
 }catch(ex){
  if(silentOnGestureBlock&&isSilentAutoPromptError(ex)){
   focusPinLockInput();
  }else if(err){
   err.textContent=formatBiometricError(ex,en);
   const f=$('pin-unlock-form');if(f)triggerPinShake(f);
  }
 }finally{
  bioUnlockBusy=false;
  if(btn)btn.disabled=false;
 }
}
function showPinLock(info={}){
 clearTabUnlocked();
 if($('recharge-offers')?.open)$('recharge-offers').close();
 pinLocked=true;clearTimeout(pinLockTimer);concealBalance();
 document.documentElement.classList.remove('gp-stay-nav');
 document.documentElement.classList.add('gp-force-locked');
 document.body.classList.add('gp-lock-required');
 document.body.dataset.walletSignedIn='1';
 const overlay=$('pin-lock-overlay');if(!overlay)return;
 const p=info.profile||{};
 const name=p.name||custom?.display_name||identity?.name||t('আমার ওয়ালেট','My wallet');
 const phone=p.phoneMasked||identity?.phone||'';
 if($('pin-lock-user'))$('pin-lock-user').textContent=phone?name+' · '+phone:name;
 if($('pin-lock-error'))$('pin-lock-error').textContent='';
 const upgrade=$('pin-upgrade-fields');
 if(upgrade)upgrade.hidden=info.pinIsSixDigit!==false;
 const inp=$('pin-unlock-input');
 if(inp){if(!window.__gpEarlyPinTyped)inp.value='';window.__gpEarlyPinTyped=false;inp.dispatchEvent(new Event('input',{bubbles:true}));}
 const cnt=Number(info.passkeyCount??state?.passkeyCount??document.body.dataset.walletPasskeyCount??0);
 const canUseBiometric=Boolean(platformBioSupported&&cnt>0&&isDeviceBioEnabled());
 const biometric=$('pin-lock-biometric-btn');
 if(biometric)biometric.hidden=!canUseBiometric;
 if($('pin-lock-sub'))$('pin-lock-sub').textContent=canUseBiometric
  ?t('নিরাপত্তার জন্য ওয়ালেট লক হয়েছে। ফিঙ্গারপ্রিন্ট / নিরাপদ ডিভাইস যাচাই করুন, অথবা ৬ সংখ্যার পিন দিন।','Wallet locked for your security. Use biometric / secure device verification, or enter your 6-digit PIN.')
  :t('নিরাপত্তার জন্য ওয়ালেট লক হয়েছে। ৬ সংখ্যার পিন দিয়ে আনলক করুন।','Wallet locked for your security. Enter your 6-digit PIN to unlock.');
 overlay.hidden=false;
 syncPinViewport();
 if(canUseBiometric&&!autoBioAttempted){
  autoBioAttempted=true;
  void runPinLockBiometric({silentOnGestureBlock:true});
 }else{
  focusPinLockInput();
 }
}
function hidePinLock(){
 pinLocked=false;autoBioAttempted=false;
 if(document.body.dataset.walletSignedIn!=='0')markTabUnlocked();
 document.documentElement.classList.remove('gp-force-locked','gp-stay-nav');
 document.body.classList.remove('gp-lock-required');
 const overlay=$('pin-lock-overlay');if(overlay)overlay.hidden=true;
}
function resetPinIdleTimer(){
 lastActivityAt=Date.now();
 clearTimeout(pinLockTimer);
 if(!state||pinLocked)return;
 pinLockTimer=setTimeout(()=>{
   if(!state||pinLocked)return;
   if(Date.now()-lastActivityAt>=PIN_LOCK_MS-1000){
     void api('wallet-pin-lock').catch(()=>{});
     showPinLock({pinIsSixDigit:state.pinIsSixDigit!==false,profile:{name:custom?.display_name||identity?.name||'',phoneMasked:identity?.phone||'',avatar:custom?.avatar||null}});
   }
 },PIN_LOCK_MS);
}
for(const ev of ['pointerdown','keydown','touchstart','input']){
 document.addEventListener(ev,()=>{if(state&&!pinLocked)resetPinIdleTimer()},{passive:true});
}
function checkPinLockOnReturn(){
 if(!state||pinLocked)return;
 if(Date.now()-lastActivityAt>=PIN_LOCK_MS){
   void api('wallet-pin-lock').catch(()=>{});
   showPinLock({pinIsSixDigit:state.pinIsSixDigit!==false,profile:{name:custom?.display_name||identity?.name||'',phoneMasked:identity?.phone||'',avatar:custom?.avatar||null}});
 }
}
const READ_CACHE_ACTIONS=new Set(['wallet-state','wallet-profile','wallet-mobile-packs','wallet-notice-status','wallet-history']);
const apiInFlight=new Map();
const apiCache=new Map();
const API_CACHE_TTL_MS=3500;
function clearApiCache(){apiCache.clear();}
async function api(action,body={}){
 const isRead=READ_CACHE_ACTIONS.has(action)&&Object.keys(body).length===0;
 if(isRead){
  const hit=apiCache.get(action);
  if(hit&&Date.now()-hit.ts<API_CACHE_TTL_MS)return hit.data;
  if(apiInFlight.has(action))return apiInFlight.get(action);
 }else{
  clearApiCache();
 }
 const run=(async()=>{
  const r=await fetch('/app/control',{method:'POST',headers:{'Content-Type':'application/json','X-GP':'1'},body:JSON.stringify({...body,action}),cache:'no-store'});
  const data=await r.json();
  if(r.status===423&&data.code==='pin_locked'){showPinLock(data);throw {status:423,code:'pin_locked'}}
  if(!r.ok)throw {status:r.status,code:data.code};
  if(state&&!pinLocked&&!['wallet-pin-lock','wallet-notice-status','wallet-mobile-packs','wallet-push-key','wallet-push-subscribe','wallet-push-pending','wallet-push-delivered'].includes(action))resetPinIdleTimer();
  if(isRead)apiCache.set(action,{ts:Date.now(),data});
  return data;
 })();
 if(isRead){apiInFlight.set(action,run);run.finally(()=>apiInFlight.delete(action));}
 return run;
}
function fail(e){if(e?.code==='pin_locked')return;msg(e.code==='pin_required'||e.code==='invalid_pin'?t('সঠিক ৬ সংখ্যার শুধু নাম্বার পিন দিন।','Enter a valid 6-digit numeric PIN.'):e.code==='wrong_pin'||e.code==='wrong_password'?t('পিন সঠিক নয়। আবার চেষ্টা করুন।','Incorrect PIN. Try again.'):e.code==='pin_setup_required'?t('প্রোফাইল থেকে প্রথমে ৬ সংখ্যার পিন সেট করুন।','Set a 6-digit PIN from your Profile first.'):e.code==='not_enabled'?t('ওয়ালেট এখনো চালু হয়নি।','Wallet is not enabled yet.'):e.code==='insufficient_balance'?t('পর্যাপ্ত ব্যালেন্স নেই।','Insufficient balance.'):e.status===409?t('অনুরোধটি দ্বন্দ্বপূর্ণ। হিসাব যাচাই করুন।','Request conflict. Check your history.'):e.status===429?t('কিছুক্ষণ পর আবার চেষ্টা করুন।','Try again later.'):e.status===401?t('লগইন প্রয়োজন বা তথ্য ভুল।','Sign in required or incorrect credentials.'):t('কাজটি হয়নি। সংযোগ ও তথ্য যাচাই করুন।','Unable to continue. Check details and connection.'))}
function hide(){document.body.dataset.walletSignedIn='0';clearTabUnlocked();hidePinLock();clearTimeout(pinLockTimer);document.body.classList.add('wallet-signed-out');document.body.classList.remove('wallet-service-open');clearDashboard();state=null;linking=false;$('auth').hidden=false;$('wallet-panel').hidden=true;$('order').hidden=true;$('wallet-history').replaceChildren();$('wallet-id').value='';nonce=signature=undefined;warmAuthCaptchas();mountVisibleCaptchas()}
function mountVisibleCaptchas(){for(const [form,st] of captchaStates){if(st.mounted)continue;if(form.closest('[hidden]'))continue;mountCaptcha(form)}}
function entry(row){
 const el=document.createElement('article'),title=document.createElement('strong'),detail=document.createElement('div');
 title.textContent=payoutLabel(row)+' · '+money(row.amount);
 detail.textContent=(statuses[row.status]||row.status)+' · '+new Date(row.created).toLocaleString(en?'en-GB':'bn-BD');
 el.append(title,detail);return el;
}
async function refresh(){
 const rev=++revision;
 try{
 const data=await api('wallet-state');if(rev!==revision)return;
 window.gpWalletUid=data.id;window.gpWalletPasskeyCount=Number(data.passkeyCount||0);hidePinLock();const first=!state||state.id!==data.id;if(state&&first)clearDashboard();state=data;resetPinIdleTimer();$('auth').hidden=true;$('wallet-panel').hidden=false;document.body.classList.add('wallet-signed-in');document.body.classList.remove('wallet-signed-out','wallet-booting');applyTheme();if(wantsUnifiedHome){goUnifiedHome();return}if(first){const savedTab=!initialMode?loadWalletTabState():null;const startView=savedTab&&savedTab.view?savedTab.view:'home';if(savedTab?.historyFilter)historyFilter=savedTab.historyFilter;switchView(startView);void loadDashboard();if(savedTab?.settingsOpen)setTimeout(()=>openProfileSettings('settings'),80);if(savedTab?.scrollY>0)setTimeout(()=>window.scrollTo({top:savedTab.scrollY,behavior:'instant'}),120);}void loadProfile();
 $('wallet-id').value=data.id;renderBalance();void loadWalletNoticeBadge();void loadReferral();
 if(first||view==='home')void updateCount();if(view==='history')void refreshPendingHistory();
 if(initialMode==='referral'){switchView('profile');$('profile-referral-details').open=true;initialMode=null;setTimeout(()=>$('referral-card')?.scrollIntoView({behavior:'smooth',block:'start'}),80)}
 if(['home','history','profile','offers','payment','recharge','send'].includes(initialMode)){const requested=initialMode;switchView(requested);initialMode=null;if(requested==='profile'&&initialProfileSection){openProfileSettings(initialProfileSection);initialProfileSection=null}}
 if(initialMode==='qr'){initialMode=null;setTimeout(()=>$('open-qr').click(),0)}
 if(initialMode==='international'){initialMode=null;setTimeout(()=>$('open-international-transfer')?.click(),0)}
 if(initialMode==='support'){initialMode=null;setTimeout(()=>$('open-wallet-support')?.click(),0)}
 if(initialMode){const selected=[...document.querySelectorAll('[data-mode]')].find(b=>b.dataset.mode===initialMode);initialMode=null;setTimeout(()=>selected?.click(),0);}
 }catch(e){if(rev!==revision)return;document.body.classList.remove('wallet-booting');if(e.code==='pin_locked'){clearTabUnlocked();document.body.classList.remove('wallet-booting');if(state){showPinLock({pinIsSixDigit:state.pinIsSixDigit!==false,passkeyCount:state.passkeyCount||0,profile:{name:custom?.display_name||identity?.name||'',phoneMasked:identity?.phone||'',avatar:custom?.avatar||null}})}else{document.documentElement.classList.remove('gp-stay-nav');document.documentElement.classList.add('gp-force-locked');document.body.classList.add('gp-lock-required');const ov=$('pin-lock-overlay');if(ov)ov.hidden=false;showPinLock({pinIsSixDigit:true})}return}if(e.status===401)hide();else {hide();if(e.code==='not_enabled')$('auth').hidden=true;fail(e)}}
}
async function copy(text,btn){
 const val=String(text||'');if(!val)return false;
 let ok=false;
 try{if(navigator.clipboard&&navigator.clipboard.writeText){await navigator.clipboard.writeText(val);ok=true}}catch{}
 if(!ok){
   try{const ta=document.createElement('textarea');ta.value=val;ta.setAttribute('readonly','');ta.style.cssText='position:fixed;top:-9999px;left:-9999px;opacity:0';document.body.append(ta);ta.focus();ta.select();ta.setSelectionRange(0,val.length);ok=document.execCommand('copy');ta.remove()}catch{}
 }
 if(btn){
   const orig=btn.dataset.origLabel||btn.textContent;btn.dataset.origLabel=orig;
   btn.textContent=ok?t('কপি হয়েছে!','Copied!'):t('ম্যানুয়ালি কপি করুন','Copy manually');
   btn.classList.toggle('is-copied',ok);
   setTimeout(()=>{btn.textContent=orig;btn.classList.remove('is-copied')},1800);
 }
 msg(ok?t('কপি হয়েছে।','Copied.'):t('ম্যানুয়ালি কপি করুন।','Copy manually.'));
 return ok;
}
$('copy-id').onclick=()=>copy($('wallet-id').value);
$('copy-number').onclick=e=>copy($('payment-number').value,e.currentTarget);
$('refresh-wallet').onclick=async()=>{await refresh();if(state){void loadDashboard();if(view==='history')void loadHistory(true)}};
let linking=false;
const supportsPasskey=browserSupportsWebAuthn()&&Boolean(window.isSecureContext);
let platformBioSupported=false;
onBioDetected(ok=>{
  platformBioSupported=Boolean(ok);
  updateBiometricButtons();
  const bioBtn=$('pin-lock-biometric-btn');
  if(bioBtn&&pinLocked){
   const cnt=Number(state?.passkeyCount||document.body.dataset.walletPasskeyCount||0);
   const okBio=Boolean(platformBioSupported&&cnt>0&&isDeviceBioEnabled());
   bioBtn.hidden=!okBio;
   if(okBio&&!autoBioAttempted){autoBioAttempted=true;void runPinLockBiometric({silentOnGestureBlock:true});}
  }
});
void detectBiometricSupport();
function bioPrefKey(uid){return 'gp_bio_unlock_'+(uid||state?.id||'default');}
function isDeviceBioEnabled(uid){
 try{const v=localStorage.getItem(bioPrefKey(uid));return v!=='0';}catch{return true;}
}
function setDeviceBioEnabled(enabled,uid){
 try{localStorage.setItem(bioPrefKey(uid),enabled?'1':'0');}catch{}
}
$('passkey-login').hidden=!supportsPasskey;
function resetEnrollment(){
 for(const id of ['enrollment','link-form','otp-form','finish-form'])$(id).reset();
 const ref=typeof readStoredReferral==='function'?readStoredReferral().code:'';
 if(ref&&$('signup-referral'))$('signup-referral').value=ref;
 $('enrollment').hidden=linking;$('link-form').hidden=!linking;$('otp-form').hidden=true;$('finish-form').hidden=true;
}
function authTab(signup){
 $('sign-up-tab').setAttribute('aria-pressed',String(signup));$('sign-in-tab').setAttribute('aria-pressed',String(!signup));
 $('recover').hidden=true;$('signup').hidden=!signup;$('login').hidden=signup;$('passkey-login').hidden=signup||!supportsPasskey;$('legacy-login').hidden=signup;$('forgot-password').hidden=signup;resetEnrollment();mountVisibleCaptchas();
}
let recoverEmail='';
function showRecover(){
 linking=false;authTab(false);
 $('login').hidden=true;$('passkey-login').hidden=true;$('legacy-login').hidden=true;$('forgot-password').hidden=true;$('signup').hidden=true;
 $('recover').hidden=false;$('recover-start').hidden=false;$('recover-finish').hidden=true;$('recover-start').reset();$('recover-finish').reset();msg('');
}
$('forgot-password').onclick=showRecover;
$('recover-back').onclick=()=>{linking=false;authTab(false);msg('')};
$('sign-in-tab').onclick=()=>{linking=false;authTab(false);if(state){$('auth').hidden=true;$('wallet-panel').hidden=false}};
$('sign-up-tab').onclick=()=>{linking=false;authTab(true)};
async function submitForm(e,handler){
 e.preventDefault();if(busy)return;const form=e.currentTarget,captcha=captchaStates.get(form);
 if(captcha&&!captcha.token){msg(t('মানব যাচাই সম্পন্ন করুন।','Complete human verification.'));return}
 busy=true;let needReset=false;
 for(const b of form.querySelectorAll('button'))b.disabled=true;
 try{const body=Object.fromEntries(new FormData(form));if(captcha)body.turnstileToken=captcha.token;const res=await handler(body,form);if(res!=='client_invalid')needReset=true;}catch(e){
  needReset=true;
  if(e.code==='captcha_required'||e.code==='captcha_invalid')msg(t('মানব যাচাই আবার সম্পন্ন করুন।','Complete human verification again.'));
  else if(e.code==='captcha_unavailable')msg(t('মানব যাচাই এখন চালু নেই। পরে চেষ্টা করুন।','Human verification is unavailable. Try again later.'));
  else if(e.code==='sms_unavailable')msg(t('SMS যাচাই এখনো কনফিগার করা হয়নি বা SMS পাঠানো যায়নি।','SMS verification is unavailable or not configured.'));
  else if(e.code==='otp_invalid'||e.code==='otp_expired')msg(t('OTP ভুল বা মেয়াদ শেষ। আবার চেষ্টা করুন।','Incorrect or expired OTP. Try again.'));
  else if(e.code==='email_unavailable')msg(t('ইমেইল OTP এখন পাঠানো যাচ্ছে না। কিছুক্ষণ পর আবার চেষ্টা করুন।','Email OTP cannot be sent right now. Please try again later.'));
  else if(e.code==='email_exists')msg(t('এই ইমেইলটি অন্য অ্যাকাউন্টে ব্যবহৃত হয়েছে। অন্য ইমেইল দিন।','This email is already used by another account. Use a different email.'));
  else if(e.code==='invalid_email')msg(t('সঠিক ইমেইল ঠিকানা দিন।','Enter a valid email address.'));
  else if(e.code==='invalid_details'||e.code==='invalid_pin')msg(t('তথ্যগুলো সঠিকভাবে পূরণ করুন। পিন ঠিক ৬ সংখ্যার শুধু নাম্বার হতে হবে।','Check your details. PIN must be exactly 6 numeric digits.'));
  else if(e.code==='account_exists')msg(t('নম্বরটি ইতোমধ্যে নিবন্ধিত। সাইন ইন করুন।','Number already registered. Sign in.'));
  else fail(e);
 }finally{busy=false;for(const b of form.querySelectorAll('button'))b.disabled=false;if(captcha&&needReset)resetCaptcha(captcha);else if(captcha)captcha.submit.disabled=!captcha.token;}
}
$('login').onsubmit=e=>submitForm(e,async(body,form)=>{await api('wallet-phone-login',body);form.reset();msg('');await refresh()});
$('legacy-form').onsubmit=e=>submitForm(e,async(body,form)=>{await api('wallet-login',body);form.reset();msg('');await refresh()});
function readStoredReferral(){
 try{
  const fromUrl=new URLSearchParams(location.search).get('ref')?.trim().toUpperCase();
  if(fromUrl&&/^[A-Z0-9]{4,24}$/.test(fromUrl)){
   try{localStorage.setItem('gp.ref',fromUrl)}catch{}
   try{sessionStorage.setItem('gp.ref',fromUrl)}catch{}
   document.cookie='gp_ref='+encodeURIComponent(fromUrl)+'; Path=/; Max-Age=2592000; SameSite=Lax; Secure';
   return {code:fromUrl,fromUrl:true};
  }
  const fromSession=sessionStorage.getItem('gp.ref')?.trim().toUpperCase();
  if(fromSession&&/^[A-Z0-9]{4,24}$/.test(fromSession))return {code:fromSession,fromUrl:false};
  const fromLocal=localStorage.getItem('gp.ref')?.trim().toUpperCase();
  if(fromLocal&&/^[A-Z0-9]{4,24}$/.test(fromLocal))return {code:fromLocal,fromUrl:false};
  const cm=document.cookie.match(/(?:^|;\s*)gp_ref=([^;]+)/);
  const fromCookie=cm?decodeURIComponent(cm[1]).trim().toUpperCase():'';
  if(fromCookie&&/^[A-Z0-9]{4,24}$/.test(fromCookie))return {code:fromCookie,fromUrl:false};
 }catch{}
 return {code:'',fromUrl:false};
}
function clearStoredReferral(){
 try{localStorage.removeItem('gp.ref')}catch{}
 try{sessionStorage.removeItem('gp.ref')}catch{}
 document.cookie='gp_ref=; Path=/; Max-Age=0; SameSite=Lax; Secure';
}
const savedRef=readStoredReferral();
if(savedRef.code){
 if(savedRef.fromUrl)authTab(true);
 $('signup-referral').value=savedRef.code;
}
$('enrollment').onsubmit=e=>submitForm(e,async(body,form)=>{
 if(body.accepted!=='on'){msg(t('অ্যাকাউন্ট খুলতে "আমি সম্মত আছি" বক্সে টিক দিন।','Please tick "I agree" to create an account.'));return 'client_invalid'}
 const pinVal=normalizePinInput(body.password),confirmVal=normalizePinInput(body.confirm);if(!/^[0-9]{6}$/.test(pinVal)){msg(t('পিন ঠিক ৬ সংখ্যার শুধু নাম্বার হতে হবে।','PIN must be exactly 6 numeric digits.'));return 'client_invalid'}if(pinVal!==confirmVal){msg(t('দুটি পিন মিলছে না।','PINs do not match.'));return 'client_invalid'}body.password=pinVal;body.confirm=confirmVal;
 const refCode=(body.referral||readStoredReferral().code||'').trim().toUpperCase();
 await api('wallet-easy-signup',{name:body.name,phone:body.phone,email:body.email,referral:refCode,password:body.password,confirm:body.confirm,accepted:body.accepted==='on',turnstileToken:body.turnstileToken});
 clearStoredReferral();
 form.reset();authTab(false);msg(String(body.email||'').trim()?t('অ্যাকাউন্ট তৈরি হয়েছে। আপনার রিকভারি ইমেইল সংরক্ষিত আছে।','Account created. Your recovery email is saved.'):t('অ্যাকাউন্ট তৈরি হয়েছে। পরে চাইলে প্রোফাইল থেকে রিকভারি ইমেইল যুক্ত করতে পারবেন।','Account created. You can add a recovery email later from your profile.'));await refresh();
});
$('link-form').onsubmit=e=>submitForm(e,async(body)=>{
 await api('wallet-otp-start',{name:body.name,phone:body.phone,accepted:body.accepted==='on',link:linking});
 $('enrollment').hidden=true;$('otp-form').hidden=false;msg(t('OTP অনুরোধ সফল। মোবাইলে আসা কোডটি লিখুন।','OTP requested. Enter the code delivered to your phone.'));
 $('otp-form').elements.code.focus();
});
$('otp-back').onclick=()=>{resetEnrollment();msg('')};
async function requestRecovery(body){
 const payload={email:body.email};if(body.phone&&body.phone.trim())payload.phone=body.phone;
 await api('wallet-recover-start',payload);recoverEmail=body.email;
 $('recover-start').hidden=true;$('recover-finish').hidden=false;
 msg(t('এই ইমেইলে অ্যাকাউন্ট থাকলে ৬ সংখ্যার OTP পাঠানো হয়েছে। কোডটির মেয়াদ সর্বোচ্চ ৫ মিনিট। ইনবক্স ও স্প্যাম ফোল্ডার দেখুন।','If an account uses this email, a 6-digit OTP has been sent. The code expires in 5 minutes. Check your inbox and spam folder.'));
 $('recover-finish').elements.code.focus();
}
$('recover-start').onsubmit=e=>submitForm(e,async(body)=>requestRecovery(body));
$('recover-resend').onclick=async()=>{if(busy||!recoverEmail)return;busy=true;$('recover-resend').disabled=true;try{await requestRecovery({email:recoverEmail});msg(t('নতুন OTP চাওয়া হয়েছে। আবার পাঠাতে কমপক্ষে ৬০ সেকেন্ড অপেক্ষা করুন।','A new OTP was requested. Wait at least 60 seconds before resending.'))}catch(e){if(e.code==='email_unavailable')msg(t('ইমেইল OTP এখন পাঠানো যাচ্ছে না।','Email OTP cannot be sent right now.'));else fail(e)}finally{busy=false;$('recover-resend').disabled=false}};
$('recover-finish').onsubmit=e=>submitForm(e,async(body,form)=>{
 if(body.password!==body.confirm){msg(t('দুটি পাসওয়ার্ড মিলছে না।','Passwords do not match.'));return}
 await api('wallet-recover-reset',{email:recoverEmail,code:body.code,password:body.password,confirm:body.confirm,turnstileToken:body.turnstileToken});
 form.reset();recoverEmail='';authTab(false);msg(t('পাসওয়ার্ড পরিবর্তন হয়েছে। আপনি লগইন আছেন।','Password changed. You are signed in.'));await refresh();
});
$('recovery-email-form').onsubmit=e=>submitForm(e,async(body,form)=>{
 await api('wallet-recovery-email',{email:body.email,password:body.password});form.reset();msg(t('রিকভারি ইমেইল সংরক্ষিত হয়েছে।','Recovery email saved.'));await loadProfile();
});
$('otp-form').onsubmit=e=>submitForm(e,async(body)=>{
 await api('wallet-otp-check',body);$('otp-form').reset();$('otp-form').hidden=true;$('finish-form').hidden=false;
 $('finish-form').elements.password.autocomplete=linking?'current-password':'new-password';
 msg(t('মোবাইল নম্বর যাচাই হয়েছে।','Mobile number verified.'));
});
$('finish-form').onsubmit=e=>submitForm(e,async(body,form)=>{
 if(body.password!==body.confirm){msg(t('দুটি পাসওয়ার্ড মিলছে না।','Passwords do not match.'));return}
 await api('wallet-signup',{...body,accepted:true});form.reset();linking=false;authTab(false);msg(t('অ্যাকাউন্ট প্রস্তুত। ওয়ালেট আইডি নিরাপদে রাখুন।','Account ready. Save your wallet ID.'));await refresh();
});
$('link-phone').onclick=()=>{if(!state||busy)return;linking=true;authTab(true);$('auth').hidden=false;$('wallet-panel').hidden=true;document.body.classList.remove('wallet-signed-in');msg(t('নম্বর যাচাই শেষে বিদ্যমান পাসওয়ার্ডটি দিন।','After verifying your number, enter your existing password.'));};
$('passkey-login').onclick=async()=>{
 if(busy||!supportsPasskey)return;busy=true;$('passkey-login').disabled=true;
 try{const {options}=await api('wallet-passkey-login-options');const response=await withBiometricPrompt(()=>startAuthentication({optionsJSON:options}));await api('wallet-passkey-login',{response});msg('');await refresh()}catch{msg(t('Passkey পাওয়া যায়নি। পাসওয়ার্ড দিয়ে সাইন ইন করুন।','Passkey unavailable. Sign in with your password.'))}finally{busy=false;$('passkey-login').disabled=false}
};
$('passkey-form').onsubmit=e=>submitForm(e,async(body,form)=>{
 if(e.submitter?.value==='revoke'){if(!confirm(t('সব নিবন্ধিত বায়োমেট্রিক বাতিল করবেন?','Remove all registered biometrics?')))return;await api('wallet-passkey-revoke',{password:body.password});setDeviceBioEnabled(false);form.reset();const st=$('bio-toggle-status');if(st)st.textContent=t('সব ডিভাইসের বায়োমেট্রিক বাতিল হয়েছে।','All registered biometrics removed.');msg(t('সব ফিঙ্গারপ্রিন্ট / বায়োমেট্রিক বাতিল হয়েছে।','All biometrics removed.'));void loadProfile();return}
 const {options}=await api('wallet-passkey-register-options',body);form.reset();
 const response=await withBiometricPrompt(()=>startRegistration({optionsJSON:options}));await api('wallet-passkey-register',{response});setDeviceBioEnabled(true);
 const st=$('bio-toggle-status');if(st)st.textContent=t('ফিঙ্গারপ্রিন্ট / বায়োমেট্রিক আনলক চালু হয়েছে।','Fingerprint / Biometric unlock enabled.');
 msg(t('ফিঙ্গারপ্রিন্ট / বায়োমেট্রিক সফলভাবে সক্রিয় হয়েছে।','Fingerprint / Biometric enabled successfully.'));void loadProfile();
});
async function loadProfile(){
 try{const uid=state?.id,data=await api('wallet-profile'),profile=data.profile;if(!uid||state?.id!==uid)return;identity=profile;renderIdentity();
 $('recovery-state').textContent=data.recoveryEmail?t('রিকভারি ইমেইল: ','Recovery email: ')+data.recoveryEmail:t('রিকভারি ইমেইল যুক্ত করা নেই। পাসওয়ার্ড রিকভারির জন্য একটি ইমেইল যুক্ত করুন।','No recovery email yet. Add one so you can recover your password.');
 $('recovery-email-save').textContent=data.recoveryEmail?t('রিকভারি ইমেইল পরিবর্তন করুন','Change recovery email'):t('রিকভারি ইমেইল সংরক্ষণ করুন','Save recovery email');
 $('profile-state').textContent=profile?(profile.phone_verified?t('মোবাইল যাচাইকৃত: ','Mobile verified: '):t('মোবাইল নম্বর: ','Mobile number: '))+profile.phone:t('এখনো মোবাইল নম্বর যাচাই হয়নি।','Mobile number not yet verified.');
 $('link-phone').hidden=!!profile;$('passkey-form').hidden=!profile||!supportsPasskey;$('passkey-device-hint').hidden=!!supportsPasskey;state.passkeyCount=Number(data.passkeyCount||0);updateBiometricButtons(state.passkeyCount);
 }catch{$('profile-state').textContent=t('অ্যাকাউন্ট যাচাই এখনো প্রস্তুত নয়।','Account verification is not available yet.');$('passkey-form').hidden=true}
}
let selectedDepositId='';
function providerChange(){
 const p=$('provider').value,logo=$('provider-logo');logo.replaceChildren();
 if(logos[p]||icons[p]){const img=document.createElement('img');img.src=logos[p]||icons[p];img.alt=names[p];img.loading='lazy';img.referrerPolicy='no-referrer';img.onerror=()=>img.remove();logo.append(img);}
 const available=kind==='deposit'?(state?.providers||[]).filter(x=>x.provider===p&&x.destination&&x.enabled!==false):[];
 const channel=available.find(x=>x.id===selectedDepositId)||available[0]||null;
 selectedDepositId=channel?.id||'';
 $('provider-type').hidden=!channel;
 const pillText=!channel?'':channel.account_type==='agent'?t('এজেন্ট · ক্যাশ আউট','Agent · Cash Out'):channel.account_type==='merchant'?t('মার্চেন্ট · পেমেন্ট','Merchant · Payment'):t('পার্সোনাল · সেন্ড মানি','Personal · Send Money');
 $('provider-type').textContent=pillText;
 const dLogo=$('deposit-card-logo'),dOp=$('deposit-card-provider'),dPill=$('deposit-card-type');
 if(dLogo){const ic=logos[p]||icons[p];if(ic&&channel){dLogo.src=ic;dLogo.alt=names[p]||p;dLogo.hidden=false;}else dLogo.hidden=true;}
 if(dOp)dOp.textContent=names[p]||p;
 if(dPill)dPill.textContent=pillText;
 if(kind==='deposit'){
  const list=$('deposit-number-list');
  list.replaceChildren();
  for(const entry of available){
   const row=document.createElement('div');row.className='gp-deposit-number-row';row.setAttribute('aria-current',String(entry.id===selectedDepositId));
   const choose=document.createElement('button');choose.type='button';choose.className='gp-deposit-number-select';choose.setAttribute('aria-pressed',String(entry.id===selectedDepositId));
   const title=document.createElement('strong');title.textContent=entry.destination;
   const hint=document.createElement('small');hint.textContent=(entry.provider==='nagad'&&/^[0-9]{16}$/.test(entry.destination)?t('নগদ ভার্চুয়াল নম্বর · ','Nagad virtual number · '):'')+(entry.account_type==='agent'?t('Agent · Cash Out','Agent · Cash Out'):t('Personal · Send Money','Personal · Send Money'));
   choose.append(title,hint);
   choose.onclick=()=>{selectedDepositId=entry.id;providerChange();};
   const copyButton=document.createElement('button');copyButton.type='button';copyButton.className='gp-deposit-number-copy';copyButton.textContent=t('কপি','Copy');copyButton.onclick=()=>void copy(entry.destination,copyButton);
   row.append(choose,copyButton);list.append(row);
  }
  const number=channel?.destination||'';
  $('payment-number').value=number;
  const label=$('payment-number-label');
  if(label)label.textContent=p==='nagad'&&/^[0-9]{16}$/.test(number)?t('নগদ ভার্চুয়াল নম্বর','Nagad virtual number'):t('পেমেন্ট নম্বর','Payment number');updateTransactionSummary();
 }
}
$('provider').onchange=()=>{providerChange();if(kind==='deposit'){const cur=$('provider').value;for(const c of document.querySelectorAll('[data-mfs-pick]'))c.setAttribute('aria-pressed',String(c.dataset.mfsPick===cur));if($('mfs-empty-notice'))$('mfs-empty-notice').hidden=true;}};
for(const button of document.querySelectorAll('[data-mode]'))button.onclick=()=>{
 if(button.dataset.mode==='recharge'&&view!=='recharge'&&!rechargeDirect){switchView('recharge');return;}
 if(!state||busy)return;
 kind=button.dataset.mode;msg('');
 for(const b of document.querySelectorAll('[data-mode]'))b.setAttribute('aria-pressed',String(b===button));
 const form=$('order');form.reset();selectedDepositId='';verifiedRecipient=null;$('recipient-preview').textContent='';$('order-receipt').hidden=true;nonce=signature=undefined;$('order-title').textContent=labels[kind];$('order-language').href='?lang='+(en?'bn':'en')+'&mode='+encodeURIComponent(kind);
 const providers=kind==='deposit'?[...new Set(state.providers.map(x=>x.provider))]:kind==='internal'?['globalpay']:['external','mfssend'].includes(kind)?['bkash','nagad','rocket','upay']:['gp','robi','airtel','banglalink','teletalk'];
 payoutType=kind==='mfssend'?'personal':'merchant';
 $('provider').replaceChildren(...providers.map(p=>new Option(names[p]+(kind==='deposit'?' · '+(state.providers.find(x=>x.provider===p)?.account_type==='agent'?'Agent':'Personal'):''),p)));
 $('provider').required=kind==='recharge';
 if(kind==='recharge'){
  const placeholder=new Option(t('অপারেটর বাছুন','Choose an operator'),'',true,true);
  placeholder.disabled=true;
  $('provider').prepend(placeholder);
  $('provider').value='';
 }
 const mfsPanel=$('mfs-picker-panel');
 if(mfsPanel)mfsPanel.hidden=kind!=='deposit';
 if($('mfs-empty-notice'))$('mfs-empty-notice').hidden=true;
 if(kind==='deposit'){
  const allCh=Array.isArray(state.allChannels)?state.allChannels:[];
  for(const card of document.querySelectorAll('[data-mfs-pick]')){
   const code=card.dataset.mfsPick;
   const ch=allCh.find(x=>x.provider===code)||state.providers.find(x=>x.provider===code);
   const configured=!!(ch&&ch.destination&&ch.enabled!==false&&['personal','agent'].includes(ch.account_type));
   card.classList.toggle('gp-mfs-unconfigured',!configured);
   card.setAttribute('aria-pressed',String(code===providers[0]));
  }
 }
 $('provider-box').hidden=kind==='internal'||['external','mfssend'].includes(kind);$('deposit-box').hidden=kind!=='deposit'||!providers.length;if(kind==='deposit'&&form.elements.sender&&!form.elements.sender.value){const ph=String((identity&&identity.phone)||'').replace(/\D/g,'');if(/^01[3-9][0-9]{8}$/.test(ph))form.elements.sender.value=ph;}$('destination-box').hidden=kind==='deposit';$('plan-box').hidden=kind!=='recharge';
 $('transfer-check').hidden=kind!=='internal';if(form.elements.pin){form.elements.pin.required=false;form.elements.pin.disabled=false;}if(form.elements.sender)form.elements.sender.required=false;if(form.elements.trx)form.elements.trx.required=kind==='deposit';if(form.elements.destination)form.elements.destination.required=kind!=='deposit';clearPinBoxes(form);clearBiometric('order');
 $('destination-label').textContent=kind==='internal'?t('প্রাপকের ওয়ালেট আইডি','Recipient wallet ID'):['mfssend','external'].includes(kind)?t('প্রাপকের নাম্বার','Recipient number'):t('প্রাপকের নম্বর','Recipient number');
 const destInput=form.elements.destination;const isMfsOut=['external','mfssend'].includes(kind);const isNagadOut=isMfsOut&&$('provider').value==='nagad';destInput.inputMode=isMfsOut?'numeric':'text';destInput.maxLength=isNagadOut?16:isMfsOut?12:36;destInput.placeholder=isNagadOut?t('01XXXXXXXXX বা ১৬ ডিজিটের নগদ ভার্চুয়াল নম্বর','01XXXXXXXXX or 16-digit Nagad virtual number'):isMfsOut?'01XXXXXXXXX':'';
 const presetWrap=document.querySelector('[data-amount-presets="order"]');if(presetWrap)presetWrap.hidden=kind!=='deposit';
 if($('order-balance-warning'))$('order-balance-warning').hidden=true;
 $('order-hint').textContent=kind==='internal'?t('আইডি নিশ্চিত করুন। চার্জ ০% (সম্পূর্ণ ফ্রি) — ট্রান্সফার সঙ্গে সঙ্গে সম্পন্ন হবে।','Verify the wallet ID. 0% fee (free) — completes immediately.'):kind==='deposit'?t('লেনদেনের সঠিক ট্রানজাকশন আইডি দিন। অ্যাডমিন প্রকৃত অর্থপ্রাপ্তি যাচাই ও অনুমোদন করলেই ব্যালেন্স যোগ হবে।','Enter the actual transaction reference. Balance credits only after Admin verifies real payment.'):kind==='external'?t('ক্যাশ আউটে ০.৫% চার্জ প্রযোজ্য এবং তা আপনার যাচাইকৃত ব্যালেন্স থেকে কাটা হবে।','0.5% Cash Out fee applies and is debited from your verified balance.'):kind==='mfssend'?t('বিকাশ, নগদ, রকেট বা উপায়ে সেন্ড মানি — চার্জ ০%। যাচাইকৃত ব্যালেন্স থেকে টাকা কাটা হবে।','Send Money to bKash, Nagad, Rocket or Upay — 0% fee, debited from your verified balance.'):t('মোবাইল রিচার্জের অনুরোধ প্রকৃত রিচার্জ যাচাইয়ের পর সম্পন্ন হবে।','Recharge requests complete after actual recharge is verified.');
 providerChange();setupPayoutPanels();updateOrderFeeBox();updateTransactionSummary();updateBiometricButtons();form.hidden=false;mountCaptcha(form);form.scrollIntoView({block:'nearest',behavior:'instant'});const subBtn=form.querySelector('[type=submit]');if(!providers.length){subBtn.disabled=true;msg(t('কোনো পেমেন্ট নম্বর চালু নেই।','No payment number is enabled.'));}else if(captchaStates.has(form)&&sitekey){subBtn.disabled=!captchaStates.get(form).token;}else{subBtn.disabled=false;}
};
function updateTransactionSummary(){
 const f=$('order').elements,raw=String(f.amount.value||'').trim(),m=/^(\d+)(?:\.(\d{1,2}))?$/.exec(raw);
 const amount=m?Number(m[1])*100+Number((m[2]||'').padEnd(2,'0')):null;
 const ok=amount!==null&&Number.isSafeInteger(amount)&&amount>=100&&amount<=10000000;
 const fee=ok&&kind==='external'?Math.round(amount*5/1000):0;
 const dest=kind==='deposit'?$('payment-number').value:f.destination.value.trim();
 $('tx-summary-recipient').textContent=t('প্রাপক / মাধ্যম: ','Recipient / provider: ')+(dest||'—')+(kind==='deposit'&&f.trx.value.trim()?' · '+t('রেফারেন্স: ','Reference: ')+f.trx.value.trim():'');
 $('tx-summary-amount').textContent=ok?money(amount):'—';$('tx-summary-fee').textContent=ok?money(fee):'—';$('tx-summary-total').textContent=ok?money(amount+fee):'—';
 // Cash Out shows ONE consolidated summary card (#order-fee-box); hide the duplicate second card.
 const dup=$('order-tx-summary');if(dup)dup.hidden=kind==='external';
}
$('order').addEventListener('input',updateTransactionSummary);$('order').addEventListener('input',updateOrderFeeBox);
$('order').addEventListener('change',updateTransactionSummary);
$('order-back').onclick=()=>{if(busy)return;const form=$('order');clearPinBoxes(form);clearBiometric('order');form.hidden=true;location.assign(unifiedHomeUrl())};
wireTrxInput($('order')?.elements?.trx,()=>kind==='deposit'?$('provider').value:'',{ expectedLength: p => p === 'bkash' ? 10 : 8 });
$('order').onsubmit=async e=>{
 e.preventDefault();if(busy||!state)return;
 const form=e.currentTarget,f=form.elements,value=f.amount.value;
 if(!/^\d+(\.\d{1,2})?$/.test(value))return fail({status:400});
 const [whole,fraction='']=value.split('.');
 const body={kind:kind==='mfssend'?'external':kind,provider:$('provider').value,destination:kind==='deposit'?$('payment-number').value:f.destination.value.trim(),sender:kind==='deposit'?String((f.sender && f.sender.value) || '').trim():'',trx:kind==='deposit'?f.trx.value.trim():'',plan:kind==='recharge'?f.plan.value:'',amount:Number(whole)*100+Number(fraction.padEnd(2,'0'))};
 if(kind==='recharge'){
  body.destination=normalizeRechargeNumber(body.destination);
  if(!/^01[3-9][0-9]{8}$/.test(body.destination)){
   msg(t('সঠিক ১১ সংখ্যার মোবাইল নম্বর দিন।','Enter a valid 11-digit mobile number.'));return;
  }
 }
 if(kind==='deposit'&&!checkTrxInput(f.trx,$('provider').value,{showEmpty:true})){f.trx.focus();return}
 if(kind==='deposit')body.accountType=state.providers.find(x=>x.provider===body.provider&&x.destination===body.destination)?.account_type;
 if(['mfssend','external'].includes(kind)){
  body.flow=kind==='mfssend'?'send':'cashout';body.payoutType=payoutType;
  const num=String(body.destination||'').replace(/[০-৯]/g,d=>String('০১২৩৪৫৬৭৮৯'.indexOf(d))).replace(/[\s-]/g,'').replace(/^\+?88/,'');body.destination=num;
  const okNum=body.provider==='rocket'?/^01[3-9]\d{8,9}$/.test(num):body.provider==='nagad'?(/^01[3-9]\d{8}$/.test(num)||/^\d{16}$/.test(num)):/^01[3-9]\d{8}$/.test(num);
  if(!okNum){msg(body.provider==='nagad'?t('১১ ডিজিটের মোবাইল নম্বর বা ১৬ ডিজিটের নগদ ভার্চুয়াল নম্বর দিন।','Enter an 11-digit mobile number or 16-digit Nagad virtual number.'):t('সঠিক মোবাইল নম্বর দিন (01XXXXXXXXX)।','Enter a valid mobile number (01XXXXXXXXX).'));return}
  const need=kind==='external'?body.amount+Math.round(body.amount*5/1000):body.amount;
  if(need>Number(state.balance||0)){showBalanceWarning();return}
 }
 busy=true;const button=form.querySelector('[type=submit]');button.disabled=true;
 try{
  const orderCap=captchaStates.get(form);
  if(orderCap&&sitekey&&!orderCap.token){msg(t('নিচের নিরাপত্তা যাচাই (Cloudflare) সম্পন্ন করুন।','Complete the Cloudflare verification below.'));return}
  if(kind==='internal'){
   const wantedDest=qrRecipient(body.destination);const recipient=(verifiedRecipient&&wantedDest&&(verifiedRecipient.id===wantedDest||verifiedRecipient.id===body.destination))?verifiedRecipient:await resolveRecipient(body.destination);
   if(!recipient)return;
   body.recipientName=recipient.name;body.confirmed=true;
   if(!confirm(labels[kind]+' · '+money(body.amount)+' ('+t('চার্জ ০% ফ্রি','0% fee')+')\n'+recipient.name+'\n'+recipient.id))return;
  }else if(kind==='mfssend'){
   if(!confirm(labels[kind]+' · '+money(body.amount)+' ('+t('চার্জ ০%','0% fee')+')\n'+(names[body.provider]||body.provider)+' · '+payoutTypeLabel(payoutType)+'\n'+body.destination))return;
  }else if(kind==='external'){
   const fee=Math.round(body.amount*5/1000),total=body.amount+fee;
   if(!confirm(labels[kind]+' · '+money(body.amount)+'\n'+t('০.৫% চার্জ: ','0.5% fee: ')+money(fee)+'\n'+t('মোট কর্তন: ','Total debit: ')+money(total)+'\n'+body.destination))return;
  }else if(!confirm(labels[kind]+' · '+money(body.amount)+'\n'+body.destination))return;
  const sig=JSON.stringify(body);if(sig!==signature){nonce=crypto.randomUUID();signature=sig}
  const txOut=await confirmTxWithModal({summaryBn:(labels[kind]||'')+' · '+money(body.amount),summaryEn:(labels[kind]||'')+' · '+money(body.amount)},(txPin,bioTok)=>api('wallet-order',{...body,nonce,pin:txPin,password:txPin,biometricToken:bioTok||undefined,turnstileToken:orderCap?.token||''}));
  if(!txOut.ok)return;
  const r=txOut.result;
  msg(kind==='deposit'?t('অ্যাড মানি আবেদন জমা হয়েছে — অ্যাডমিন যাচাই ও অনুমোদন করলেই ব্যালেন্স যোগ হবে।','Add Money submitted — balance will be credited after Admin verification.'):statuses[r.status]);
  form.reset();clearPinBoxes(form);clearBiometric('order');form.hidden=true;nonce=signature=undefined;showReceipt(r.receipt);await refresh();void updateCount();
 }catch(e){
  if(kind==='deposit'&&(e.code==='payment_used'||e.code==='conflict'||e.status===409))showTrxInvalid(f.trx,duplicateTrxMessage());
  else if(kind==='deposit'&&(e.code==='invalid_trx'||e.code==='trx_required'))showTrxInvalid(f.trx,(en?e.message_en:e.message_bn)||undefined);
  if(e.code==='wrong_pin'||e.code==='wrong_password')msg(t('৬ সংখ্যার পিন সঠিক নয়।','Incorrect 6-digit PIN.'));else if(e.code==='pin_setup_required')msg(t('প্রোফাইল থেকে প্রথমে ৬ সংখ্যার পিন সেট করুন।','Set a 6-digit PIN in your Profile first.'));
  else if(e.code==='insufficient_balance')showBalanceWarning();
  else if(e.code==='recipient_changed')msg(t('প্রাপকের তথ্য পরিবর্তিত হয়েছে। আবার যাচাই করুন।','Recipient changed. Verify again.'));
  else fail(e);
 }finally{clearPinBoxes(form);clearBiometric('order');if(captchaStates.has(form))resetCaptcha(captchaStates.get(form));busy=false;button.disabled=false}
};
for(const action of ['logout','revoke'])$('wallet-'+action).onclick=async()=>{try{await api('wallet-'+action);revision++;hide();msg('')}catch(e){fail(e)}};
window.addEventListener('pageshow',e=>{if(e.persisted){checkPinLockOnReturn();if(!pinLocked)refresh()}});
window.addEventListener('focus',()=>{checkPinLockOnReturn()});
document.addEventListener('visibilitychange',()=>{if(document.hidden)concealBalance();else{checkPinLockOnReturn();if(state&&!pinLocked&&!linking&&!busy)refresh()}});
setInterval(()=>{if(state&&!linking&&!document.hidden&&!busy)refresh()},20000);
setInterval(()=>{const els=document.querySelectorAll('[data-countdown-end]');if(!els.length)return;const now=Date.now();for(const s of els){const rem=Number(s.dataset.countdownEnd||0)-now;if(rem>0){s.textContent=t('অপেক্ষমাণ · ','Waiting · ')+formatCountdownClock(rem,en);}else{s.textContent=statuses.pending||t('পেন্ডিং','Pending');delete s.dataset.countdownEnd;s.classList.remove('gp-order-countdown');}}},1000);
for(const b of document.querySelectorAll('[data-amount-presets="order"] [data-amt]'))b.addEventListener('click',()=>{const f=$('order');if(!f)return;f.elements.amount.value=b.dataset.amt||'';for(const x of document.querySelectorAll('[data-amount-presets="order"] [data-amt]'))x.setAttribute('aria-pressed',String(x===b));f.elements.amount.dispatchEvent(new Event('input',{bubbles:true}));});
// Authenticated dashboard state is never persisted to browser storage.
let view='home',identity=null,custom=null,visibleBalance=false,balanceTimer,historyCursor=null,historyRev=0,historyLoading=false;
let banners=[],bannerIndex=0,bannerPaused=false,bannerTimer;
const defaultAvatar='/images/customer-avatar.svg';
function renderBalance(){
 $('balance-toggle').setAttribute('aria-pressed',String(visibleBalance));
 $('balance-toggle').setAttribute('aria-label',visibleBalance?t('ব্যালেন্স লুকান','Hide balance'):t('ব্যালেন্স দেখুন','Show balance'));
 $('available').textContent=visibleBalance&&state?formatBalancePill(state.balance,en):t('ব্যালেন্স দেখুন','Show balance');
}
let balanceRevealTimer;
function concealBalance(){clearTimeout(balanceTimer);clearTimeout(balanceRevealTimer);visibleBalance=false;const control=$('balance-toggle');control.classList.remove('is-loading','is-revealed');control.disabled=false;control.setAttribute('aria-busy','false');renderBalance()}
$('balance-toggle').onclick=()=>{
 if(!state)return;
 if(visibleBalance){concealBalance();return}
 const control=$('balance-toggle');clearTimeout(balanceRevealTimer);clearTimeout(balanceTimer);
 // GB-47: always reveal the freshest server balance (no-store), without PIN/biometric.
 const freshRev=revision;api('wallet-state').then(d=>{if(state&&freshRev===revision&&Number.isSafeInteger(d.balance)){state.balance=d.balance;if(visibleBalance)renderBalance();}}).catch(()=>{});
 control.disabled=true;control.classList.add('is-loading');control.setAttribute('aria-busy','true');
 $('available').textContent=t('দেখানো হচ্ছে…','Loading…');
 balanceRevealTimer=setTimeout(()=>{
  if(!state||document.hidden){concealBalance();return}
  visibleBalance=true;control.disabled=false;control.classList.remove('is-loading');control.classList.add('is-revealed');control.setAttribute('aria-busy','false');renderBalance();balanceTimer=setTimeout(concealBalance,5000);
 },380);
};
document.addEventListener('visibilitychange',()=>{if(document.hidden)concealBalance()});
function applyTheme(){
 // Global Pay Wallet is light-only, including for accounts with older saved dark preferences.
 document.body.dataset.walletTheme='light';
 try{localStorage.removeItem('gp-wallet-theme')}catch{}
}
function renderIdentity(){
 const name=state?(custom?.display_name?.trim()||identity?.name?.trim()||identity?.phone||t('ব্যবহারকারী','User')):t('অতিথি','Guest');
 $('header-name').textContent=$('profile-name').textContent=name;
 const nameInput=$('profile-name-input');
 if(nameInput&&document.activeElement!==nameInput)nameInput.value=custom?.display_name||identity?.name||'';
 $('profile-phone').textContent=identity?.phone||'';
 for(const id of ['header-avatar','profile-avatar']){
  const img=$(id),src=custom?.avatar||defaultAvatar;
  img.toggleAttribute('data-default',!custom?.avatar);
  if(img.getAttribute('src')!==src)img.src=src;
 }
}
function clearDashboard(){
 if($('recharge-offers').open)$('recharge-offers').close();
 closeWalletNotice();closeProfileOverlays();
 closeQR();verifiedRecipient=null;$('order-receipt').hidden=true;$('receipt-text').textContent='';$('order').reset();
 concealBalance();document.body.classList.remove('wallet-signed-in');delete document.body.dataset.walletTheme;
 custom=identity=null;renderIdentity();banners=[];renderBanner();$('profile-edit-form').reset();historyRev++;historyCursor=null;historyLoading=false;$('history-count').textContent='';$('completed-count').textContent='—';
}
function switchView(next){
 if(next!=='profile')closeProfileOverlays();
 view=next;document.body.classList.toggle('wallet-service-open',['send','recharge','payment'].includes(next));concealBalance();msg('');
 $('dashboard-identity').hidden=next==='profile';
 $('offers-view').hidden=next!=='offers';
 if(next==='offers')void mountOffersSlider();
 $(next==='offers'?'offers-banner-host':'home-banner-host').append($('banner-section'));
 $('offers-empty').hidden=true;
 $('dashboard-home').hidden=next!=='home';$('profile-view').hidden=next!=='profile';$('history-view').hidden=next!=='history';$('payment-view').hidden=next!=='payment';$('recharge-view').hidden=next!=='recharge';$('send-view').hidden=next!=='send';
 if(next==='payment')renderPaymentContacts();
 if(next==='recharge')void renderRechargeContacts();
 if(next==='send')void renderSendContacts();
 for(const btn of document.querySelectorAll('[data-view]')){if(btn.dataset.view===next)btn.setAttribute('aria-current','page');else btn.removeAttribute('aria-current')}
 if(next==='history')void loadHistory(true);
 if(state&&!pinLocked)saveWalletTabState({view:next,historyFilter,settingsOpen:Boolean($('wallet-settings-dialog')?.open),scrollY:0});
 window.scrollTo({top:0,behavior:'instant'});scheduleBanner();
}
let sendRecords=[];
async function renderSendContacts(){
 const uid=state?.id;if(!sendRecords.length)$('send-recent').textContent=t('লোড হচ্ছে…','Loading…');else paintSendContacts();
 try{const data=await api('wallet-history');if(state?.id!==uid)return;sendRecords=(data.rows||[]).filter(r=>r.status==='completed'&&r.kind==='internal'&&r.destination&&r.destination!==uid);$('send-message').textContent='';}
 catch{sendRecords=[];$('send-message').textContent=t('লেনদেনের তালিকা পাওয়া যায়নি।','Could not load transaction history.');}
 paintSendContacts();
}
function paintSendContacts(){
 const q=$('send-query').value.trim().toLowerCase(),seen=new Set();
 const rows=sendRecords.filter(r=>{if(seen.has(r.destination))return false;seen.add(r.destination);return r.destination.toLowerCase().includes(q)});
 const target=$('send-recent');target.replaceChildren();
 if(!rows.length)target.textContent=t('সাম্প্রতিক সফল ট্রান্সফার নেই।','No completed transfers yet.');
 for(const row of rows.slice(0,20)){
  const btn=document.createElement('button');btn.type='button';btn.className='recharge-contact';
  const icon=document.createElement('i');icon.textContent='↗';
  const info=document.createElement('span'),name=document.createElement('strong'),sub=document.createElement('small');
  name.textContent=row.destination;sub.textContent=t('Global Pay ওয়ালেট','Global Pay wallet');info.append(name,sub);btn.append(icon,info);
  btn.onclick=()=>{switchView('home');sendDirect=true;document.querySelector('[data-mode="internal"]').click();sendDirect=false;$('order').elements.destination.value=row.destination};target.append(btn);
 }
 $('send-contacts').textContent=t('ফোনের কন্ট্যাক্ট এখনো সংযুক্ত নয়।','Phone contacts are not connected.');
}
$('send-query').oninput=paintSendContacts;
$('send-back').onclick=()=>location.assign(unifiedHomeUrl());
const normalizeRechargeNumber=value=>String(value||'').trim()
 .replace(/[০-৯]/g,d=>String('০১২৩৪৫৬৭৮৯'.indexOf(d)))
 .replace(/[\s-]/g,'').replace(/^\+?88(?=01)/,'');
let rechargeRecords=[];
async function renderRechargeContacts(){
 const identityId=state?.id;
 if(!rechargeRecords.length)$('recharge-recent').textContent=t('লোড হচ্ছে…','Loading…');else paintRechargeContacts();
 try{const data=await api('wallet-history');if(state?.id!==identityId)return;rechargeRecords=(data.rows||[]).filter(r=>r.kind==='recharge'&&r.status==='completed'&&/^01[3-9]\d{8}$/.test(r.destination||''));}
 catch{rechargeRecords=[];$('recharge-message').textContent=t('লেনদেনের তালিকা পাওয়া যায়নি।','Could not load transaction history.');}
 paintRechargeContacts();
}
function paintRechargeContacts(){
 const q=normalizeRechargeNumber($('recharge-query').value);
 const seen=new Set(),rows=rechargeRecords.filter(r=>{if(seen.has(r.destination))return false;seen.add(r.destination);return r.destination.includes(q)});
 const draw=(target,items,empty)=>{target.replaceChildren();if(!items.length){target.textContent=empty;return}for(const row of items){const button=document.createElement('button');button.type='button';button.className='recharge-contact';const avatar=document.createElement('i');avatar.textContent=row.destination.slice(-2);const info=document.createElement('span'),name=document.createElement('strong'),phone=document.createElement('small');name.textContent=row.destination;phone.textContent=names[row.provider]||row.provider||'';info.append(name,phone);button.append(avatar,info);button.onclick=()=>{switchView('home');rechargeDirect=true;document.querySelector('[data-mode="recharge"]').click();rechargeDirect=false;$('order').elements.destination.value=row.destination;if(row.provider&&[...$('provider').options].some(o=>o.value===row.provider)){$('provider').value=row.provider;$('provider').dispatchEvent(new Event('change'))}};target.append(button)}};
 draw($('recharge-recent'),rows.slice(0,20),t('সাম্প্রতিক সফল রিচার্জ নেই।','No completed recharges yet.'));
 const typed=q;const validNumber=/^01[3-9]\d{8}$/.test(typed);
 const mine=$('recharge-mine');mine.replaceChildren();
 if(validNumber){const button=document.createElement('button');button.type='button';button.className='recharge-contact';const avatar=document.createElement('i');avatar.textContent='৳';const info=document.createElement('span');const title=document.createElement('strong');title.textContent=typed;const subtitle=document.createElement('small');subtitle.textContent=t('এই নম্বরে রিচার্জ করতে ট্যাপ করুন','Tap to recharge this number');info.append(title,subtitle);button.append(avatar,info);button.onclick=()=>{switchView('home');rechargeDirect=true;document.querySelector('[data-mode="recharge"]').click();rechargeDirect=false;$('order').elements.destination.value=typed;$('order').elements.destination.dispatchEvent(new Event('input',{bubbles:true}));};mine.append(button)}else mine.textContent=typed?t('১১ সংখ্যার সঠিক মোবাইল নম্বর লিখুন।','Enter a valid 11-digit mobile number.'):t('নিজের নম্বর এখনো যুক্ত হয়নি।','No own number linked yet.');
 draw($('recharge-contacts'),[],t('কন্ট্যাক্ট অনুমতি ছাড়া ফোনের নম্বর পড়া হয় না।','Phone contacts are not accessed without permission.'));
}
$('recharge-query').oninput=paintRechargeContacts;
wireMobilePackUI({api,t,money,normalizeNumber:normalizeRechargeNumber});
$('recharge-back').onclick=()=>location.assign(unifiedHomeUrl());
function renderPaymentContacts(){
 const q=$('payment-query').value.trim().toLowerCase();
 const rows=(state?.orders||[]).filter(r=>r.status==='completed'&&['internal','external'].includes(r.kind)&&r.destination&&r.destination!==state.id);
 const seen=new Set(),unique=rows.filter(r=>{const key=r.provider+':'+r.destination;if(seen.has(key))return false;seen.add(key);return true});
 const draw=(target,items)=>{target.replaceChildren();if(!items.length){target.textContent=t('কোনো পেমেন্ট পাওয়া যায়নি।','No payments found.');return}for(const row of items){const btn=document.createElement('button');btn.type='button';btn.className='payment-contact';const icon=document.createElement('i');icon.textContent='♧';const info=document.createElement('span'),title=document.createElement('strong'),sub=document.createElement('small');title.textContent=names[row.provider]||t('প্রাপক','Recipient');sub.textContent=row.destination;info.append(title,sub);btn.append(icon,info);btn.onclick=()=>{if(row.kind!=='internal'){msg(t('এই প্রাপকের নতুন পেমেন্ট যাচাই করে করুন।','Verify this recipient before making another payment.'));return}switchView('home');document.querySelector('[data-mode="internal"]').click();$('order').elements.destination.value=row.destination};target.append(btn)}};
 const matched=unique.filter(r=>(r.destination+' '+(names[r.provider]||'')).toLowerCase().includes(q));draw($('payment-recent'),matched.slice(0,15));
 draw($('payment-saved'),[]);
}
$('payment-query').oninput=renderPaymentContacts;
$('payment-back').onclick=()=>location.assign(unifiedHomeUrl());
$('payment-qr-button').onclick=()=>$('open-qr').click();
const prefetchedRoutes=new Set();
function prefetchRoute(url){if(!url||prefetchedRoutes.has(url))return;prefetchedRoutes.add(url);const l=document.createElement('link');l.rel='prefetch';l.as='document';l.href=url;document.head.append(l);}
for(const btn of document.querySelectorAll('[data-view]')){if(btn.dataset.view==='home')btn.addEventListener('pointerdown',()=>prefetchRoute(unifiedHomeUrl()),{once:true,passive:true});btn.onclick=()=>{if(btn.dataset.view==='home'){location.assign(unifiedHomeUrl());return}switchView(btn.dataset.view);if(btn.dataset.view==='offers')void openWalletNotice()};}
function closeProfileOverlays(){
 for(const id of ['wallet-profile-drawer','wallet-settings-dialog']){const d=$(id);if(d?.open)d.close()}
}
function openProfileSettings(section='settings'){
 if(!state||pinLocked)return;
 switchView('profile');
 const dialog=$('wallet-settings-dialog');
 $('wallet-settings-status').textContent='';
 for(const details of dialog.querySelectorAll('details[id]'))details.open=false;
 if(['biometric','pin','recovery','devices','preferences'].includes(section))$('settings-'+section).open=true;
 if(!dialog.open)dialog.showModal();
}
wireProfileDrawer({trigger:$('open-profile'),name:$('header-name'),avatar:$('header-avatar'),canOpen:()=>!!state&&!pinLocked,onSelect:route=>{if(route==='settings')openProfileSettings();else switchView('profile')}});
$('header-name').onclick=()=>switchView('profile');$('history-shortcut').onclick=()=>switchView('history');
$('profile-settings-open').onclick=()=>openProfileSettings();
$('wallet-settings-close').onclick=()=>$('wallet-settings-dialog').close();
$('wallet-settings-dialog').addEventListener('close',()=>{
 for(const field of $('wallet-settings-dialog').querySelectorAll('[data-password-field]')){
  const input=field.querySelector('input'),toggle=field.querySelector('[data-password-toggle]');
  if(input){input.value='';input.type='password'}
  if(toggle&&toggle.getAttribute('aria-pressed')==='true')toggle.click();
 }
 $('wallet-settings-status').textContent='';
});

function editProfile(){
 const form=$('profile-edit-form');
 form.hidden=false;
 const currentName=custom?.display_name||identity?.name||'';
 if(!form.elements.name.value)form.elements.name.value=currentName;
 return form.elements;
}
$('edit-profile').onclick=()=>{const el=editProfile().name;el.focus();el.select()};
$('edit-avatar').onclick=()=>{$('profile-avatar-file').click()};
$('cancel-edit').onclick=()=>{$('profile-name-input').value=custom?.display_name||identity?.name||'';$('profile-edit-form').hidden=true;$('edit-profile').focus()};
$('profile-avatar-file').onchange=async e=>{
 const file=e.target.files?.[0],progress=$('avatar-upload-progress'),uid=state?.id;
 if(!file||!uid)return;
 progress.hidden=false;progress.textContent=t('ছবি প্রসেসিং হচ্ছে…','Processing photo…');
 $('edit-avatar').disabled=true;
 try{
  const avatar=await walletImage(file,256,256,120000,{format:'jpeg',square:true});
  if(state?.id!==uid)return;
  progress.textContent=t('ছবি ডাটাবেসে সংরক্ষণ হচ্ছে…','Saving photo to database…');
  const rawName=($('profile-name-input')?.value||'').trim()||custom?.display_name||identity?.name||'Wallet user';
  const name=rawName.length>=2?rawName:'Wallet user';
  const res=await api('wallet-display-save',{name,avatar});
  const saved=res?.display?.avatar?res:await api('wallet-customization');
  if(state?.id!==uid||!saved.display?.avatar)throw new Error('photo_not_confirmed');
  custom=saved.display;renderIdentity();
  progress.textContent=t('প্রোফাইল ছবি স্থায়ীভাবে সংরক্ষিত হয়েছে।','Profile photo saved permanently.');
 }catch(err){
  progress.textContent=err?.status===401?t('সেশন শেষ হয়ে গেছে। আবার লগইন করুন।','Session expired. Please sign in again.'):err?.status===429?t('অনেকবার চেষ্টা হয়েছে। কয়েক মিনিট পর আবার চেষ্টা করুন।','Too many attempts. Please try again shortly.'):t('ছবি সংরক্ষণ হয়নি। অনুগ্রহ করে অন্য ছবি দিয়ে আবার চেষ্টা করুন।','Photo was not saved. Please try again with another image.');
 }finally{e.target.value='';$('edit-avatar').disabled=false}
};
$('profile-edit-form').onsubmit=e=>submitForm(e,async(body)=>{
 const uid=state?.id;if(!uid)return;
 const status=$('profile-save-status');
 const cleanName=String(body.name||'').trim();
 const res=await api('wallet-display-save',{name:cleanName});
 if(res?.display)custom=res.display;
 if(identity)identity.name=cleanName;
 await loadCustomization();
 renderIdentity();
 if(status){status.hidden=false;status.textContent=t('নাম স্থায়ীভাবে সংরক্ষিত হয়েছে।','Name saved permanently.');}
 msg(t('প্রোফাইল নাম সংরক্ষিত হয়েছে।','Profile name saved.'));$('profile-edit-form').hidden=true;
});
async function loadReferral(){
 const uid=state?.id;if(!uid)return;
 try{
  const data=await api('wallet-referral-code');if(state?.id!==uid)return;
  const link=data.link||('https://wallet.globalpay.agency/?ref='+data.code);
  $('referral-link').value=link;
  $('referral-link').dataset.code=data.code||'';
  $('referral-count').textContent=String(data.referredCount||0);
  $('referral-commission').textContent=money(data.commissionApproved||0);
  $('referral-pending').textContent=money(data.commissionPending||0);
  const list=$('referral-list');
  list.replaceChildren();
  const rows=Array.isArray(data.referrals)?data.referrals:[];
  if(!rows.length){
   const empty=document.createElement('p');empty.className='small';
   empty.textContent=t('এখনো কেউ আপনার লিংক দিয়ে সাইন আপ করেনি।','No one has signed up with your link yet.');
   list.append(empty);
  }else{
   for(const r of rows){
    const item=document.createElement('div');item.className='referral-row';
    const who=document.createElement('strong');who.textContent=(r.name||'User')+(r.phone_last4?' (••••'+r.phone_last4+')':'');
    const when=document.createElement('small');when.textContent=new Date(r.created).toLocaleDateString(en?'en-GB':'bn-BD');
    item.append(who,when);list.append(item);
   }
  }
 }catch{$('referral-link').value=''}
}
function showRefStatus(text){
 const el=$('referral-copy-status');if(!el)return;
 el.hidden=false;el.textContent=text;
 setTimeout(()=>{if(el.textContent===text)el.hidden=true},3000);
}
$('copy-referral-link').onclick=()=>{
 const v=$('referral-link').value;if(!v)return;
 navigator.clipboard.writeText(v).then(()=>showRefStatus(t('রেফারেল লিংক কপি হয়েছে।','Referral link copied.'))).catch(()=>showRefStatus(t('ম্যানুয়ালি কপি করুন।','Copy manually.')));
};
$('share-referral-link').onclick=async()=>{
 const url=$('referral-link').value,code=$('referral-link').dataset.code||'';if(!url)return;
 if(navigator.share){
  try{
   await navigator.share({title:t('ওয়ালেট রেফারেল লিংক','Wallet Referral Link'),text:t('আমার রেফারেল কোড '+code+' দিয়ে অ্যাকাউন্ট খুলুন:','Join using my referral code '+code+':'),url});
   return;
  }catch{}
 }
 const message=t('আমার Global Pay রেফারেল কোড '+code+' দিয়ে অ্যাকাউন্ট খুলুন: ','Create a Global Pay account using my referral code '+code+': ')+url;
 const popup=window.open('https://api.whatsapp.com/send?text='+encodeURIComponent(message),'_blank','noopener,noreferrer');
 if(!popup)navigator.clipboard?.writeText(url).then(()=>showRefStatus(t('শেয়ার করার জন্য লিংক কপি হয়েছে।','Link copied for sharing.'))).catch(()=>showRefStatus(t('লিংক কপি করুন।','Copy the link manually.')));
};
async function loadCustomization(){const uid=state?.id;try{const data=await api('wallet-customization');if(state?.id===uid&&uid){custom=data.display;renderIdentity()}}catch{}}
async function loadDashboard(){const uid=state?.id;await loadCustomization();try{const data=await api('wallet-banners');if(state?.id===uid&&uid){banners=data.banners;bannerIndex=0;renderBanner();if(view==='offers')void mountOffersSlider(true)}}catch{}}
function scheduleBanner(){
 clearInterval(bannerTimer);if(['home','offers'].includes(view)&&!bannerPaused&&!document.hidden&&banners.length>1&&!matchMedia('(prefers-reduced-motion: reduce)').matches)bannerTimer=setInterval(()=>advanceBanner(1),3000);
}
function advanceBanner(n){if(!banners.length)return;bannerIndex=(bannerIndex+n+banners.length)%banners.length;renderBanner()}
function renderBanner(){
 const box=$('banner-section');box.hidden=!banners.length;$('default-banner').hidden=!!banners.length;$('offers-empty').hidden=true;const slide=$('banner-slide'),dots=$('banner-dots');slide.replaceChildren();dots.replaceChildren();
 const item=banners[bannerIndex];if(item){const image=document.createElement('img');image.src=item.image;image.alt=item.title;image.decoding='async';image.loading='lazy';slide.append(image);
 banners.forEach((b,i)=>{const btn=document.createElement('button');btn.type='button';btn.textContent=String(i+1);btn.setAttribute('aria-label',b.title);btn.setAttribute('aria-current',String(i===bannerIndex));btn.onclick=()=>{bannerIndex=i;renderBanner()};dots.append(btn)})}
 $('banner-prev').disabled=$('banner-next').disabled=banners.length<2;scheduleBanner();
}
$('banner-prev').onclick=()=>advanceBanner(-1);$('banner-next').onclick=()=>advanceBanner(1);
$('banner-pause').onclick=()=>{bannerPaused=!bannerPaused;$('banner-pause').setAttribute('aria-pressed',String(bannerPaused));$('banner-pause').textContent=bannerPaused?'▶':'Ⅱ';$('banner-pause').setAttribute('aria-label',bannerPaused?t('স্লাইড চালু করুন','Resume slides'):t('স্লাইড বন্ধ করুন','Pause slides'));scheduleBanner()};
document.addEventListener('visibilitychange',scheduleBanner);
async function updateCount(){const uid=state?.id;try{const data=await api('wallet-history');if(uid&&state?.id===uid)$('completed-count').textContent=data.completed.toLocaleString(en?'en':'bn')}catch{}}
let historyFilter='all',historyCache=[];
function formatDhakaTime(ms){
 try{return new Date(ms).toLocaleString(en?'en-GB':'bn-BD',{timeZone:'Asia/Dhaka',year:'numeric',month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'})}
 catch{return new Date(ms).toLocaleString(en?'en-GB':'bn-BD')}
}
function matchHistoryFilter(row){
 if(historyFilter==='all')return true;
 if(historyFilter==='deposits')return ['deposit','bank_deposit','manual_credit'].includes(row.kind);
 if(historyFilter==='withdrawals')return ['external','recharge','bill'].includes(row.kind);
 if(historyFilter==='transfers')return ['internal','incoming'].includes(row.kind);
 return true;
}
function formatPendingElapsed(created){
 const elapsed=Math.max(0,Math.floor((Date.now()-created)/1000));
 const minutes=Math.floor(elapsed/60),seconds=elapsed%60;
 if(minutes>=60)return t('জমার পর সময়: ','Time since submission: ')+Math.floor(minutes/60).toLocaleString(en?'en':'bn')+t(' ঘণ্টা ','h ')+(minutes%60).toLocaleString(en?'en':'bn')+t(' মিনিট','m');
 return t('জমার পর সময়: ','Time since submission: ')+minutes.toLocaleString(en?'en':'bn')+t(' মিনিট ','m ')+seconds.toLocaleString(en?'en':'bn')+t(' সেকেন্ড','s');
}
function updatePendingElapsed(){
 if(view!=='history'||!state||pinLocked||document.hidden)return;
 for(const el of document.querySelectorAll('#wallet-history [data-pending-since]'))el.textContent=formatPendingElapsed(Number(el.dataset.pendingSince));
}
setInterval(updatePendingElapsed,1000);
let pendingHistoryRefresh=false;
async function refreshPendingHistory(){
 if(!state||pinLocked||view!=='history'||historyLoading||pendingHistoryRefresh||!historyCache.some(r=>['pending','processing'].includes(r.status)))return;
 const uid=state.id,rev=historyRev;pendingHistoryRefresh=true;
 try{const data=await api('wallet-history');if(!state||state.id!==uid||view!=='history'||pinLocked||rev!==historyRev)return;
  const byId=new Map((data.rows||[]).map(r=>[r.id,r]));let changed=false;historyCache=historyCache.map(row=>{const latest=byId.get(row.id);if(latest&&latest.status!==row.status){changed=true;return latest}return row});
  if(changed)renderHistoryList();
 }catch{}finally{pendingHistoryRefresh=false}
}
function renderHistoryList(){
 const list=$('wallet-history');list.replaceChildren();
 const filtered=historyCache.filter(matchHistoryFilter);
 if(!filtered.length){list.textContent=t('এই বিভাগে এখনো কোনো লেনদেন নেই।','No transactions in this category yet.');return}
 for(const row of filtered){
  const card=document.createElement('article');card.className='hist-item';
  card.dataset.histId=String(row.id||'');
  const main=document.createElement('div');main.className='hist-item-main';
  const title=document.createElement('p');title.className='hist-item-title';title.textContent=payoutLabel(row);
  const meta=document.createElement('p');meta.className='hist-item-meta';
  meta.textContent=[names[row.provider]||row.provider,row.destination,row.reference,formatDhakaTime(row.created)].filter(Boolean).join(' · ');
  main.append(title,meta);
  if(['pending','processing'].includes(row.status)&&Number.isFinite(row.created)){const elapsed=document.createElement('p');elapsed.className='gp-tx-elapsed';elapsed.dataset.pendingSince=String(row.created);elapsed.textContent=formatPendingElapsed(row.created);main.append(elapsed)}
  const right=document.createElement('div');right.className='hist-item-right';
  const isCredit=row.direction==='credit'||['deposit','bank_deposit','manual_credit','incoming'].includes(row.kind);
  const amt=document.createElement('span');amt.className='hist-item-amt '+(isCredit?'is-credit':'is-debit');
  amt.textContent=(isCredit?'+':'-')+money(row.amount);
  const st=document.createElement('span');st.className='hist-status is-'+(row.status||'pending');
  const remMs=row.status==='pending'?countdownRemainingMs(row):0;
  if(remMs>0){st.textContent=t('অপেক্ষমাণ · ','Waiting · ')+formatCountdownClock(remMs,en);st.dataset.countdownEnd=String(row.countdown_ends_at||((Number(row.created)||Date.now())+300000));st.classList.add('gp-order-countdown');}else{st.textContent=statuses[row.status]||row.status;}
  right.append(amt,st);
  card.append(main,right);
  if(['deposit','internal','external','recharge','incoming'].includes(row.kind)){
   const receipt=document.createElement('button');receipt.type='button';receipt.className='intl-copy-btn';receipt.style.marginTop='6px';receipt.textContent=t('রসিদ','Receipt');
   receipt.onclick=async()=>{try{const result=await api('wallet-receipt',{id:row.id});if(!state)return;switchView('home');$('order').hidden=true;showReceipt(result.receipt)}catch(e){fail(e)}};
   main.append(receipt);
  }
  list.append(card);
 }
}
for(const btn of document.querySelectorAll('[data-hist-filter]')){
 btn.onclick=()=>{
  historyFilter=btn.dataset.histFilter;
  for(const b of document.querySelectorAll('[data-hist-filter]'))b.setAttribute('aria-pressed',String(b===btn));
  renderHistoryList();
 };
}
async function loadHistory(reset){
 if(!state||(!reset&&(!historyCursor||historyLoading)))return;
 const uid=state.id,rev=++historyRev;historyLoading=true;$('history-more').disabled=true;
 if(reset){historyCursor=null;historyCache=[];$('wallet-history').replaceChildren()}
 try{
  const data=await api('wallet-history',historyCursor?{offset:historyCursor}:{});
  if(rev!==historyRev||state?.id!==uid||view!=='history')return;
  if(data.summary){
   if($('hist-total-deposits'))$('hist-total-deposits').textContent=money(data.summary.totalDeposits);
   if($('hist-total-withdrawals'))$('hist-total-withdrawals').textContent=money(data.summary.totalWithdrawals);
   if($('hist-current-balance'))$('hist-current-balance').textContent=money(data.summary.balance);
  }
  $('history-count').textContent=t('মোট লেনদেন: ','Total transactions: ')+data.total.toLocaleString(en?'en':'bn')+' · '+t('সম্পন্ন: ','Completed: ')+data.completed.toLocaleString(en?'en':'bn');
  historyCache.push(...(data.rows||[]));
  renderHistoryList();
  historyCursor=data.next;$('history-more').hidden=!historyCursor;
 }catch(e){if(rev===historyRev)fail(e)}finally{if(rev===historyRev){historyLoading=false;$('history-more').disabled=false}}
}
$('history-more').onclick=()=>loadHistory(false);
let verifiedRecipient=null;
async function resolveRecipient(value){
 const destination=qrRecipient(value);if(!destination||!state||destination===state.id){$('recipient-preview').textContent=t('সঠিক প্রাপকের ওয়ালেট আইডি দিন।','Enter a valid recipient wallet ID.');return null}
 try{
  const result=await api('wallet-recipient',{destination});verifiedRecipient=result.recipient;
  $('recipient-preview').textContent=verifiedRecipient.name+' · '+(verifiedRecipient.phoneVerified?t('মোবাইল যাচাইকৃত','Mobile verified'):t('মোবাইল যাচাই হয়নি','Mobile unverified'))+' · '+verifiedRecipient.id;
  return verifiedRecipient;
 }catch(e){verifiedRecipient=null;$('recipient-preview').textContent=t('প্রাপক পাওয়া যায়নি বা যাচাই ব্যর্থ।','Recipient not found or verification failed.');return null}
}
$('order').elements.destination.addEventListener('input',()=>{verifiedRecipient=null;$('recipient-preview').textContent=''});
$('recipient-lookup').onclick=()=>resolveRecipient($('order').elements.destination.value);
function showReceipt(receipt){
 if(!receipt)return;const result=$('tx-receipt-status');result.dataset.status=receipt.status;const mark=$('tx-receipt-mark');mark.dataset.status=receipt.status;mark.textContent=receipt.status==='completed'?'✓':receipt.status==='pending'||receipt.status==='processing'?'✓':'!';result.textContent=receipt.status==='completed'?t('পেমেন্ট সফল হয়েছে','Payment completed'):receipt.status==='pending'||receipt.status==='processing'?(receipt.kind==='deposit'?t('অনুরোধ সফলভাবে জমা হয়েছে। বেটা সংস্করণে অ্যাডমিন লেনদেন যাচাই ও অনুমোদন করলে যাচাইকৃত অর্থ এবং প্রযোজ্য অনুমোদিত বোনাস ওয়ালেটে যুক্ত হবে।','Request submitted successfully. In beta, verified funds and any applicable approved bonus are credited after admin review.'):t('অনুরোধ সফলভাবে জমা হয়েছে · প্রকৃত পেমেন্টের যাচাই বাকি','Request submitted · actual payment verification pending')):statuses[receipt.status]||receipt.status;const lines=[payoutLabel(receipt),statuses[receipt.status]||receipt.status,money(receipt.amount),t('ট্রানজেকশন আইডি: ','Transaction ID: ')+receipt.id,t('প্রাপক / মাধ্যম: ','Destination / provider: ')+receipt.destination,new Date(receipt.created).toLocaleString(en?'en-GB':'bn-BD')];
 if(receipt.destination_type)lines.push(receipt.destination_type==='agent'?'Agent':'Personal');
 if(receipt.payout_type)lines.push(t('অ্যাকাউন্টের ধরন: ','Account type: ')+payoutTypeText(receipt.payout_type));
 if(receipt.kind==='external')lines.push(t('চার্জ: ','Fee: ')+money(receipt.fee||0));
 $('receipt-text').textContent=lines.join('\n');$('order-receipt').hidden=false;$('order-receipt').scrollIntoView({block:'nearest'});
}
$('receipt-copy').onclick=()=>copy($('receipt-text').textContent);
let qrGeneration=0;
const scanner=createWalletScanner($('qr-video'),id=>void chooseQR(id),()=>{$('qr-status').textContent=t('ক্যামেরা চালু হয়নি বা QR পড়া যায়নি। ক্যামেরার অনুমতি দিয়ে আবার চেষ্টা করুন।','Camera unavailable or QR could not be read. Allow camera access and retry.')});
function closeQR(){qrGeneration++;scanner.stop();if($('qr-dialog').open)$('qr-dialog').close();$('qr-status').textContent=''}
async function chooseQR(value){
 const id=qrRecipient(value),mine=qrGeneration;scanner.stop();
 if(!id||!state||id===state.id){
  $('qr-status').textContent=isBanglaQR(value)
   ?t('বাংলা QR শনাক্ত হয়েছে। এই ওয়ালেটে সরাসরি বাংলা QR পেমেন্ট এখনো সংযুক্ত নয়। সংশ্লিষ্ট ব্যাংক বা MFS অ্যাপে পেমেন্ট করুন।','Bangla QR detected. Direct Bangla QR payment is not connected to this wallet. Pay using a supported bank or MFS app.')
   :t('অন্য Global Pay ওয়ালেটের বৈধ QR দিন। অচেনা বা বাহ্যিক QR দিয়ে টাকা পাঠানো হয়নি।','Use a valid QR for another Global Pay wallet. No transfer was made from this unknown or external QR.');
  return
 }
 try{
  const {recipient}=await api('wallet-recipient',{destination:id});if(mine!==qrGeneration||!state||!$('qr-dialog').open)return;
  closeQR();switchView('home');document.querySelector('[data-mode="internal"]').click();$('order').elements.destination.value=recipient.id;verifiedRecipient=recipient;
  $('recipient-preview').textContent=recipient.name+' · '+(recipient.phoneVerified?t('মোবাইল যাচাইকৃত','Mobile verified'):t('মোবাইল যাচাই হয়নি','Mobile unverified'))+' · '+recipient.id;
  $('order').elements.amount.focus();
 }catch{$('qr-status').textContent=t('প্রাপক পাওয়া যায়নি।','Recipient not found.')}
}
function qrTab(tab){const mine=tab==='mine';$('qr-scan-tab').setAttribute('aria-selected',String(!mine));$('qr-mine-tab').setAttribute('aria-selected',String(mine));$('qr-scan-panel').hidden=mine;$('qr-mine-panel').hidden=!mine;scanner.stop();if(!mine){$('qr-status').textContent=t('QR ক্যামেরার সামনে ধরুন।','Point your camera at a QR code.');void scanner.start()}else if(state){void drawWalletQR($('my-qr'),state.id).catch(()=>$('qr-status').textContent=t('QR তৈরি করা যায়নি।','Could not generate QR.'))}}
$('open-qr').onclick=()=>{if(!state||busy)return;qrGeneration++;$('qr-dialog').showModal();qrTab('scan')};
$('qr-close').onclick=closeQR;$('qr-dialog').addEventListener('close',()=>{scanner.stop();qrGeneration++});
$('qr-scan-tab').onclick=()=>qrTab('scan');$('qr-mine-tab').onclick=()=>qrTab('mine');
$('qr-start').onclick=()=>{scanner.stop();$('qr-status').textContent=t('স্ক্যান করা হচ্ছে…','Scanning…');void scanner.start()};
document.addEventListener('visibilitychange',()=>{if(document.hidden)scanner.stop()});
window.addEventListener('pagehide',()=>{concealBalance();scanner.stop()});
// Open/exit lock lifecycle: fresh entry locks first so the PIN screen shows immediately.
wireAutoRechargeUI({t,en,getState:()=>state,onRefreshWallet:refresh});
const gpLockWire=wireWalletLockLifecycle({
 lockRequest:()=>fetch('/app/control',{method:'POST',headers:{'Content-Type':'application/json','X-GP':'1'},body:JSON.stringify({action:'wallet-pin-lock'}),credentials:'same-origin',cache:'no-store',keepalive:true}).catch(()=>{}),
 isBiometricActive:()=>isBiometricPromptActive(),
});
window.addEventListener('pagehide',()=>{if(state&&!pinLocked)saveWalletTabState({view,historyFilter,settingsOpen:Boolean($('wallet-settings-dialog')?.open),scrollY:window.scrollY||0});});
window.addEventListener('gp-wallet-relock',()=>{if(state&&state.pinIsSixDigit!==false){autoBioAttempted=false;showPinLock({pinIsSixDigit:true,passkeyCount:state.passkeyCount||0,profile:{name:custom?.display_name||identity?.name||'',phoneMasked:identity?.phone||'',avatar:custom?.avatar||null}});}});
gpLockWire.entry.then(()=>refresh(),()=>refresh());

const notices=walletNotices({dialog:$('manual-wallet-messages'),list:$('manual-wallet-message-list'),closeButton:$('manual-wallet-message-close'),api,t,lang:en?'en-BD':'bn-BD',allowed:()=>!!state&&!pinLocked});
function closeWalletNotice(){notices.dismiss(true)}
function loadWalletNoticeBadge(){return notices.refreshBadge()}
function openWalletNotice(){return notices.open()}
$('manual-wallet-message-open')?.addEventListener('click',()=>void openWalletNotice());
window.addEventListener('pagehide',()=>notices.dismiss(true));
window.addEventListener('online',()=>void loadWalletNoticeBadge());
document.addEventListener('visibilitychange',()=>{if(document.hidden)notices.dismiss(true);else void loadWalletNoticeBadge()});
notices.checkUrlNotice();

const billSection=$('bill-pay-section'),billStatus=$('bill-pay-status');
let billCatalog=null,billNonce=null;
const billPaisa=v=>{const m=/^([0-9]+)(?:[.]([0-9]{1,2}))?$/.exec(v);return m?Number(m[1])*100+Number((m[2]||'').padEnd(2,'0')):NaN};
const categorySymbols={electricity:'⚡',gas:'🔥',water:'💧',internet:'🌐',telephone:'☎️',tv:'📺','credit-card':'💳',land:'🏛️'};
function showBillCategories(){
 $('bill-pay-form').hidden=true;
 $('bill-pay-form').inert=true;
 $('bill-pay-form').setAttribute('aria-hidden','true');
 $('bill-step-title').textContent=t('প্রথমে বিলের ক্যাটাগরি নির্বাচন করুন','First choose a bill category');
 $('bill-category-grid').hidden=false;
 $('bill-pay-status').textContent='';
}
function showBillForm(id){
 if(!billCatalog?.categories.some(c=>c[0]===id))return;
 $('bill-category').value=id;
 renderBillers();
 $('bill-category-grid').hidden=true;
 $('bill-pay-form').hidden=false;mountCaptcha($('bill-pay-form'));updateBiometricButtons();
 $('bill-pay-form').inert=false;
 $('bill-pay-form').removeAttribute('aria-hidden');
 $('bill-step-title').textContent=t('বিলার নির্বাচন করে বিলের তথ্য দিন','Choose a biller, then enter bill details');
 $('bill-pay-status').textContent='';
}
function renderBillCategoryGrid(){
 const grid=$('bill-category-grid');grid.replaceChildren();
 for(const [id,bn,en] of billCatalog?.categories||[]){
  const btn=document.createElement('button');btn.type='button';btn.setAttribute('aria-label',t(bn,en));
  btn.style.cssText='display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;min-height:108px;padding:12px;border:1px solid #e8dbe2;border-radius:14px;background:#fff;color:#262331;cursor:pointer';
  const symbol=document.createElement('span');symbol.textContent=categorySymbols[id]||'📄';symbol.style.cssText='font-size:32px;line-height:1.2';
  const title=document.createElement('span');title.textContent=t(bn,en);title.style.cssText='font-size:13px;font-weight:600;text-align:center';
  btn.append(symbol,title);btn.onclick=()=>showBillForm(id);grid.append(btn);
 }
}
async function refreshBillPay(){
 try{const data=await api('wallet-bill-catalog');billCatalog=data;
  const category=$('bill-category'),previous=category.value;
  category.replaceChildren(...data.categories.map(([id,bn,en])=>new Option(t(bn,en),id)));
  if(data.categories.some(x=>x[0]===previous))category.value=previous;
  renderBillCategoryGrid();renderBillers();
  const list=$('bill-pay-history');list.replaceChildren();
  for(const order of data.orders){const p=document.createElement('p');p.textContent=order.biller+' · '+order.account+' · ৳'+(order.amount/100).toFixed(2)+' · '+order.status+(order.admin_note?' · '+order.admin_note:'')+(order.reference?' · '+order.reference:'');list.append(p)}
 }catch{billStatus.textContent=t('বিল পে তালিকা পাওয়া যায়নি।','Bill Pay is not available.')}
}
function renderBillers(){
 const selected=$('bill-category').value,biller=$('bill-biller'),logo=$('bill-biller-logo'),grid=$('bill-biller-grid');
 const previous=biller.value,available=(billCatalog?.billers||[]).filter(x=>x.category===selected);
 biller.replaceChildren(...available.map(x=>new Option(x.name,x.id)));
 if(available.some(x=>x.id===previous))biller.value=previous;
 grid.replaceChildren();logo.replaceChildren();
 for(const item of available){
  const btn=document.createElement('button');btn.type='button';
  btn.setAttribute('aria-pressed',String(biller.value===item.id));
  btn.style.cssText='display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;min-height:106px;padding:12px;border:2px solid '+(biller.value===item.id?'#e2136e':'#e8dbe2')+';border-radius:14px;background:#fff;color:#262331;cursor:pointer';
  if(item.logo_url){
   const img=document.createElement('img');img.src=item.logo_url;img.alt='';img.loading='lazy';img.width=48;img.height=48;img.style.cssText='width:48px;height:48px;object-fit:contain';
   img.onerror=()=>{img.remove();const fallback=document.createElement('span');fallback.textContent='🏢';fallback.style.fontSize='30px';btn.prepend(fallback)};btn.append(img);
  }else{const fallback=document.createElement('span');fallback.textContent='🏢';fallback.style.fontSize='30px';btn.append(fallback)}
  const name=document.createElement('span');name.textContent=item.name;name.style.cssText='font-size:12px;font-weight:600;text-align:center';btn.append(name);
  btn.onclick=()=>{biller.value=item.id;renderBillers()};grid.append(btn);
 }
 const chosen=available.find(x=>x.id===biller.value);
 $('bill-biller-payment-number').textContent=chosen?.payment_number?t('বিলারের পেমেন্ট নম্বর (অ্যাডমিন নির্ধারিত): ','Biller recipient (admin configured): ')+chosen.payment_number:t('এই বিলারের পেমেন্ট নম্বর দেওয়া হয়নি। অনুমোদিত বিল পরিশোধ পদ্ধতি অ্যাডমিন যাচাই করবেন।','No payment number configured. Admin must verify the authorized settlement method.');
 $('bill-pay-form').querySelector('button[type="submit"]').disabled=!biller.value;
 if(!$('bill-pay-form').hidden&&!available.length)billStatus.textContent=t('এই ক্যাটাগরিতে কোনো বিল প্রদানকারী সক্রিয় নেই। অ্যাডমিন প্যানেল থেকে অফিসিয়াল বিলার যুক্ত করতে হবে।','No biller is enabled for this category. Add a verified provider from the admin panel.');
}

$('open-bill-pay').onclick=()=>{location.assign('/app/?lang='+(document.documentElement.lang==='en'?'en':'bn')+'#bill-pay')};
$('bill-pay-close').onclick=()=>{showBillCategories();billSection.hidden=true};
$('bill-back-to-categories').onclick=showBillCategories;
$('bill-category').onchange=renderBillers;$('bill-biller').onchange=renderBillers;
$('bill-pay-form').onsubmit=async e=>{
 e.preventDefault();const f=e.currentTarget,amount=billPaisa(f.elements.amount.value);
 if(!Number.isSafeInteger(amount)||amount<100||amount>10000000){billStatus.textContent=t('পরিমাণ সঠিক নয়।','Invalid amount.');return}
 const selected=(billCatalog?.billers||[]).find(x=>x.id===f.elements.billerId.value);
 if(!selected){billStatus.textContent=t('বিলার নির্বাচন করুন।','Select a biller.');return}
 const confirmed=confirm(t('বিলার: ','Biller: ')+selected.name+'\n'+t('বিল নম্বর: ','Bill account: ')+f.elements.account.value.trim()+'\n'+t('পরিমাণ: ৳','Amount: BDT ')+(amount/100).toFixed(2)+'\n'+(selected.payment_number?t('বিলারের নম্বর: ','Recipient number: ')+selected.payment_number+'\n':'')+t('আপনার ৬ সংখ্যার পিন দিয়ে বিল পেমেন্ট সম্পন্ন করবেন?','Confirm bill payment with your 6-digit PIN?'));
 if(!confirmed)return;
 if(!billNonce)billNonce=crypto.randomUUID();
 const billCap=captchaStates.get(f);
 if(billCap&&sitekey&&!billCap.token){billStatus.textContent=t('নিচের নিরাপত্তা যাচাই সম্পন্ন করুন।','Complete the security check below.');return}
 try{const txOut=await confirmTxWithModal({summaryBn:selected.name+' · '+money(amount),summaryEn:selected.name+' · '+money(amount)},(billPin,bioTok)=>api('wallet-bill-submit',{billerId:f.elements.billerId.value,account:f.elements.account.value.trim(),amount,nonce:billNonce,pin:billPin,biometricToken:bioTok||undefined,turnstileToken:billCap?.token||''}));if(!txOut.ok)return;const result=txOut.result;clearPinBoxes(f);clearBiometric('bill');billStatus.textContent=t('বিল পেমেন্ট সম্পন্ন হয়েছে — ব্যালেন্স ও হিসাব আপডেট হয়েছে।','Bill payment completed — balance and history updated.');billNonce=null;f.reset();await refreshBillPay();await refresh()}
 catch(e){billStatus.textContent=e.code==='insufficient_balance'?t('পর্যাপ্ত ব্যালেন্স নেই।','Insufficient verified balance.'):e.code==='wrong_pin'?t('৬ সংখ্যার পিন সঠিক নয়।','Incorrect 6-digit PIN.'):t('অনুরোধ নিশ্চিত হয়নি। ইতিহাস যাচাই করুন।','Submission uncertain. Check history before retrying.');}
 finally{if(billCap)resetCaptcha(billCap);}
};


const internationalCountries=BANK_COUNTRIES;
const internationalUnits=Object.fromEntries(BANK_COUNTRIES.map(c=>[c.code==='BD'?'BDT':c.currency,c.unitBn]));
let internationalBanks=[],internationalRates=[],selectedInternationalCountry='',selectedInternationalBank=null,internationalNonce=null;
const internationalStatus=$('international-transfer-status');
const intlText=(element,value)=>{element.textContent=value==null?'':String(value)};
const internationalPaisa=value=>{const m=/^([0-9]+)(?:[.]([0-9]{1,2}))?$/.exec(String(value||'').trim().replace(/[০-৯]/g,d=>String('০১২৩৪৫৬৭৮৯'.indexOf(d))));if(!m)return null;const result=Number(m[1])*100+Number((m[2]||'').padEnd(2,'0'));return Number.isSafeInteger(result)?result:null};
function internationalReset(){
 selectedInternationalCountry='';selectedInternationalBank=null;internationalNonce=null;
 $('international-country-grid').hidden=false;$('international-bank-step').hidden=true;$('international-payment-step').hidden=true;
 $('international-transfer-form').reset();internationalStatus.textContent='';
}
function internationalRate(country){
 const found=internationalRates.find(r=>r.country===country.code&&r.currency===country.currency);
 if(found)return found;
 if(country.code==='BD')return {country:'BD',currency:'BDT',rate_paisa:100};
 return null;
}
function internationalRatePaisa(rate){const n=Number(rate?.rate_paisa);return rate&&Number.isSafeInteger(n)&&n>0?n:null}
function internationalRateLabel(country){
 if(country.code==='BD')return t('১ টাকা = ১.০০ টাকা (লিমিট-ফ্রি)','1 BDT = 1.00 BDT (Limit-free)');
 const paisa=internationalRatePaisa(internationalRate(country));
 if(paisa===null)return t('রেট নির্ধারিত হয়নি','Rate not set');
 return en?'1 '+country.currency+' = '+amountText(paisa)+' BDT':'১ '+(internationalUnits[country.currency]||country.currency)+' = '+amountText(paisa)+' টাকা';
}
function internationalCountry(code){
 selectedInternationalCountry=code;selectedInternationalBank=null;
 const country=internationalCountries.find(c=>c.code===code);if(!country)return;
 $('international-country-grid').hidden=true;$('international-bank-step').hidden=false;$('international-payment-step').hidden=true;
 intlText($('international-country-heading'),country.flag+' '+t(country.bn,country.name)+' · '+internationalRateLabel(country));
 const grid=$('international-bank-grid');grid.replaceChildren();
 for(const bank of internationalBanks.filter(b=>b.country===code)){
  const btn=document.createElement('button');btn.type='button';btn.className='intl-bank-card';
  const img=document.createElement('img');img.className='intl-bank-logo';img.src=resolveBankLogoSrc(bank);img.alt=bank.bank_name;img.width=48;img.height=48;
  const info=document.createElement('div');info.className='intl-bank-meta';
  const nameRow=document.createElement('div');nameRow.className='intl-bank-name-row';
  const label=document.createElement('strong');label.textContent=bank.bank_name;
  const badge=document.createElement('span');badge.className='intl-account-badge';
  badge.textContent=bank.account_type==='current'?t('কারেন্ট','Current'):t('সেভিংস','Savings');
  nameRow.append(label,badge);
  const sub=document.createElement('small');
  sub.textContent=bank.account_number+(bank.routing_number?' · Routing: '+bank.routing_number:'');
  info.append(nameRow,sub);
  btn.append(img,info);
  btn.onclick=()=>internationalSelectBank(bank);
  grid.append(btn);
 }
 if(!grid.children.length)internationalStatus.textContent=t('এই দেশে এখনো কোনো ব্যাংক চালু করা হয়নি।','No bank is enabled for this country yet.');else internationalStatus.textContent='';
}
function internationalSelectBank(bank){
 selectedInternationalBank=bank;internationalNonce=null;
 const country=internationalCountries.find(c=>c.code===bank.country);
 $('international-amount-label').firstChild.textContent=(country?.flag||'')+' '+t('পাঠানো অর্থের পরিমাণ','Amount sent')+' ('+bank.currency+')';
 $('international-bank-step').hidden=true;$('international-payment-step').hidden=false;mountCaptcha($('international-transfer-form'));updateBiometricButtons();
 const box=$('international-bank-details');box.replaceChildren();

 const header=document.createElement('div');header.className='intl-bank-header';
 const hLogo=document.createElement('img');hLogo.className='intl-bank-header-logo';hLogo.src=resolveBankLogoSrc(bank);hLogo.alt=bank.bank_name;hLogo.width=56;hLogo.height=56;
 const hText=document.createElement('div');hText.className='intl-bank-header-text';
 const hTitle=document.createElement('strong');hTitle.textContent=bank.bank_name;
 const hBadge=document.createElement('span');hBadge.className='intl-account-badge';
 hBadge.textContent=bank.account_type==='current'?t('কারেন্ট অ্যাকাউন্ট','Current Account'):t('সেভিংস অ্যাকাউন্ট','Savings Account');
 const hSub=document.createElement('small');hSub.textContent=(country?.flag||'')+' '+t(country?.bn||bank.country,country?.name||bank.country)+' · '+bank.currency+' · '+t('সর্বনিম্ন সীমা নেই','No minimum limit');
 hText.append(hTitle,hBadge,hSub);
 header.append(hLogo,hText);
 box.append(header);

 const accountTypeLabel=bank.account_type==='current'?t('কারেন্ট অ্যাকাউন্ট (Current)','Current Account'):t('সেভিংস অ্যাকাউন্ট (Savings)','Savings Account');
 const fields=[
  [t('প্রাপকের নাম','Beneficiary'),bank.beneficiary],
  [t('অ্যাকাউন্টের ধরন','Account type'),accountTypeLabel],
  [t('অ্যাকাউন্ট নম্বর','Account number'),bank.account_number],
  [t('রাউটিং নম্বর','Routing number'),bank.routing_number],
  ['IBAN',bank.iban],['SWIFT / BIC',bank.swift],
  [t('শাখা','Branch'),bank.branch],
  [t('টাকা পাঠানোর নিয়মাবলি','Transfer rules'),bank.instructions]
 ];
 const copyableLabels=new Set([t('অ্যাকাউন্ট নম্বর','Account number'),t('রাউটিং নম্বর','Routing number'),'IBAN','SWIFT / BIC',t('প্রাপকের নাম','Beneficiary')]);
 for(const [label,value] of fields){
  if(!value)continue;
  const row=document.createElement('div');row.className='intl-detail-row';
  const left=document.createElement('div');
  const strong=document.createElement('strong');strong.textContent=label+': ';
  const span=document.createElement('span');span.textContent=value;
  left.append(strong,span);row.append(left);
  if(copyableLabels.has(label)){
   const cp=document.createElement('button');cp.type='button';cp.className='intl-copy-btn';cp.textContent=t('কপি','Copy');
   cp.onclick=()=>void copy(value,cp);
   row.append(cp);
  }
  box.append(row);
 }
 const copyAllBtn=document.createElement('button');copyAllBtn.type='button';copyAllBtn.className='intl-copy-btn';copyAllBtn.style.marginBottom='10px';
 copyAllBtn.textContent=t('সব ব্যাংক তথ্য কপি করুন','Copy all bank details');
 copyAllBtn.onclick=()=>void copy(fields.filter(([,v])=>v).map(([l,v])=>l+': '+v).join('\n'),copyAllBtn);
 box.append(copyAllBtn);
 const note=document.createElement('p');note.textContent=t('টাকা পাঠানোর পর রেফারেন্স ও ৬ সংখ্যার পিন দিয়ে জমা দিন—অ্যাডমিন অনুমোদন ছাড়াই সাথে সাথে আপনার ওয়ালেটে যুক্ত হবে।','Submit with transfer reference and your 6-digit PIN — credited to your wallet immediately without admin approval.');box.append(note);
 internationalQuote();
}
function internationalQuote(){
 const bank=selectedInternationalBank,country=internationalCountries.find(c=>c.code===bank?.country);
 const rate=country?internationalRate(country):null;
 const minor=internationalPaisa($('international-transfer-form').elements.amount.value);
 const quote=$('international-quote');
 $('international-origin-label').textContent=(country?.flag||'')+' '+(country?.currency||'');
 $('international-origin-value').textContent=minor!==null?(minor/100).toLocaleString(en?'en-BD':'bn-BD',{minimumFractionDigits:2,maximumFractionDigits:2}):'—';
 const ratePaisa=internationalRatePaisa(rate);
 const converted=ratePaisa!==null&&minor!==null?Math.round(minor*ratePaisa/100):null;
 $('international-bdt-value').textContent=converted!==null&&Number.isSafeInteger(converted)?money(converted):'—';
 if(ratePaisa===null){quote.textContent=t('এই দেশের রেট অ্যাডমিন এখনো নির্ধারণ করেননি।','No exchange rate is configured for this country.');return}
 if(minor===null||minor<1){quote.textContent=t('সর্বনিম্ন যেকোনো পরিমাণ লিখে সাথে সাথে টাকা হিসাব দেখুন।','Enter any amount from the lowest unit to see your BDT credit.');return}
 const bdt=Math.round(minor*ratePaisa/100);
 quote.textContent=Number.isSafeInteger(bdt)?t('তাৎক্ষণিক ওয়ালেট ক্রেডিট: ','Instant wallet credit: ')+money(bdt)+' · '+(country?internationalRateLabel(country):'1 '+bank.currency+' = '+money(ratePaisa)):t('পরিমাণ সীমার বাইরে।','Amount exceeds limit.');
}
async function internationalRefresh(){
 try{
  const [bankData,rateData,history]=await Promise.all([api('wallet-international-banks'),api('wallet-bank-rates'),api('wallet-bank-history')]);
  internationalBanks=bankData.banks||[];internationalRates=rateData.rates||[];
  const grid=$('international-country-grid');grid.replaceChildren();
  for(const country of internationalCountries){
   const button=document.createElement('button');button.type='button';button.className='intl-country-card';button.dataset.country=country.code;
   const flag=document.createElement('span');flag.className='intl-country-flag';flag.setAttribute('aria-hidden','true');flag.textContent=country.flag;
   const label=document.createElement('span');label.className='intl-country-name';label.textContent=t(country.bn,country.name);
   const cur=document.createElement('small');cur.className='intl-country-rate';const paisa=internationalRatePaisa(internationalRate(country));if(paisa===null)cur.classList.add('is-unset');cur.textContent=internationalRateLabel(country);
   button.setAttribute('aria-label',label.textContent+' · '+cur.textContent);
   button.append(flag,label,cur);button.onclick=()=>internationalCountry(country.code);grid.append(button);
  }
  const list=$('international-transfer-history');list.replaceChildren();
  for(const receipt of history.receipts||[]){
   const row=document.createElement('div');row.className='intl-history-row';
   const img=document.createElement('img');img.src=resolveBankLogoSrc(receipt);img.alt=receipt.bank_name||'';img.width=28;img.height=28;
   const text=document.createElement('span');
   const stLabel=(receipt.status==='approved'||receipt.status==='settled'||receipt.status==='completed')?t('সম্পন্ন','Completed'):receipt.status;
   text.textContent=receipt.bank_name+' · '+receipt.currency+' '+(receipt.amount_minor/100).toFixed(2)+' → '+money(receipt.bdt_paisa)+' · '+stLabel+' · '+receipt.transfer_ref;
   row.append(img,text);list.append(row);
  }
 }catch{internationalStatus.textContent=t('ব্যাংকের তথ্য পাওয়া যাচ্ছে না। মাইগ্রেশন ও সংযোগ যাচাই করুন।','Bank data unavailable. Check migrations and connection.')}
}
$('dashboard-payment').onclick=()=>{if(!state||busy)return;switchView('payment')};
$('open-international-transfer').onclick=()=>{
 if(!state||busy)return;
 switchView('home');$('order').hidden=true;$('bill-pay-section').hidden=true;
 $('international-transfer-section').hidden=false;internationalReset();
 void internationalRefresh();$('international-transfer-section').scrollIntoView({block:'start',behavior:'smooth'});
};
$('international-back').onclick=internationalReset;
$('international-bank-back').onclick=()=>internationalCountry(selectedInternationalCountry);
$('international-close').onclick=()=>{$('international-transfer-section').hidden=true;internationalReset()};
$('international-transfer-form').elements.amount.addEventListener('input',internationalQuote);
$('international-transfer-form').onsubmit=async event=>{
 event.preventDefault();if(!selectedInternationalBank||!state||busy)return;
 const form=event.currentTarget,amountMinor=internationalPaisa(form.elements.amount.value);
 if(!amountMinor||amountMinor<1||amountMinor>1000000000){internationalStatus.textContent=t('পরিমাণ সঠিক নয়।','Invalid amount.');return}
 const transferRef=form.elements.reference.value.trim();
 if(transferRef&&!/^[A-Za-z0-9 .:_/-]{5,100}$/.test(transferRef)){internationalStatus.textContent=t('সঠিক ট্রান্সফার রেফারেন্স দিন (অথবা ফাঁকা রাখুন)।','Enter a valid transfer reference (or leave blank).');return}
 const intlCap=captchaStates.get(form);
 if(intlCap&&sitekey&&!intlCap.token){internationalStatus.textContent=t('নিচের নিরাপত্তা যাচাই সম্পন্ন করুন।','Complete the security check below.');return}
 if(!internationalNonce)internationalNonce=crypto.randomUUID();
 const submit=form.querySelector('button[type="submit"]');submit.disabled=true;
 try{
  const txOut=await confirmTxWithModal({summaryBn:(selectedInternationalBank.bank_name||'')+' · '+(amountMinor/100).toFixed(2),summaryEn:(selectedInternationalBank.bank_name||'')+' · '+(amountMinor/100).toFixed(2)},(intlPin,bioTok)=>api('wallet-bank-submit',{id:internationalNonce,bankId:selectedInternationalBank.id,amountMinor,transferRef,pin:intlPin,biometricToken:bioTok||undefined,turnstileToken:intlCap?.token||''}));if(!txOut.ok){submit.disabled=false;return}const result=txOut.result;
  internationalStatus.textContent=t('ব্যাংক ট্রান্সফার আবেদন জমা হয়েছে! অ্যাডমিন প্রকৃত অর্থপ্রাপ্তি যাচাই ও অনুমোদন করলেই ব্যালেন্সে টাকা যোগ হবে।','Bank transfer submitted! Balance will be credited after Admin verifies real bank funds.')+' · '+money(result.bdtPaisa);
  internationalNonce=null;form.reset();clearPinBoxes(form);clearBiometric('intl');await internationalRefresh();await refresh();if(typeof loadHistory==='function')void loadHistory(true);
 }catch(e){internationalStatus.textContent=e.code==='wrong_pin'||e.code==='wrong_password'?t('৬ সংখ্যার পিন সঠিক নয়।','Incorrect 6-digit PIN.'):e.code==='duplicate_reference'?t('এই রেফারেন্স আগে ব্যবহৃত হয়েছে।','This transfer reference was already used.'):t('লেনদেন নিশ্চিত হয়নি। রেফারেন্স ও ইতিহাস যাচাই করে আবার চেষ্টা করুন।','Submission not confirmed. Check reference and history before retrying.')}
 finally{if(intlCap)resetCaptcha(intlCap);submit.disabled=false}
};

// bKash-style 5-minute PIN Unlock handler (NO Turnstile)
let pinUnlockBusy=false;
$('pin-unlock-form').onsubmit=async e=>{
 e.preventDefault();
 if(pinUnlockBusy)return;
 const f=e.currentTarget,err=$('pin-lock-error'),btn=$('pin-unlock-submit');
 const rawPin=normalizePinInput(f.elements.pin.value).replace(/[^0-9]/g,'').slice(0,6);
 if(!/^[0-9]{6}$/.test(rawPin)){err.textContent=t('৬ সংখ্যার পিন দিন।','Enter your 6-digit PIN.');return;}
 pinUnlockBusy=true;err.textContent='';if(btn)btn.disabled=true;
 const upgradeOpen=!$('pin-upgrade-fields').hidden;
 const payload={pin:rawPin};
 if(upgradeOpen){
  const np=normalizePinInput(f.elements.newPin.value),cp=normalizePinInput(f.elements.confirmPin.value);
  if(!/^[0-9]{6}$/.test(np)){err.textContent=t('নতুন পিন ঠিক ৬ সংখ্যার শুধু নাম্বার হতে হবে।','New PIN must be exactly 6 numeric digits.');pinUnlockBusy=false;if(btn)btn.disabled=false;return}
  if(np!==cp){err.textContent=t('নতুন পিন দুটি মিলছে না।','New PINs do not match.');pinUnlockBusy=false;if(btn)btn.disabled=false;return}
  payload.newPin=np;payload.confirmPin=cp;
 }
 try{
  await api('wallet-pin-unlock',payload);
  f.reset();clearPinBoxes(f);hidePinLock();lastActivityAt=Date.now();
  if(state)void refresh();else await refresh();
 }catch(ex){
  err.textContent=ex.code==='wrong_pin'?t('ভুল পিন। আবার চেষ্টা করুন।','Incorrect PIN. Try again.'):ex.status===429?t('অনেকবার ভুল চেষ্টা হয়েছে। কিছুক্ষণ পরে চেষ্টা করুন।','Too many attempts. Try again later.'):t('আনলক করা যায়নি। আবার চেষ্টা করুন।','Could not unlock. Try again.');
  triggerPinShake(f);
  clearPinBoxes(f);
  setTimeout(()=>$('pin-unlock-input')?.focus(),30);
 }finally{pinUnlockBusy=false;if(btn)btn.disabled=false}
};
$('pin-lock-logout').onclick=async()=>{
 clearWalletTabState();
 try{await api('wallet-logout')}catch{}
 revision++;hide();msg('');
};

// Change PIN in User Profile (NO Turnstile)
$('pin-change-form').onsubmit=async e=>{
 e.preventDefault();
 const f=e.currentTarget,st=$('pin-change-status'),btn=$('pin-change-submit');
 st.textContent='';
 const currentPin=f.elements.currentPin.value;
 const newPin=normalizePinInput(f.elements.newPin.value);
 const confirmPin=normalizePinInput(f.elements.confirmPin.value);
 if(!currentPin){st.textContent=t('বর্তমান পিন লিখুন।','Enter your current PIN.');return}
 if(!/^[0-9]{6}$/.test(newPin)){st.textContent=t('নতুন পিন ঠিক ৬ সংখ্যার শুধু নাম্বার হতে হবে।','New PIN must be exactly 6 numeric digits.');return}
 if(newPin!==confirmPin){st.textContent=t('নতুন পিন দুটি মিলছে না।','New PINs do not match.');return}
 btn.disabled=true;
 try{
  await api('wallet-pin-change',{currentPin,newPin,confirmPin});
  f.reset();
  if(state)state.pinIsSixDigit=true;
  st.textContent=t('আপনার ৬ সংখ্যার পিন সফলভাবে পরিবর্তিত হয়েছে।','Your 6-digit PIN has been updated.');
 }catch(ex){
  st.textContent=ex.code==='wrong_pin'?t('বর্তমান পিন সঠিক নয়।','Current PIN is incorrect.'):ex.status===429?t('অনেকবার চেষ্টা হয়েছে। কিছুক্ষণ পরে চেষ্টা করুন।','Too many attempts. Try again later.'):t('পিন পরিবর্তন করা যায়নি।','Could not change PIN.');
 }finally{btn.disabled=false}
};

// Web/PWA Privacy Shield on PIN, password, registration & lock screens
initPrivacyShield({
 t,
 containers: ['#auth-view', '#pin-lock-overlay', '#pin-change-form', '.gp-sensitive'],
 isSensitiveActive: () => {
  const authVisible = $('auth-view') && !$('auth-view').hidden;
  const lockVisible = $('pin-lock-overlay') && !$('pin-lock-overlay').hidden;
  const pinFocused = document.activeElement?.getAttribute?.('type') === 'password';
  return Boolean(authVisible || lockVisible || pinFocused);
 },
});


// === Borderless 6-Slot Masked PIN Controller (Native Mobile Numeric Keyboard) ===
function renderPinSlots(root,digits){
 const single=root.querySelector('[data-pin-single-input]');
 const slots=root.querySelectorAll('[data-pin-slot]');
 const focused=Boolean(single&&document.activeElement===single);
 const revealed=Boolean(single&&single.type==='text');
 slots.forEach((slot,i)=>{
  const ch=digits[i]||'';
  slot.classList.toggle('is-filled',Boolean(ch));
  slot.classList.toggle('is-active',focused&&i===Math.min(digits.length,5)&&!ch);
  slot.classList.toggle('is-revealed',revealed&&Boolean(ch));
  const dot=slot.querySelector('.gp-pin-dot');
  if(revealed&&ch){
   if(slot.dataset.ch!==ch){slot.dataset.ch=ch;slot.textContent=ch;}
  }else if(slot.dataset.ch){
   delete slot.dataset.ch;
   slot.textContent='';
   const d=document.createElement('i');d.className='gp-pin-dot';slot.append(d);
  }else if(!dot){
   const d=document.createElement('i');d.className='gp-pin-dot';slot.append(d);
  }
 });
}
function triggerPinShake(scope){
 if(!scope)return;
 for(const shell of scope.querySelectorAll('[data-pin-slots-shell]')){
  shell.classList.remove('is-shake');
  void shell.offsetWidth;
  shell.classList.add('is-shake');
 }
}
function syncPinBoxes(root){
 const single=root.querySelector('[data-pin-single-input]');
 if(single){
  const clean=normalizePinInput(single.value).replace(/[^0-9]/g,'').slice(0,6);
  if(single.value!==clean)single.value=clean;
  renderPinSlots(root,clean);
  return clean;
 }
 return '';
}
function clearPinBoxes(scope){
 if(!scope)return;
 for(const root of scope.querySelectorAll('[data-pin-boxes-root]')){
  const single=root.querySelector('[data-pin-single-input]');
  if(single){single.value='';single.type='password';}
  const toggle=root.querySelector('[data-pin-boxes-toggle]');
  if(toggle){toggle.setAttribute('aria-pressed','false');const sp=toggle.querySelector('span');if(sp)sp.textContent=t('দেখুন','Show');}
  renderPinSlots(root,'');
 }
}
for(const root of document.querySelectorAll('[data-pin-boxes-root]')){
 const single=root.querySelector('[data-pin-single-input]');
 const toggle=root.querySelector('[data-pin-boxes-toggle]');
 const autoSubmit=root.dataset.pinAutosubmit==='1';
 if(single){
  renderPinSlots(root,'');
  single.addEventListener('focus',()=>renderPinSlots(root,syncPinBoxes(root)));
  single.addEventListener('blur',()=>renderPinSlots(root,syncPinBoxes(root)));
  single.addEventListener('input',()=>{
   const digits=syncPinBoxes(root);
   if(autoSubmit&&digits.length===6){
    const form=single.closest('form');
    if(form)form.requestSubmit();
   }
  });
  single.addEventListener('paste',e=>{
   e.preventDefault();
   const txt=normalizePinInput((e.clipboardData||window.clipboardData).getData('text')||'').replace(/[^0-9]/g,'').slice(0,6);
   single.value=txt;
   renderPinSlots(root,txt);
   if(autoSubmit&&txt.length===6){
    const form=single.closest('form');
    if(form)form.requestSubmit();
   }
  });
 }
 if(toggle&&single){
  toggle.addEventListener('click',()=>{
   const show=toggle.getAttribute('aria-pressed')!=='true';
   toggle.setAttribute('aria-pressed',String(show));
   single.type=show?'text':'password';
   const sp=toggle.querySelector('span');if(sp)sp.textContent=show?t('লুকান','Hide'):t('দেখুন','Show');
   renderPinSlots(root,syncPinBoxes(root));
   single.focus();
  });
 }
}


// === Send Money (MFS) & Cash Out: provider + recipient account type selection ===
let payoutType='personal';
const payoutTypeLabel=v=>v==='merchant'?t('মার্চেন্ট','Merchant'):v==='agent'?t('এজেন্ট','Agent'):t('পার্সোনাল','Personal');
function setupPayoutPanels(){
 const payout=['external','mfssend'].includes(kind);
 const panel=$('payout-provider-panel'),types=$('payout-type-panel');
 if(panel)panel.hidden=!payout;
 if(types)types.hidden=!payout;
 if(!payout)return;
 for(const c of document.querySelectorAll('[data-payout-pick]'))c.setAttribute('aria-pressed',String(c.dataset.payoutPick===$('provider').value));
 for(const c of document.querySelectorAll('[data-payout-type]'))c.setAttribute('aria-pressed',String(c.dataset.payoutType===payoutType));
 const wo=$('payout-wallet-option');if(wo)wo.hidden=kind!=='mfssend';
 const lbl=$('destination-label');
 if(lbl)lbl.textContent=t('প্রাপকের নাম্বার','Recipient number');
 const di=$('order')?.elements?.destination;
 if(di){const isNagad=$('provider').value==='nagad';di.maxLength=isNagad?16:12;di.placeholder=isNagad?t('01XXXXXXXXX বা ১৬ ডিজিটের নগদ ভার্চুয়াল নম্বর','01XXXXXXXXX or 16-digit Nagad virtual number'):'01XXXXXXXXX';}
}
for(const c of document.querySelectorAll('[data-payout-pick]'))c.addEventListener('click',()=>{
 if(!state||!['external','mfssend'].includes(kind))return;
 $('provider').value=c.dataset.payoutPick;providerChange();setupPayoutPanels();
});
for(const c of document.querySelectorAll('[data-payout-type]'))c.addEventListener('click',()=>{
 if(!state||!['external','mfssend'].includes(kind))return;
 payoutType=c.dataset.payoutType;setupPayoutPanels();updateOrderFeeBox();
});
$('payout-wallet-option')?.addEventListener('click',()=>{
 if(!state||busy)return;
 sendDirect=true;document.querySelector('[data-mode="internal"]').click();sendDirect=false;
});
function syncBalanceWarning(over){const w=$('order-balance-warning');if(w)w.hidden=!over;}
function showBalanceWarning(){syncBalanceWarning(true);msg('');$('order-balance-warning')?.scrollIntoView({block:'nearest',behavior:'smooth'});}

// === Live Fee Calculator (Send Money = 0% Free, Cash Out = 0.5% Fee) ===
function updateOrderFeeBox(){
 const box=$('order-fee-box');if(!box)return;
 if(kind==='internal'){
  box.hidden=false;box.className='tx-fee-box is-free';
  box.textContent=t('চার্জ: ৳০.০০ (০% ফ্রি) — প্রাপকের ওয়ালেটে সাথে সাথে যোগ হবে।','Fee: BDT 0.00 (0% free) — credited to recipient immediately.');
  return;
 }
 if(kind==='mfssend'){
  const val=$('order')?.elements?.amount?.value||'';
  const m=/^(\d+)(?:\.(\d{1,2}))?$/.exec(val.trim());
  const paisa=m?Number(m[1])*100+Number((m[2]||'').padEnd(2,'0')):0;
  const over=state&&paisa>state.balance;
  box.hidden=false;box.className='tx-fee-box is-free'+(over?' is-warning':'');box.replaceChildren();
  const a1=document.createElement('div');a1.className='tx-fee-row';a1.innerHTML='<span>'+t('সেন্ড মানি পরিমাণ','Send Money amount')+'</span><strong>'+money(paisa)+'</strong>';
  const a2=document.createElement('div');a2.className='tx-fee-row';a2.innerHTML='<span>'+t('চার্জ (০% ফ্রি)','Fee (0% free)')+' · '+payoutTypeLabel(payoutType)+'</span><strong>'+money(0)+'</strong>';
  const a3=document.createElement('div');a3.className='tx-fee-row is-total';a3.innerHTML='<span>'+t('মোট কর্তন','Total debit')+'</span><strong>'+money(paisa)+'</strong>';
  const a4=document.createElement('div');a4.className='tx-fee-row';a4.innerHTML='<span>'+t('বর্তমান ব্যালেন্স','Current balance')+'</span><strong>'+money(Number(state?.balance||0))+'</strong>';
  box.append(a1,a2,a3,a4);
  if(over){const w=document.createElement('small');w.style.display='block';w.style.marginTop='4px';w.textContent=t('আপনার ওয়ালেটে পর্যাপ্ত ব্যালেন্স নেই','Insufficient balance in your wallet');box.append(w)}
  syncBalanceWarning(!!over);
  return;
 }
 if(kind==='external'){
  const val=$('order')?.elements?.amount?.value||'';
  const m=/^(\d+)(?:\.(\d{1,2}))?$/.exec(val.trim());
  const paisa=m?Number(m[1])*100+Number((m[2]||'').padEnd(2,'0')):0;
  const fee=Math.round(paisa*5/1000);
  const total=paisa+fee;
  const over=state&&total>state.balance;
  box.hidden=false;
  box.className='tx-fee-box'+(over?' is-warning':'');
  box.replaceChildren();
  const r1=document.createElement('div');r1.className='tx-fee-row';r1.innerHTML='<span>'+t('ক্যাশ আউট পরিমাণ','Cash Out amount')+'</span><strong>'+money(paisa)+'</strong>';
  const r2=document.createElement('div');r2.className='tx-fee-row';r2.innerHTML='<span>'+t('ক্যাশ আউট চার্জ (০.৫%)','Cash Out fee (0.5%)')+'</span><strong>'+money(fee)+'</strong>';
  const r3=document.createElement('div');r3.className='tx-fee-row is-total';r3.innerHTML='<span>'+t('মোট কর্তন','Total debit')+'</span><strong>'+money(total)+'</strong>';
  const rcp=document.createElement('div');rcp.className='tx-fee-row tx-fee-recipient';
  const dest=String($('order')?.elements?.destination?.value||'').trim();
  rcp.textContent=t('প্রাপক / মাধ্যম: ','Recipient / provider: ')+(dest||'—')+(payoutType?' · '+payoutTypeLabel(payoutType):'');
  box.append(rcp,r1,r2,r3);
  syncBalanceWarning(!!over&&paisa>0);
  if(over){
   const w=document.createElement('small');w.style.display='block';w.style.marginTop='4px';
   w.textContent=t('আপনার ওয়ালেটে পর্যাপ্ত ব্যালেন্স নেই','Insufficient balance in your wallet')+' ('+t('বর্তমান ব্যালেন্স: ','Current balance: ')+money(state.balance)+')';
   box.append(w);
  }
  return;
 }
 box.hidden=true;box.textContent='';
}
$('order')?.elements?.amount?.addEventListener('input',updateOrderFeeBox);


// Unified transaction PIN / biometric confirmation modal (server still verifies PIN or token).
async function confirmTxWithModal(opts,send){
 let col=await collectTxAuth({...opts,uid:state?.id,passkeyCount:Number(state?.passkeyCount||0)});
 while(col){
  try{return {ok:true,result:await send(col.pin,col.biometricToken)};}
  catch(e){
   if(e&&(e.code==='wrong_pin'||e.code==='wrong_password')&&col.auth.mode==='pin'){
    const again=await col.auth.wrongPin();
    col=again?{auth:again,pin:again.mode==='pin'?again.pin:'',biometricToken:again.mode==='biometric'?again.biometricToken:''}:null;
    continue;
   }
   throw e;
  }
 }
 return {ok:false,cancelled:true};
}

// === Biometric / Fingerprint Confirmation & PIN Lock Unlock (with 6-box PIN always as fallback) ===
const biometricTokens=new Map();
function clearBiometric(slot){
 biometricTokens.delete(slot);
 const btn=$(slot+'-biometric-btn');
 if(btn){
  btn.classList.remove('is-verified');
  const sp=btn.querySelector('span');
  if(sp)sp.textContent=t('ফিঙ্গারপ্রিন্ট দিয়ে নিশ্চিত করুন','Confirm with Fingerprint');
 }
}
function updateBiometricButtons(countOverride){
 const count=countOverride!==undefined?countOverride:Number(state?.passkeyCount||0);
 const devOn=isDeviceBioEnabled();
 const active=platformBioSupported&&count>0&&devOn;
 const badge=$('passkey-status-badge');
 if(badge){
  if(!platformBioSupported){
   badge.className='profile-bio-badge is-inactive';
   badge.textContent=t('সমর্থিত নয়','Not supported');
  }else{
   badge.className='profile-bio-badge '+(active?'is-active':'is-inactive');
   badge.textContent=active?t('চালু আছে','Active'):t('বন্ধ আছে','Off');
  }
 }
 const sw=$('bio-unlock-switch');
 if(sw){
  sw.disabled=!platformBioSupported;
  sw.setAttribute('aria-checked',String(active));
 }
 const hint=$('passkey-device-hint');
 if(hint)hint.hidden=platformBioSupported;
 for(const id of ['order-biometric-btn','intl-biometric-btn','bill-biometric-btn']){
  const btn=$(id);if(btn)btn.hidden=!active;
 }
}
if($('bio-unlock-switch')){
 $('bio-unlock-switch').onclick=()=>{
  if(!platformBioSupported)return;
  const st=$('bio-toggle-status');
  const count=Number(state?.passkeyCount||0);
  const currentlyOn=count>0&&isDeviceBioEnabled();
  if(currentlyOn){
   setDeviceBioEnabled(false);
   updateBiometricButtons(count);
   if(st)st.textContent=t('এই ডিভাইসে ফিঙ্গারপ্রিন্ট আনলক বন্ধ করা হয়েছে। পিন দিয়ে আনলক করুন।','Fingerprint unlock turned off on this device. Use your PIN to unlock.');
   return;
  }
  if(count>0){
   setDeviceBioEnabled(true);
   updateBiometricButtons(count);
   if(st)st.textContent=t('এই ডিভাইসে ফিঙ্গারপ্রিন্ট আনলক চালু হয়েছে।','Fingerprint unlock enabled on this device.');
   return;
  }
  const pf=$('passkey-form');
  if(pf){pf.hidden=false;$('wallet-password-10')?.focus();}
  if(st)st.textContent=t('চালু করতে নিচে আপনার বর্তমান ৬ সংখ্যার পিন দিয়ে নিশ্চিত করুন।','Enter your current 6-digit PIN below to enable.');
 };
}
async function runBiometricTx(slot){
 const btn=$(slot+'-biometric-btn');if(!btn||busy)return;
 btn.disabled=true;
 try{
  const {options}=await api('wallet-passkey-tx-options');
  const response=await withBiometricPrompt(()=>startAuthentication({optionsJSON:options}));
  const res=await api('wallet-passkey-tx-verify',{response});
  biometricTokens.set(slot,res.biometricToken);
  btn.classList.add('is-verified');
  const sp=btn.querySelector('span');
  if(sp)sp.textContent=t('ফিঙ্গারপ্রিন্ট যাচাই সম্পন্ন ✓','Fingerprint verified ✓');
 }catch{
  clearBiometric(slot);
  msg(t('ফিঙ্গারপ্রিন্ট যাচাই হয়নি — আপনার ৬ সংখ্যার পিন দিয়ে এগিয়ে যান।','Fingerprint unavailable — continue with your 6-digit PIN.'));
 }finally{btn.disabled=false}
}
for(const slot of ['order','intl','bill']){
 const btn=$(slot+'-biometric-btn');
 if(btn)btn.onclick=()=>void runBiometricTx(slot);
}
if($('pin-lock-biometric-btn')){
 $('pin-lock-biometric-btn').onclick=()=>void runPinLockBiometric({silentOnGestureBlock:false});
}
// Update biometric badge on profile load & state refresh
const _origPasskeySubmit=$('passkey-form')?.onsubmit;
if($('open-loan-tile')){
 $('open-loan-tile').onclick=async()=>{
  if(!state||busy)return;
  try{
   const d=await api('wallet-loan-eligibility');
   msg(d.eligible?t('আপনার ঋণযোগ্য সীমা: ','Your eligible loan limit: ')+money(d.limit):t('ঋণের জন্য কমপক্ষে ৩টি সম্পন্ন লেনদেন এবং ৳১০,০০০ লেনদেন ভলিউম প্রয়োজন।','Loans require at least 3 completed transactions and BDT 10,000 volume.'));
  }catch{msg(t('ঋণের তথ্য লোড হয়নি।','Could not load loan info.'))}
 };
}


// Offers tab: seamless 3-second offer banner slider (7 promo banners + admin banners, max 10).
let gpOffersMounted=false;
async function mountOffersSlider(){
 const host=$('offers-promo-slider');if(!host)return;
 try{
  const m=await import('./offer-slider.js');
  if(!gpOffersMounted){m.mountOfferSlider(host,m.GP_OFFERS);gpOffersMounted=true;}
  void m.syncLiveHomeBanners(host);
 }catch{}
}
if($('offers-banner-host')){$('offers-banner-host').hidden=true;}


// === MFS Logo Grid Picker (bKash, Nagad, Rocket, Upay in exact order) ===
const mfsLabels={bkash:t('বিকাশ','bKash'),nagad:t('নগদ','Nagad'),rocket:t('রকেট','Rocket'),upay:t('উপায়','Upay')};
for(const card of document.querySelectorAll('[data-mfs-pick]')){
 card.addEventListener('click',()=>{
  if(!state||kind!=='deposit')return;
  const code=card.dataset.mfsPick;
  for(const c of document.querySelectorAll('[data-mfs-pick]'))c.setAttribute('aria-pressed',String(c===card));
  const ch=state.providers.find(x=>x.provider===code&&x.destination&&x.enabled!==false);
  const notice=$('mfs-empty-notice');
  const form=$('order');
  const subBtn=form.querySelector('[type=submit]');
  if(!ch){
   $('deposit-box').hidden=true;
   if(notice){
    notice.hidden=false;
    notice.textContent=code==='upay'
     ?t('উপায় নাম্বার বর্তমানে যুক্ত করা হয়নি।','Upay number is not configured yet.')
     :t((mfsLabels[code]||code)+' নাম্বার বর্তমানে যুক্ত করা হয়নি।',(mfsLabels[code]||code)+' number is not configured yet.');
   }
   if(subBtn)subBtn.disabled=true;
   return;
  }
  if(notice)notice.hidden=true;
  if(![...$('provider').options].some(o=>o.value===code)){
   $('provider').append(new Option((names[code]||code)+' · '+(ch.account_type==='agent'?'Agent':'Personal'),code));
  }
  $('provider').value=code;
  providerChange();
  $('deposit-box').hidden=false;
  if(subBtn){
   const cap=captchaStates.get(form);
   subBtn.disabled=!!(cap&&sitekey&&!cap.token);
  }
 });
}
if($('open-bank-from-deposit')){
 $('open-bank-from-deposit').addEventListener('click',()=>{
  $('order').hidden=true;
  $('open-international-transfer')?.click();
 });
}

// === Full Terms & Conditions Modal ===
const termsDialog=$('gp-terms-dialog');
for(const btn of document.querySelectorAll('[data-open-terms]')){
 btn.addEventListener('click',()=>{if(termsDialog&&!termsDialog.open)termsDialog.showModal();});
}
if($('gp-terms-close'))$('gp-terms-close').onclick=()=>termsDialog?.close();
if($('gp-terms-ok'))$('gp-terms-ok').onclick=()=>termsDialog?.close();

// === Wallet Support Ticket + 5-Second Countdown + Auto Gemini AI Live Chat ===
const supDialog=$('wallet-support-dialog');
const supThread=$('wallet-support-thread');
const supCountdown=$('wallet-support-countdown');
const supStatus=$('wallet-support-status');
const supForm=$('wallet-support-form');
const supInput=$('wallet-support-input');
const supSendBtn=$('wallet-support-send');
let activeSupportTicketId=null;
let supCountdownTimer=null;
let supCountdownResolve=null;
let supBusy=false;
let supPolling=false;
let supPendingFirstResponse=false;
const bnDigits=n=>String(n).replace(/[0-9]/g,d=>'০১২৩৪৫৬৭৮৯'[Number(d)]);

function stopSupportCountdown(){
 if(supCountdownTimer){clearInterval(supCountdownTimer);supCountdownTimer=null;}
 if(supCountdownResolve){const done=supCountdownResolve;supCountdownResolve=null;done();}
 if(supCountdown){supCountdown.classList.remove('is-typing');supCountdown.hidden=true;supCountdown.textContent='';}
}
function showSupportTyping(){
 if(!supCountdown)return;
 supCountdown.classList.add('is-typing');
 supCountdown.hidden=false;
 supCountdown.textContent=t('সাপোর্ট প্রতিনিধি লিখছেন','Support agent is typing');
}

function renderSupportMessages(messages, adminActive){
 if(!supThread)return;
 supThread.replaceChildren();
 if(supStatus){
  supStatus.textContent=adminActive
   ?t('লাইভ অ্যাডমিন যুক্ত আছেন','Live Admin is active on this ticket')
   :t('তাৎক্ষণিক সহায়তা · ৫ সেকেন্ডে অটো সাপোর্ট যুক্ত হবে','Instant help · Auto-connects in 5 seconds');
 }
 if(!messages||!messages.length){
  const empty=document.createElement('div');
  empty.className='gp-sup-msg gp-sup-msg-ai';
  empty.textContent=t('Global Pay লাইভ সাপোর্টে স্বাগতম। আপনার প্রশ্ন বা সমস্যাটি লিখুন। প্রথম উত্তরে আপনাকে অভিবাদন জানানো হবে।','Welcome to Global Pay Live Support. Write your question or issue and receive a greeting with the first reply.');
  supThread.append(empty);
  return;
 }
 for(const m of messages){
  const div=document.createElement('div');
  div.className='gp-sup-msg gp-sup-msg-'+(m.sender==='user'?'user':m.sender==='admin'?'admin':'ai');
  const meta=document.createElement('span');
  meta.className='gp-sup-msg-meta';
  meta.textContent=m.sender==='user'?t('আপনি','You'):m.sender==='admin'?t('অ্যাডমিন','Admin'):t('Global Pay সাপোর্ট','Global Pay Support');
  div.append(meta,document.createTextNode(m.body));
  supThread.append(div);
 }
 supThread.scrollTop=supThread.scrollHeight;
}

async function loadSupportTicket(){
 try{
  const res=await api('wallet-support-list',{ticketId:activeSupportTicketId||undefined});
  activeSupportTicketId=res.activeTicket?.id||null;
  renderSupportMessages(res.messages||[],!!res.adminActive);
  return res;
 }catch{
  if(!supBusy)renderSupportMessages([],false);
  return null;
 }
}
async function pollSupportTicket(){
 if(supPolling||supBusy||!supDialog?.open||!activeSupportTicketId||document.hidden)return;
 supPolling=true;
 try{
  const res=await loadSupportTicket();
  const messages=res?.messages||[];
  const last=messages[messages.length-1];
  // Resume Gemini for unanswered user messages after an admin has handed back the ticket.
  if(last?.sender==='user'&&!res.adminActive&&res.activeTicket?.status==='open'&&!supPendingFirstResponse){
   showSupportTyping();
   const aiRes=await api('wallet-support-ai-reply',{ticketId:activeSupportTicketId});
   stopSupportCountdown();
   if(Array.isArray(aiRes.messages))renderSupportMessages(aiRes.messages,aiRes.reason==='admin_active');
  }
 }catch{stopSupportCountdown()}
 finally{supPolling=false}
}

if($('open-wallet-support')){
 $('open-wallet-support').onclick=()=>{
  if(!supDialog)return;
  stopSupportCountdown();
  if(!supDialog.open)supDialog.showModal();
  void loadSupportTicket();
  setTimeout(()=>supInput?.focus(),50);
 };
}
if($('open-wallet-support-tile'))$('open-wallet-support-tile').onclick=()=>$('open-wallet-support')?.click();
if($('open-wallet-support-nav'))$('open-wallet-support-nav').onclick=()=>$('open-wallet-support')?.click();
if($('wallet-support-close')){
 $('wallet-support-close').onclick=()=>{stopSupportCountdown();supDialog?.close();};
}
if($('wallet-support-end')){
 $('wallet-support-end').onclick=async()=>{
  if(!activeSupportTicketId)return;
  const button=$('wallet-support-end');button.disabled=true;
  try{
   await api('wallet-support-close',{ticketId:activeSupportTicketId});
   activeSupportTicketId=null;stopSupportCountdown();
   supDialog?.close();
   if(supThread)supThread.replaceChildren();
   msg(t('চ্যাট শেষ হয়েছে। নতুন চ্যাট শুরু করলে নতুন করে সাপোর্ট পাবেন।','Chat ended. Open Live Support to start a new conversation.'));
  }catch{
   if(supStatus)supStatus.textContent=t('চ্যাট শেষ করা যায়নি। আবার চেষ্টা করুন।','Could not end chat. Please try again.');
  }finally{button.disabled=false}
 };
}
supDialog?.addEventListener('close',stopSupportCountdown);
setInterval(()=>{void pollSupportTicket()},4000);
if(supForm){
 supForm.onsubmit=async e=>{
  e.preventDefault();
  if(supBusy||!supInput)return;
  const text=supInput.value.trim();
  if(!text)return;
  supBusy=true;
  if(supSendBtn)supSendBtn.disabled=true;
  stopSupportCountdown();
  try{
   const sent=await api('wallet-support-send',{ticketId:activeSupportTicketId||undefined,message:text});
   activeSupportTicketId=sent.ticket?.id||activeSupportTicketId;
   supInput.value='';
   await loadSupportTicket();
   if(!sent.adminActive&&activeSupportTicketId){
    let sec=Number(sent.countdownSeconds||0);
    supPendingFirstResponse=sec>0;
    const updateCd=()=>{
     if(!supCountdown)return;
     supCountdown.hidden=false;
     supCountdown.textContent=t('অ্যাডমিন সংযুক্ত হচ্ছেন... '+bnDigits(sec)+' সেকেন্ড','Connecting support... '+sec+'s');
    };
    if(sec>0){
     updateCd();
     await new Promise(resolve=>{
      supCountdownResolve=resolve;
      supCountdownTimer=setInterval(()=>{
       sec--;
       if(sec<=0){clearInterval(supCountdownTimer);supCountdownTimer=null;supCountdownResolve=null;resolve();}
       else updateCd();
      },1000);
     });
    }
    supPendingFirstResponse=false;
    showSupportTyping();
    const aiRes=await api('wallet-support-ai-reply',{ticketId:activeSupportTicketId});
    stopSupportCountdown();
    if(Array.isArray(aiRes.messages)){
     renderSupportMessages(aiRes.messages,aiRes.reason==='admin_active');
    }
   }
  }catch{
   stopSupportCountdown();
   if(supCountdown){
    supCountdown.hidden=false;
    supCountdown.textContent=t('মেসেজ পাঠানো যায়নি। আবার চেষ্টা করুন।','Could not send message. Please try again.');
   }
  }finally{
   supPendingFirstResponse=false;
   supBusy=false;
   if(supSendBtn)supSendBtn.disabled=false;
   supInput?.focus();
  }
 };
}

wireLockKeypad();

wireWalletRejectNotices();
