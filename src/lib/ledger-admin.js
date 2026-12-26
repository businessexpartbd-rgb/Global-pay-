import { countdownRemainingMs, formatCountdownClock } from './order-countdown.js';
import { walletImage } from "./wallet-image.js";
import { BANK_COUNTRIES, BANK_CURRENCIES, BANK_LOGOS, matchBankLogoKey, bankLogoSvgDataUri, resolveBankLogoSrc } from "./bank-logos.js";
export function createLedgerAdmin({api,t,isActive}){
 const $=id=>document.getElementById(id);
 const note=s=>$('ledger-status').textContent=s;
 const el=(tag,text)=>{const n=document.createElement(tag);n.textContent=text;return n};
 let rev=0,tail,working=false,configured=false;
 const providerNames={bkash:'bKash (বিকাশ)',nagad:'Nagad (নগদ)',rocket:'Rocket (রকেট)',upay:'Upay (উপায়)'};
 const providerIcons={bkash:'/images/bkash.svg',nagad:'/images/nagad.png',rocket:'/images/rocket.svg',upay:'/images/upay.svg'};
 const addProviderIcon=(container,provider)=>{const path=providerIcons[provider];if(!path)return;const img=document.createElement('img');img.src=path;img.alt=providerNames[provider]||provider;img.width=32;img.height=32;img.loading='lazy';img.style.cssText='width:32px;height:32px;object-fit:contain;vertical-align:middle;margin-right:8px';img.onerror=()=>img.remove();container.prepend(img)};
 const names={deposit:t('জমা','Deposit'),internal:t('ওয়ালেট ট্রান্সফার','Wallet transfer'),external:t('বাহ্যিক পেমেন্ট','External payment'),recharge:t('রিচার্জ','Recharge')};
 const labels={pending:t('অপেক্ষমাণ','Pending'),processing:t('প্রক্রিয়াধীন','Processing'),completed:t('সম্পন্ন','Completed'),rejected:t('বাতিল','Rejected'),refunded:t('ফেরত','Refunded')};
 const actions={approve:t('প্রকৃত জমা যাচাই ও অনুমোদন','Verify actual deposit & approve'),reject:t('জমা বাতিল','Reject deposit'),claim:t('সেটেলমেন্ট শুরু (একবার)','Claim settlement (once)'),settle:t('প্রকৃত সেটেলমেন্ট নিশ্চিত','Confirm actual settlement'),refund:t('টাকা যায়নি যাচাই করে ফেরত','Verify no payout & refund')};
 function lock(){rev++;bannerRev++;$('banner-admin-list').replaceChildren();$('banner-admin-form').reset();$('banner-admin-status').textContent='';configured=false;$('ledger-channel-form').reset();$('ledger-channel-form').hidden=true;for(const k of ['ledger-channels','ledger-orders','ledger-audit'])$(k).replaceChildren();note('')}
 async function load(before,quiet=false){
  void loadArb();
  void loadSupportTickets();
  if(working||!isActive())return;
  const n=++rev;
  try{
   const data=await api('ledger-list',{before});if(n!==rev||!isActive())return;
   configured=true;$('ledger-channel-form').hidden=false;
   if(!quiet)note('');
   const sumHost=$('ledger-live-summary');
   if(sumHost&&data.summary){
    const s=data.summary,fmt=v=>'৳ '+(Number(v||0)/100).toLocaleString(en?'en-BD':'bn-BD',{minimumFractionDigits:2,maximumFractionDigits:2});
    sumHost.replaceChildren();
    const cards=[
     [t('মোট ডিপোজিট (D1)','Total Deposits'),fmt(s.totalDeposits)],
     [t('মোট উইথড্র','Total Withdrawals'),fmt(s.totalWithdrawals)],
     [t('০.৫% ক্যাশ আউট ফি','0.5% Cash Out Fees'),fmt(s.totalFees)],
     [t('সকল ইউজারের ব্যালেন্স','Verified Balances'),fmt(s.totalUserBalances)],
     [t('অপেক্ষমাণ ডিপোজিট','Pending Deposits'),String(s.pendingDeposits)+' · '+t('ব্যাংক: ','Bank: ')+String(s.pendingBankReceipts)],
    ];
    for(const [k,v] of cards){const c=document.createElement('div');c.className='sum-card';c.append(el('small',k),el('strong',v));sumHost.append(c);}
    const strip=$('admin-summary-strip');if(strip){strip.replaceChildren(...cards.map(([k,v])=>{const c=document.createElement('div');c.className='sum-card';c.append(el('small',k),el('strong',v));return c;}));}
   }
   $('ledger-channels').replaceChildren(...data.providers.map(p=>{
    const visible=!!p.enabled&&['personal','agent'].includes(p.account_type),row=el('article','');row.className='channel-row';row.dataset.entryId=p.id;
    row.append(el('strong',(providerNames[p.provider]||p.provider)+' · '+(p.destination||t('নম্বর যুক্ত করা হয়নি','Not configured'))),
      el('small',visible?t('গ্রাহকের অ্যাড মানিতে প্রকাশিত','Published in customer Add Money'):t('গ্রাহকের অ্যাড মানিতে দৃশ্যমান নয়','Not visible in customer Add Money')),
      el('small',p.account_type==='agent'?'Agent · Cash Out':p.account_type==='personal'?'Personal · Send Money':t('ধরন নির্ধারিত নয়','Account type not set')));
    addProviderIcon(row,p.provider);
    const acts=document.createElement('div');acts.className='admin-card-actions';
    const copy=el('button',t('নম্বর কপি','Copy number'));copy.type='button';copy.onclick=async()=>{try{await navigator.clipboard.writeText(p.destination);note(t('নম্বর কপি হয়েছে।','Number copied.'))}catch{note(t('কপি করা যায়নি।','Could not copy.'))}};
    const toggleLabel=el('label','');toggleLabel.className='mfs-entry-switch';
    const toggle=document.createElement('input');toggle.type='checkbox';toggle.checked=!!p.enabled;toggle.disabled=!p.destination||p.account_type==='unclassified';
    const toggleText=el('span',p.enabled?t('চালু · Wallet-এ দৃশ্যমান','On · Visible in Wallet'):t('বন্ধ · Wallet-এ লুকানো','Off · Hidden in Wallet'));
    toggle.onchange=async()=>{
     toggle.disabled=true;
     try{
      await api('ledger-channel-toggle',{id:p.id,enabled:toggle.checked});
      $('ledger-channel-feedback').textContent=t('ওয়ালেটের নম্বরের অবস্থা পরিবর্তন হয়েছে।','Wallet number visibility updated.');
      await load(undefined,true);
     }catch{toggle.checked=!toggle.checked;toggle.disabled=false;$('ledger-channel-feedback').textContent=t('চালু/বন্ধ করা যায়নি।','Could not update visibility.');}
    };
    toggleLabel.append(toggle,toggleText);row.append(toggleLabel);
    const del=el('button',t('মুছুন','Delete'));del.type='button';del.className='btn-danger-delete';
    del.onclick=async()=>{
     if(!confirm(t((providerNames[p.provider]||p.provider)+' ('+p.destination+') নম্বরটি মুছে ফেলবেন? এরপর নতুন নম্বর দিতে পারবেন।','Delete '+(providerNames[p.provider]||p.provider)+' ('+p.destination+')? You can add a new number right after.')))return;
     del.disabled=true;
     try{await api('ledger-channel-delete',{id:p.id});$('ledger-channel-feedback').textContent=t('নম্বরটি মুছে ফেলা হয়েছে। এখন নতুন নম্বর দিন।','Number deleted. You can add a new number now.');await load(undefined,true);}
     catch{$('ledger-channel-feedback').textContent=t('মুছে ফেলা যায়নি।','Delete failed.');del.disabled=false;}
    };
    acts.append(copy,del);
    const edit=el('button',t('সম্পাদনা','Edit'));edit.type='button';edit.className='mfs-channel-edit';edit.onclick=()=>{editChannelEntry(p)};
    acts.append(edit);row.append(acts);return row;
   }));
   if(!data.providers.length)$('ledger-channels').textContent=t('এখনো কোনো নম্বর সংরক্ষিত নেই।','No recipient number has been saved.');

   tail=data.orders.at(-1)?.seq;$('ledger-older').hidden=data.orders.length<50;
   $('ledger-orders').replaceChildren();
   for(const row of data.orders){
    const card=el('article','');card.append(el('strong',(row.kind==='external'?(row.flow==='send'?t('টাকা পাঠান','Send Money'):t('ক্যাশ আউট','Cash Out')):(names[row.kind]||row.kind))+' · ৳'+(row.amount/100).toFixed(2)+' · '+labels[row.status]));
    addProviderIcon(card,row.provider);
    for(const line of ['#'+row.seq+' · '+row.id,row.provider+' · '+row.destination+(row.destination_type?' · '+row.destination_type:'')+(row.payout_type?' · '+row.payout_type:''),row.uid,row.review_ref||'',row.kind==='deposit'?row.sender+' · '+row.trx:row.plan])if(line)card.append(el('p',line));
    if(row.destination&&['external','recharge','deposit'].includes(row.kind)){
     const cp=el('button',t('নম্বর কপি','Copy number'));cp.type='button';cp.className='gp-admin-copy-btn';
     cp.onclick=async()=>{try{await navigator.clipboard.writeText(row.destination);cp.textContent=t('কপি হয়েছে','Copied');note(t('নম্বর কপি হয়েছে: ','Copied number: ')+row.destination);setTimeout(()=>{cp.textContent=t('নম্বর কপি','Copy number');},1600);}catch{note(t('কপি করা যায়নি।','Could not copy.'));}};
     card.append(cp);
    }
    if(row.status==='pending'){
     const rem=countdownRemainingMs(row);
     if(rem>0){
      const cd=el('small',t('অপেক্ষমাণ · ','Waiting · ')+formatCountdownClock(rem,en));
      cd.className='gp-order-countdown';cd.dataset.adminCountdownEnd=String(row.countdown_ends_at||((Date.parse(String(row.created||'').replace(' ','T')+'Z')||Date.now())+300000));
      card.append(cd);
     }
    }
    const options=row.kind==='deposit'&&row.status==='pending'?['approve','reject']:['external','recharge'].includes(row.kind)&&row.status==='pending'?['claim','refund']:row.status==='processing'?['settle','refund']:[];
    const btnWrap=el('div','');btnWrap.className='gp-action-row';
    for(const action of options){
      const btn=el('button',actions[action]);btn.type='button';
      btn.className=(action==='reject'||action==='refund')?'gp-btn-reject':'gp-btn-approve';
      btn.onclick=async()=>{
       if(working||!isActive())return;
       const reference='';
       const amount=(row.amount/100).toFixed(2);
       if(!amount||!/^\d+(\.\d{1,2})?$/.test(amount))return;
       const [whole,fraction='']=amount.split('.');
       const poisha=Number(whole)*100+Number(fraction.padEnd(2,'0'));
       if(poisha!==row.amount){note(t('পরিমাণ মেলেনি।','Amount mismatch.'));return}
       if(!confirm(actions[action]+' · '+row.destination+' · ৳'+amount+(action==='claim'?'\n'+t('শুধু সফল ক্লেইমের পর বাহ্যিক পেমেন্ট দিন। পুনরায় পাঠাবেন না।','Only after a successful claim, initiate payout. Never send twice.'):'')))return;
       working=true;for(const b of card.querySelectorAll('button'))b.disabled=true;
       try{await api('ledger-action',{id:row.id,decision:action,direct:action==='settle',reference,amount:poisha,confirmed:true});note(t('রেকর্ড সংরক্ষিত।','Record saved.'))}catch(e){note(t('পরিবর্তন হয়নি বা ফল অনিশ্চিত। আবার পাঠাবেন না; তালিকা যাচাই করুন।','Change failed or outcome uncertain. Do not resend; check the queue.'))}finally{working=false;await load(undefined,true)}
      };btnWrap.append(btn);
    }
    if(options.length)card.append(btnWrap);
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

 // === Live Preview for MFS Payment Numbers (bKash / Nagad / Rocket / Upay) ===
 const chanForm=$('ledger-channel-form'),chanPreview=$('channel-live-preview');
 function editChannelEntry(p){
  if(!chanForm)return;
  const f=chanForm.elements;
  f.namedItem('id').value=p.id;
  f.namedItem('provider').value=p.provider;
  f.namedItem('destination').value=p.destination;
  f.namedItem('accountType').value=p.account_type==='unclassified'?'personal':p.account_type;
  f.namedItem('enabled').checked=!!p.enabled;
  document.querySelector('[data-arb-tab="channels"]')?.click();
  renderChannelLivePreview();
  chanForm.scrollIntoView({behavior:'smooth',block:'start'});
  f.namedItem('destination').focus({preventScroll:true});
 }

 function updateChannelNumberHelp(){
  const isNagad=chanForm.elements.provider.value==='nagad';
  const destination=chanForm.elements.destination;
  destination.maxLength=isNagad?19:12; // 16 digits, optionally grouped with three spaces
  destination.placeholder=isNagad?'01XXXXXXXXX / 9856 0000 0000 0000':'01XXXXXXXXX';
  const label=$('channel-destination-label'),help=$('channel-number-help');
  if(label)label.textContent=isNagad?t('নগদ মোবাইল / ভার্চুয়াল নম্বর','Nagad mobile / virtual number'):t('অনুমোদিত পেমেন্ট নম্বর','Authorized payment number');
  if(help)help.textContent=isNagad?t('নগদে ১১ সংখ্যার মোবাইল অথবা ১৬ সংখ্যার ভার্চুয়াল নম্বর দিন। স্পেস ছাড়া সংরক্ষণ হবে।','Enter an 11-digit Nagad mobile number or 16-digit virtual number. Spaces are removed when saved.'):t('১১ সংখ্যার মোবাইল নম্বর; রকেটে ১২ সংখ্যাও গ্রহণযোগ্য।','11-digit mobile number; Rocket also accepts 12 digits.');
 }
 function renderChannelLivePreview(){
  updateChannelNumberHelp();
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
 async function loadBankReceipts(){try{const d=await api('ledger-bank-receipts');reviewList.replaceChildren();for(const r of d.receipts){const card=el('article','');card.append(el('strong',r.bank_name+' · '+r.currency+' '+showMoney(r.amount_minor)+' → ৳'+showMoney(r.bdt_paisa)),el('p',r.transfer_ref+' · '+r.status+' · '+r.uid));if(r.status==='pending'||r.status==='approved'){const choices=r.status==='pending'?['approve','reject']:['settle'];for(const decision of choices){const button=el('button',decision==='approve'?t('ব্যাংকে টাকা পেয়েছি · অনুমোদন','Received in bank · Approve'):decision==='reject'?t('বাতিল','Reject'):t('মূল মালিকের কাছে হস্তান্তর নিশ্চিত · ব্যালেন্স কাটুন','Confirm owner settlement · Debit wallet'));button.type='button';button.className=decision==='reject'?'gp-btn-reject':'gp-btn-approve';button.onclick=async()=>{if(!confirm(t('এই সিদ্ধান্ত নিশ্চিত?','Confirm this decision?')))return;button.disabled=true;try{await api('ledger-bank-review',{id:r.id,decision});$('bank-review-status').textContent=t('লেনদেন আপডেট হয়েছে।','Transaction updated.');await loadBankReceipts()}catch{$('bank-review-status').textContent=t('আপডেট হয়নি। পর্যাপ্ত ব্যালেন্স ও রেফারেন্স যাচাই করুন।','Update failed. Check balance and reference.')}finally{button.disabled=false}};card.append(button)}}reviewList.append(card)}}catch{$('bank-review-status').textContent=t('লেনদেন পাওয়া যায়নি।','Transfers unavailable.')}}
 $('bank-review-refresh').onclick=loadBankReceipts;
 $('international-bank-admin').addEventListener('toggle',()=>{if($('international-bank-admin').open){void loadRates();void loadBankReceipts()}});
 $('ledger-channel-form').hidden=true;
 if($('ledger-channel-new'))$('ledger-channel-new').onclick=()=>{
  const f=$('ledger-channel-form');f.reset();f.elements.id.value='';f.elements.enabled.checked=true;
  renderChannelLivePreview();f.elements.provider.focus();
 };
 $('ledger-channel-form').onsubmit=async e=>{
  e.preventDefault();if(!configured||working||!isActive())return;
  const f=e.currentTarget.elements;working=true;
  const status=$('ledger-channel-feedback'),id=f.id.value||'',provider=f.provider.value,destination=f.destination.value.trim().replace(/[০-৯]/g,d=>String('০১২৩৪৫৬৭৮৯'.indexOf(d))).replace(/[\s-]/g,''),accountType=f.accountType.value,enabled=f.enabled.checked;
  status.textContent='';
  if(destination===''){
   if(enabled){status.textContent=t('চালু রাখতে চাইলে সঠিক নম্বর দিন, অথবা খালি রাখতে চেকবক্স বন্ধ করুন।','Enter a valid number to enable, or uncheck to leave blank.');working=false;return;}
  }else if(!((provider==='nagad'&&/^[0-9]{16}$/.test(destination))||(provider==='rocket'?/^01[3-9][0-9]{8,9}$/:/^01[3-9][0-9]{8}$/).test(destination))||!['personal','agent'].includes(accountType)){
   status.textContent=t('সঠিক নম্বর ও অ্যাকাউন্টের ধরন নির্বাচন করুন।','Enter a valid number and select its account type.');working=false;return;
  }
  try{
   const outcome=await api('ledger-channel',{id,provider,destination,enabled,accountType});
   const result=await api('ledger-list'),saved=result.providers.find(p=>p.id===outcome.id);
   const confirmed=saved?.destination===destination&&saved?.provider===provider&&saved?.account_type===accountType&&!!saved.enabled===enabled;
   if(!confirmed)throw new Error('save_not_confirmed');
   status.textContent=enabled?t('নম্বর সংরক্ষিত ও Wallet-এ প্রকাশিত।','Number saved and visible in Wallet.'):t('নম্বর সংরক্ষিত, কিন্তু Wallet-এ বন্ধ আছে।','Number saved, hidden from Wallet.');
   e.currentTarget.reset();e.currentTarget.elements.id.value='';
  }catch(e){
   status.textContent=e?.status===409?t('এই মাধ্যমে নম্বরটি আগেই আছে। সম্পাদনা করুন।','This number already exists. Edit its record.'):t('নম্বর সংরক্ষণ বা ডাটাবেজ যাচাই ব্যর্থ। আবার চেষ্টা করুন।','Could not save or verify the number in the database.');
  }finally{working=false;await load(undefined,true)}
 };
 $('ledger-refresh').onclick=()=>load();
 $('ledger-older').onclick=()=>load(tail);
 // ---- Top review board (pending deposits / withdrawals / all transactions / numbers & banks) ----
 const arb={tab:'deposits',data:null,rev:0,timer:null,busy:false,history:null,cursors:[null]};
 const arbTaka=n=>'৳ '+(Number(n||0)/100).toLocaleString(en?'en-BD':'bn-BD',{minimumFractionDigits:2,maximumFractionDigits:2});
 const arbWhen=ms=>new Date(Number(ms)).toLocaleString(en?'en-GB':'bn-BD',{timeZone:'Asia/Dhaka'});
 const kindName={deposit:t('অ্যাড মানি (ডিপোজিট)','Add Money (Deposit)'),external:t('ক্যাশ আউট','Cash Out'),recharge:t('মোবাইল রিচার্জ','Mobile Recharge'),internal:t('টাকা পাঠানো','Send Money'),bank_deposit:t('ব্যাংক ডিপোজিট','Bank deposit'),manual_credit:t('অ্যাডমিন ক্রেডিট','Admin credit')};
 function arbRow(label,value){const p=el('p','');p.className='arb-line';p.append(el('span',label),el('b',value||'—'));return p;}
 function arbCopyBtn(value,btnText){
  const b=el('button',btnText||t('নম্বর কপি','Copy number'));b.type='button';b.className='gp-copy-btn';
  b.onclick=async()=>{
   try{await navigator.clipboard.writeText(String(value));}catch{try{const ta=document.createElement('textarea');ta.value=String(value);document.body.append(ta);ta.select();document.execCommand('copy');ta.remove();}catch{}}
   const orig=b.textContent;b.textContent=t('কপি হয়েছে ✓','Copied ✓');b.classList.add('is-copied');
   arbToast(t('কপি হয়েছে: ','Copied: ')+value);
   setTimeout(()=>{b.textContent=orig;b.classList.remove('is-copied');},1600);
  };
  return b;
 }
 function arbCopyRow(label,value,btnText){
  const p=el('p','');p.className='arb-line arb-line-copy';
  const valWrap=el('span','');valWrap.className='arb-copy-val';
  valWrap.append(el('b',value||'—'));
  if(value&&String(value).trim()&&String(value).trim()!=='—'&&String(value).trim()!=='self')valWrap.append(arbCopyBtn(String(value).trim(),btnText));
  p.append(el('span',label),valWrap);
  return p;
 }
 function arbConfirm(card,buttons,text,run){
  const box=el('div','');box.className='arb-confirm';box.append(el('span',text));
  const yes=el('button',t('হ্যাঁ, নিশ্চিত','Yes, confirm'));yes.type='button';yes.className='arb-yes';
  const no=el('button',t('না','No'));no.type='button';no.className='arb-no';
  yes.onclick=async()=>{yes.disabled=true;no.disabled=true;await run();};
  no.onclick=()=>{box.remove();for(const b of buttons)b.disabled=false;};
  box.append(yes,no);card.append(box);
 }
 function arbActions(card,list){
  const wrap=el('div','');wrap.className='arb-actions';
  const buttons=list.map(([label,cls,text,run])=>{const b=el('button',label);b.type='button';b.className=cls;b.onclick=()=>{for(const x of buttons)x.disabled=true;card.querySelector('.arb-confirm')?.remove();arbConfirm(card,buttons,text,run);};wrap.append(b);return b;});
  card.append(wrap);
 }
 async function arbDo(fn,okText){try{await fn();$('arb-status').textContent=okText;arbToast(okText);await loadArb();await load(undefined,true);}catch(e){const m=t('ফল নিশ্চিত নয়। আবার করার আগে তালিকা যাচাই করুন।','Result not confirmed. Check the list before retrying.');$('arb-status').textContent=m;arbToast(m,true);await loadArb();}}
 function arbStatusLabel(row){if(row.status==='completed')return row.kind==='deposit'||row.kind==='bank_deposit'?t('অনুমোদিত','Approved'):t('সম্পন্ন','Completed');return labels[row.status]||row.status;}
 function arbToast(text,bad=false){document.querySelector('.arb-toast')?.remove();const n=el('div',text);n.className='arb-toast'+(bad?' bad':'');n.setAttribute('role','status');document.body.append(n);setTimeout(()=>n.remove(),5000);}
 function arbWho(row){return (row.user_name||t('ব্যবহারকারী','User'))+' ('+(row.user_phone||'')+')';}
 function arbOrderCard(row,actionable){
  const card=el('article','');card.className='arb-card';card.dataset.arbId=row.id;
  const head=el('div','');head.className='arb-card-head';
  const amt=el('strong',arbTaka(row.amount));amt.className='arb-amount';
  const type=el('span',row.kind==='external'&&row.flow==='send'?t('টাকা পাঠান (সেন্ড মানি)','Send Money'):(kindName[row.kind]||row.kind));type.className='arb-type';addProviderIcon(type,row.provider);
  if(row.kind==='deposit')amt.textContent='+'+amt.textContent;
  else if(['external','recharge'].includes(row.kind))amt.textContent=(row.status==='refunded'?'+':'−')+amt.textContent;
  head.append(type,amt);card.append(head);
  if(row.kind==='deposit'){const wid=row.support_code||row.uid||'';card.append(arbRow(t('ব্যবহারকারী','User'),(row.user_name?row.user_name+' · ':'')+(wid||'—')));}
  else card.append(arbCopyRow(t('ব্যবহারকারী','User'),(row.user_name||t('নাম নেই','No name'))+(row.user_phone?' · '+row.user_phone:''),row.user_phone?t('নম্বর কপি','Copy number'):undefined));
  if(row.user_phone){const lastBtn=card.lastChild?.querySelector('.gp-copy-btn');if(lastBtn)lastBtn.onclick=async()=>{try{await navigator.clipboard.writeText(String(row.user_phone));}catch{}const o=lastBtn.textContent;lastBtn.textContent=t('কপি হয়েছে ✓','Copied ✓');lastBtn.classList.add('is-copied');arbToast(t('কপি হয়েছে: ','Copied: ')+row.user_phone);setTimeout(()=>{lastBtn.textContent=o;lastBtn.classList.remove('is-copied');},1600);};}
  card.append(arbRow(t('মাধ্যম','Method'),providerNames[row.provider]||row.provider));
  if(row.kind==='deposit'){const smsSender=String(row.sms_sender_number||'').trim();const shown=smsSender||row.sender;card.append(arbCopyRow(t('প্রেরক নম্বর','Sender number'),shown,t('নম্বর কপি','Copy number')));if(smsSender){const badge=el('p',t('SMS থেকে প্রাপ্ত','From SMS'));badge.className='gp-sms-badge is-ok';card.append(badge);}card.append(arbCopyRow(t('ট্রানজেকশন আইডি','Transaction ID'),row.trx,t('TrxID কপি','Copy TrxID')));const smsLine=arbRow(t('SMS যাচাই','SMS match'),'');const sb=smsLine.querySelector('b');sb.textContent=row.sms_verified?t('SMS অটো-ভেরিফায়েড ✓','SMS Auto-Verified ✓'):t('SMS পাওয়া যায়নি · ম্যানুয়াল যাচাই','No SMS · Manual review');sb.className='gp-sms-badge '+(row.sms_verified?'is-ok':'is-manual');card.append(smsLine);if(row.destination_type)card.append(arbRow(t('অ্যাকাউন্টের ধরন','Account type'),row.destination_type==='personal'?t('পার্সোনাল','Personal'):row.destination_type==='agent'?t('এজেন্ট','Agent'):row.destination_type));}
  else{card.append(arbCopyRow(row.kind==='internal'?t('প্রাপক অ্যাকাউন্ট','Recipient account'):t('প্রাপক নম্বর','Recipient number'),row.destination,row.kind==='internal'?t('আইডি কপি','Copy ID'):t('নম্বর কপি','Copy number')));if(row.payout_type)card.append(arbRow(t('অ্যাকাউন্টের ধরন','Account type'),row.payout_type==='merchant'?t('মার্চেন্ট','Merchant'):row.payout_type==='agent'?t('এজেন্ট','Agent'):t('পার্সোনাল','Personal')));if(row.kind==='external')card.append(arbRow(t('চার্জ','Fee'),arbTaka(row.fee||0)));else if(row.fee)card.append(arbRow(t('চার্জ','Fee'),arbTaka(row.fee)));}
  {const line=arbRow(t('স্ট্যাটাস','Status'),'');const badge=line.querySelector('b');badge.textContent=arbStatusLabel(row);badge.className='arb-badge '+row.status;card.append(line);}
  if(row.kind!=='deposit')card.append(arbRow(t('রেকর্ড আইডি','Record ID'),row.id));card.append(arbRow(t('সময়','Time'),arbWhen(row.created)));
  if(actionable&&row.kind==='deposit'&&row.status==='pending')arbActions(card,[
   [t('অ্যাপ্রুভ করুন (টাকা যোগ হবে)','Approve (credit wallet)'),'arb-approve',(arbTaka(row.amount)+' '+t('অনুমোদন করে ওয়ালেটে যোগ করবেন?','will be approved and credited to the wallet. Continue?')),()=>arbDo(()=>api('ledger-action',{id:row.id,decision:'approve',amount:row.amount,confirmed:true}),arbTaka(row.amount)+' '+t('সফলভাবে ','successfully credited to ')+arbWho(row)+t('-এর অ্যাকাউন্টে যোগ হয়েছে',' '))],
   [t('বাতিল করুন','Reject'),'arb-decline',t('এই ডিপোজিট অনুরোধ বাতিল করবেন?','Decline this deposit request?'),()=>arbDo(()=>api('ledger-action',{id:row.id,decision:'reject',amount:row.amount,confirmed:true}),t('অনুরোধ বাতিল হয়েছে।','Request declined.'))]
  ]);
  if(actionable&&['external','recharge'].includes(row.kind)&&['pending','processing'].includes(row.status))arbActions(card,[
   [t('অনুমোদন / টাকা পাঠানো হয়েছে','Approve / Sent'),'arb-approve gp-btn-approve',arbTaka(row.amount)+' '+t('অনুমোদন ও সম্পন্ন করবেন?','will be approved and completed. Continue?'),()=>arbDo(()=>api('ledger-action',{id:row.id,decision:'settle',direct:true,amount:row.amount,confirmed:true}),arbTaka(row.amount)+' '+t('সফলভাবে অনুমোদিত হয়েছে।','approved and completed.'))],
   [t('বাতিল / ফেরত','Decline / Refund'),'arb-decline gp-btn-reject',arbTaka(row.amount)+' '+t('ফেরত দিয়ে অনুরোধ বাতিল করবেন?','will be refunded and the request declined. Continue?'),()=>arbDo(()=>api('ledger-action',{id:row.id,decision:'refund',amount:row.amount,confirmed:true}),t('ফেরত দেওয়া হয়েছে।','Refunded.'))]
  ]);
  return card;
 }
 function arbBankCard(r,actionable){
  const card=el('article','');card.className='arb-card';card.dataset.arbId=r.id;
  const head=el('div','');head.className='arb-card-head';const amt=el('strong','+'+arbTaka(r.bdt_paisa));amt.className='arb-amount';
  head.append(el('span',t('ব্যাংক ডিপোজিট','Bank deposit')),amt);card.append(head);
  card.append(arbRow(t('ব্যবহারকারী','User'),(r.user_name||t('নাম নেই','No name'))+' · '+(r.user_phone||'')));
  card.append(arbRow(t('মাধ্যম','Method'),(r.bank_name||'')+' ('+r.currency+' '+showMoney(r.amount_minor)+')'));
  card.append(arbRow(t('ট্রান্সফার রেফারেন্স','Transfer reference'),r.transfer_ref));
  {const line=arbRow(t('স্ট্যাটাস','Status'),'');const badge=line.querySelector('b');badge.textContent=r.status==='approved'||r.status==='settled'?t('অনুমোদিত','Approved'):r.status==='pending'?t('অপেক্ষমাণ','Pending'):r.status==='rejected'?t('বাতিল','Rejected'):r.status;badge.className='arb-badge '+(r.status==='approved'||r.status==='settled'?'completed':r.status);card.append(line);}
  card.append(arbRow(t('সময়','Time'),arbWhen(r.created)));
  if(actionable&&r.status==='pending')arbActions(card,[
   [t('অ্যাপ্রুভ করুন (টাকা যোগ হবে)','Approve (credit wallet)'),'arb-approve',arbTaka(r.bdt_paisa)+' '+t('অনুমোদন করবেন?','will be approved. Continue?'),()=>arbDo(()=>api('ledger-bank-review',{id:r.id,decision:'approve'}),arbTaka(r.bdt_paisa)+' '+t('সফলভাবে ','successfully credited to ')+arbWho(r)+t('-এর অ্যাকাউন্টে যোগ হয়েছে',' '))],
   [t('বাতিল করুন','Reject'),'arb-decline',t('এই ব্যাংক ডিপোজিট বাতিল করবেন?','Decline this bank deposit?'),()=>arbDo(()=>api('ledger-bank-review',{id:r.id,decision:'reject'}),t('বাতিল হয়েছে।','Declined.'))]
  ]);
  if(actionable&&r.status==='approved')arbActions(card,[
   [t('সেটেলমেন্ট নিশ্চিত','Confirm settlement'),'arb-approve',t('মূল মালিকের কাছে হস্তান্তর নিশ্চিত?','Confirm owner settlement?'),()=>arbDo(()=>api('ledger-bank-review',{id:r.id,decision:'settle'}),t('সেটেল হয়েছে।','Settled.'))]
  ]);
  return card;
 }
 function renderArb(){
  const host=$('arb-list');if(!host||!arb.data)return;
  if(host.querySelector('.arb-confirm'))return; // don't wipe an open inline confirm
  host.replaceChildren();
  for(const b of document.querySelectorAll('[data-arb-tab]'))b.setAttribute('aria-selected',String(b.dataset.arbTab===arb.tab));
  document.body.classList.toggle('arb-settings-open',arb.tab==='channels');
  $('arb-filters').hidden=arb.tab==='channels';
  $('arb-pagination').hidden=arb.tab!=='all';
  const d=arb.data;
  const filters=()=>({search:$('arb-search').value.trim(),provider:$('arb-provider').value,status:$('arb-filter-status').value});
  const matches=(r,bank=false)=>{const f=filters(),status=['approved','settled'].includes(r.status)?'completed':r.status;
   return (!f.provider||f.provider===(bank?'bank':r.provider))&&(!f.status||status===f.status)&&(!f.search||[r.id,r.sender,r.destination,r.trx,r.user_name,r.user_phone,r.transfer_ref,r.bank_name].join(' ').toLowerCase().includes(f.search.toLowerCase()));};

  const deps=d.pending.filter(o=>o.kind==='deposit'&&matches(o)).map(o=>({at:o.created,node:()=>arbOrderCard(o,true)}))
   .concat(d.bankReceipts.filter(r=>r.status==='pending'&&matches(r,true)).map(r=>({at:r.created,node:()=>arbBankCard(r,true)}))).sort((a,b)=>b.at-a.at);
  const wds=d.pending.filter(o=>['external','recharge'].includes(o.kind)&&matches(o));
  $('arb-count-deposits').textContent=String(d.pending.filter(o=>o.kind==='deposit').length+d.bankReceipts.filter(r=>r.status==='pending').length);$('arb-count-withdrawals').textContent=String(d.pending.filter(o=>['external','recharge'].includes(o.kind)).length);
  const empty=s=>host.append(el('p',s));
  if(arb.tab==='deposits'){if(!deps.length)empty(t('কোনো অপেক্ষমাণ ডিপোজিট নেই।','No pending deposits.'));for(const x of deps)host.append(x.node());}
  if(arb.tab==='withdrawals'){if(!wds.length)empty(t('মিলছে এমন অপেক্ষমাণ লেনদেন নেই।','No matching pending payments.'));for(const o of wds)host.append(arbOrderCard(o,true));}
  if(arb.tab==='all'){
   if(!arb.history){empty(t('লেনদেন লোড হচ্ছে…','Loading transactions…'));return;}
   $('arb-prev').disabled=arb.cursors.length===1;$('arb-next').disabled=!arb.history.next;
   if(!arb.history.rows.length)empty(t('মিলছে এমন লেনদেন নেই।','No matching transactions.'));
   for(const r of arb.history.rows)host.append(r.kind==='bank_deposit'?arbBankCard(r,false):arbOrderCard(r,false));
  }
  if(arb.tab==='channels'){
   host.append(el('h3',t('অ্যাড মানি নম্বর','Add Money numbers')));
   if(!d.channels.length)empty(t('কোনো নম্বর সংরক্ষিত নেই।','No numbers saved.'));
   for(const c of d.channels){
    const card=el('article','');card.className='arb-card';
    const provider=arbRow(providerNames[c.provider]||c.provider,c.destination);addProviderIcon(provider.firstChild,c.provider);
    card.append(provider,arbRow(t('ধরন','Type'),c.account_type||''),arbRow(t('অবস্থা','State'),c.enabled?t('চালু','Enabled'):t('বন্ধ','Disabled')));
    const edit=el('button',t('সম্পাদনা','Edit'));edit.type='button';edit.onclick=()=>editChannelEntry(c);
    const toggle=el('button',c.enabled?t('বন্ধ করুন','Turn off'):t('চালু করুন','Turn on'));toggle.type='button';
    toggle.onclick=async()=>{
     toggle.disabled=true;
     try{await arbDo(()=>api('ledger-channel-toggle',{id:c.id,enabled:!c.enabled}),t('নম্বরের অবস্থা আপডেট হয়েছে।','Number visibility updated.'));}
     finally{toggle.disabled=false;}
    };
    const copy=el('button',t('কপি','Copy'));copy.type='button';copy.onclick=async()=>{try{await navigator.clipboard.writeText(c.destination);arbToast(t('নম্বর কপি হয়েছে।','Number copied.'));}catch{arbToast(t('কপি করা যায়নি।','Could not copy.'),true);}};
    card.append(edit,toggle,copy);
    arbActions(card,[[t('মুছুন','Delete'),'arb-decline',t('শুধু এই নম্বরটি মুছবেন?','Delete only this number?'),()=>arbDo(()=>api('ledger-channel-delete',{id:c.id}),t('নম্বর মুছে ফেলা হয়েছে।','Number deleted.'))]]);
    host.append(card);
   }
   host.append(el('h3',t('ব্যাংক অ্যাকাউন্ট','Bank accounts')));
   if(!d.banks.length)empty(t('কোনো ব্যাংক সংরক্ষিত নেই।','No banks saved.'));
   for(const b of d.banks){const card=el('article','');card.className='arb-card';card.append(arbRow(b.bank_name,b.account_number||''),arbRow(t('দেশ','Country'),b.country||''),arbRow(t('অবস্থা','State'),b.enabled?t('চালু','Enabled'):t('বন্ধ','Disabled')));
    arbActions(card,[[t('মুছুন','Delete'),'arb-decline',t('এই ব্যাংক অ্যাকাউন্ট মুছবেন?','Delete this bank account?'),()=>arbDo(()=>api('ledger-bank-delete',{id:b.id}),t('ব্যাংক মুছে ফেলা হয়েছে।','Bank deleted.'))]]);host.append(card);}
  }
 }
 async function loadArb(){
  if(!$('arb-list')||!isActive())return;
  const n=++arb.rev;
  try{
   const d=await api('ledger-queue');
   const history=arb.tab==='all'?await api('ledger-history',{search:$('arb-search').value,provider:$('arb-provider').value,status:$('arb-filter-status').value,cursor:arb.cursors.at(-1)}):null;
   if(n!==arb.rev||!isActive())return;arb.data=d;arb.history=history;renderArb();
  }
  catch{if(n===arb.rev&&isActive())$('arb-status').textContent=t('ডাটাবেজ থেকে সর্বশেষ তালিকা পাওয়া যায়নি। আবার চেষ্টা করুন।','Could not refresh from the database. Please retry.');}
  clearTimeout(arb.timer);arb.timer=setTimeout(()=>{if(isActive()&&!document.hidden)void loadArb();},8000);
 }
 for(const b of document.querySelectorAll('[data-arb-tab]'))b.onclick=()=>{arb.tab=b.dataset.arbTab;arb.history=null;arb.cursors=[null];$('arb-list')?.querySelector('.arb-confirm')?.remove();renderArb();void loadArb();};
 if($('arb-refresh'))$('arb-refresh').onclick=()=>loadArb();
 let filterTimer;
 for(const id of ['arb-search','arb-provider','arb-filter-status'])$(id).addEventListener(id==='arb-search'?'input':'change',()=>{
   arb.rev++;arb.history=null;arb.cursors=[null];renderArb();clearTimeout(filterTimer);filterTimer=setTimeout(()=>loadArb(),250);
 });
 $('arb-prev').onclick=()=>{if(arb.cursors.length>1){arb.cursors.pop();arb.history=null;renderArb();void loadArb();}};
 $('arb-next').onclick=()=>{if(arb.history?.next){arb.cursors.push(arb.history.next);arb.history=null;renderArb();void loadArb();}};

 // Deep link from a push notification (?focus=deposit|withdrawal|all|notifications&id=...).
 // Applied only after the Calculator unlock reveals the panel.
 async function applyAdminFocus(){
  const q=new URLSearchParams(location.search);const focus=q.get('focus');if(!focus)return;
  const id=q.get('id');
  history.replaceState(history.state,'',location.pathname+(document.documentElement.lang==='en'?'?lang=en':''));
  if(focus==='notifications'){const n=$('live-notifs');n?.scrollIntoView({behavior:'smooth',block:'start'});n?.classList.add('arb-highlight');setTimeout(()=>n?.classList.remove('arb-highlight'),4000);return;}
  const tab=['deposit','withdrawal','all'].includes(focus)?(focus==='deposit'?'deposits':focus==='withdrawal'?'withdrawals':'all'):'deposits';
  arb.tab=tab;arb.history=null;arb.cursors=[null];await loadArb();
  const board=$('admin-review-board');
  let card=id?document.querySelector('#arb-list [data-arb-id="'+CSS.escape(id)+'"]'):null;
  if(id&&!card){arb.tab='all';arb.history=null;await loadArb();card=document.querySelector('#arb-list [data-arb-id="'+CSS.escape(id)+'"]');}
  const target=card||board;target?.scrollIntoView({behavior:'smooth',block:card?'center':'start'});
  target?.classList.add('arb-highlight');setTimeout(()=>target?.classList.remove('arb-highlight'),4000);
 }

 // === Admin Support Tickets (Live Takeover + Gemini AI Handoff) ===
 let activeAdminTicketId=null;
 const supportToggle=$('admin-support-toggle'),supportContent=$('admin-support-content');
 function setAdminSupportExpanded(open){
  if(!supportToggle||!supportContent)return;
  supportContent.hidden=!open;
  supportToggle.setAttribute('aria-expanded',String(open));
  supportToggle.textContent=open?t('চ্যাট লুকান','Hide chats'):t('চ্যাট দেখুন','View chats');
  if(open)void loadSupportTickets();
 }
 if(supportToggle)supportToggle.addEventListener('click',()=>setAdminSupportExpanded(supportContent.hidden));
 let adminChatClaimed=false;
 let adminChatRefreshing=false;
 async function loadSupportTickets(){
  if(!isActive())return;
  const list=$('admin-support-list'),st=$('admin-support-status');
  if(!list)return;
  try{
   const data=await api('ledger-support-list');
   list.replaceChildren();
   const rows=data.tickets||[];
   const liveCount=rows.filter(tk=>tk.status==='open').length;
   const counter=$('admin-support-open-count');
   if(counter)counter.textContent=t('চলমান: ','Open: ')+String(liveCount);
   if(!rows.length){list.textContent=t('এখনো কোনো সাপোর্ট টিকিট নেই।','No support tickets yet.');return;}
   for(const tk of rows){
    const card=el('article','');card.className='channel-row';
    const isAdmin=tk.handler==='admin'&&Number(tk.admin_active_until||0)>Date.now();
    card.append(
     el('strong',(tk.user_name||'Wallet User')+(tk.user_phone?' · '+tk.user_phone:'')+' ['+(isAdmin?t('অ্যাডমিন লাইভ','Admin Live'):t('Gemini সাপোর্ট','Gemini Support'))+']'),
     el('small',(tk.last_message||tk.subject||'')+' · '+tk.status)
    );
    const openBtn=el('button',t('চ্যাট খুলুন','Open chat'));openBtn.type='button';
    openBtn.onclick=()=>void openAdminTicket(tk.id);
    card.append(openBtn);
    list.append(card);
   }
  }catch{
   const counter=$('admin-support-open-count');if(counter)counter.textContent=t('চলমান: —','Open: —');
   if(st)st.textContent=t('টিকিট লোড করা যায়নি।','Could not load tickets.');
  }
 }
 async function openAdminTicket(ticketId){
  activeAdminTicketId=ticketId;
  const box=$('admin-support-thread-box'),msgs=$('admin-support-messages'),title=$('admin-support-thread-title');
  if(!box||!msgs)return;
  try{
   const data=await api('ledger-support-thread',{ticketId});
   box.hidden=false;
   if(title)title.textContent=(data.ticket.user_name||'User')+(data.ticket.user_phone?' · '+data.ticket.user_phone:'')+' ('+data.ticket.status+')';
   const active=data.ticket.handler==='admin'&&Number(data.ticket.admin_active_until||0)>Date.now()&&data.ticket.status==='open';
   adminChatClaimed=active;
   if($('admin-support-takeover'))$('admin-support-takeover').hidden=active||data.ticket.status!=='open';
   if($('admin-support-handoff-ai'))$('admin-support-handoff-ai').hidden=!active;
   if($('admin-support-reply-form'))$('admin-support-reply-form').hidden=data.ticket.status!=='open';
   msgs.replaceChildren();
   for(const m of data.messages||[]){
    const p=el('p',(m.sender==='user'?'[গ্রাহক] ':m.sender==='admin'?'[অ্যাডমিন] ':'[Gemini AI] ')+m.body);
    p.style.cssText='margin:6px 0;padding:8px 10px;border-radius:10px;background:'+(m.sender==='user'?'#fff0f6':m.sender==='admin'?'#e8f5e9':'#f5f5f5');
    msgs.append(p);
   }
   msgs.scrollTop=msgs.scrollHeight;
  }catch{}
 }
 if($('admin-support-refresh'))$('admin-support-refresh').onclick=()=>void loadSupportTickets();
 if($('admin-support-takeover'))$('admin-support-takeover').onclick=async()=>{
  if(!activeAdminTicketId||!isActive())return;
  const button=$('admin-support-takeover');button.disabled=true;
  try{
   await api('ledger-support-handoff',{ticketId:activeAdminTicketId,mode:'admin'});
   adminChatClaimed=true;
   if($('admin-support-status'))$('admin-support-status').textContent=t('লাইভ চ্যাট চালু। এখন এই টিকিটে Gemini উত্তর দেবে না।','Live chat active. Gemini is paused for this ticket.');
   await openAdminTicket(activeAdminTicketId);
  }catch{if($('admin-support-status'))$('admin-support-status').textContent=t('লাইভ চ্যাট চালু হয়নি।','Could not start live chat.')}
  finally{button.disabled=false}
 };
 setInterval(async()=>{
  if(!isActive()||document.hidden||adminChatRefreshing)return;
  adminChatRefreshing=true;
  try{
   if(activeAdminTicketId&&adminChatClaimed){
    await api('ledger-support-handoff',{ticketId:activeAdminTicketId,mode:'heartbeat'});
    await openAdminTicket(activeAdminTicketId);
   }
   await loadSupportTickets();
  }catch{adminChatClaimed=false}
  finally{adminChatRefreshing=false}
 },12000);
 if($('admin-support-reply-form')){
  $('admin-support-reply-form').onsubmit=async e=>{
   e.preventDefault();
   if(!activeAdminTicketId||!isActive())return;
   const inp=e.currentTarget.elements.message;
   const text=(inp.value||'').trim();if(!text)return;
   try{
    await api('ledger-support-reply',{ticketId:activeAdminTicketId,message:text});
    inp.value='';
    adminChatClaimed=true;
    if($('admin-support-status'))$('admin-support-status').textContent=t('অ্যাডমিন লাইভ চ্যাট চালু আছে। Gemini এই টিকিটে বিরতিতে।','Admin live chat active. Gemini is paused for this ticket.');
    await openAdminTicket(activeAdminTicketId);
    void loadSupportTickets();
   }catch{if($('admin-support-status'))$('admin-support-status').textContent=t('রিপ্লাই পাঠানো যায়নি।','Reply failed.');}
  };
 }
 if($('admin-support-handoff-ai'))$('admin-support-handoff-ai').onclick=async()=>{
  if(!activeAdminTicketId||!isActive())return;
  try{
   await api('ledger-support-handoff',{ticketId:activeAdminTicketId,mode:'ai'});
   adminChatClaimed=false;
   if($('admin-support-status'))$('admin-support-status').textContent=t('এই টিকিটে Gemini AI পুনরায় চালু হয়েছে।','Gemini AI resumed for this ticket.');
   await openAdminTicket(activeAdminTicketId);
   void loadSupportTickets();
  }catch{if($('admin-support-status'))$('admin-support-status').textContent=t('হ্যান্ডঅফ ব্যর্থ; আবার চেষ্টা করুন।','Handoff failed. Try again.')}

 };
 if($('admin-support-close-ticket'))$('admin-support-close-ticket').onclick=async()=>{
  if(!activeAdminTicketId||!isActive())return;
  try{
   await api('ledger-support-handoff',{ticketId:activeAdminTicketId,mode:'close'});
   $('admin-support-thread-box').hidden=true;
   activeAdminTicketId=null;adminChatClaimed=false;
   if($('admin-support-status'))$('admin-support-status').textContent=t('টিকিট বন্ধ। পরবর্তী নতুন চ্যাটে Gemini সক্রিয় থাকবে।','Ticket closed. Gemini is ready for the next new chat.');
   void loadSupportTickets();
  }catch{if($('admin-support-status'))$('admin-support-status').textContent=t('টিকিট বন্ধ হয়নি।','Could not close ticket.')}

 };

 return {load,lock,loadArb,applyAdminFocus};
}

setInterval(()=>{const els=document.querySelectorAll('[data-admin-countdown-end]');if(!els.length)return;const now=Date.now();for(const s of els){const rem=Number(s.dataset.adminCountdownEnd||0)-now;if(rem>0)s.textContent=t('অপেক্ষমাণ · ','Waiting · ')+formatCountdownClock(rem,en);else{s.textContent=t('পেন্ডিং','Pending');delete s.dataset.adminCountdownEnd;}}},1000);
