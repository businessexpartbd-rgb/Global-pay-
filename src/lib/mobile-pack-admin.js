import {rechargeNetworks} from './mobile-pack-catalog.js';

export function wireMobilePackAdmin({api,t,isActive}){
 const $=id=>document.getElementById(id);
 const status=$('mobile-pack-admin-status'),configs=$('mobile-pack-admin-config'),orders=$('mobile-pack-admin-orders');
 const make=(tag,text)=>{const node=document.createElement(tag);node.textContent=text;return node;};
 const label=p=>(p.title?p.title+' · ':'')+(p.gb?p.gb+t(' জিবি',' GB'):t('আনলিমিটেড','Unlimited'))+' · '+p.days+t(' দিন',' days')+' · ৳'+p.price;
 const networks={gp:'Grameenphone',robi:'Robi',airtel:'Airtel',banglalink:'Banglalink',teletalk:'Teletalk'};
 const labels={pending:t('পেন্ডিং','Pending'),processing:t('প্রক্রিয়াধীন','Processing'),completed:t('কনফার্মড','Confirmed'),rejected:t('বাতিল','Rejected')};
 const fmtCd=(ms)=>{const s=Math.max(0,Math.ceil(ms/1000)),mm=String(Math.floor(s/60)).padStart(2,'0'),ss=String(s%60).padStart(2,'0');return en?(mm+':'+ss):(mm+':'+ss).replace(/[0-9]/g,d=>'০১২৩৪৫৬৭৮৯'[d]);};
 let generation=0,editing=null,form=null;

 function field(text,input){const l=make('label',text);l.append(input);return l;}
 function buildForm(){
  if(form||!configs)return;
  form=make('form','');form.id='mobile-pack-admin-form';
  const title=make('input','');title.name='title';title.maxLength=60;title.placeholder=t('ঐচ্ছিক, যেমন: স্পেশাল অফার','Optional, e.g. Special offer');
  const gb=make('input','');gb.name='gb';gb.type='number';gb.min='0';gb.max='100000';gb.step='1';gb.value='0';
  const days=make('input','');days.name='days';days.type='number';days.min='1';days.max='3650';days.step='1';days.required=true;days.value='30';
  const price=make('input','');price.name='price';price.type='number';price.min='1';price.max='1000000';price.step='1';price.required=true;
  const network=make('select','');network.name='network';network.append(new Option(t('সব অপারেটর','All operators'),''));
  for(const n of rechargeNetworks)network.append(new Option(networks[n],n));
  const logo=make('select','');logo.name='logo';logo.append(new Option(t('অপারেটরের লোগো (স্বয়ংক্রিয়)','Operator logo (automatic)'),''));
  for(const n of rechargeNetworks)logo.append(new Option(networks[n]+t(' লোগো',' logo'),'/images/operators/'+n+'.png'));
  const sort=make('input','');sort.name='sort';sort.type='number';sort.step='1';sort.placeholder=t('ছোট সংখ্যা আগে দেখাবে','Lower numbers show first');
  const enabled=make('input','');enabled.name='enabled';enabled.type='checkbox';enabled.checked=true;
  const save=make('button',t('প্যাক সংরক্ষণ','Save pack'));save.type='submit';
  const cancel=make('button',t('নতুন প্যাক','New pack'));cancel.type='button';cancel.onclick=()=>resetForm();
  const head=make('h3',t('প্যাক যোগ / সম্পাদনা','Add / edit pack'));head.id='mobile-pack-admin-form-title';
  form.append(head,field(t('শিরোনাম (ঐচ্ছিক)','Title (optional)'),title),field(t('ডাটা (জিবি, ০ = আনলিমিটেড)','Data (GB, 0 = unlimited)'),gb),field(t('মেয়াদ (দিন)','Validity (days)'),days),field(t('মূল্য (৳)','Price (৳)'),price),field(t('অপারেটর','Operator'),network),field(t('লোগো','Logo'),logo),field(t('ক্রম','Sort order'),sort),field(t('চালু','Enabled'),enabled),save,cancel);
  configs.before(form);
  form.onsubmit=async e=>{
   e.preventDefault();if(!isActive())return;
   save.disabled=true;
   try{
    await api('ledger-mobile-pack-save',{id:editing||undefined,title:title.value,gb:Number(gb.value||0),days:Number(days.value),price:Number(price.value),network:network.value,logo:logo.value,sort:sort.value,enabled:enabled.checked});
    resetForm();await refresh();
    status.textContent=t('প্যাক সংরক্ষিত হয়েছে।','Pack saved.');
   }catch{status.textContent=t('প্যাক সংরক্ষণ হয়নি। তথ্য যাচাই করুন।','Pack not saved. Check the details.');}
   finally{save.disabled=false;}
  };
 }
 function resetForm(){editing=null;form?.reset();const h=$('mobile-pack-admin-form-title');if(h)h.textContent=t('প্যাক যোগ / সম্পাদনা','Add / edit pack');}
 function editPack(p){
  if(!form)return;
  editing=p.id;const f=form.elements;
  f.title.value=p.title||'';f.gb.value=String(p.gb);f.days.value=String(p.days);f.price.value=String(p.price);
  f.network.value=p.network||'';f.logo.value=[...f.logo.options].some(o=>o.value===p.logo)?p.logo:'';
  f.sort.value=String(p.sort??0);f.enabled.checked=!!p.enabled;
  $('mobile-pack-admin-form-title').textContent=t('প্যাক সম্পাদনা: ','Edit pack: ')+label(p);
  form.scrollIntoView({block:'nearest'});
 }

 async function mutate(button,action,body){
  if(!isActive())return;
  button.disabled=true;
  try{await api(action,body);await refresh();}
  catch{if(isActive())status.textContent=t('সংরক্ষণ করা যায়নি। আবার চেষ্টা করুন।','Could not save. Try again.');}
  finally{button.disabled=false;}
 }
 async function refresh(){
  const revision=++generation;
  buildForm();
  try{
   const data=await api('ledger-mobile-packs');
   if(!isActive()||revision!==generation)return;
   status.textContent='';
   const catalog=Array.isArray(data.catalog)?data.catalog:[];
   configs.replaceChildren(...catalog.map(pack=>{
    const card=make('article','');card.className='arb-card';
    const select=make('select','');
    select.setAttribute('aria-label',t('পেমেন্ট নম্বর','Payment number')+' · '+label(pack));
    select.append(new Option(t('অপ্রকাশিত','Unpublished'),''));
    for(const channel of data.channels)select.append(new Option(channel.provider+' · '+channel.destination+' · '+channel.account_type,channel.id));
    select.value=data.channels.find(channel=>data.config.some(row=>row.pack===pack.id&&row.channel===channel.id))?.id||'';
    const save=make('button',t('সংরক্ষণ','Save'));save.type='button';
    save.onclick=()=>void mutate(save,'ledger-mobile-pack-publish',{pack:pack.id,channel:select.value});
    const edit=make('button',t('সম্পাদনা','Edit'));edit.type='button';edit.onclick=()=>editPack(pack);
    const del=make('button',t('মুছুন','Delete'));del.type='button';
    del.onclick=()=>{if(confirm(t('এই প্যাকটি মুছবেন? ','Delete this pack? ')+label(pack)))void mutate(del,'ledger-mobile-pack-delete',{id:pack.id});};
    const meta=make('small',(pack.network?networks[pack.network]:t('সব অপারেটর','All operators'))+' · '+(pack.enabled?t('চালু','Enabled'):t('বন্ধ','Disabled'))+' · '+t('ক্রম ','Sort ')+pack.sort);
    const logo=make('img','');logo.src=pack.logo||'/images/operators/'+(pack.network||'gp')+'.png';logo.alt='';logo.width=28;logo.height=28;logo.loading='lazy';
    card.append(logo,make('strong',label(pack)),meta,select,save,edit,del);
    return card;
   }));
   if(!catalog.length)configs.append(make('p',t('কোনো প্যাক নেই।','No packs yet.')));
   orders.replaceChildren(...data.orders.map(row=>{
    const card=make('article','');card.className='arb-card';
    const name=(row.title?row.title+' · ':'')+(row.days!=null?((row.gb?row.gb+t(' জিবি',' GB'):t('আনলিমিটেড','Unlimited'))+' · '+row.days+t(' দিন',' days')):row.pack);
    card.append(make('strong',name+' · ৳'+(row.amount/100)+' · '+labels[row.status]),
     make('p',(networks[row.network]||row.network)+' · '+row.phone),
     (()=>{const cp=make('button',t('নম্বর কপি','Copy number'));cp.type='button';cp.className='gp-admin-copy-btn';cp.onclick=async()=>{try{await navigator.clipboard.writeText(row.phone);cp.textContent=t('কপি হয়েছে','Copied');setTimeout(()=>{cp.textContent=t('নম্বর কপি','Copy number');},1500);}catch{}};return cp;})(),
     ...(row.status==='pending'&&Number(row.countdown_ends_at)>Date.now()?[(()=>{const cd=make('small',t('অপেক্ষমাণ · ','Waiting · ')+fmtCd(Number(row.countdown_ends_at)-Date.now()),'gp-order-countdown');cd.dataset.packCountdownEnd=String(row.countdown_ends_at);return cd;})()]:[]),
     make('p',row.provider+' · '+row.destination+' · TrxID: '+row.trx),
     make('span',Number(row.sms_verified)===1?t('✓ SMS ভেরিফায়েড','✓ SMS Verified'):t('ম্যানুয়াল চেক','Manual check'),Number(row.sms_verified)===1?'sms-tag is-used':'sms-tag is-manual'));
    if(row.provider_ref)card.append(make('p',row.provider_ref));
    if(row.status==='pending'){
     const claim=make('button',t('যাচাই শুরু করুন','Start review'));claim.type='button';
     claim.onclick=()=>void mutate(claim,'ledger-mobile-pack-review',{id:row.id,decision:'claim'});
     card.append(claim);
    }else if(row.status==='processing'&&row.canReview){
     const reference=make('input','');
     reference.maxLength=100;
     reference.placeholder=t('প্যাক চালু বা ফেরত/বাতিলের রেফারেন্স','Activation or refund/rejection reference');
     reference.setAttribute('aria-label',reference.placeholder);
     for(const [decision,text] of [['complete',t('প্যাক চালু হয়েছে','Confirm activation')],['reject',t('বাতিল','Reject')]]){
      const button=make('button',text);button.type='button';
      button.onclick=()=>{
       if(reference.value.trim().length<5){reference.focus();status.textContent=t('রেফারেন্স দিন।','Enter a reference.');return;}
       if(confirm(text+' · '+row.phone))void mutate(button,'ledger-mobile-pack-review',{id:row.id,decision,reference:reference.value.trim()});
      };
      card.append(button);
     }
     card.append(reference);
    }
    return card;
   }));
   if(!data.orders.length)orders.append(make('p',t('কোনো অর্ডার নেই।','No orders yet.')));
  }catch{if(isActive()&&revision===generation)status.textContent=t('প্যাক ও অর্ডার লোড হয়নি।','Could not load packs and orders.');}
 }
 $('mobile-pack-admin-refresh').onclick=()=>void refresh();
 return {refresh,clear(){generation++;resetForm();status.textContent='';configs.replaceChildren();orders.replaceChildren();}};
}

setInterval(()=>{const els=document.querySelectorAll('[data-pack-countdown-end]');if(!els.length)return;const now=Date.now();const isEn=document.documentElement.lang==='en';for(const s of els){const rem=Number(s.dataset.packCountdownEnd||0)-now;if(rem>0){const sec=Math.max(0,Math.ceil(rem/1000)),txt=String(Math.floor(sec/60)).padStart(2,'0')+':'+String(sec%60).padStart(2,'0');s.textContent=(isEn?'Waiting · ':'অপেক্ষমাণ · ')+(isEn?txt:txt.replace(/[0-9]/g,d=>'০১২৩৪৫৬৭৮৯'[d]));}else{s.textContent=isEn?'Pending':'পেন্ডিং';delete s.dataset.packCountdownEnd;}}},1000);
