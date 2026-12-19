import { walletImage } from "./wallet-image.js";
import { BANK_COUNTRIES, BANK_CURRENCIES, BANK_LOGOS, matchBankLogoKey, bankLogoSvgDataUri, resolveBankLogoSrc } from "./bank-logos.js";
export function createLedgerAdmin({api,t,isActive}){
 const $=id=>document.getElementById(id);
 const note=s=>$('ledger-status').textContent=s;
 const el=(tag,text)=>{const n=document.createElement(tag);n.textContent=text;return n};
 let rev=0,tail,working=false,configured=false;
 const providerNames={bkash:'bKash',nagad:'Nagad',rocket:'Rocket'};
 const providerIcons={bkash:'/images/bkash.svg',nagad:'/images/nagad.png',rocket:'/images/rocket.svg'};
 const addProviderIcon=(container,provider)=>{const path=providerIcons[provider];if(!path)return;const img=document.createElement('img');img.src=path;img.alt=providerNames[provider]||provider;img.width=32;img.height=32;img.loading='lazy';img.style.cssText='width:32px;height:32px;object-fit:contain;vertical-align:middle;margin-right:8px';img.onerror=()=>img.remove();container.prepend(img)};
 const names={deposit:t('জমা','Deposit'),internal:t('ওয়ালেট ট্রান্সফার','Wallet transfer'),external:t('বাহ্যিক পেমেন্ট','External payment'),recharge:t('রিচার্জ','Recharge')};
 const labels={pending:t('অপেক্ষমাণ','Pending'),processing:t('প্রক্রিয়াধীন','Processing'),completed:t('সম্পন্ন','Completed'),rejected:t('বাতিল','Rejected'),refunded:t('ফেরত','Refunded')};
 const actions={approve:t('প্রকৃত জমা যাচাই ও অনুমোদন','Verify actual deposit & approve'),reject:t('জমা বাতিল','Reject deposit'),claim:t('সেটেলমেন্ট শুরু (একবার)','Claim settlement (once)'),settle:t('প্রকৃত সেটেলমেন্ট নিশ্চিত','Confirm actual settlement'),refund:t('টাকা যায়নি যাচাই করে ফেরত','Verify no payout & refund')};
 function lock(){rev++;bannerRev++;$('banner-admin-list').replaceChildren();$('banner-admin-form').reset();$('banner-admin-status').textContent='';configured=false;$('ledger-channel-form').reset();$('ledger-channel-form').hidden=true;for(const k of ['ledger-channels','ledger-orders','ledger-audit'])$(k).replaceChildren();note('')}
 async function load(before,quiet=false){
  if(working||!isActive())return;
  const n=++rev;
  try{
   const data=await api('ledger-list',{before});if(n!==rev||!isActive())return;
   configured=true;$('ledger-channel-form').hidden=false;
   if(!quiet)note('');
   const sumHost=$('ledger-live-summary');
   if(sumHost&&data.summary){
    const s=data.summary,fmt=v=>'৳'+(Number(v||0)/100).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
    sumHost.replaceChildren();
    const cards=[
     [t('মোট ডিপোজিট (D1)','Total Deposits'),fmt(s.totalDeposits)],
     [t('মোট উইথড্র','Total Withdrawals'),fmt(s.totalWithdrawals)],
     [t('৫% ক্যাশ আউট ফি','5% Cash Out Fees'),fmt(s.totalFees)],
     [t('সকল ইউজারের ব্যালেন্স','Verified Balances'),fmt(s.totalUserBalances)],
     [t('অপেক্ষমাণ ডিপোজিট','Pending Deposits'),String(s.pendingDeposits)+' · '+t('ব্যাংক: ','Bank: ')+String(s.pendingBankReceipts)],
    ];
    for(const [k,v] of cards){const c=document.createElement('div');c.className='sum-card';c.append(el('small',k),el('strong',v));sumHost.append(c);}
   }
   $('ledger-channels').replaceChildren(...data.providers.map(p=>{
    const visible=!!p.enabled&&['personal','agent'].includes(p.account_type),row=el('article','');row.className='channel-row';
    row.append(el('strong',(providerNames[p.provider]||p.provider)+' · '+p.destination),
      el('small',visible?t('গ্রাহকের অ্যাড মানিতে প্রকাশিত','Published in customer Add Money'):t('গ্রাহকের অ্যাড মানিতে দৃশ্যমান নয়','Not visible in customer Add Money')),
      el('small',p.account_type==='agent'?'Agent · Cash Out':p.account_type==='personal'?'Personal · Send Money':t('ধরন নির্ধারিত নয়','Account type not set')));
    addProviderIcon(row,p.provider);
    const acts=document.createElement('div');acts.className='admin-card-actions';
    const copy=el('button',t('নম্বর কপি','Copy number'));copy.type='button';copy.onclick=async()=>{try{await navigator.clipboard.writeText(p.destination);note(t('নম্বর কপি হয়েছে।','Number copied.'))}catch{note(t('কপি করা যায়নি।','Could not copy.'))}};
    const del=el('button',t('মুছুন','Delete'));del.type='button';del.className='btn-danger-delete';
    del.onclick=async()=>{
     if(!confirm(t((providerNames[p.provider]||p.provider)+' ('+p.destination+') নম্বরটি মুছে ফেলবেন? এরপর নতুন নম্বর দিতে পারবেন।','Delete '+(providerNames[p.provider]||p.provider)+' ('+p.destination+')? You can add a new number right after.')))return;
     del.disabled=true;
     try{await api('ledger-channel-delete',{provider:p.provider});$('ledger-channel-feedback').textContent=t('নম্বরটি মুছে ফেলা হয়েছে। এখন নতুন নম্বর দিন।','Number deleted. You can add a new number now.');await load(undefined,true);}
     catch{$('ledger-channel-feedback').textContent=t('মুছে ফেলা যায়নি।','Delete failed.');del.disabled=false;}
    };
    acts.append(copy,del);
    const edit=el('button',t('সম্পাদনা','Edit'));edit.type='button';edit.onclick=()=>{const f=$('ledger-channel-form').elements;f.provider.value=p.provider;f.destination.value=p.destination;f.accountType.value=p.account_type==='unclassified'?'':p.account_type;f.enabled.checked=!!p.enabled;f.accountType.focus()};
    acts.append(edit);row.append(acts);return row;
   }));
   if(!data.providers.length)$('ledger-channels').textContent=t('এখনো কোনো নম্বর সংরক্ষিত নেই।','No recipient number has been saved.');

   tail=data.orders.at(-1)?.seq;$('ledger-older').hidden=data.orders.length<50;
   $('ledger-orders').replaceChildren();
   for(const row of data.orders){
    const card=el('article','');card.append(el('strong',(names[row.kind]||row.kind)+' · ৳'+(row.amount/100).toFixed(2)+' · '+labels[row.status]));
    addProviderIcon(card,row.provider);
    for(const line of ['#'+row.seq+' · '+row.id,row.provider+' · '+row.destination+(row.destination_type?' · '+row.destination_type:''),row.uid,row.review_ref||'',row.kind==='deposit'?row.sender+' · '+row.trx:row.plan])if(line)card.append(el('p',line));
    const options=row.kind==='deposit'&&row.status==='pending'?['approve','reject']:['external','recharge'].includes(row.kind)&&row.status==='pending'?['claim','refund']:row.status==='processing'?['settle','refund']:[];
    for(const action of options){
      const btn=el('button',actions[action]);btn.type='button';
      btn.onclick=async()=>{
       if(working||!isActive())return;
       const reference=prompt(action==='approve'?t('প্রদানকারীর রেকর্ডে যাচাই করা জমার ট্রানজেকশন আইডি','Deposit transaction ID verified in provider record'):action==='settle'?t('প্রকৃত প্রদানকারীর ট্রানজেকশন নম্বর','Actual provider settlement reference'):t('যাচাই রেফারেন্স বা নোট (ইংরেজি অক্ষর/সংখ্যা)','Verification reference or note (Latin letters/numbers)'));
       if(!reference)return;
       const amount=prompt(t('যাচাই করা সঠিক টাকার পরিমাণ লিখুন','Enter the exact verified BDT amount'));
       if(!amount||!/^\d+(\.\d{1,2})?$/.test(amount))return;
       const [whole,fraction='']=amount.split('.');
       const poisha=Number(whole)*100+Number(fraction.padEnd(2,'0'));
       if(poisha!==row.amount){note(t('পরিমাণ মেলেনি।','Amount mismatch.'));return}
       if(!confirm(actions[action]+' · '+row.destination+' · ৳'+amount+(action==='claim'?'\n'+t('শুধু সফল ক্লেইমের পর বাহ্যিক পেমেন্ট দিন। পুনরায় পাঠাবেন না।','Only after a successful claim, initiate payout. Never send twice.'):'')))return;
       working=true;for(const b of card.querySelectorAll('button'))b.disabled=true;
       try{await api('ledger-action',{id:row.id,decision:action,reference,amount:poisha,confirmed:true});note(t('রেকর্ড সংরক্ষিত।','Record saved.'))}catch(e){note(t('পরিবর্তন হয়নি বা ফল অনিশ্চিত। আবার পাঠাবেন না; তালিকা যাচাই করুন।','Change failed or outcome uncertain. Do not resend; check the queue.'))}finally{working=false;await load(undefined,true)}
      };card.append(btn);
    }
    $('ledger-orders').append(card);
   }
   if(!data.orders.length)$('ledger-orders').textContent=t('কোনো অনুরোধ নেই।','No orders.');
   $('ledger-audit').replaceChildren(...data.audit.map(r=>el('p',r.seq+' · '+r.action+' · '+r.target+' · '+new Date(r.created).toLocaleString())));
  }catch(e){if(n!==rev||!isActive())return;lock();note(e===503?t('ওয়ালেট লেজার চালু নেই বা মাইগ্রেশন বাকি।','Ledger disabled or migration pending.'):t('ওয়ালেট তালিকা পাওয়া যায়নি।','Could not load wallet queue.'))}
 }
 let bannerRev=0,bannerWorking=false;
 async function loadBanners(){
  const n=++bannerRev;
  try{const data=await api('ledger-banners');if(!isActive()||n!==bannerRev)return;
   const container=$('banner-admin-list');container.replaceChildren();
   for(const banner of data.banners){
    const card=el('article',''),image=document.createElement('img');image.src=banner.image;image.alt=banner.title;image.loading='lazy';
    const remove=el('button',t('সরান','Remove'));remove.type='button';remove.onclick=async()=>{if(bannerWorking||!isActive()||!confirm(t('ব্যানার সরাবেন?','Remove banner?')))return;bannerWorking=true;try{await api('ledger-banner-delete',{slot:banner.slot});await loadBanners()}catch{$('banner-admin-status').textContent=t('পরিবর্তন হয়নি।','Change failed.')}finally{bannerWorking=false}};
    card.append(el('strong',banner.slot+' · '+banner.title),image,remove);container.append(card)
   }
  }catch{$('banner-admin-status').textContent=t('ব্যানার পাওয়া যায়নি। মাইগ্রেশন যাচাই করুন।','Banners unavailable. Check migrations.')}
 }
 $('banner-admin').addEventListener('toggle',()=>{if($('banner-admin').open&&isActive())void loadBanners()});
 $('banner-admin-form').onsubmit=async e=>{
  e.preventDefault();if(bannerWorking||!isActive())return;bannerWorking=true;const form=e.currentTarget,submit=form.querySelector('button');submit.disabled=true;
  try{const f=form.elements,image=await walletImage(f.image.files[0],960,480,180000);if(!isActive())return;
   await api('ledger-banner-save',{slot:Number(f.slot.value),title:f.title.value,image});form.reset();$('banner-admin-status').textContent=t('ব্যানার সংরক্ষিত।','Banner saved.');await loadBanners()
  }catch{$('banner-admin-status').textContent=t('ছবি সংরক্ষণ হয়নি। ফরম্যাট ও সংযোগ যাচাই করুন।','Image not saved. Check format and connection.')}
  finally{bannerWorking=false;submit.disabled=false}
 };
 const bankForm=$('international-bank-form'),bankStatus=$('international-bank-status'),bankList=$('international-bank-list');
 const bankCurrencies=BANK_CURRENCIES;
 const countryMeta=Object.fromEntries(BANK_COUNTRIES.map(c=>[c.code,[c.flag,c.currency,c.ibanRequired]]));
 let logoManuallyChosen=false,editingBankForQuickLogo=null;
 const pickerDialog=$('bank-logo-picker-dialog'),pickerGrid=$('bank-logo-grid'),pickerSearch=$('bank-logo-search'),pickerCats=$('bank-logo-cats'),pickerStatus=$('bank-logo-picker-status'),pickerFile=$('bank-logo-file-input');
 let pickerCat='all';

 function currentFormLogoSrc(){
  const x=bankForm.elements;
  return resolveBankLogoSrc({
   bank_name:x.bankName.value,
   logo_key:x.logoKey.value,
   logo_data:x.logoData.value,
   logo_url:x.logoUrl.value,
  });
 }

 function bankGuidance(){
  const x=bankForm.elements,m=countryMeta[x.country.value]||['🏦','BDT',false],box=$('bank-logo-preview');
  box.replaceChildren();
  const isBD=x.country.value==='BD';
  $('bank-country-guidance').textContent=m[0]+' '+m[1]+' · '+(isBD
   ? t('বাংলাদেশ ব্যাংক: সেভিংস/কারেন্ট ধরন, অ্যাকাউন্ট নম্বর ও রাউটিং নম্বর দিন। SWIFT ঐচ্ছিক।','Bangladesh bank: enter Savings/Current type, account number & routing number. SWIFT is optional.')
   : m[2]
    ? t('IBAN সাধারণত প্রয়োজন; রাউটিং/SWIFT ও পাঠানোর নিয়ম দিন।','IBAN is normally required; add routing/SWIFT and transfer rules.')
    : t('অ্যাকাউন্ট নম্বর, প্রাপকের নাম, রাউটিং/SWIFT ও পাঠানোর নিয়ম দিন।','Enter account number, beneficiary, routing/SWIFT and transfer rules.'));
  if(!logoManuallyChosen && !x.logoData.value){
   x.logoKey.value=matchBankLogoKey(x.bankName.value);
  }
  const logoBtn=document.createElement('button');
  logoBtn.type='button';logoBtn.className='bank-logo-btn';logoBtn.id='bank-form-logo-btn';
  logoBtn.title=t('লোগো পরিবর্তন বা আপলোড করতে ক্লিক করুন','Click to change or upload bank logo');
  const img=document.createElement('img');img.src=currentFormLogoSrc();img.alt=t('ব্যাংক লোগো','Bank logo');
  const tag=document.createElement('span');tag.className='logo-edit-tag';tag.textContent=t('বদলান','Change');
  logoBtn.append(img,tag);
  logoBtn.onclick=()=>openLogoPicker(null);

  const meta=document.createElement('div');meta.className='bank-preview-meta';
  const title=el('strong',x.bankName.value.trim()||t('ব্যাংকের নাম লিখুন (লোগো অটো-সেট হবে)','Enter bank name (auto logo)'));
  const pill=el('span',x.accountType.value==='current'?t('কারেন্ট','Current'):t('সেভিংস','Savings'));
  pill.className='bank-type-pill';
  title.append(pill);
  const sub=el('small',(x.accountNumber.value.trim()||'—')+(x.routingNumber.value.trim()?' · Routing: '+x.routingNumber.value.trim():'')+' · '+t('লোগোতে ক্লিক করে পরিবর্তন বা আপলোড করুন','Click logo on left to change or upload'));
  meta.append(title,sub);
  box.append(logoBtn,meta);
 }

 function renderLogoPickerGrid(){
  const q=(pickerSearch.value||'').trim().toLowerCase();
  const currentKey=editingBankForQuickLogo?(editingBankForQuickLogo.logo_key||matchBankLogoKey(editingBankForQuickLogo.bank_name)):bankForm.elements.logoKey.value;
  pickerGrid.replaceChildren();
  const items=BANK_LOGOS.filter(item=>{
   if(pickerCat!=='all'&&item.cat!==pickerCat)return false;
   if(!q)return true;
   return item.name.toLowerCase().includes(q)||item.bn.toLowerCase().includes(q)||item.key.includes(q)||item.aliases.some(a=>a.includes(q));
  });
  for(const item of items){
   const btn=document.createElement('button');btn.type='button';btn.className='bank-logo-option'+(currentKey===item.key?' is-selected':'');
   btn.dataset.logoKey=item.key;
   const img=document.createElement('img');img.src=bankLogoSvgDataUri(item.key);img.alt=item.name;
   const label=el('span',document.documentElement.lang==='en'?item.name:item.bn+' ('+item.abbr+')');
   btn.append(img,label);
   btn.onclick=()=>void applyPickedLogo({logoKey:item.key,logoData:''});
   pickerGrid.append(btn);
  }
 }

 function openLogoPicker(bankRecord){
  editingBankForQuickLogo=bankRecord||null;
  pickerStatus.textContent='';
  pickerSearch.value='';
  renderLogoPickerGrid();
  if(typeof pickerDialog.showModal==='function'){if(!pickerDialog.open)pickerDialog.showModal();}
  else pickerDialog.setAttribute('open','');
 }

 function closeLogoPicker(){
  editingBankForQuickLogo=null;
  if(typeof pickerDialog.close==='function'){if(pickerDialog.open)pickerDialog.close();}
  else pickerDialog.removeAttribute('open');
 }

 async function applyPickedLogo({logoKey,logoData,auto=false}){
  if(editingBankForQuickLogo){
   const b=editingBankForQuickLogo;
   const nextKey=auto?matchBankLogoKey(b.bank_name):(logoKey||b.logo_key||matchBankLogoKey(b.bank_name));
   pickerStatus.textContent=t('লোগো আপডেট হচ্ছে…','Updating logo…');
   try{
    await api('ledger-bank-save',{
     id:b.id,country:b.country,currency:b.currency,bankName:b.bank_name,
     accountType:b.account_type||'savings',beneficiary:b.beneficiary,accountNumber:b.account_number,
     routingNumber:b.routing_number||'',iban:b.iban||'',swift:b.swift||'',branch:b.branch||'',
     instructions:b.instructions||'',logoUrl:b.logo_url||'',logoKey:nextKey,logoData:logoData||'',
     enabled:!!b.enabled
    });
    bankStatus.textContent=t('ব্যাংকের লোগো আপডেট ও লাইভ হয়েছে।','Bank logo updated and published live.');
    closeLogoPicker();
    await loadBanks();
   }catch{pickerStatus.textContent=t('লোগো আপডেট হয়নি। আবার চেষ্টা করুন।','Logo update failed. Try again.')}
   return;
  }
  const x=bankForm.elements;
  logoManuallyChosen=!auto;
  x.logoKey.value=auto?matchBankLogoKey(x.bankName.value):(logoKey||'');
  x.logoData.value=logoData||'';
  bankGuidance();
  closeLogoPicker();
 }

 $('bank-logo-picker-close').onclick=closeLogoPicker;
 $('bank-logo-auto-btn').onclick=()=>void applyPickedLogo({logoKey:'',logoData:'',auto:true});
 pickerSearch.addEventListener('input',renderLogoPickerGrid);
 for(const btn of pickerCats.querySelectorAll('button')){
  btn.onclick=()=>{
   pickerCat=btn.dataset.cat||'all';
   for(const b of pickerCats.querySelectorAll('button'))b.classList.toggle('is-active',b===btn);
   renderLogoPickerGrid();
  };
 }
 pickerFile.addEventListener('change',async()=>{
  const file=pickerFile.files?.[0];if(!file)return;
  pickerStatus.textContent=t('লোগো প্রসেস হচ্ছে…','Processing logo…');
  try{
   const dataUri=await walletImage(file,256,256,140000,{square:true,format:'jpeg'});
   pickerFile.value='';
   await applyPickedLogo({logoKey:'',logoData:dataUri});
  }catch{pickerStatus.textContent=t('সঠিক PNG/JPG/WebP ছবি দিন।','Please upload a valid PNG/JPG/WebP image.')}
 });

 bankForm.elements.country.addEventListener('change',bankGuidance);
 bankForm.elements.bankName.addEventListener('input',bankGuidance);
 bankForm.elements.accountType.addEventListener('change',bankGuidance);
 bankForm.elements.accountNumber.addEventListener('input',bankGuidance);
 bankForm.elements.routingNumber.addEventListener('input',bankGuidance);
 bankForm.elements.logoUrl.addEventListener('input',bankGuidance);
 
 // === Bangladesh Bank Dropdown (ALL 25 BD banks with REAL official logos) ===
 const bdSelect=$('bd-bank-select'),bdSelectWrap=$('bd-bank-select-wrap'),customBankWrap=$('custom-bank-name-wrap');
 const bdBanks=BANK_LOGOS.filter(b=>b.cat==='bd'&&b.key!=='generic-bank');
 if(bdSelect){
  bdSelect.replaceChildren();
  for(const item of bdBanks){
   const opt=new Option(document.documentElement.lang==='en'?item.name:(item.bn+' ('+item.name+')'),item.key);
   bdSelect.append(opt);
  }
  bdSelect.append(new Option(t('অন্যান্য ব্যাংক (নিজে লিখুন)','Other bank (type manually)'),'__other__'));
 }
 function syncBdBankDropdown(existingName){
  if(!bdSelect||!bdSelectWrap||!customBankWrap)return;
  const isBd=bankForm.elements.country.value==='BD';
  bdSelectWrap.hidden=!isBd;
  const ibanWrap=$('bank-iban-wrap'),swiftWrap=$('bank-swift-wrap');
  if(ibanWrap)ibanWrap.hidden=isBd;
  if(swiftWrap)swiftWrap.hidden=isBd;
  if(isBd){
   const matched=existingName?bdBanks.find(b=>b.name.toLowerCase()===existingName.toLowerCase()||b.key===matchBankLogoKey(existingName)):bdBanks.find(b=>b.key===bdSelect.value);
   if(matched){
    bdSelect.value=matched.key;
    bankForm.elements.bankName.value=matched.name;
    if(!logoManuallyChosen){bankForm.elements.logoKey.value=matched.key;bankForm.elements.logoData.value='';}
    customBankWrap.hidden=true;
   }else if(existingName){
    bdSelect.value='__other__';
    bankForm.elements.bankName.value=existingName;
    customBankWrap.hidden=false;
   }else{
    bdSelect.value=bdBanks[0]?.key||'islami-bank';
    bankForm.elements.bankName.value=bdBanks[0]?.name||'Islami Bank Bangladesh';
    bankForm.elements.logoKey.value=bdBanks[0]?.key||'islami-bank';
    customBankWrap.hidden=true;
   }
  }else{
   customBankWrap.hidden=false;
  }
 }
 if(bdSelect){
  bdSelect.addEventListener('change',()=>{
   logoManuallyChosen=false;
   if(bdSelect.value==='__other__'){
    customBankWrap.hidden=false;
    bankForm.elements.bankName.value='';
    bankForm.elements.logoKey.value='';
    bankForm.elements.bankName.focus();
   }else{
    const found=bdBanks.find(b=>b.key===bdSelect.value);
    if(found){
     customBankWrap.hidden=true;
     bankForm.elements.bankName.value=found.name;
     bankForm.elements.logoKey.value=found.key;
     bankForm.elements.logoData.value='';
    }
   }
   bankGuidance();
  });
 }
 bankForm.elements.country.addEventListener('change',()=>{logoManuallyChosen=false;syncBdBankDropdown('');bankGuidance();});
 bankForm.elements.beneficiary.addEventListener('input',bankGuidance);
 if($('international-bank-reset')){
  $('international-bank-reset').onclick=()=>{
   bankForm.reset();bankForm.elements.id.value='';bankForm.elements.logoKey.value='';bankForm.elements.logoData.value='';
   logoManuallyChosen=false;syncBdBankDropdown('');bankGuidance();
  };
 }
 syncBdBankDropdown('');
 bankGuidance();

 // === Live Preview for MFS Payment Numbers (bKash / Nagad / Rocket) ===
 const chanForm=$('ledger-channel-form'),chanPreview=$('channel-live-preview');
 function renderChannelLivePreview(){
  if(!chanForm||!chanPreview)return;
  const p=chanForm.elements.provider.value||'bkash';
  const num=(chanForm.elements.destination.value||'01XXXXXXXXX').trim()||'01XXXXXXXXX';
  const at=chanForm.elements.accountType.value||'personal';
  const on=chanForm.elements.enabled.checked;
  chanPreview.replaceChildren();
  const tag=el('span',t('ওয়ালেট লাইভ প্রিভিউ (গ্রাহক এভাবে দেখবে)','Wallet Live Preview (how customers see it)'));tag.className='admin-live-preview-tag';
  const row=document.createElement('div');row.className='admin-live-preview-row';
  const img=document.createElement('img');img.src=providerIcons[p]||'/images/bkash.svg';img.alt=providerNames[p]||p;
  const info=document.createElement('div');info.style.flex='1';
  info.append(
   el('strong',(providerNames[p]||p)+' · '+num),
   el('div',(at==='agent'?'Agent · Cash Out':'Personal · Send Money')+' · '+(on?t('লাইভ চালু','Live'):t('বন্ধ','Hidden')))
  );
  const fakeCopy=el('span',t('কপি','Copy'));fakeCopy.style.cssText='padding:4px 10px;border-radius:8px;background:#fff0f6;color:#a3094b;border:1px solid #e2136e;font-size:12px;font-weight:700';
  row.append(img,info,fakeCopy);
  chanPreview.append(tag,row);
 }
 if(chanForm){
  for(const ev of ['input','change'])chanForm.addEventListener(ev,renderChannelLivePreview);
  renderChannelLivePreview();
 }

 async function loadBanks(){
  if(!isActive())return;
  try{
   const data=await api('ledger-bank-list');
   bankList.replaceChildren();
   for(const b of data.banks){
    const row=el('article','');row.className='bank-account-card';
    const logoBtn=document.createElement('button');logoBtn.type='button';logoBtn.className='bank-logo-btn';
    logoBtn.title=t('লোগো পরিবর্তন করতে ক্লিক করুন','Click to change logo');
    const img=document.createElement('img');img.src=resolveBankLogoSrc(b);img.alt=b.bank_name;
    const tag=document.createElement('span');tag.className='logo-edit-tag';tag.textContent=t('লোগো','Logo');
    logoBtn.append(img,tag);
    logoBtn.onclick=()=>openLogoPicker(b);

    const body=document.createElement('div');body.className='bank-card-body';
    const title=el('strong',(countryMeta[b.country]?.[0]||'🏦')+' '+b.country+' · '+b.bank_name);
    const pill=el('span',b.account_type==='current'?t('কারেন্ট','Current'):t('সেভিংস','Savings'));
    pill.className='bank-type-pill';
    title.append(pill);
    const details=[b.beneficiary,b.account_number,b.routing_number?'Routing: '+b.routing_number:'',b.swift?'SWIFT: '+b.swift:'',b.enabled?t('চালু (লাইভ)','Live'):t('বন্ধ','Disabled')].filter(Boolean).join(' · ');
    body.append(title,el('p',details));
    if(b.instructions)body.append(el('small',b.instructions));
    const cardActs=document.createElement('div');cardActs.className='admin-card-actions';
    const edit=el('button',t('সম্পাদনা','Edit'));edit.type='button';
    edit.onclick=()=>{
     const x=bankForm.elements;
     logoManuallyChosen=Boolean(b.logo_key||b.logo_data);
     for(const [k,v] of Object.entries({id:b.id,country:b.country,bankName:b.bank_name,accountType:b.account_type||'savings',beneficiary:b.beneficiary,accountNumber:b.account_number,routingNumber:b.routing_number||'',iban:b.iban||'',swift:b.swift||'',branch:b.branch||'',instructions:b.instructions||'',logoUrl:b.logo_url||'',logoKey:b.logo_key||'',logoData:b.logo_data||''})){
      const field=x.namedItem(k);if(field)field.value=v;
     }
     x.enabled.checked=!!b.enabled;
     syncBdBankDropdown(b.bank_name);
     bankGuidance();
     bankForm.scrollIntoView({behavior:'smooth'});
    };
    const delBank=el('button',t('মুছুন','Delete'));delBank.type='button';delBank.className='btn-danger-delete';
    delBank.onclick=async()=>{
     if(!confirm(t(b.bank_name+' ('+b.account_number+') মুছে ফেলবেন? এরপর নতুন ব্যাংক অ্যাকাউন্ট যোগ করতে পারবেন।','Delete '+b.bank_name+' ('+b.account_number+')? You can add a new bank account right after.')))return;
     delBank.disabled=true;
     try{await api('ledger-bank-delete',{id:b.id});bankStatus.textContent=t('ব্যাংক অ্যাকাউন্ট মুছে ফেলা হয়েছে। এখন নতুন অ্যাকাউন্ট যোগ করতে পারেন।','Bank account deleted. You can add a new one now.');await loadBanks();}
     catch{bankStatus.textContent=t('ব্যাংক মুছে ফেলা যায়নি।','Could not delete bank.');delBank.disabled=false;}
    };
    cardActs.append(edit,delBank);
    body.append(cardActs);
    row.append(logoBtn,body);
    bankList.append(row);
   }
  }catch{bankStatus.textContent=t('ব্যাংকের তালিকা পাওয়া যায়নি; মাইগ্রেশন যাচাই করুন।','Bank list unavailable; check migration.')}
 }
 $('international-bank-admin').addEventListener('toggle',()=>{if($('international-bank-admin').open)void loadBanks()});
 bankForm.onsubmit=async e=>{
  e.preventDefault();if(!isActive())return;
  const x=bankForm.elements,button=$('international-bank-save');button.disabled=true;
  try{
   const resolvedKey=x.logoKey.value.trim()||matchBankLogoKey(x.bankName.value);
   const saveRes=await api('ledger-bank-save',{
    id:x.id.value.trim(),country:x.country.value,currency:bankCurrencies[x.country.value],
    bankName:x.bankName.value,accountType:x.accountType.value||'savings',
    beneficiary:x.beneficiary.value,accountNumber:x.accountNumber.value,
    routingNumber:x.routingNumber.value,iban:x.iban.value,swift:x.swift.value,
    branch:x.branch.value,instructions:x.instructions.value,
    logoUrl:x.logoUrl.value,logoKey:resolvedKey,logoData:x.logoData.value,
    enabled:x.enabled.checked
   });
   const verified=await api('ledger-bank-list');
   const saved=verified.banks.find(b=>b.id===(saveRes.id||x.id.value.trim()));
   bankStatus.textContent=saved&&saved.account_number===x.accountNumber.value.trim()?t('ব্যাংকের তথ্য ও অরিজিনাল লোগো সংরক্ষিত এবং ওয়ালেটে লাইভ হয়েছে।','Bank details and official logo saved and live in Wallet.'):t('সংরক্ষণের অবস্থা নিশ্চিত হয়নি।','Save could not be confirmed.');
   if(saved){x.id.value='';}
   await loadBanks();
  }catch{bankStatus.textContent=t('সংরক্ষণ হয়নি। তথ্য ও ডেটাবেস যাচাই করুন।','Save failed. Check details and database.')}
  finally{button.disabled=false}
 };
 const rateRows=[...document.querySelectorAll('#bank-rate-countries .bank-rate-row')],en=document.documentElement.lang==='en',rateList=$('bank-rate-list'),reviewList=$('bank-review-list');
 const showMoney=n=>(Number(n)/100).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
 const rateUnits={MYR:'রিঙ্গিত',SAR:'সৌদি রিয়াল',AED:'দিরহাম',OMR:'ওমানি রিয়াল',QAR:'কাতারি রিয়াল',KWD:'কুয়েতি দিনার'};
 const bnDigits=v=>String(v).replace(/[0-9]/g,d=>'০১২৩৪৫৬৭৮৯'[Number(d)]);
 const rateText=(currency,paisa)=>en?'1 '+currency+' = '+showMoney(paisa)+' BDT':'১ '+(rateUnits[currency]||currency)+' = '+bnDigits(showMoney(paisa))+' টাকা';
 const savedRates=new Map();
 function renderRateRow(row){
  const current=row.querySelector('[data-rate-current]'),paisa=savedRates.get(row.dataset.country);
  current.textContent=paisa?t('বর্তমান রেট: ','Current rate: ')+rateText(row.dataset.currency,paisa):t('বর্তমান রেট: নির্ধারিত হয়নি','Current rate: not set');
 }

 async function loadRates(){try{const d=await api('ledger-bank-rates');savedRates.clear();for(const r of d.rates||[]){const paisa=Number(r.rate_paisa);if(Number.isSafeInteger(paisa)&&paisa>0)savedRates.set(r.country,paisa)}for(const row of rateRows){renderRateRow(row);const input=row.elements.rate,paisa=savedRates.get(row.dataset.country);if(paisa&&!input.value)input.value=(paisa/100).toFixed(2)}rateList.replaceChildren()}catch{$('bank-rate-status').textContent=t('রেট পাওয়া যায়নি।','Rates unavailable.')}}
 for(const row of rateRows)row.onsubmit=async e=>{
  e.preventDefault();if(!isActive())return;
  const country=row.dataset.country,currency=row.dataset.currency,input=row.elements.rate,status=row.querySelector('.bank-rate-row-status'),button=row.querySelector('button');
  const raw=input.value.trim().replace(/[০-৯]/g,d=>String('০১২৩৪৫৬৭৮৯'.indexOf(d)));
  const ratePaisa=/^(?:0|[1-9][0-9]{0,5})(?:\.[0-9]{1,2})?$/.test(raw)?Math.round(Number(raw)*100):0;
  if(ratePaisa<1||ratePaisa>10000000){status.textContent=t('সঠিক রেট লিখুন (০-এর বেশি, সর্বোচ্চ দুই দশমিক স্থান)।','Enter a valid rate above 0 with up to two decimals.');return}
  button.disabled=true;
  try{await api('ledger-bank-rate-save',{country,currency,ratePaisa});savedRates.set(country,ratePaisa);input.value=(ratePaisa/100).toFixed(2);renderRateRow(row);status.textContent=t('রেট সংরক্ষিত: ','Rate saved: ')+rateText(currency,ratePaisa);$('bank-rate-status').textContent=''}
  catch{status.textContent=t('রেট সংরক্ষণ হয়নি। আবার চেষ্টা করুন।','Rate save failed. Please try again.')}
  finally{button.disabled=false}
 };
 async function loadBankReceipts(){try{const d=await api('ledger-bank-receipts');reviewList.replaceChildren();for(const r of d.receipts){const card=el('article','');card.append(el('strong',r.bank_name+' · '+r.currency+' '+showMoney(r.amount_minor)+' → ৳'+showMoney(r.bdt_paisa)),el('p',r.transfer_ref+' · '+r.status+' · '+r.uid));if(r.status==='pending'||r.status==='approved'){const choices=r.status==='pending'?['approve','reject']:['settle'];for(const decision of choices){const button=el('button',decision==='approve'?t('ব্যাংকে টাকা পেয়েছি · অনুমোদন','Received in bank · Approve'):decision==='reject'?t('বাতিল','Reject'):t('মূল মালিকের কাছে হস্তান্তর নিশ্চিত · ব্যালেন্স কাটুন','Confirm owner settlement · Debit wallet'));button.type='button';button.onclick=async()=>{const reference=prompt(t('যাচাইকৃত ব্যাংক/সেটেলমেন্ট রেফারেন্স দিন','Enter verified bank/settlement reference'));if(!reference)return;button.disabled=true;try{await api('ledger-bank-review',{id:r.id,decision,reference});$('bank-review-status').textContent=t('লেনদেন আপডেট হয়েছে।','Transaction updated.');await loadBankReceipts()}catch{$('bank-review-status').textContent=t('আপডেট হয়নি। পর্যাপ্ত ব্যালেন্স ও রেফারেন্স যাচাই করুন।','Update failed. Check balance and reference.')}finally{button.disabled=false}};card.append(button)}}reviewList.append(card)}}catch{$('bank-review-status').textContent=t('লেনদেন পাওয়া যায়নি।','Transfers unavailable.')}}
 $('bank-review-refresh').onclick=loadBankReceipts;
 $('international-bank-admin').addEventListener('toggle',()=>{if($('international-bank-admin').open){void loadRates();void loadBankReceipts()}});
 $('ledger-channel-form').hidden=true;
 $('ledger-channel-form').onsubmit=async e=>{
  e.preventDefault();if(!configured||working||!isActive())return;
  const f=e.currentTarget.elements;working=true;
  const status=$('ledger-channel-feedback'),provider=f.provider.value,destination=f.destination.value.trim(),accountType=f.accountType.value,enabled=f.enabled.checked;
  status.textContent='';
  if(!(provider==='rocket'?/^01[3-9][0-9]{8,9}$/:/^01[3-9][0-9]{8}$/).test(destination)||!['personal','agent'].includes(accountType)){
   status.textContent=t('সঠিক নম্বর ও অ্যাকাউন্টের ধরন নির্বাচন করুন।','Enter a valid number and select its account type.');working=false;return;
  }
  try{
   await api('ledger-channel',{provider,destination,enabled,accountType});
   const result=await api('ledger-list'),saved=result.providers.find(p=>p.provider===provider);
   const visible=saved?.destination===destination&&!!saved.enabled&&['personal','agent'].includes(saved.account_type);
   status.textContent=visible?t('নম্বর সংরক্ষিত এবং গ্রাহকের অ্যাড মানিতে প্রকাশিত।','Number saved and published to customer Add Money.'):saved?.destination===destination?t('নম্বর সংরক্ষিত, তবে গ্রাহকের জন্য বন্ধ আছে।','Number saved but disabled for customers.'):t('নম্বরের অবস্থা নিশ্চিত হয়নি। রিফ্রেশ করুন।','Could not confirm the saved number. Refresh.');
  }catch(e){status.textContent=t('সংরক্ষণ ব্যর্থ। লগইন ও ডাটাবেজ সংযোগ যাচাই করুন।','Save failed. Check login and database connectivity.')}finally{working=false;await load(undefined,true)}
 };
 $('ledger-refresh').onclick=()=>load();
 $('ledger-older').onclick=()=>load(tail);
 return {load,lock};
}
